using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using ErrorOr;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Errors;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Lefarma.API.Features.Sql;

public sealed partial class SqlMemoriaService : ISqlMemoriaService
{
    public const int MaximoLote = 500;

    private static readonly string[] TiposConocimiento =
        ["nota", "tabla", "vista", "procedimiento", "funcion", "job", "tema", "referencia"];

    private static readonly string[] TiposBitacora =
        ["lectura", "resultado", "snapshot", "cambio", "drift", "evento", "bandeja"];

    private static readonly HashSet<string> EstadosBandeja = new(StringComparer.OrdinalIgnoreCase)
    {
        SqlConsulta.EstadoPendiente,
        SqlConsulta.EstadoEjecutada,
        SqlConsulta.EstadoError,
        SqlConsulta.EstadoArchivada,
        SqlConsulta.EstadoCancelada
    };

    private readonly ApplicationDbContext _context;
    private readonly AsokamDbContext _asokam;
    private readonly SqlConexionesArchivo _archivo;
    private readonly ILogger<SqlMemoriaService> _logger;
    private readonly IMemoryCache _cache;

    public SqlMemoriaService(
        ApplicationDbContext context,
        AsokamDbContext asokam,
        SqlConexionesArchivo archivo,
        ILogger<SqlMemoriaService> logger,
        IMemoryCache cache)
    {
        _context = context;
        _asokam = asokam;
        _archivo = archivo;
        _logger = logger;
        _cache = cache;
    }

    public async Task<List<SqlConocimientoResumenResponse>> BuscarConocimientoAsync(
        string? terminos,
        string? baseDatos,
        string? tipo,
        int maximo,
        CancellationToken ct = default)
    {
        var limite = Math.Clamp(maximo, 1, 200);
        var consulta = _context.SqlConocimiento.AsNoTracking().Where(c => c.Activo);

        if (!string.IsNullOrWhiteSpace(baseDatos))
        {
            var baseFiltro = baseDatos.Trim();
            consulta = consulta.Where(c => c.BaseDatos == baseFiltro);
        }

        if (!string.IsNullOrWhiteSpace(tipo))
        {
            var tipoFiltro = tipo.Trim().ToLowerInvariant();
            consulta = consulta.Where(c => c.Tipo == tipoFiltro);
        }

        var palabras = SqlBusqueda.Terminos(terminos);
        List<SqlConocimiento> encontrados;
        if (palabras.Count == 0)
        {
            encontrados = await consulta.OrderByDescending(c => c.FechaModificacion).Take(limite).ToListAsync(ct);
        }
        else
        {
            var ids = await IdsCandidatosAsync(
                consulta,
                palabras,
                t => c => EF.Functions.Collate(c.Objeto, SqlBusqueda.SinAcentos).Contains(t)
                    || EF.Functions.Collate(c.Titulo, SqlBusqueda.SinAcentos).Contains(t)
                    || EF.Functions.Collate(c.Contenido, SqlBusqueda.SinAcentos).Contains(t),
                c => c.FechaModificacion,
                c => c.IdConocimiento,
                limite * 4,
                limite,
                ct);
            encontrados = await _context.SqlConocimiento.AsNoTracking().Where(c => ids.Contains(c.IdConocimiento)).ToListAsync(ct);
        }

        return encontrados
            .OrderByDescending(c => SqlBusqueda.Puntaje(palabras, (c.Objeto, 4), (c.Titulo, 3), (c.Contenido, 1)))
            .ThenByDescending(c => c.FechaModificacion)
            .Take(limite)
            .Select(c => new SqlConocimientoResumenResponse
            {
                IdConocimiento = c.IdConocimiento,
                Tipo = c.Tipo,
                BaseDatos = c.BaseDatos,
                Esquema = c.Esquema,
                Objeto = c.Objeto,
                Titulo = c.Titulo,
                Extracto = Extracto(c.Contenido, palabras),
                Version = c.Version,
                FechaModificacion = c.FechaModificacion
            })
            .ToList();
    }

    public async Task<ErrorOr<SqlConocimientoResponse>> ObtenerConocimientoAsync(long idConocimiento, CancellationToken ct = default)
    {
        var entidad = await _context.SqlConocimiento
            .AsNoTracking()
            .Include(c => c.Versiones)
            .FirstOrDefaultAsync(c => c.IdConocimiento == idConocimiento, ct);

        return entidad is null
            ? CommonErrors.NotFound("Conocimiento", idConocimiento.ToString())
            : await ConRelacionesAsync(Mapear(entidad), ct);
    }

    public async Task<ErrorOr<SqlConocimientoResponse>> ObtenerConocimientoPorObjetoAsync(
        string tipo,
        string? baseDatos,
        string? esquema,
        string objeto,
        CancellationToken ct = default)
    {
        var clave = NormalizarClave(tipo, baseDatos, esquema, objeto);
        if (clave.IsError)
        {
            return clave.Errors;
        }

        var (t, b, e, o) = clave.Value;
        var entidad = await _context.SqlConocimiento
            .AsNoTracking()
            .Include(c => c.Versiones)
            .FirstOrDefaultAsync(c => c.Tipo == t && c.BaseDatos == b && c.Esquema == e && c.Objeto == o, ct);

        return entidad is null
            ? CommonErrors.NotFound("Conocimiento", $"{t}:{b}.{e}.{o}")
            : await ConRelacionesAsync(Mapear(entidad), ct);
    }

    private async Task<SqlConocimientoResponse> ConRelacionesAsync(SqlConocimientoResponse ficha, CancellationToken ct)
    {
        ficha.Relaciones = await RelacionesDeAsync(ficha.IdConocimiento, ct);
        return ficha;
    }

    public async Task<ErrorOr<SqlConocimientoResponse>> RegistrarConocimientoAsync(
        RegistrarConocimientoRequest request,
        int idUsuario,
        CancellationToken ct = default)
    {
        var clave = NormalizarClave(request.Tipo, request.BaseDatos, request.Esquema, request.Objeto);
        if (clave.IsError)
        {
            return clave.Errors;
        }

        var contenido = NormalizarTexto(request.Contenido);
        if (contenido.Length == 0)
        {
            return CommonErrors.Validation("contenido", "El contenido es obligatorio.");
        }

        var (tipo, baseDatos, esquema, objeto) = clave.Value;
        var entidad = await _context.SqlConocimiento
            .Include(c => c.Versiones)
            .FirstOrDefaultAsync(c => c.Tipo == tipo && c.BaseDatos == baseDatos && c.Esquema == esquema && c.Objeto == objeto, ct);

        var ahora = DateTime.UtcNow;
        if (entidad is null)
        {
            entidad = NuevoConocimiento(tipo, baseDatos, esquema, objeto, ahora, idUsuario);
            _context.SqlConocimiento.Add(entidad);
        }

        AgregarVersion(
            entidad,
            Titular(request.Titulo, objeto),
            contenido,
            SqlConocimientoVersion.OrigenRegistro,
            RecortarONulo(request.Nota, 1000),
            ahora,
            idUsuario,
            true);
        await _context.SaveChangesAsync(ct);

        return Mapear(entidad);
    }

    public async Task<List<SqlConsultaAprendidaResponse>> ListarConsultasAprendidasAsync(
        int? idUsuario,
        string? buscar,
        string? baseDatos,
        int maximo,
        CancellationToken ct = default)
    {
        var consulta = _context.SqlConsultasAprendidas.AsNoTracking().AsQueryable();
        if (idUsuario.HasValue)
        {
            consulta = consulta.Where(c => c.IdUsuario == idUsuario.Value);
        }

        if (!string.IsNullOrWhiteSpace(baseDatos))
        {
            var baseFiltro = baseDatos.Trim();
            consulta = consulta.Where(c => c.BaseDatos == baseFiltro);
        }

        var limite = Math.Clamp(maximo, 1, 500);
        var palabras = SqlBusqueda.Terminos(buscar);
        if (palabras.Count == 0)
        {
            var recientes = await consulta.OrderByDescending(c => c.FechaUltimoUso).Take(limite).ToListAsync(ct);
            return recientes.Select(Mapear).ToList();
        }

        var ids = await IdsCandidatosAsync(
            consulta,
            palabras,
            t => c => EF.Functions.Collate(c.Titulo, SqlBusqueda.SinAcentos).Contains(t)
                || (c.Proposito != null && EF.Functions.Collate(c.Proposito, SqlBusqueda.SinAcentos).Contains(t))
                || (c.Tablas != null && EF.Functions.Collate(c.Tablas, SqlBusqueda.SinAcentos).Contains(t))
                || EF.Functions.Collate(c.BaseDatos, SqlBusqueda.SinAcentos).Contains(t)
                || EF.Functions.Collate(c.SqlTexto, SqlBusqueda.SinAcentos).Contains(t),
            c => c.FechaUltimoUso,
            c => c.IdConsultaAprendida,
            Math.Min(limite * 3, 600),
            150,
            ct);
        var lista = await _context.SqlConsultasAprendidas.AsNoTracking().Where(c => ids.Contains(c.IdConsultaAprendida)).ToListAsync(ct);

        return lista
            .OrderByDescending(c => SqlBusqueda.Puntaje(palabras, (c.Titulo, 3), (c.Proposito, 2), (c.Tablas, 2), (c.BaseDatos, 1), (c.SqlTexto, 1)))
            .ThenByDescending(c => c.FechaUltimoUso)
            .Take(limite)
            .Select(Mapear)
            .ToList();
    }

    public async Task RegistrarLecturaAsync(
        int idUsuario,
        long idConexion,
        ConsultaLecturaRequest request,
        ConsultaLecturaResponse respuesta,
        CancellationToken ct = default)
    {
        var sql = (request.Sql ?? string.Empty).Trim();
        var baseDatos = Recortar(respuesta.BaseDatos ?? request.BaseDatos ?? string.Empty, 128);
        var hash = Hash(NormalizarSql(sql));
        var titulo = Titular(request.Proposito, "Consulta de lectura");
        var resumen = Recortar(
            $"{respuesta.TotalFilas} filas{(respuesta.Truncado ? " (truncado)" : string.Empty)}; columnas: {string.Join(", ", respuesta.Columnas)}",
            4000);
        var ahora = DateTime.UtcNow;

        try
        {
            var existente = await _context.SqlConsultasAprendidas
                .FirstOrDefaultAsync(c => c.IdUsuario == idUsuario && c.BaseDatos == baseDatos && c.Hash == hash, ct);
            if (existente is null)
            {
                _context.SqlConsultasAprendidas.Add(new SqlConsultaAprendida
                {
                    IdUsuario = idUsuario,
                    BaseDatos = baseDatos,
                    Titulo = titulo,
                    Proposito = RecortarONulo(request.Proposito, 1000),
                    SqlTexto = sql,
                    Hash = hash,
                    Tablas = RecortarONulo(string.Join(", ", ExtraerTablas(sql)), 1000),
                    Usos = 1,
                    UltimasFilas = respuesta.TotalFilas,
                    UltimoResultado = resumen,
                    IdConexion = idConexion,
                    Origen = "agente",
                    FechaPrimerUso = ahora,
                    FechaUltimoUso = ahora
                });
            }
            else
            {
                existente.Usos++;
                existente.UltimasFilas = respuesta.TotalFilas;
                existente.UltimoResultado = resumen;
                existente.IdConexion = idConexion;
                existente.FechaUltimoUso = ahora;
            }

            var contenido = $"{sql}\n\n{resumen}";
            _context.SqlBitacora.Add(new SqlBitacora
            {
                IdUsuario = idUsuario,
                Tipo = "lectura",
                BaseDatos = baseDatos,
                Titulo = titulo,
                Contenido = contenido,
                Hash = Hash($"lectura|{baseDatos}|{ahora.Ticks}|{contenido}"),
                FechaEvento = ahora,
                FechaCreacion = ahora
            });

            await _context.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "No se pudo registrar la lectura del usuario {IdUsuario} en la memoria SQL.", idUsuario);
        }
    }

    public async Task RegistrarEjecucionBandejaAsync(
        int idUsuario,
        SqlConsultaDetalleResponse consulta,
        bool esRollback,
        CancellationToken ct = default)
    {
        var sql = (esRollback ? consulta.RollbackSql ?? string.Empty : consulta.Sql ?? string.Empty).Trim();
        var resumen = (consulta.Resultado ?? string.Empty).Trim();
        var mensajes = consulta.MensajesEjecucion is { Count: > 0 }
            ? "\n" + string.Join("\n", consulta.MensajesEjecucion)
            : string.Empty;
        var contenido = NormalizarTexto($"{sql}\n\n{resumen}{mensajes}");
        if (contenido.Length == 0)
        {
            return;
        }

        var ahora = DateTime.UtcNow;
        var titulo = Recortar(
            esRollback
                ? $"Rollback de {consulta.Codigo}: {consulta.Nombre}"
                : $"Resultado de {consulta.Codigo}: {consulta.Nombre}",
            300);

        try
        {
            _context.SqlBitacora.Add(new SqlBitacora
            {
                IdUsuario = idUsuario,
                Tipo = "resultado",
                BaseDatos = RecortarONulo(consulta.BaseDatos, 128),
                Referencia = RecortarONulo(consulta.Codigo, 100),
                Titulo = titulo,
                Contenido = contenido,
                Hash = Hash($"bandeja|{consulta.Codigo}|{ahora.Ticks}|{contenido}"),
                FechaEvento = ahora,
                FechaCreacion = ahora
            });

            await _context.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(
                ex,
                "No se pudo registrar la ejecución de bandeja del usuario {IdUsuario} en la memoria SQL.",
                idUsuario);
        }
    }

    public async Task<List<SqlBitacoraResponse>> ListarBitacoraAsync(
        int? idUsuario,
        string? tipo,
        string? buscar,
        int maximo,
        CancellationToken ct = default)
    {
        var consulta = _context.SqlBitacora.AsNoTracking().AsQueryable();
        if (idUsuario.HasValue)
        {
            consulta = consulta.Where(b => b.IdUsuario == idUsuario.Value);
        }

        if (!string.IsNullOrWhiteSpace(tipo))
        {
            var tipoFiltro = tipo.Trim().ToLowerInvariant();
            consulta = consulta.Where(b => b.Tipo == tipoFiltro);
        }

        var limite = Math.Clamp(maximo, 1, 500);
        var palabras = SqlBusqueda.Terminos(buscar);
        if (palabras.Count == 0)
        {
            var recientes = await consulta.OrderByDescending(b => b.FechaEvento).Take(limite).ToListAsync(ct);
            return recientes.Select(Mapear).ToList();
        }

        var ids = await IdsCandidatosAsync(
            consulta,
            palabras,
            t => b => EF.Functions.Collate(b.Titulo, SqlBusqueda.SinAcentos).Contains(t)
                || (b.BaseDatos != null && EF.Functions.Collate(b.BaseDatos, SqlBusqueda.SinAcentos).Contains(t))
                || (b.Objeto != null && EF.Functions.Collate(b.Objeto, SqlBusqueda.SinAcentos).Contains(t))
                || (b.Referencia != null && EF.Functions.Collate(b.Referencia, SqlBusqueda.SinAcentos).Contains(t))
                || EF.Functions.Collate(b.Contenido, SqlBusqueda.SinAcentos).Contains(t),
            b => b.FechaEvento,
            b => b.IdBitacora,
            Math.Min(limite * 2, 400),
            100,
            ct);
        var lista = await _context.SqlBitacora.AsNoTracking().Where(b => ids.Contains(b.IdBitacora)).ToListAsync(ct);

        return lista
            .OrderByDescending(b => SqlBusqueda.Puntaje(palabras, (b.Titulo, 3), (b.Objeto, 2), (b.Referencia, 1), (b.BaseDatos, 1), (b.Contenido, 1)))
            .ThenByDescending(b => b.FechaEvento)
            .Take(limite)
            .Select(Mapear)
            .ToList();
    }

    public async Task<ErrorOr<SqlBitacoraResponse>> RegistrarBitacoraAsync(
        RegistrarBitacoraRequest request,
        int idUsuario,
        CancellationToken ct = default)
    {
        var entidad = CrearBitacora(request, idUsuario);
        if (entidad.IsError)
        {
            return entidad.Errors;
        }

        var existente = await _context.SqlBitacora
            .AsNoTracking()
            .FirstOrDefaultAsync(b => b.IdUsuario == idUsuario && b.Hash == entidad.Value.Hash, ct);
        if (existente is not null)
        {
            return Mapear(existente);
        }

        _context.SqlBitacora.Add(entidad.Value);
        await _context.SaveChangesAsync(ct);
        return Mapear(entidad.Value);
    }

    public async Task<ErrorOr<ImportarMemoriaResponse>> ImportarMemoriaAsync(
        ImportarMemoriaRequest request,
        int idUsuario,
        CancellationToken ct = default)
    {
        var total = request.Conocimiento.Count + request.Consultas.Count + request.Bitacora.Count;
        if (total == 0)
        {
            return CommonErrors.Validation("lote", "El lote está vacío.");
        }

        if (total > MaximoLote)
        {
            return CommonErrors.Validation("lote", $"El lote no puede pasar de {MaximoLote} elementos.");
        }

        var resultado = new ImportarMemoriaResponse();
        await ImportarConocimientoAsync(request.Conocimiento, idUsuario, resultado, ct);
        await ImportarConsultasAsync(request.Consultas, idUsuario, resultado, ct);
        await ImportarBitacoraAsync(request.Bitacora, idUsuario, resultado, ct);
        await _context.SaveChangesAsync(ct);

        _logger.LogInformation(
            "Importación de memoria SQL del usuario {IdUsuario}: {Nuevo} fichas nuevas, {Actualizado} actualizadas, {Consultas} consultas, {Bitacora} eventos, {Omitidos} omitidos, {Errores} errores.",
            idUsuario,
            resultado.ConocimientoNuevo,
            resultado.ConocimientoActualizado,
            resultado.ConsultasNuevas,
            resultado.BitacoraNueva,
            resultado.Omitidos,
            resultado.Errores.Count);

        return resultado;
    }

    public async Task<ErrorOr<ImportarBandejaResponse>> ImportarBandejaAsync(
        ImportarBandejaRequest request,
        int idUsuario,
        CancellationToken ct = default)
    {
        if (request.Consultas.Count == 0)
        {
            return CommonErrors.Validation("consultas", "El lote está vacío.");
        }

        if (request.Consultas.Count > MaximoLote)
        {
            return CommonErrors.Validation("consultas", $"El lote no puede pasar de {MaximoLote} consultas.");
        }

        var resultado = new ImportarBandejaResponse();
        var codigos = request.Consultas
            .Select(c => (c.Codigo ?? string.Empty).Trim())
            .Where(c => c.Length > 0)
            .ToList();
        var existentes = (await _context.SqlConsultas
                .AsNoTracking()
                .Where(c => codigos.Contains(c.Codigo))
                .Select(c => c.Codigo)
                .ToListAsync(ct))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var conexiones = await _archivo.ListarAsync(ct);

        foreach (var item in request.Consultas)
        {
            var codigo = (item.Codigo ?? string.Empty).Trim();
            var sql = (item.Sql ?? string.Empty).Trim();
            if (codigo.Length is 0 or > 30 || sql.Length == 0 || string.IsNullOrWhiteSpace(item.Nombre)
                || string.IsNullOrWhiteSpace(item.BaseDatos) || string.IsNullOrWhiteSpace(item.Ambiente))
            {
                resultado.Errores.Add($"«{codigo}»: código (máx. 30), nombre, SQL, base y ambiente son obligatorios.");
                continue;
            }

            var estado = (item.Estado ?? string.Empty).Trim().ToLowerInvariant();
            if (!EstadosBandeja.Contains(estado))
            {
                resultado.Errores.Add($"«{codigo}»: estado «{item.Estado}» no válido.");
                continue;
            }

            if (!existentes.Add(codigo))
            {
                resultado.Omitidas++;
                continue;
            }

            _context.SqlConsultas.Add(CrearConsultaImportada(item, codigo, sql, estado, conexiones, idUsuario));
            resultado.Nuevas++;
        }

        await _context.SaveChangesAsync(ct);

        _logger.LogInformation(
            "Importación de bandeja SQL del usuario {IdUsuario}: {Nuevas} nuevas, {Omitidas} omitidas, {Errores} errores.",
            idUsuario,
            resultado.Nuevas,
            resultado.Omitidas,
            resultado.Errores.Count);

        return resultado;
    }

    public async Task<List<SqlUsuarioConDatosResponse>> UsuariosConDatosAsync(CancellationToken ct = default)
    {
        var bandeja = await _context.SqlConsultas.AsNoTracking()
            .Where(c => c.IdUsuarioCreacion != null)
            .GroupBy(c => c.IdUsuarioCreacion!.Value)
            .Select(g => new { IdUsuario = g.Key, Total = g.Count() })
            .ToDictionaryAsync(g => g.IdUsuario, g => g.Total, ct);
        var consultas = await _context.SqlConsultasAprendidas.AsNoTracking()
            .GroupBy(c => c.IdUsuario)
            .Select(g => new { IdUsuario = g.Key, Total = g.Count() })
            .ToDictionaryAsync(g => g.IdUsuario, g => g.Total, ct);
        var bitacora = await _context.SqlBitacora.AsNoTracking()
            .GroupBy(b => b.IdUsuario)
            .Select(g => new { IdUsuario = g.Key, Total = g.Count() })
            .ToDictionaryAsync(g => g.IdUsuario, g => g.Total, ct);

        var ids = bandeja.Keys.Concat(consultas.Keys).Concat(bitacora.Keys).Distinct().ToList();
        var nombres = await _asokam.Usuarios.AsNoTracking()
            .Where(u => ids.Contains(u.IdUsuario))
            .Select(u => new { u.IdUsuario, u.NombreCompleto, u.SamAccountName })
            .ToDictionaryAsync(u => u.IdUsuario, ct);

        return ids
            .Select(id => new SqlUsuarioConDatosResponse
            {
                IdUsuario = id,
                Nombre = nombres.TryGetValue(id, out var u)
                    ? u.NombreCompleto ?? u.SamAccountName ?? $"Usuario {id}"
                    : $"Usuario {id}",
                Bandeja = bandeja.GetValueOrDefault(id),
                Consultas = consultas.GetValueOrDefault(id),
                Bitacora = bitacora.GetValueOrDefault(id)
            })
            .OrderBy(u => u.Nombre)
            .ToList();
    }

    private async Task ImportarConocimientoAsync(
        List<ImportarConocimientoItem> items,
        int idUsuario,
        ImportarMemoriaResponse resultado,
        CancellationToken ct)
    {
        if (items.Count == 0)
        {
            return;
        }

        var objetos = items.Select(i => (i.Objeto ?? string.Empty).Trim()).Distinct().ToList();
        var existentes = await _context.SqlConocimiento
            .Include(c => c.Versiones)
            .Where(c => objetos.Contains(c.Objeto))
            .ToListAsync(ct);

        foreach (var item in items)
        {
            var clave = NormalizarClave(item.Tipo, item.BaseDatos, item.Esquema, item.Objeto);
            var contenido = NormalizarTexto(item.Contenido);
            if (clave.IsError || contenido.Length == 0)
            {
                var motivo = clave.IsError ? clave.FirstError.Description : "contenido vacío.";
                resultado.Errores.Add($"«{item.Tipo}:{item.BaseDatos}.{item.Esquema}.{item.Objeto}»: {motivo}");
                continue;
            }

            var (tipo, baseDatos, esquema, objeto) = clave.Value;
            var fecha = (item.Fecha ?? DateTime.UtcNow).ToUniversalTime();
            var entidad = existentes.FirstOrDefault(c =>
                c.Tipo == tipo
                && string.Equals(c.BaseDatos, baseDatos, StringComparison.OrdinalIgnoreCase)
                && string.Equals(c.Esquema, esquema, StringComparison.OrdinalIgnoreCase)
                && string.Equals(c.Objeto, objeto, StringComparison.OrdinalIgnoreCase));
            var nueva = entidad is null;
            if (entidad is null)
            {
                entidad = NuevoConocimiento(tipo, baseDatos, esquema, objeto, fecha, idUsuario);
                _context.SqlConocimiento.Add(entidad);
                existentes.Add(entidad);
            }

            var agregadas = 0;
            foreach (var anterior in item.Historial.Where(h => !string.IsNullOrWhiteSpace(h.Contenido)))
            {
                var origen = string.Equals(anterior.Origen, SqlConocimientoVersion.OrigenDescartada, StringComparison.OrdinalIgnoreCase)
                    ? SqlConocimientoVersion.OrigenDescartada
                    : SqlConocimientoVersion.OrigenImportacion;
                if (AgregarVersion(
                        entidad,
                        Titular(anterior.Titulo, objeto),
                        NormalizarTexto(anterior.Contenido),
                        origen,
                        RecortarONulo(anterior.Nota, 1000),
                        (anterior.Fecha ?? fecha).ToUniversalTime(),
                        idUsuario,
                        false))
                {
                    agregadas++;
                }
            }

            var vigente = nueva || fecha >= entidad.FechaModificacion;
            if (AgregarVersion(entidad, Titular(item.Titulo, objeto), contenido, SqlConocimientoVersion.OrigenImportacion, null, fecha, idUsuario, vigente))
            {
                agregadas++;
            }

            if (nueva)
            {
                resultado.ConocimientoNuevo++;
            }
            else if (agregadas > 0)
            {
                resultado.ConocimientoActualizado++;
            }
            else
            {
                resultado.Omitidos++;
            }

            resultado.VersionesAgregadas += agregadas;
        }
    }

    private async Task ImportarConsultasAsync(
        List<ImportarConsultaAprendidaItem> items,
        int idUsuario,
        ImportarMemoriaResponse resultado,
        CancellationToken ct)
    {
        if (items.Count == 0)
        {
            return;
        }

        var preparados = items
            .Select(i =>
            {
                var sql = (i.Sql ?? string.Empty).Trim();
                return new
                {
                    Item = i,
                    Sql = sql,
                    BaseDatos = Recortar((i.BaseDatos ?? string.Empty).Trim(), 128),
                    Hash = Hash(NormalizarSql(sql))
                };
            })
            .ToList();
        var hashes = preparados.Select(p => p.Hash).Distinct().ToList();
        var existentes = (await _context.SqlConsultasAprendidas
                .AsNoTracking()
                .Where(c => c.IdUsuario == idUsuario && hashes.Contains(c.Hash))
                .Select(c => new { c.BaseDatos, c.Hash })
                .ToListAsync(ct))
            .Select(c => $"{c.BaseDatos.ToLowerInvariant()}|{c.Hash}")
            .ToHashSet();

        foreach (var p in preparados)
        {
            if (p.Sql.Length == 0)
            {
                resultado.Errores.Add($"Consulta «{p.Item.Titulo}»: SQL vacío.");
                continue;
            }

            if (!existentes.Add($"{p.BaseDatos.ToLowerInvariant()}|{p.Hash}"))
            {
                resultado.Omitidos++;
                continue;
            }

            var primerUso = (p.Item.FechaPrimerUso ?? p.Item.FechaUltimoUso ?? DateTime.UtcNow).ToUniversalTime();
            _context.SqlConsultasAprendidas.Add(new SqlConsultaAprendida
            {
                IdUsuario = idUsuario,
                BaseDatos = p.BaseDatos,
                Titulo = Titular(p.Item.Titulo, "Consulta importada"),
                Proposito = RecortarONulo(p.Item.Proposito, 1000),
                SqlTexto = p.Sql,
                Hash = p.Hash,
                Tablas = RecortarONulo(p.Item.Tablas ?? string.Join(", ", ExtraerTablas(p.Sql)), 1000),
                Etiquetas = RecortarONulo(p.Item.Etiquetas, 500),
                Usos = Math.Max(1, p.Item.Usos),
                UltimasFilas = p.Item.UltimasFilas,
                UltimoResultado = RecortarONulo(p.Item.UltimoResultado, 4000),
                Origen = "importacion",
                FechaPrimerUso = primerUso,
                FechaUltimoUso = (p.Item.FechaUltimoUso ?? primerUso).ToUniversalTime()
            });
            resultado.ConsultasNuevas++;
        }
    }

    private async Task ImportarBitacoraAsync(
        List<RegistrarBitacoraRequest> items,
        int idUsuario,
        ImportarMemoriaResponse resultado,
        CancellationToken ct)
    {
        if (items.Count == 0)
        {
            return;
        }

        var nuevas = new List<SqlBitacora>();
        foreach (var item in items)
        {
            var entidad = CrearBitacora(item, idUsuario);
            if (entidad.IsError)
            {
                resultado.Errores.Add($"Bitácora «{item.Titulo}»: {entidad.FirstError.Description}");
                continue;
            }

            nuevas.Add(entidad.Value);
        }

        var hashes = nuevas.Select(n => n.Hash).Distinct().ToList();
        var existentes = (await _context.SqlBitacora
                .AsNoTracking()
                .Where(b => b.IdUsuario == idUsuario && hashes.Contains(b.Hash))
                .Select(b => b.Hash)
                .ToListAsync(ct))
            .ToHashSet();

        foreach (var entidad in nuevas)
        {
            if (!existentes.Add(entidad.Hash))
            {
                resultado.Omitidos++;
                continue;
            }

            _context.SqlBitacora.Add(entidad);
            resultado.BitacoraNueva++;
        }
    }

    private static SqlConsulta CrearConsultaImportada(
        ImportarBandejaItem item,
        string codigo,
        string sql,
        string estado,
        List<SqlConexion> conexiones,
        int idUsuario)
    {
        var conexion = conexiones.FirstOrDefault(c =>
            string.Equals(c.Nombre, item.NombreConexion?.Trim(), StringComparison.OrdinalIgnoreCase));
        var creada = (item.FechaCreacion ?? DateTime.UtcNow).ToUniversalTime();
        var rollback = string.IsNullOrWhiteSpace(item.RollbackSql) ? null : item.RollbackSql.Trim();
        var sinRollback = rollback is null
            ? Recortar(string.IsNullOrWhiteSpace(item.SinRollbackMotivo)
                ? "Importada del MCP sql-server-local sin rollback."
                : item.SinRollbackMotivo.Trim(), 1000)
            : null;

        var entidad = new SqlConsulta
        {
            Codigo = codigo,
            Nombre = Recortar(item.Nombre.Trim(), 200),
            Resumen = RecortarONulo(item.Resumen, 500),
            SqlTexto = sql,
            RollbackSql = rollback,
            SinRollbackMotivo = sinRollback,
            IdConexion = conexion?.IdConexion ?? 0,
            NombreConexion = Recortar(conexion?.Nombre ?? item.NombreConexion?.Trim() ?? item.BaseDatos.Trim(), 200),
            Servidor = Recortar(conexion?.Servidor ?? item.Servidor?.Trim() ?? string.Empty, 255),
            Puerto = conexion?.Puerto ?? 1433,
            BaseDatos = Recortar(item.BaseDatos.Trim(), 200),
            Ambiente = Recortar(item.Ambiente.Trim(), 50),
            EsProductivo = item.EsProductivo,
            Proyecto = RecortarONulo(item.Proyecto, 100),
            TipoCambio = Recortar(string.IsNullOrWhiteSpace(item.TipoCambio) ? "datos" : item.TipoCambio.Trim().ToLowerInvariant(), 30),
            EsActualizacion = item.EsActualizacion,
            Riesgo = Recortar(string.IsNullOrWhiteSpace(item.Riesgo) ? "bajo" : item.Riesgo.Trim().ToLowerInvariant(), 20),
            NotasEjecucion = item.NotasEjecucion?.Trim(),
            Solicitante = RecortarONulo(item.Solicitante, 200),
            SesionId = RecortarONulo(item.SesionId, 200),
            Estado = estado,
            Resultado = item.Resultado,
            FilasAfectadas = item.FilasAfectadas,
            FechaEjecucion = item.FechaEjecucion?.ToUniversalTime(),
            MotivoCancelacion = RecortarONulo(item.MotivoCancelacion, 1000),
            NotaArchivo = RecortarONulo(item.NotaArchivo, 1000),
            FechaCreacion = creada,
            FechaModificacion = (item.FechaModificacion ?? creada).ToUniversalTime(),
            IdUsuarioCreacion = idUsuario,
            IdUsuarioModificacion = idUsuario
        };

        var versiones = item.Versiones.Where(v => !string.IsNullOrWhiteSpace(v.SqlTexto)).ToList();
        if (versiones.Count == 0)
        {
            versiones.Add(new ImportarVersionBandeja { SqlTexto = sql, RollbackSql = rollback, Fecha = creada, Mensaje = "Versión importada." });
        }

        var numero = 0;
        foreach (var version in versiones)
        {
            numero++;
            var rollbackVersion = string.IsNullOrWhiteSpace(version.RollbackSql) ? null : version.RollbackSql.Trim();
            entidad.Versiones.Add(new SqlConsultaVersion
            {
                Numero = numero,
                SqlTexto = version.SqlTexto.Trim(),
                RollbackSql = rollbackVersion,
                SinRollbackMotivo = rollbackVersion is null ? sinRollback ?? "Importada sin rollback." : null,
                Mensaje = RecortarONulo(version.Mensaje, 1000),
                FechaCreacion = (version.Fecha ?? creada).ToUniversalTime(),
                IdUsuario = idUsuario
            });
        }

        entidad.Version = numero;

        foreach (var mensaje in item.Mensajes.Where(m => !string.IsNullOrWhiteSpace(m.Texto)))
        {
            entidad.Mensajes.Add(new SqlConsultaMensaje
            {
                Texto = mensaje.Texto.Trim(),
                Autor = Recortar(string.IsNullOrWhiteSpace(mensaje.Autor) ? "Importación" : mensaje.Autor.Trim(), 200),
                EsAgente = mensaje.EsAgente,
                FechaCreacion = (mensaje.Fecha ?? creada).ToUniversalTime(),
                IdUsuario = idUsuario
            });
        }

        return entidad;
    }

    private static ErrorOr<SqlBitacora> CrearBitacora(RegistrarBitacoraRequest request, int idUsuario)
    {
        var tipo = (request.Tipo ?? string.Empty).Trim().ToLowerInvariant();
        if (!TiposBitacora.Contains(tipo))
        {
            return CommonErrors.Validation("tipo", $"Tipo de bitácora no válido. Usa: {string.Join(", ", TiposBitacora)}.");
        }

        var contenido = NormalizarTexto(request.Contenido);
        if (contenido.Length == 0 || string.IsNullOrWhiteSpace(request.Titulo))
        {
            return CommonErrors.Validation("contenido", "Título y contenido son obligatorios.");
        }

        var baseDatos = RecortarONulo(request.BaseDatos, 128);
        var objeto = RecortarONulo(request.Objeto, 256);
        var referencia = RecortarONulo(request.Referencia, 100);
        var ahora = DateTime.UtcNow;
        return new SqlBitacora
        {
            IdUsuario = idUsuario,
            Tipo = tipo,
            BaseDatos = baseDatos,
            Objeto = objeto,
            Referencia = referencia,
            Titulo = Recortar(request.Titulo.Trim(), 300),
            Contenido = contenido,
            Hash = Hash($"{tipo}|{baseDatos}|{objeto}|{referencia}|{contenido}"),
            FechaEvento = (request.FechaEvento ?? ahora).ToUniversalTime(),
            FechaCreacion = ahora
        };
    }

    private static SqlConocimiento NuevoConocimiento(
        string tipo,
        string baseDatos,
        string esquema,
        string objeto,
        DateTime fecha,
        int idUsuario)
        => new()
        {
            Tipo = tipo,
            BaseDatos = baseDatos,
            Esquema = esquema,
            Objeto = objeto,
            Version = 0,
            FechaCreacion = fecha,
            FechaModificacion = fecha,
            IdUsuarioCreacion = idUsuario
        };

    private static bool AgregarVersion(
        SqlConocimiento entidad,
        string titulo,
        string contenido,
        string origen,
        string? nota,
        DateTime fecha,
        int idUsuario,
        bool volverVigente)
    {
        var hash = Hash(contenido);
        var nueva = entidad.Versiones.All(v => v.Hash != hash);
        if (nueva)
        {
            entidad.Versiones.Add(new SqlConocimientoVersion
            {
                Numero = entidad.Versiones.Count == 0 ? 1 : entidad.Versiones.Max(v => v.Numero) + 1,
                Titulo = titulo,
                Contenido = contenido,
                Hash = hash,
                Origen = origen,
                Nota = nota,
                FechaCreacion = fecha,
                IdUsuario = idUsuario
            });
        }

        if (volverVigente && entidad.Hash != hash)
        {
            entidad.Titulo = titulo;
            entidad.Contenido = contenido;
            entidad.Hash = hash;
            entidad.Version = entidad.Versiones.First(v => v.Hash == hash).Numero;
            entidad.FechaModificacion = fecha;
            entidad.IdUsuarioModificacion = idUsuario;
            entidad.Activo = true;
        }

        return nueva;
    }

    private static ErrorOr<(string Tipo, string BaseDatos, string Esquema, string Objeto)> NormalizarClave(
        string? tipo,
        string? baseDatos,
        string? esquema,
        string? objeto)
    {
        var tipoNormal = (tipo ?? string.Empty).Trim().ToLowerInvariant();
        if (!TiposConocimiento.Contains(tipoNormal))
        {
            return CommonErrors.Validation("tipo", $"Tipo de conocimiento no válido. Usa: {string.Join(", ", TiposConocimiento)}.");
        }

        var objetoNormal = (objeto ?? string.Empty).Trim();
        if (objetoNormal.Length is 0 or > 256)
        {
            return CommonErrors.Validation("objeto", "El objeto es obligatorio y no puede pasar de 256 caracteres.");
        }

        var baseNormal = (baseDatos ?? string.Empty).Trim();
        var esquemaNormal = (esquema ?? string.Empty).Trim();
        if (baseNormal.Length > 128 || esquemaNormal.Length > 128)
        {
            return CommonErrors.Validation("baseDatos", "La base de datos y el esquema no pueden pasar de 128 caracteres.");
        }

        return (tipoNormal, baseNormal, esquemaNormal, objetoNormal);
    }

    private static string Titular(string? titulo, string alterno)
        => Recortar(string.IsNullOrWhiteSpace(titulo) ? alterno : titulo.Trim(), 300);

    private static string NormalizarTexto(string? texto)
        => (texto ?? string.Empty).Replace("\r\n", "\n").Trim();

    private static string QuitarComentarios(string sql)
        => ComentarioBloque().Replace(ComentarioLinea().Replace(sql, " "), " ");

    private static string NormalizarSql(string sql)
        => Espacios().Replace(QuitarComentarios(sql), " ").Trim().TrimEnd(';').Trim().ToLowerInvariant();

    private static List<string> ExtraerTablas(string sql)
        => TablaReferenciada().Matches(QuitarComentarios(sql))
            .Select(m => Espacios().Replace(m.Groups[1].Value, string.Empty))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Take(30)
            .ToList();

    private static string Hash(string texto)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(texto))).ToLowerInvariant();

    private static string Extracto(string contenido, List<string> palabras)
    {
        var plano = Espacios().Replace(contenido, " ");
        var indice = Math.Min(SqlBusqueda.PosicionDe(plano, palabras), plano.Length);
        return Recortar(plano[Math.Max(0, indice - 80)..], 280);
    }

    private static string Recortar(string texto, int maximo)
        => texto.Length <= maximo ? texto : texto[..maximo];

    private static string? RecortarONulo(string? texto, int maximo)
        => string.IsNullOrWhiteSpace(texto) ? null : Recortar(texto.Trim(), maximo);

    private static SqlConocimientoResponse Mapear(SqlConocimiento c)
        => new()
        {
            IdConocimiento = c.IdConocimiento,
            Tipo = c.Tipo,
            BaseDatos = c.BaseDatos,
            Esquema = c.Esquema,
            Objeto = c.Objeto,
            Titulo = c.Titulo,
            Contenido = c.Contenido,
            Version = c.Version,
            FechaCreacion = c.FechaCreacion,
            FechaModificacion = c.FechaModificacion,
            IdUsuarioModificacion = c.IdUsuarioModificacion,
            Versiones = c.Versiones
                .OrderByDescending(v => v.Numero)
                .Select(v => new SqlConocimientoVersionResponse
                {
                    Numero = v.Numero,
                    Titulo = v.Titulo,
                    Contenido = v.Contenido,
                    Origen = v.Origen,
                    Nota = v.Nota,
                    FechaCreacion = v.FechaCreacion,
                    IdUsuario = v.IdUsuario
                })
                .ToList()
        };

    private static SqlConsultaAprendidaResponse Mapear(SqlConsultaAprendida c)
        => new()
        {
            IdConsultaAprendida = c.IdConsultaAprendida,
            IdUsuario = c.IdUsuario,
            BaseDatos = c.BaseDatos,
            Titulo = c.Titulo,
            Proposito = c.Proposito,
            SqlTexto = c.SqlTexto,
            Tablas = c.Tablas,
            Etiquetas = c.Etiquetas,
            Usos = c.Usos,
            UltimasFilas = c.UltimasFilas,
            UltimoResultado = c.UltimoResultado,
            Origen = c.Origen,
            FechaPrimerUso = c.FechaPrimerUso,
            FechaUltimoUso = c.FechaUltimoUso
        };

    private static SqlBitacoraResponse Mapear(SqlBitacora b)
        => new()
        {
            IdBitacora = b.IdBitacora,
            IdUsuario = b.IdUsuario,
            Tipo = b.Tipo,
            BaseDatos = b.BaseDatos,
            Objeto = b.Objeto,
            Referencia = b.Referencia,
            Titulo = b.Titulo,
            Contenido = b.Contenido,
            FechaEvento = b.FechaEvento
        };

    [GeneratedRegex(@"--[^\r\n]*")]
    private static partial Regex ComentarioLinea();

    [GeneratedRegex(@"/\*.*?\*/", RegexOptions.Singleline)]
    private static partial Regex ComentarioBloque();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Espacios();

    [GeneratedRegex(@"\b(?:FROM|JOIN)\s+((?:\[[^\]]+\]|[A-Za-z_#][\w$#]*)(?:\s*\.\s*(?:\[[^\]]+\]|[A-Za-z_#][\w$#]*)){0,2})", RegexOptions.IgnoreCase)]
    private static partial Regex TablaReferenciada();
}
