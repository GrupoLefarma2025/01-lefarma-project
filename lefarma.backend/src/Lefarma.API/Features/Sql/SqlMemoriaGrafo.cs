using System.Linq.Expressions;
using ErrorOr;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Shared.Errors;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Lefarma.API.Features.Sql;

public sealed partial class SqlMemoriaService
{
    private const string ClaveGrafo = "sql:conocimiento:grafo";
    private const string TipoMenciona = "menciona";
    private const int MaximoMencionesPorFicha = 40;
    private const int LargoMinimoNombreSolo = 6;

    private static readonly string[] TiposMencionables = ["tabla", "vista", "procedimiento", "funcion"];

    private sealed record FichaGrafo(long Id, string Tipo, string BaseDatos, string Esquema, string Objeto, string Titulo, string Contenido);

    private sealed record GrafoEnCache(string Firma, SqlConocimientoGrafoResponse Grafo);

    public async Task<SqlConocimientoGrafoResponse> ObtenerGrafoAsync(CancellationToken ct = default)
    {
        var firma = await FirmaGrafoAsync(ct);
        if (_cache.TryGetValue(ClaveGrafo, out GrafoEnCache? guardado) && guardado is not null && guardado.Firma == firma)
        {
            return guardado.Grafo;
        }

        var fichas = await _context.SqlConocimiento
            .AsNoTracking()
            .Where(c => c.Activo)
            .Select(c => new FichaGrafo(c.IdConocimiento, c.Tipo, c.BaseDatos, c.Esquema, c.Objeto, c.Titulo, c.Contenido))
            .ToListAsync(ct);
        var manuales = await RelacionesManualesAsync(ct);

        var grafo = ConstruirGrafo(fichas, manuales);
        _cache.Set(ClaveGrafo, new GrafoEnCache(firma, grafo), TimeSpan.FromHours(1));
        return grafo;
    }

    public async Task<ErrorOr<SqlConocimientoRelacionResponse>> CrearRelacionAsync(
        CrearRelacionConocimientoRequest request,
        int idUsuario,
        CancellationToken ct = default)
    {
        var tipo = string.IsNullOrWhiteSpace(request.Tipo)
            ? SqlConocimientoRelacion.TipoRelacionada
            : request.Tipo.Trim().ToLowerInvariant();
        if (!SqlConocimientoRelacion.Tipos.Contains(tipo))
        {
            return CommonErrors.Validation("tipo", $"El tipo debe ser uno de: {string.Join(", ", SqlConocimientoRelacion.Tipos)}.");
        }

        if (request.IdOrigen == request.IdDestino)
        {
            return CommonErrors.Validation("idDestino", "Una ficha no se conecta consigo misma.");
        }

        var fichas = await NodosAsync([request.IdOrigen, request.IdDestino], ct);
        if (!fichas.ContainsKey(request.IdOrigen))
        {
            return CommonErrors.NotFound("Conocimiento", request.IdOrigen.ToString());
        }

        if (!fichas.TryGetValue(request.IdDestino, out var destino))
        {
            return CommonErrors.NotFound("Conocimiento", request.IdDestino.ToString());
        }

        var relacion = await _context.SqlConocimientoRelaciones.FirstOrDefaultAsync(
            r => r.IdOrigen == request.IdOrigen && r.IdDestino == request.IdDestino && r.Tipo == tipo, ct);
        if (relacion is null)
        {
            relacion = new SqlConocimientoRelacion
            {
                IdOrigen = request.IdOrigen,
                IdDestino = request.IdDestino,
                Tipo = tipo,
                Motivo = RecortarONulo(request.Motivo, 1000),
                FechaCreacion = DateTime.UtcNow,
                IdUsuarioCreacion = idUsuario
            };
            _context.SqlConocimientoRelaciones.Add(relacion);
            await _context.SaveChangesAsync(ct);
        }

        return RelacionManual(relacion, "sale", destino);
    }

    public async Task<ErrorOr<SqlConocimientoRelacionResponse>> QuitarRelacionAsync(
        long idRelacion,
        string? motivo,
        int idUsuario,
        CancellationToken ct = default)
    {
        var motivoQuitar = RecortarONulo(motivo, 1000);
        if (motivoQuitar is null)
        {
            return CommonErrors.Validation("motivo", "Indica por qué se quita la conexión.");
        }

        var relacion = await _context.SqlConocimientoRelaciones.FirstOrDefaultAsync(r => r.IdRelacion == idRelacion, ct);
        if (relacion is null)
        {
            return CommonErrors.NotFound("Conexión de conocimiento", idRelacion.ToString());
        }

        var fichas = await NodosAsync([relacion.IdOrigen, relacion.IdDestino], ct);
        var nombreOrigen = fichas.TryGetValue(relacion.IdOrigen, out var o) ? NombreNodo(o) : relacion.IdOrigen.ToString();
        var destino = fichas.TryGetValue(relacion.IdDestino, out var d) ? d : new SqlConocimientoNodoResponse { IdConocimiento = relacion.IdDestino };
        var respuesta = RelacionManual(relacion, "sale", destino);
        var ahora = DateTime.UtcNow;
        var contenido =
            $"Conexión {relacion.Tipo}: {nombreOrigen} → {NombreNodo(destino)}\n" +
            $"Motivo de la conexión: {relacion.Motivo ?? "—"}\n" +
            $"Motivo para quitarla: {motivoQuitar}";

        _context.SqlConocimientoRelaciones.Remove(relacion);
        _context.SqlBitacora.Add(new SqlBitacora
        {
            IdUsuario = idUsuario,
            Tipo = "evento",
            Objeto = Recortar($"{nombreOrigen} → {NombreNodo(destino)}", 256),
            Titulo = "Conexión de conocimiento quitada",
            Contenido = contenido,
            Hash = Hash($"evento|relacion|{idRelacion}|{ahora.Ticks}"),
            FechaEvento = ahora,
            FechaCreacion = ahora
        });
        await _context.SaveChangesAsync(ct);

        return respuesta;
    }

    public async Task<List<SqlConsultaParecidaResponse>> BuscarConsultasParecidasAsync(
        int idUsuario,
        ConsultasParecidasRequest request,
        CancellationToken ct = default)
    {
        var limite = Math.Clamp(request.Maximo, 1, 50);
        var sql = request.Sql ?? string.Empty;
        var tablas = ExtraerTablas(sql).Select(SqlBusqueda.TablaCorta).Where(t => t.Length > 0).ToHashSet(StringComparer.Ordinal);
        var identificadores = SqlBusqueda.Identificadores(NormalizarSql(sql));
        if (tablas.Count == 0 && identificadores.Count == 0)
        {
            return [];
        }

        var propias = _context.SqlConsultasAprendidas.AsNoTracking().Where(c => c.IdUsuario == idUsuario);
        List<SqlConsultaAprendida> candidatas;
        if (tablas.Count > 0)
        {
            var ids = new HashSet<long>();
            foreach (var tabla in tablas.Take(10))
            {
                var nombre = tabla.Split('.')[^1];
                ids.UnionWith(await propias
                    .Where(SqlBusqueda.ParaProveedor<SqlConsultaAprendida>(
                        c => c.Tablas != null && EF.Functions.Collate(c.Tablas, SqlBusqueda.SinAcentos).Contains(nombre),
                        _context.Database.IsRelational()))
                    .OrderByDescending(c => c.FechaUltimoUso)
                    .Select(c => c.IdConsultaAprendida)
                    .Take(300)
                    .ToListAsync(ct));
            }

            candidatas = await _context.SqlConsultasAprendidas.AsNoTracking()
                .Where(c => ids.Contains(c.IdConsultaAprendida))
                .ToListAsync(ct);
        }
        else
        {
            candidatas = await propias.OrderByDescending(c => c.FechaUltimoUso).Take(500).ToListAsync(ct);
        }

        var baseDatos = request.BaseDatos?.Trim();
        return candidatas
            .Select(c => (Consulta: c, Parecido: Parecido(tablas, identificadores, baseDatos, c)))
            .Where(x => x.Parecido >= 0.2)
            .OrderByDescending(x => x.Parecido)
            .ThenByDescending(x => x.Consulta.Usos)
            .Take(limite)
            .Select(x => new SqlConsultaParecidaResponse { Parecido = Math.Round(x.Parecido, 2), Consulta = Mapear(x.Consulta) })
            .ToList();
    }

    public async Task<ErrorOr<SqlConsultaAprendidaResponse>> ActualizarConsultaAprendidaAsync(
        long idConsultaAprendida,
        ActualizarConsultaAprendidaRequest request,
        int idUsuario,
        CancellationToken ct = default)
    {
        var entidad = await _context.SqlConsultasAprendidas
            .FirstOrDefaultAsync(c => c.IdConsultaAprendida == idConsultaAprendida && c.IdUsuario == idUsuario, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("Consulta aprendida", idConsultaAprendida.ToString());
        }

        if (request.Titulo is not null)
        {
            if (string.IsNullOrWhiteSpace(request.Titulo))
            {
                return CommonErrors.Validation("titulo", "El título no puede quedar vacío.");
            }

            entidad.Titulo = Recortar(request.Titulo.Trim(), 300);
        }

        if (request.Proposito is not null)
        {
            entidad.Proposito = RecortarONulo(request.Proposito, 1000);
        }

        if (request.Etiquetas is not null)
        {
            entidad.Etiquetas = RecortarONulo(request.Etiquetas, 500);
        }

        await _context.SaveChangesAsync(ct);
        return Mapear(entidad);
    }

    private async Task<List<SqlConocimientoRelacionResponse>> RelacionesDeAsync(long idConocimiento, CancellationToken ct)
    {
        var grafo = await ObtenerGrafoAsync(ct);
        var nodos = grafo.Nodos.ToDictionary(n => n.IdConocimiento);
        return grafo.Enlaces
            .Where(e => e.Origen == idConocimiento || e.Destino == idConocimiento)
            .Select(e =>
            {
                var sale = e.Origen == idConocimiento;
                var otra = nodos.TryGetValue(sale ? e.Destino : e.Origen, out var n) ? n : new SqlConocimientoNodoResponse();
                return new SqlConocimientoRelacionResponse
                {
                    IdRelacion = e.IdRelacion,
                    Tipo = e.Tipo,
                    Automatica = e.Automatica,
                    Direccion = sale ? "sale" : "entra",
                    Ficha = otra,
                    Motivo = e.Motivo,
                    IdUsuario = e.IdUsuario,
                    Fecha = e.Fecha
                };
            })
            .OrderBy(r => r.Automatica)
            .ThenBy(r => r.Ficha.Objeto, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private async Task<string> FirmaGrafoAsync(CancellationToken ct)
    {
        var conocimiento = await _context.SqlConocimiento
            .Where(c => c.Activo)
            .GroupBy(_ => 1)
            .Select(g => new { Total = g.Count(), Ultima = g.Max(c => c.FechaModificacion) })
            .FirstOrDefaultAsync(ct);

        var relaciones = "sin-tabla";
        try
        {
            var r = await _context.SqlConocimientoRelaciones
                .GroupBy(_ => 1)
                .Select(g => new { Total = g.Count(), Ultima = g.Max(x => x.IdRelacion) })
                .FirstOrDefaultAsync(ct);
            relaciones = $"{r?.Total ?? 0}|{r?.Ultima ?? 0}";
        }
        catch (SqlException ex) when (ex.Number == 208)
        {
            _logger.LogWarning("Falta sql.conocimiento_relaciones: aplique el script sql/0006.");
        }

        return $"{conocimiento?.Total ?? 0}|{conocimiento?.Ultima.Ticks ?? 0}|{relaciones}";
    }

    private async Task<List<SqlConocimientoRelacion>> RelacionesManualesAsync(CancellationToken ct)
    {
        try
        {
            return await _context.SqlConocimientoRelaciones.AsNoTracking().ToListAsync(ct);
        }
        catch (SqlException ex) when (ex.Number == 208)
        {
            return [];
        }
    }

    private async Task<Dictionary<long, SqlConocimientoNodoResponse>> NodosAsync(long[] ids, CancellationToken ct)
        => await _context.SqlConocimiento
            .AsNoTracking()
            .Where(c => c.Activo && ids.Contains(c.IdConocimiento))
            .Select(c => new SqlConocimientoNodoResponse
            {
                IdConocimiento = c.IdConocimiento,
                Tipo = c.Tipo,
                BaseDatos = c.BaseDatos,
                Esquema = c.Esquema,
                Objeto = c.Objeto,
                Titulo = c.Titulo
            })
            .ToDictionaryAsync(n => n.IdConocimiento, ct);

    private static SqlConocimientoGrafoResponse ConstruirGrafo(List<FichaGrafo> fichas, List<SqlConocimientoRelacion> manuales)
    {
        var activas = fichas.Select(f => f.Id).ToHashSet();
        var enlaces = manuales
            .Where(r => activas.Contains(r.IdOrigen) && activas.Contains(r.IdDestino))
            .Select(r => new SqlConocimientoEnlaceResponse
            {
                Origen = r.IdOrigen,
                Destino = r.IdDestino,
                Tipo = r.Tipo,
                Automatica = false,
                IdRelacion = r.IdRelacion,
                Motivo = r.Motivo,
                IdUsuario = r.IdUsuarioCreacion,
                Fecha = r.FechaCreacion
            })
            .ToList();

        var pares = enlaces
            .SelectMany(e => new[] { (e.Origen, e.Destino), (e.Destino, e.Origen) })
            .ToHashSet();

        var porNombre = new Dictionary<string, List<(long Id, string Base)>>(StringComparer.Ordinal);
        void Agregar(string nombre, FichaGrafo ficha)
        {
            if (!porNombre.TryGetValue(nombre, out var lista))
            {
                porNombre[nombre] = lista = [];
            }

            lista.Add((ficha.Id, SqlBusqueda.Normalizar(ficha.BaseDatos)));
        }

        foreach (var ficha in fichas.Where(f => TiposMencionables.Contains(f.Tipo)))
        {
            var objeto = SqlBusqueda.Normalizar(ficha.Objeto);
            var esquema = SqlBusqueda.Normalizar(ficha.Esquema);
            if (esquema.Length > 0)
            {
                Agregar($"{esquema}.{objeto}", ficha);
            }

            if (objeto.Length >= LargoMinimoNombreSolo)
            {
                Agregar(objeto, ficha);
            }
        }

        foreach (var ficha in fichas)
        {
            var baseFicha = SqlBusqueda.Normalizar(ficha.BaseDatos);
            var destinos = new HashSet<long>();
            foreach (var nombre in SqlBusqueda.Nombres($"{ficha.Titulo}\n{ficha.Contenido}"))
            {
                var partes = nombre.Split('.');
                var opciones = partes.Length >= 2
                    ? new[] { $"{partes[^2]}.{partes[^1]}", partes[^1] }
                    : new[] { partes[0] };
                foreach (var opcion in opciones)
                {
                    var id = Resolver(porNombre, opcion, baseFicha);
                    if (id is not null && id != ficha.Id)
                    {
                        destinos.Add(id.Value);
                        break;
                    }
                }

                if (destinos.Count >= MaximoMencionesPorFicha)
                {
                    break;
                }
            }

            foreach (var destino in destinos.Where(d => pares.Add((ficha.Id, d))))
            {
                pares.Add((destino, ficha.Id));
                enlaces.Add(new SqlConocimientoEnlaceResponse
                {
                    Origen = ficha.Id,
                    Destino = destino,
                    Tipo = TipoMenciona,
                    Automatica = true
                });
            }
        }

        var grados = enlaces
            .SelectMany(e => new[] { e.Origen, e.Destino })
            .GroupBy(id => id)
            .ToDictionary(g => g.Key, g => g.Count());

        return new SqlConocimientoGrafoResponse
        {
            Nodos = fichas
                .Select(f => new SqlConocimientoNodoResponse
                {
                    IdConocimiento = f.Id,
                    Tipo = f.Tipo,
                    BaseDatos = f.BaseDatos,
                    Esquema = f.Esquema,
                    Objeto = f.Objeto,
                    Titulo = f.Titulo,
                    Grado = grados.GetValueOrDefault(f.Id)
                })
                .ToList(),
            Enlaces = enlaces
        };
    }

    private static long? Resolver(Dictionary<string, List<(long Id, string Base)>> porNombre, string nombre, string baseFicha)
    {
        if (!porNombre.TryGetValue(nombre, out var candidatos))
        {
            return null;
        }

        var mismaBase = candidatos.Where(c => c.Base == baseFicha).ToList();
        if (mismaBase.Count == 1)
        {
            return mismaBase[0].Id;
        }

        return mismaBase.Count == 0 && candidatos.Count == 1 ? candidatos[0].Id : null;
    }

    private static double Parecido(
        HashSet<string> tablas,
        HashSet<string> identificadores,
        string? baseDatos,
        SqlConsultaAprendida consulta)
    {
        var tablasConsulta = ExtraerTablas(consulta.SqlTexto).Select(SqlBusqueda.TablaCorta).ToHashSet(StringComparer.Ordinal);
        var identificadoresConsulta = SqlBusqueda.Identificadores(NormalizarSql(consulta.SqlTexto));
        var parecido = 0.6 * SqlBusqueda.Jaccard(tablas, tablasConsulta) + 0.4 * SqlBusqueda.Jaccard(identificadores, identificadoresConsulta);
        if (!string.IsNullOrEmpty(baseDatos) && string.Equals(consulta.BaseDatos, baseDatos, StringComparison.OrdinalIgnoreCase))
        {
            parecido += 0.05;
        }

        return Math.Min(1, parecido);
    }

    private static SqlConocimientoRelacionResponse RelacionManual(
        SqlConocimientoRelacion relacion,
        string direccion,
        SqlConocimientoNodoResponse otra)
        => new()
        {
            IdRelacion = relacion.IdRelacion,
            Tipo = relacion.Tipo,
            Automatica = false,
            Direccion = direccion,
            Ficha = otra,
            Motivo = relacion.Motivo,
            IdUsuario = relacion.IdUsuarioCreacion,
            Fecha = relacion.FechaCreacion
        };

    private static string NombreNodo(SqlConocimientoNodoResponse nodo)
        => string.Join('.', new[] { nodo.BaseDatos, nodo.Esquema, nodo.Objeto }.Where(p => !string.IsNullOrEmpty(p)));

    private async Task<List<long>> IdsCandidatosAsync<T>(
        IQueryable<T> consulta,
        IReadOnlyList<string> terminos,
        Func<string, Expression<Func<T, bool>>> contiene,
        Expression<Func<T, DateTime>> fecha,
        Expression<Func<T, long>> id,
        int conTodos,
        int conAlguno,
        CancellationToken ct)
    {
        var relacional = _context.Database.IsRelational();
        var todos = consulta;
        foreach (var termino in terminos)
        {
            todos = todos.Where(SqlBusqueda.ParaProveedor(contiene(termino), relacional));
        }

        var ids = await todos.OrderByDescending(fecha).Select(id).Take(conTodos).ToListAsync(ct);
        if (ids.Count < conTodos && terminos.Count > 1)
        {
            foreach (var termino in terminos)
            {
                ids.AddRange(await consulta.Where(SqlBusqueda.ParaProveedor(contiene(termino), relacional)).OrderByDescending(fecha).Select(id).Take(conAlguno).ToListAsync(ct));
            }
        }

        return ids.Distinct().ToList();
    }
}
