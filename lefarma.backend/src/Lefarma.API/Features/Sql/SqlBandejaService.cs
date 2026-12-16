using System.Text.Json;
using ErrorOr;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Errors;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Lefarma.API.Features.Sql;

public sealed class SqlBandejaService : ISqlBandejaService
{
    private static readonly HashSet<string> Riesgos =
        new(StringComparer.OrdinalIgnoreCase) { "bajo", "medio", "alto", "critico" };

    private static readonly HashSet<string> TiposCambio =
        new(StringComparer.OrdinalIgnoreCase) { "datos", "esquema", "procedimiento", "consulta", "mixta" };

    private static readonly HashSet<string> Estados =
        new(StringComparer.OrdinalIgnoreCase)
        {
            SqlConsulta.EstadoPendiente,
            SqlConsulta.EstadoEjecutada,
            SqlConsulta.EstadoError,
            SqlConsulta.EstadoArchivada,
            SqlConsulta.EstadoCancelada
        };

    private const int MaximoIntentosCodigo = 5;

    private readonly ApplicationDbContext _context;
    private readonly SqlConexionesArchivo _archivo;
    private readonly ISqlEjecucionService _ejecucion;
    private readonly ILogger<SqlBandejaService> _logger;

    public SqlBandejaService(
        ApplicationDbContext context,
        SqlConexionesArchivo archivo,
        ISqlEjecucionService ejecucion,
        ILogger<SqlBandejaService> logger)
    {
        _context = context;
        _archivo = archivo;
        _ejecucion = ejecucion;
        _logger = logger;
    }

    public async Task<ErrorOr<List<SqlConsultaResumenResponse>>> ListarAsync(
        FiltrosBandeja filtros,
        CancellationToken ct = default)
    {
        var consulta = _context.SqlConsultas.AsNoTracking().AsQueryable();

        if (filtros.IdUsuarioDueno.HasValue)
        {
            consulta = consulta.Where(s => s.IdUsuarioCreacion == filtros.IdUsuarioDueno.Value);
        }

        if (!string.IsNullOrWhiteSpace(filtros.Estado) && Estados.Contains(filtros.Estado.Trim()))
        {
            var estado = filtros.Estado.Trim().ToLowerInvariant();
            consulta = consulta.Where(s => s.Estado == estado);
        }

        if (!string.IsNullOrWhiteSpace(filtros.Buscar))
        {
            var buscar = filtros.Buscar.Trim();
            consulta = consulta.Where(s =>
                s.Nombre.Contains(buscar)
                || (s.Resumen != null && s.Resumen.Contains(buscar))
                || s.Codigo.Contains(buscar));
        }

        if (!string.IsNullOrWhiteSpace(filtros.Proyecto))
        {
            var proyecto = filtros.Proyecto.Trim();
            consulta = consulta.Where(s => s.Proyecto == proyecto);
        }

        if (!string.IsNullOrWhiteSpace(filtros.Riesgo))
        {
            var riesgo = filtros.Riesgo.Trim().ToLowerInvariant();
            consulta = consulta.Where(s => s.Riesgo == riesgo);
        }

        if (!string.IsNullOrWhiteSpace(filtros.TipoCambio))
        {
            var tipo = filtros.TipoCambio.Trim().ToLowerInvariant();
            consulta = consulta.Where(s => s.TipoCambio == tipo);
        }

        if (filtros.IdConexion.HasValue)
        {
            consulta = consulta.Where(s => s.IdConexion == filtros.IdConexion.Value);
        }

        if (!string.IsNullOrWhiteSpace(filtros.Ambiente))
        {
            var ambiente = filtros.Ambiente.Trim();
            consulta = consulta.Where(s => s.Ambiente == ambiente);
        }

        if (filtros.SoloActualizaciones)
        {
            consulta = consulta.Where(s => s.EsActualizacion);
        }

        var lista = await consulta
            .OrderByDescending(s => s.FechaCreacion)
            .Take(500)
            .ToListAsync(ct);

        return lista.Select(MapearResumen).ToList();
    }

    public async Task<ErrorOr<SqlConsultaDetalleResponse>> ObtenerAsync(long id, int? idUsuarioDueno, CancellationToken ct = default)
    {
        if (idUsuarioDueno.HasValue
            && !await _context.SqlConsultas.AnyAsync(s => s.IdConsulta == id && s.IdUsuarioCreacion == idUsuarioDueno.Value, ct))
        {
            return CommonErrors.NotFound("SqlConsulta", id.ToString());
        }

        var detalle = await RecargarDetalleAsync(id, ct);
        if (detalle is null)
        {
            return CommonErrors.NotFound("SqlConsulta", id.ToString());
        }

        return detalle;
    }

    public async Task<ErrorOr<SqlConsultaDetalleResponse>> CrearAsync(
        CrearConsultaRequest request,
        string? solicitanteDefecto,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var nombre = (request.Nombre ?? string.Empty).Trim();
        if (nombre.Length < 3)
        {
            return CommonErrors.Validation("nombre", "El nombre de la consulta debe tener al menos 3 caracteres.");
        }

        if (nombre.Length > 200)
        {
            return CommonErrors.Validation("nombre", "El nombre de la consulta no puede exceder 200 caracteres.");
        }

        var resumen = RecortarONulo(request.Resumen, 500);
        var sql = (request.Sql ?? string.Empty).Trim();
        if (sql.Length == 0)
        {
            return CommonErrors.Validation("sql", "El SQL de la consulta es obligatorio.");
        }

        if (sql.Length > 500000)
        {
            return CommonErrors.Validation("sql", "El SQL no puede exceder 500000 caracteres.");
        }

        var errorRollback = NormalizarRollback(request.RollbackSql, request.SinRollbackMotivo, out var rollback, out var sinMotivo);
        if (errorRollback is not null)
        {
            return errorRollback.Value;
        }

        var riesgo = (request.Riesgo ?? "bajo").Trim().ToLowerInvariant();
        if (!Riesgos.Contains(riesgo))
        {
            return CommonErrors.Validation("riesgo", "El riesgo debe ser bajo, medio, alto o critico.");
        }

        var tipoCambio = (request.TipoCambio ?? "datos").Trim().ToLowerInvariant();
        if (!TiposCambio.Contains(tipoCambio))
        {
            return CommonErrors.Validation("tipoCambio", "El tipo de cambio debe ser datos, esquema, procedimiento, consulta o mixta.");
        }

        var conexion = await _archivo.ObtenerAsync(request.IdConexion, ct);
        if (conexion is null)
        {
            return CommonErrors.NotFound("SqlConexion", request.IdConexion.ToString());
        }

        if (!conexion.Activo)
        {
            return CommonErrors.Validation("idConexion", "La conexión está inactiva y no acepta consultas nuevas.");
        }

        var duplicada = await _context.SqlConsultas
            .AsNoTracking()
            .AnyAsync(s => s.IdConexion == request.IdConexion
                           && s.IdUsuarioCreacion == idUsuario
                           && s.Estado == SqlConsulta.EstadoPendiente
                           && s.Nombre == nombre
                           && s.SqlTexto == sql, ct);
        if (duplicada)
        {
            return CommonErrors.Conflict(
                "SqlConsulta",
                "Ya existe una consulta pendiente con el mismo nombre y SQL en esta conexión. Revise la bandeja antes de crear otra.");
        }

        var ahora = DateTime.UtcNow;
        var entidad = new SqlConsulta
        {
            Nombre = nombre,
            Resumen = resumen,
            SqlTexto = sql,
            RollbackSql = rollback,
            SinRollbackMotivo = sinMotivo,
            IdConexion = conexion.IdConexion,
            NombreConexion = conexion.Nombre,
            Servidor = conexion.Servidor,
            Puerto = conexion.Puerto,
            BaseDatos = conexion.BaseDatos,
            Ambiente = conexion.Ambiente,
            EsProductivo = conexion.EsProductivo,
            Proyecto = string.IsNullOrWhiteSpace(request.Proyecto) ? conexion.Proyecto : request.Proyecto.Trim(),
            TipoCambio = tipoCambio,
            EsActualizacion = request.EsActualizacion,
            Riesgo = riesgo,
            NotasEjecucion = string.IsNullOrWhiteSpace(request.NotasEjecucion) ? null : request.NotasEjecucion.Trim(),
            ParametrosJson = request.Parametros.HasValue ? request.Parametros.Value.GetRawText() : null,
            Solicitante = string.IsNullOrWhiteSpace(request.Solicitante)
                ? RecortarONulo(solicitanteDefecto, 200)
                : request.Solicitante.Trim(),
            SesionId = RecortarONulo(request.SesionId, 200),
            Estado = SqlConsulta.EstadoPendiente,
            Version = 1,
            FechaCreacion = ahora,
            FechaModificacion = ahora,
            IdUsuarioCreacion = idUsuario,
            IdUsuarioModificacion = idUsuario
        };

        _context.SqlConsultas.Add(entidad);
        await GuardarConCodigoDelDiaAsync(entidad, ct);

        entidad.Versiones.Add(new SqlConsultaVersion
        {
            IdConsulta = entidad.IdConsulta,
            Numero = 1,
            SqlTexto = entidad.SqlTexto,
            RollbackSql = entidad.RollbackSql,
            SinRollbackMotivo = entidad.SinRollbackMotivo,
            Mensaje = "Versión inicial",
            FechaCreacion = ahora,
            IdUsuario = idUsuario
        });
        await _context.SaveChangesAsync(ct);

        _logger.LogInformation(
            "Consulta {Codigo} creada en bandeja para {Conexion} ({Ambiente}) por {Solicitante}.",
            entidad.Codigo,
            entidad.NombreConexion,
            entidad.Ambiente,
            entidad.Solicitante ?? "sin solicitante");

        return await RecargarDetalleAsync(entidad.IdConsulta, ct)
               ?? MapearDetalle(entidad);
    }

    public async Task<ErrorOr<SqlConsultaDetalleResponse>> ActualizarSqlAsync(
        long id,
        ActualizarConsultaSqlRequest request,
        string autor,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var entidad = await _context.SqlConsultas.FirstOrDefaultAsync(s => s.IdConsulta == id && s.IdUsuarioCreacion == idUsuario, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("SqlConsulta", id.ToString());
        }

        if (entidad.Estado != SqlConsulta.EstadoPendiente)
        {
            return CommonErrors.Conflict("SqlConsulta", "Solo una consulta pendiente puede recibir una versión nueva de SQL.");
        }

        if (request.VersionEsperada != entidad.Version)
        {
            return CommonErrors.ConcurrencyError("SqlConsulta");
        }

        var sql = (request.Sql ?? string.Empty).Trim();
        if (sql.Length == 0)
        {
            return CommonErrors.Validation("sql", "El SQL es obligatorio.");
        }

        string? rollback = entidad.RollbackSql;
        string? sinMotivo = entidad.SinRollbackMotivo;
        if (request.RollbackSql is not null || request.SinRollbackMotivo is not null)
        {
            var errorRollback = NormalizarRollback(request.RollbackSql, request.SinRollbackMotivo, out rollback, out sinMotivo);
            if (errorRollback is not null)
            {
                return errorRollback.Value;
            }
        }

        entidad.SqlTexto = sql;
        entidad.RollbackSql = rollback;
        entidad.SinRollbackMotivo = sinMotivo;
        RegistrarNuevaVersion(entidad, RecortarONulo(request.Mensaje, 500) ?? "SQL actualizado", idUsuario);
        await _context.SaveChangesAsync(ct);

        return await RecargarDetalleAsync(id, ct) ?? MapearDetalle(entidad);
    }

    public async Task<ErrorOr<SqlConsultaDetalleResponse>> EstablecerRollbackAsync(
        long id,
        EstablecerRollbackRequest request,
        string autor,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var entidad = await _context.SqlConsultas.FirstOrDefaultAsync(s => s.IdConsulta == id && s.IdUsuarioCreacion == idUsuario, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("SqlConsulta", id.ToString());
        }

        if (entidad.Estado != SqlConsulta.EstadoPendiente)
        {
            return CommonErrors.Conflict("SqlConsulta", "Solo una consulta pendiente puede cambiar su rollback.");
        }

        if (request.VersionEsperada != entidad.Version)
        {
            return CommonErrors.ConcurrencyError("SqlConsulta");
        }

        var errorRollback = NormalizarRollback(request.RollbackSql, request.SinRollbackMotivo, out var rollback, out var sinMotivo);
        if (errorRollback is not null)
        {
            return errorRollback.Value;
        }

        entidad.RollbackSql = rollback;
        entidad.SinRollbackMotivo = sinMotivo;
        RegistrarNuevaVersion(entidad, RecortarONulo(request.Mensaje, 500) ?? "Rollback actualizado", idUsuario);
        await _context.SaveChangesAsync(ct);

        return await RecargarDetalleAsync(id, ct) ?? MapearDetalle(entidad);
    }

    public async Task<ErrorOr<SqlConsultaDetalleResponse>> RestaurarVersionAsync(
        long id,
        int numeroVersion,
        RestaurarVersionRequest request,
        string autor,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var entidad = await _context.SqlConsultas.FirstOrDefaultAsync(s => s.IdConsulta == id && s.IdUsuarioCreacion == idUsuario, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("SqlConsulta", id.ToString());
        }

        if (entidad.Estado != SqlConsulta.EstadoPendiente)
        {
            return CommonErrors.Conflict("SqlConsulta", "Solo una consulta pendiente puede restaurar una versión.");
        }

        if (request.VersionEsperada != entidad.Version)
        {
            return CommonErrors.ConcurrencyError("SqlConsulta");
        }

        var version = await _context.SqlConsultaVersiones
            .AsNoTracking()
            .FirstOrDefaultAsync(v => v.IdConsulta == id && v.Numero == numeroVersion, ct);
        if (version is null)
        {
            return CommonErrors.NotFound("SqlConsultaVersion", numeroVersion.ToString());
        }

        entidad.SqlTexto = version.SqlTexto;
        entidad.RollbackSql = version.RollbackSql;
        entidad.SinRollbackMotivo = version.SinRollbackMotivo;
        RegistrarNuevaVersion(
            entidad,
            RecortarONulo(request.Mensaje, 500) ?? $"Restaurada la versión {numeroVersion}",
            idUsuario);
        await _context.SaveChangesAsync(ct);

        return await RecargarDetalleAsync(id, ct) ?? MapearDetalle(entidad);
    }

    public async Task<ErrorOr<SqlConsultaMensajeResponse>> AgregarMensajeAsync(
        long id,
        AgregarMensajeRequest request,
        string autor,
        bool esAgente,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var texto = (request.Texto ?? string.Empty).Trim();
        if (texto.Length == 0)
        {
            return CommonErrors.Validation("texto", "El mensaje es obligatorio.");
        }

        if (texto.Length > 4000)
        {
            return CommonErrors.Validation("texto", "El mensaje no puede exceder 4000 caracteres.");
        }

        var entidad = await _context.SqlConsultas.FirstOrDefaultAsync(s => s.IdConsulta == id && s.IdUsuarioCreacion == idUsuario, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("SqlConsulta", id.ToString());
        }

        if (entidad.Estado is SqlConsulta.EstadoCancelada or SqlConsulta.EstadoArchivada)
        {
            return CommonErrors.Conflict("SqlConsulta", "Una consulta cancelada o archivada ya no acepta mensajes.");
        }

        var mensaje = new SqlConsultaMensaje
        {
            IdConsulta = id,
            Texto = texto,
            Autor = string.IsNullOrWhiteSpace(autor) ? "Usuario" : autor.Trim(),
            EsAgente = esAgente,
            FechaCreacion = DateTime.UtcNow,
            IdUsuario = idUsuario
        };

        _context.SqlConsultaMensajes.Add(mensaje);
        await _context.SaveChangesAsync(ct);

        return new SqlConsultaMensajeResponse
        {
            IdMensaje = mensaje.IdMensaje,
            Texto = mensaje.Texto,
            Autor = mensaje.Autor,
            EsAgente = mensaje.EsAgente,
            FechaCreacion = mensaje.FechaCreacion
        };
    }

    public async Task<ErrorOr<SqlConsultaDetalleResponse>> EjecutarAsync(
        long id,
        string autor,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var entidad = await _context.SqlConsultas.FirstOrDefaultAsync(s => s.IdConsulta == id && s.IdUsuarioCreacion == idUsuario, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("SqlConsulta", id.ToString());
        }

        if (entidad.Estado is not (SqlConsulta.EstadoPendiente or SqlConsulta.EstadoError or SqlConsulta.EstadoEjecutada))
        {
            return CommonErrors.Conflict("SqlConsulta", "Solo una consulta pendiente, con error o ya ejecutada puede ejecutarse.");
        }

        var resultado = await _ejecucion.EjecutarLoteAsync(entidad, entidad.SqlTexto, ct);
        var ahora = DateTime.UtcNow;
        string detalleResultado;

        if (resultado.IsError)
        {
            entidad.Estado = SqlConsulta.EstadoError;
            detalleResultado = resultado.FirstError.Description;
            entidad.Resultado = detalleResultado;
            entidad.FilasAfectadas = null;
        }
        else if (resultado.Value.Ok)
        {
            entidad.Estado = SqlConsulta.EstadoEjecutada;
            detalleResultado = resultado.Value.Mensaje;
            entidad.Resultado = SerializarResultado(resultado.Value);
            entidad.FilasAfectadas = resultado.Value.FilasAfectadas;
        }
        else
        {
            entidad.Estado = SqlConsulta.EstadoError;
            detalleResultado = resultado.Value.Mensaje;
            entidad.Resultado = detalleResultado;
            entidad.FilasAfectadas = null;
        }

        entidad.FechaEjecucion = ahora;
        entidad.IdUsuarioEjecucion = idUsuario;
        entidad.FechaModificacion = ahora;
        entidad.IdUsuarioModificacion = idUsuario;

        entidad.Mensajes.Add(new SqlConsultaMensaje
        {
            IdConsulta = entidad.IdConsulta,
            Texto = entidad.Estado == SqlConsulta.EstadoEjecutada
                ? $"Consulta ejecutada por {autor}."
                : $"La ejecución falló ({autor}): {detalleResultado}",
            Autor = "Sistema",
            EsAgente = false,
            FechaCreacion = ahora,
            IdUsuario = idUsuario
        });

        await _context.SaveChangesAsync(ct);

        _logger.LogInformation(
            "Consulta {Codigo} ejecutada por {Autor}: estado {Estado}.",
            entidad.Codigo,
            autor,
            entidad.Estado);

        return await RecargarDetalleAsync(id, ct) ?? MapearDetalle(entidad);
    }

    public async Task<ErrorOr<SqlConsultaDetalleResponse>> EjecutarRollbackAsync(
        long id,
        string autor,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var entidad = await _context.SqlConsultas.FirstOrDefaultAsync(s => s.IdConsulta == id && s.IdUsuarioCreacion == idUsuario, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("SqlConsulta", id.ToString());
        }

        if (entidad.Estado != SqlConsulta.EstadoEjecutada)
        {
            return CommonErrors.Conflict("SqlConsulta", "El rollback solo puede ejecutarse sobre una consulta ya ejecutada.");
        }

        if (string.IsNullOrWhiteSpace(entidad.RollbackSql))
        {
            return CommonErrors.Validation("rollbackSql", "Esta consulta no tiene rollback registrado.");
        }

        var resultado = await _ejecucion.EjecutarLoteAsync(entidad, entidad.RollbackSql, ct);
        var ahora = DateTime.UtcNow;
        var detalleResultado = resultado.IsError
            ? resultado.FirstError.Description
            : resultado.Value.Mensaje;
        var ok = !resultado.IsError && resultado.Value.Ok;

        var textoResultado = $"Rollback {ahora:yyyy-MM-dd HH:mm} por {autor}: {detalleResultado}";
        var existente = LeerResultado(entidad.Resultado);
        existente.Mensaje = string.IsNullOrWhiteSpace(existente.Mensaje)
            ? textoResultado
            : Recortar($"{existente.Mensaje}\n{textoResultado}", 8000);
        if (!resultado.IsError && resultado.Value.Ok)
        {
            existente.Resultados.AddRange(resultado.Value.Resultados ?? []);
            existente.Mensajes.AddRange(resultado.Value.Mensajes ?? []);
        }
        entidad.Resultado = SerializarAlmacenado(existente);
        entidad.FechaModificacion = ahora;
        entidad.IdUsuarioModificacion = idUsuario;

        entidad.Mensajes.Add(new SqlConsultaMensaje
        {
            IdConsulta = entidad.IdConsulta,
            Texto = ok
                ? $"Rollback ejecutado por {autor}. {detalleResultado}"
                : $"El rollback falló ({autor}): {detalleResultado}",
            Autor = "Sistema",
            EsAgente = false,
            FechaCreacion = ahora,
            IdUsuario = idUsuario
        });

        await _context.SaveChangesAsync(ct);

        return await RecargarDetalleAsync(id, ct) ?? MapearDetalle(entidad);
    }

    public async Task<ErrorOr<SqlConsultaDetalleResponse>> ArchivarAsync(
        long id,
        ArchivarConsultaRequest request,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var entidad = await _context.SqlConsultas.FirstOrDefaultAsync(s => s.IdConsulta == id && s.IdUsuarioCreacion == idUsuario, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("SqlConsulta", id.ToString());
        }

        if (entidad.Estado is SqlConsulta.EstadoArchivada or SqlConsulta.EstadoCancelada)
        {
            return CommonErrors.Conflict("SqlConsulta", "La consulta ya está archivada o cancelada.");
        }

        entidad.Estado = SqlConsulta.EstadoArchivada;
        entidad.NotaArchivo = RecortarONulo(request.Nota, 1000);
        entidad.FechaModificacion = DateTime.UtcNow;
        entidad.IdUsuarioModificacion = idUsuario;
        await _context.SaveChangesAsync(ct);

        return await RecargarDetalleAsync(id, ct) ?? MapearDetalle(entidad);
    }

    public async Task<ErrorOr<SqlConsultaDetalleResponse>> CancelarAsync(
        long id,
        CancelarConsultaRequest request,
        int? idUsuario,
        CancellationToken ct = default)
    {
        var motivo = (request.Motivo ?? string.Empty).Trim();
        if (motivo.Length == 0)
        {
            return CommonErrors.Validation("motivo", "El motivo de cancelación es obligatorio.");
        }

        var entidad = await _context.SqlConsultas.FirstOrDefaultAsync(s => s.IdConsulta == id && s.IdUsuarioCreacion == idUsuario, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("SqlConsulta", id.ToString());
        }

        if (entidad.Estado is SqlConsulta.EstadoCancelada or SqlConsulta.EstadoArchivada)
        {
            return CommonErrors.Conflict("SqlConsulta", "La consulta ya está cancelada o archivada.");
        }

        if (entidad.Estado == SqlConsulta.EstadoEjecutada)
        {
            return CommonErrors.Conflict("SqlConsulta", "Una consulta ya ejecutada no puede cancelarse; puede archivarse.");
        }

        entidad.Estado = SqlConsulta.EstadoCancelada;
        entidad.MotivoCancelacion = Recortar(motivo, 1000);
        entidad.FechaModificacion = DateTime.UtcNow;
        entidad.IdUsuarioModificacion = idUsuario;
        await _context.SaveChangesAsync(ct);

        return await RecargarDetalleAsync(id, ct) ?? MapearDetalle(entidad);
    }

    private void RegistrarNuevaVersion(SqlConsulta entidad, string mensaje, int? idUsuario)
    {
        var ahora = DateTime.UtcNow;
        entidad.Version += 1;
        entidad.FechaModificacion = ahora;
        entidad.IdUsuarioModificacion = idUsuario;
        entidad.Versiones.Add(new SqlConsultaVersion
        {
            IdConsulta = entidad.IdConsulta,
            Numero = entidad.Version,
            SqlTexto = entidad.SqlTexto,
            RollbackSql = entidad.RollbackSql,
            SinRollbackMotivo = entidad.SinRollbackMotivo,
            Mensaje = mensaje,
            FechaCreacion = ahora,
            IdUsuario = idUsuario
        });
    }

    private async Task GuardarConCodigoDelDiaAsync(SqlConsulta entidad, CancellationToken ct)
    {
        for (var intento = 1; ; intento++)
        {
            entidad.Codigo = await SiguienteCodigoDelDiaAsync(entidad.FechaCreacion, ct);
            try
            {
                await _context.SaveChangesAsync(ct);
                return;
            }
            catch (DbUpdateException ex) when (
                intento < MaximoIntentosCodigo && ex.InnerException is SqlException { Number: 2601 or 2627 })
            {
            }
        }
    }

    private async Task<string> SiguienteCodigoDelDiaAsync(DateTime fechaUtc, CancellationToken ct)
    {
        var prefijo = $"{fechaUtc.ToLocalTime():ddMMyyyy}-";
        var codigos = await _context.SqlConsultas
            .AsNoTracking()
            .Where(s => s.Codigo.StartsWith(prefijo))
            .Select(s => s.Codigo)
            .ToListAsync(ct);
        var ultimo = codigos
            .Select(c => int.TryParse(c.AsSpan(prefijo.Length), out var numero) ? numero : 0)
            .DefaultIfEmpty(0)
            .Max();

        return $"{prefijo}{ultimo + 1:D3}";
    }

    private async Task<SqlConsultaDetalleResponse?> RecargarDetalleAsync(long id, CancellationToken ct)
    {
        var consulta = await _context.SqlConsultas
            .AsNoTracking()
            .Include(s => s.Versiones)
            .Include(s => s.Mensajes)
            .FirstOrDefaultAsync(s => s.IdConsulta == id, ct);

        return consulta is null ? null : MapearDetalle(consulta);
    }

    private static Error? NormalizarRollback(
        string? rollbackCrudo,
        string? sinMotivoCrudo,
        out string? rollback,
        out string? sinMotivo)
    {
        rollback = string.IsNullOrWhiteSpace(rollbackCrudo) ? null : rollbackCrudo.Trim();
        sinMotivo = string.IsNullOrWhiteSpace(sinMotivoCrudo) ? null : sinMotivoCrudo.Trim();

        if (rollback is not null && sinMotivo is not null)
        {
            sinMotivo = null;
        }

        if (rollback is null && sinMotivo is null)
        {
            return CommonErrors.Validation(
                "rollbackSql",
                "Debe registrar el SQL de rollback o explicar por qué no hay rollback (sinRollbackMotivo).");
        }

        if (rollback is { Length: > 500000 })
        {
            return CommonErrors.Validation("rollbackSql", "El rollback no puede exceder 500000 caracteres.");
        }

        if (sinMotivo is { Length: > 1000 })
        {
            return CommonErrors.Validation("sinRollbackMotivo", "El motivo sin rollback no puede exceder 1000 caracteres.");
        }

        return null;
    }

    private static SqlConsultaResumenResponse MapearResumen(SqlConsulta s)
        => new()
        {
            IdConsulta = s.IdConsulta,
            Codigo = s.Codigo,
            Nombre = s.Nombre,
            Resumen = s.Resumen,
            Estado = s.Estado,
            Riesgo = s.Riesgo,
            TipoCambio = s.TipoCambio,
            EsActualizacion = s.EsActualizacion,
            Proyecto = s.Proyecto,
            IdConexion = s.IdConexion,
            NombreConexion = s.NombreConexion,
            BaseDatos = s.BaseDatos,
            Ambiente = s.Ambiente,
            EsProductivo = s.EsProductivo,
            Solicitante = s.Solicitante,
            SesionId = s.SesionId,
            Version = s.Version,
            FechaCreacion = s.FechaCreacion,
            FechaModificacion = s.FechaModificacion,
            FechaEjecucion = s.FechaEjecucion,
            IdUsuarioCreacion = s.IdUsuarioCreacion
        };

    private static SqlConsultaDetalleResponse MapearDetalle(SqlConsulta s)
    {
        var resumen = MapearResumen(s);
        var resultado = LeerResultado(s.Resultado);

        return new SqlConsultaDetalleResponse
        {
            IdConsulta = resumen.IdConsulta,
            Codigo = resumen.Codigo,
            Nombre = resumen.Nombre,
            Resumen = resumen.Resumen,
            Estado = resumen.Estado,
            Riesgo = resumen.Riesgo,
            TipoCambio = resumen.TipoCambio,
            EsActualizacion = resumen.EsActualizacion,
            Proyecto = resumen.Proyecto,
            IdConexion = resumen.IdConexion,
            NombreConexion = resumen.NombreConexion,
            BaseDatos = resumen.BaseDatos,
            Ambiente = resumen.Ambiente,
            EsProductivo = resumen.EsProductivo,
            Solicitante = resumen.Solicitante,
            SesionId = resumen.SesionId,
            Version = resumen.Version,
            FechaCreacion = resumen.FechaCreacion,
            FechaModificacion = resumen.FechaModificacion,
            FechaEjecucion = resumen.FechaEjecucion,
            IdUsuarioCreacion = resumen.IdUsuarioCreacion,
            Sql = s.SqlTexto,
            RollbackSql = s.RollbackSql,
            SinRollbackMotivo = s.SinRollbackMotivo,
            Servidor = s.Servidor,
            Puerto = s.Puerto,
            NotasEjecucion = s.NotasEjecucion,
            ParametrosJson = s.ParametrosJson,
            Resultado = string.IsNullOrEmpty(resultado.Mensaje) ? null : resultado.Mensaje,
            Resultados = resultado.Resultados,
            MensajesEjecucion = resultado.Mensajes,
            FilasAfectadas = s.FilasAfectadas,
            IdUsuarioEjecucion = s.IdUsuarioEjecucion,
            MotivoCancelacion = s.MotivoCancelacion,
            NotaArchivo = s.NotaArchivo,
            Versiones = s.Versiones
                .OrderBy(v => v.Numero)
                .Select(v => new SqlConsultaVersionResponse
                {
                    Numero = v.Numero,
                    Sql = v.SqlTexto,
                    RollbackSql = v.RollbackSql,
                    SinRollbackMotivo = v.SinRollbackMotivo,
                    Mensaje = v.Mensaje,
                    FechaCreacion = v.FechaCreacion
                })
                .ToList(),
            Mensajes = s.Mensajes
                .OrderBy(m => m.FechaCreacion)
                .Select(m => new SqlConsultaMensajeResponse
                {
                    IdMensaje = m.IdMensaje,
                    Texto = m.Texto,
                    Autor = m.Autor,
                    EsAgente = m.EsAgente,
                    FechaCreacion = m.FechaCreacion
                })
                .ToList()
        };
    }

    private static readonly JsonSerializerOptions OpcionesResultado = new(JsonSerializerDefaults.Web);

    private static string SerializarResultado(ResultadoLoteSql resultado)
        => SerializarAlmacenado(new SqlResultadoEjecucionAlmacenado
        {
            Mensaje = resultado.Mensaje,
            Resultados = resultado.Resultados ?? new(),
            Mensajes = resultado.Mensajes ?? new()
        });

    private static string SerializarAlmacenado(SqlResultadoEjecucionAlmacenado resultado)
        => JsonSerializer.Serialize(resultado, OpcionesResultado);

    private static SqlResultadoEjecucionAlmacenado LeerResultado(string? crudo)
    {
        if (string.IsNullOrWhiteSpace(crudo))
        {
            return new SqlResultadoEjecucionAlmacenado();
        }

        if (crudo.TrimStart().StartsWith('{'))
        {
            try
            {
                return JsonSerializer.Deserialize<SqlResultadoEjecucionAlmacenado>(crudo, OpcionesResultado)
                    ?? new SqlResultadoEjecucionAlmacenado { Mensaje = crudo };
            }
            catch (JsonException)
            {
            }
        }

        return new SqlResultadoEjecucionAlmacenado { Mensaje = crudo };
    }

    private static string? RecortarONulo(string? texto, int maximo)
    {
        if (string.IsNullOrWhiteSpace(texto))
        {
            return null;
        }

        return Recortar(texto.Trim(), maximo);
    }

    private static string Recortar(string texto, int maximo)
        => texto.Length <= maximo ? texto : texto[..maximo];
}
