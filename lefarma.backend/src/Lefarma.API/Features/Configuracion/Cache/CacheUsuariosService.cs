using System.Reflection;
using ErrorOr;
using Lefarma.API.Domain.Entities.Configuracion;
using Lefarma.API.Features.Auth;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Errors;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Lefarma.API.Features.Configuracion.Cache;

public interface ICacheUsuariosService
{
    /// <summary>Época global vigente (0 si nunca se ha limpiado o la tabla aún no existe).</summary>
    Task<long> ObtenerEpocaGlobalAsync(CancellationToken ct = default);

    Task<ErrorOr<SincronizarCacheResponse>> SincronizarAsync(int idUsuario, long? epocaLocal, CancellationToken ct = default);

    Task<ErrorOr<LimpiezaCacheResponse>> LimpiarAsync(LimpiarCacheRequest request, int idUsuarioCreacion, CancellationToken ct = default);

    Task<ErrorOr<LimpiezaProgramadaResponse>> ProgramarAsync(ProgramarLimpiezaRequest request, int idUsuarioCreacion, CancellationToken ct = default);

    Task<ErrorOr<List<LimpiezaProgramadaResponse>>> ObtenerProgramadasAsync(CancellationToken ct = default);

    Task<ErrorOr<Success>> CancelarProgramadaAsync(long idProgramada, int idUsuario, CancellationToken ct = default);

    Task<long> EjecutarProgramadasAsync(long? ultimaAvisada, CancellationToken ct = default);

    Task<ErrorOr<EstadoCacheResponse>> ObtenerEstadoAsync(CancellationToken ct = default);

    Task<IReadOnlyDictionary<int, LimpiezaCacheResponse>> ObtenerUltimasPersonalesAsync(IReadOnlyCollection<int> idsUsuario, CancellationToken ct = default);

    Task<ErrorOr<List<LimpiezaCacheResponse>>> ObtenerHistorialAsync(int maximo, CancellationToken ct = default);
}

public sealed class CacheUsuariosService : ICacheUsuariosService
{
    public const string EventoSse = "cache.limpiar";
    public const string EventoProgramadaSse = "cache.programada";
    public const string ModoAviso = "aviso";
    public const string ModoInmediata = "inmediata";

    private const string ClaveEpocaGlobal = "cache-usuarios:epoca-global";
    private static readonly TimeSpan DuracionEpocaGlobal = TimeSpan.FromSeconds(30);
    private const int LargoMaximoMotivo = 300;

    private static readonly string VersionApp = Assembly.GetExecutingAssembly()
        .GetCustomAttributes<AssemblyMetadataAttribute>()
        .FirstOrDefault(a => a.Key == "AppVersion")?.Value ?? "dev";

    private readonly ApplicationDbContext _context;
    private readonly AsokamDbContext _asokam;
    private readonly ISseService _sse;
    private readonly IMemoryCache _memoria;
    private readonly ILogger<CacheUsuariosService> _logger;

    public CacheUsuariosService(
        ApplicationDbContext context,
        AsokamDbContext asokam,
        ISseService sse,
        IMemoryCache memoria,
        ILogger<CacheUsuariosService> logger)
    {
        _context = context;
        _asokam = asokam;
        _sse = sse;
        _memoria = memoria;
        _logger = logger;
    }

    public async Task<long> ObtenerEpocaGlobalAsync(CancellationToken ct = default)
    {
        if (_memoria.TryGetValue(ClaveEpocaGlobal, out long enMemoria))
        {
            return enMemoria;
        }

        long epoca;
        try
        {
            epoca = await _context.CacheLimpiezas
                .AsNoTracking()
                .Where(c => c.Alcance == CacheLimpieza.AlcanceGlobal)
                .MaxAsync(c => (long?)c.IdCacheLimpieza, ct) ?? 0;
        }
        catch (SqlException ex) when (!ct.IsCancellationRequested)
        {
            // /api/version es anónimo y lo consulta cada navegador: si la tabla aún no
            // existe (script sin aplicar) no debe tumbarse, solo responder época 0.
            _logger.LogWarning(ex, "No se pudo leer config.cache_limpiezas; se responde época global 0.");
            epoca = 0;
        }

        _memoria.Set(ClaveEpocaGlobal, epoca, DuracionEpocaGlobal);
        return epoca;
    }

    public async Task<ErrorOr<SincronizarCacheResponse>> SincronizarAsync(
        int idUsuario,
        long? epocaLocal,
        CancellationToken ct = default)
    {
        if (idUsuario <= 0)
        {
            return CommonErrors.Validation("idUsuario", "No se pudo identificar al usuario autenticado.");
        }

        var global = await ObtenerEpocaGlobalAsync(ct);
        var programada = await ObtenerProximaProgramadaAsync(idUsuario, ct);

        try
        {
            var personal = await _context.CacheLimpiezas
                .AsNoTracking()
                .Where(c => c.Alcance == CacheLimpieza.AlcanceUsuario && c.IdUsuarioObjetivo == idUsuario)
                .MaxAsync(c => (long?)c.IdCacheLimpieza, ct) ?? 0;

            // Una época local mayor que cualquier limpieza registrada no salió de esta
            // tabla (se recreó o se restauró la base): no confirma nada y el navegador
            // vuelve a empezar desde la época vigente.
            var ultima = await _context.CacheLimpiezas
                .AsNoTracking()
                .MaxAsync(c => (long?)c.IdCacheLimpieza, ct) ?? 0;
            if (epocaLocal > ultima)
            {
                return new SincronizarCacheResponse { Epoca = Math.Max(global, personal), Reiniciar = true, Programada = programada };
            }

            // El navegador ya aplicó todo hasta su época local: sus limpiezas personales
            // hasta ahí quedan confirmadas (acuse).
            if (epocaLocal is > 0)
            {
                var ahora = DateTime.UtcNow;
                await _context.CacheLimpiezas
                    .Where(c => c.Alcance == CacheLimpieza.AlcanceUsuario
                        && c.IdUsuarioObjetivo == idUsuario
                        && c.FechaAplicacion == null
                        && c.IdCacheLimpieza <= epocaLocal.Value)
                    .ExecuteUpdateAsync(s => s.SetProperty(c => c.FechaAplicacion, ahora), ct);
            }

            return new SincronizarCacheResponse { Epoca = Math.Max(global, personal), Programada = programada };
        }
        catch (SqlException ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "No se pudo sincronizar la época de caché del usuario {IdUsuario}.", idUsuario);
            return new SincronizarCacheResponse { Epoca = global, Programada = programada };
        }
    }

    public async Task<ErrorOr<LimpiezaCacheResponse>> LimpiarAsync(
        LimpiarCacheRequest request,
        int idUsuarioCreacion,
        CancellationToken ct = default)
    {
        var modo = string.IsNullOrWhiteSpace(request.Modo) ? ModoAviso : request.Modo.Trim().ToLowerInvariant();
        if (modo != ModoAviso && modo != ModoInmediata)
        {
            return CommonErrors.Validation("modo", "El modo debe ser 'aviso' o 'inmediata'.");
        }

        var destino = await ResolverDestinoAsync(request.Alcance, request.IdUsuario, request.Motivo, idUsuarioCreacion, ct);
        if (destino.IsError)
        {
            return destino.Errors;
        }

        var (alcance, idObjetivo, nombreObjetivo, motivo) = destino.Value;
        var limpieza = new CacheLimpieza
        {
            Alcance = alcance,
            IdUsuarioObjetivo = idObjetivo,
            Motivo = motivo,
            FechaCreacion = DateTime.UtcNow,
            IdUsuarioCreacion = idUsuarioCreacion
        };

        _context.CacheLimpiezas.Add(limpieza);
        await _context.SaveChangesAsync(ct);

        var respuesta = Mapear(limpieza, nombreObjetivo, null);
        if (idObjetivo is int objetivo)
        {
            respuesta.Conectado = _sse.IsUserConnected(objetivo);
        }
        else
        {
            respuesta.ConexionesAvisadas = _sse.GetActiveConnectionsCount();
        }

        await AvisarLimpiezaAsync(limpieza, modo, null, ct);

        return respuesta;
    }

    public async Task<ErrorOr<LimpiezaProgramadaResponse>> ProgramarAsync(
        ProgramarLimpiezaRequest request,
        int idUsuarioCreacion,
        CancellationToken ct = default)
    {
        var ahora = DateTime.UtcNow;
        if (request.FechaProgramada is not DateTimeOffset fecha || fecha.UtcDateTime <= ahora)
        {
            return CommonErrors.Validation("fechaProgramada", "Elige una fecha y hora posteriores a este momento.");
        }

        var destino = await ResolverDestinoAsync(request.Alcance, request.IdUsuario, request.Motivo, idUsuarioCreacion, ct);
        if (destino.IsError)
        {
            return destino.Errors;
        }

        var programada = new CacheLimpiezaProgramada
        {
            Alcance = destino.Value.Alcance,
            IdUsuarioObjetivo = destino.Value.IdObjetivo,
            Motivo = destino.Value.Motivo,
            FechaProgramada = fecha.UtcDateTime,
            FechaCreacion = ahora,
            IdUsuarioCreacion = idUsuarioCreacion
        };

        _context.CacheLimpiezasProgramadas.Add(programada);
        await _context.SaveChangesAsync(ct);
        await AvisarCambioProgramadaAsync(programada.IdUsuarioObjetivo, ct);

        _logger.LogInformation(
            "Limpieza de caché programada {IdCacheLimpiezaProgramada} ({Alcance}) para {FechaProgramada} por {IdUsuarioCreacion}; destino {IdUsuarioObjetivo}.",
            programada.IdCacheLimpiezaProgramada, programada.Alcance, programada.FechaProgramada, idUsuarioCreacion, programada.IdUsuarioObjetivo);

        return MapearProgramada(programada, destino.Value.NombreObjetivo, null);
    }

    public async Task<ErrorOr<List<LimpiezaProgramadaResponse>>> ObtenerProgramadasAsync(CancellationToken ct = default)
    {
        var filas = await ProgramadasVigentes()
            .OrderBy(p => p.FechaProgramada)
            .ToListAsync(ct);

        var nombres = await ObtenerNombresAsync(
            filas.SelectMany(p => new[] { p.IdUsuarioCreacion, p.IdUsuarioObjetivo ?? 0 }), ct);

        return filas
            .Select(p => MapearProgramada(
                p,
                p.IdUsuarioObjetivo is int objetivo ? nombres.GetValueOrDefault(objetivo) : null,
                nombres.GetValueOrDefault(p.IdUsuarioCreacion)))
            .ToList();
    }

    public async Task<ErrorOr<Success>> CancelarProgramadaAsync(
        long idProgramada,
        int idUsuario,
        CancellationToken ct = default)
    {
        if (idUsuario <= 0)
        {
            return CommonErrors.Validation("idUsuario", "No se pudo identificar al usuario autenticado.");
        }

        var programada = await _context.CacheLimpiezasProgramadas
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.IdCacheLimpiezaProgramada == idProgramada, ct);
        if (programada is null)
        {
            return CommonErrors.NotFound("Limpieza programada", idProgramada.ToString());
        }

        var ahora = DateTime.UtcNow;
        var canceladas = await ProgramadasVigentes()
            .Where(p => p.IdCacheLimpiezaProgramada == idProgramada)
            .ExecuteUpdateAsync(s => s
                .SetProperty(p => p.FechaCancelacion, ahora)
                .SetProperty(p => p.IdUsuarioCancelacion, idUsuario), ct);
        if (canceladas == 0)
        {
            return CommonErrors.Conflict("Limpieza programada", "La limpieza ya se ejecutó o ya estaba cancelada.");
        }

        await AvisarCambioProgramadaAsync(programada.IdUsuarioObjetivo, ct);
        return Result.Success;
    }

    public async Task<long> EjecutarProgramadasAsync(long? ultimaAvisada, CancellationToken ct = default)
    {
        var ultima = ultimaAvisada
            ?? await _context.CacheLimpiezasProgramadas.MaxAsync(p => p.IdCacheLimpieza, ct)
            ?? 0;

        var ahora = DateTime.UtcNow;
        var vencidas = await ProgramadasVigentes()
            .Where(p => p.FechaProgramada <= ahora)
            .OrderBy(p => p.FechaProgramada)
            .ToListAsync(ct);

        foreach (var programada in vencidas)
        {
            await ConvertirEnLimpiezaAsync(programada, ct);
        }

        var porAvisar = await (
            from p in _context.CacheLimpiezasProgramadas.AsNoTracking()
            join c in _context.CacheLimpiezas.AsNoTracking() on p.IdCacheLimpieza equals c.IdCacheLimpieza
            where c.IdCacheLimpieza > ultima
            orderby c.IdCacheLimpieza
            select new { Limpieza = c, p.IdCacheLimpiezaProgramada }).ToListAsync(ct);
        foreach (var ejecutada in porAvisar)
        {
            await AvisarLimpiezaAsync(ejecutada.Limpieza, ModoInmediata, ejecutada.IdCacheLimpiezaProgramada, ct);
            ultima = ejecutada.Limpieza.IdCacheLimpieza;
        }

        return ultima;
    }

    private async Task ConvertirEnLimpiezaAsync(CacheLimpiezaProgramada programada, CancellationToken ct)
    {
        await using var transaccion = await _context.Database.BeginTransactionAsync(ct);

        var limpieza = new CacheLimpieza
        {
            Alcance = programada.Alcance,
            IdUsuarioObjetivo = programada.IdUsuarioObjetivo,
            Motivo = programada.Motivo,
            FechaCreacion = DateTime.UtcNow,
            IdUsuarioCreacion = programada.IdUsuarioCreacion
        };
        _context.CacheLimpiezas.Add(limpieza);
        await _context.SaveChangesAsync(ct);

        var tomadas = await ProgramadasVigentes()
            .Where(p => p.IdCacheLimpiezaProgramada == programada.IdCacheLimpiezaProgramada)
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.IdCacheLimpieza, limpieza.IdCacheLimpieza), ct);
        if (tomadas == 0)
        {
            await transaccion.RollbackAsync(ct);
            return;
        }

        await transaccion.CommitAsync(ct);
    }

    private IQueryable<CacheLimpiezaProgramada> ProgramadasVigentes()
        => _context.CacheLimpiezasProgramadas
            .AsNoTracking()
            .Where(p => p.IdCacheLimpieza == null && p.FechaCancelacion == null);

    private async Task<ProximaLimpiezaResponse?> ObtenerProximaProgramadaAsync(int idUsuario, CancellationToken ct)
    {
        try
        {
            var proxima = await ProgramadasVigentes()
                .Where(p => p.Alcance == CacheLimpieza.AlcanceGlobal || p.IdUsuarioObjetivo == idUsuario)
                .OrderBy(p => p.FechaProgramada)
                .Select(p => new { p.IdCacheLimpiezaProgramada, p.FechaProgramada })
                .FirstOrDefaultAsync(ct);

            return proxima is null
                ? null
                : new ProximaLimpiezaResponse(
                    proxima.IdCacheLimpiezaProgramada,
                    DateTime.SpecifyKind(proxima.FechaProgramada, DateTimeKind.Utc));
        }
        catch (SqlException ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "No se pudo leer config.cache_limpiezas_programadas; se responde sin limpieza programada.");
            return null;
        }
    }

    private async Task AvisarLimpiezaAsync(CacheLimpieza limpieza, string modo, long? idProgramada, CancellationToken ct)
    {
        var aviso = new { epoca = limpieza.IdCacheLimpieza, alcance = limpieza.Alcance, modo, idProgramada };

        if (limpieza.IdUsuarioObjetivo is int objetivo)
        {
            await _sse.NotifyAsync(objetivo, EventoSse, aviso, ct);
        }
        else
        {
            _memoria.Set(ClaveEpocaGlobal, limpieza.IdCacheLimpieza, DuracionEpocaGlobal);
            await _sse.BroadcastAsync(EventoSse, aviso, ct);
        }

        _logger.LogInformation(
            "Limpieza de caché {IdCacheLimpieza} ({Alcance}, {Modo}) avisada; creada por {IdUsuarioCreacion} para {IdUsuarioObjetivo}.",
            limpieza.IdCacheLimpieza, limpieza.Alcance, modo, limpieza.IdUsuarioCreacion, limpieza.IdUsuarioObjetivo);
    }

    private Task AvisarCambioProgramadaAsync(int? idObjetivo, CancellationToken ct)
    {
        var aviso = new { timestamp = DateTime.UtcNow };
        return idObjetivo is int objetivo
            ? _sse.NotifyAsync(objetivo, EventoProgramadaSse, aviso, ct)
            : _sse.BroadcastAsync(EventoProgramadaSse, aviso, ct);
    }

    private async Task<ErrorOr<(string Alcance, int? IdObjetivo, string? NombreObjetivo, string? Motivo)>> ResolverDestinoAsync(
        string? alcanceSolicitado,
        int? idUsuario,
        string? motivoSolicitado,
        int idUsuarioCreacion,
        CancellationToken ct)
    {
        if (idUsuarioCreacion <= 0)
        {
            return CommonErrors.Validation("idUsuario", "No se pudo identificar al usuario autenticado.");
        }

        var alcance = alcanceSolicitado?.Trim().ToLowerInvariant() ?? string.Empty;
        if (alcance != CacheLimpieza.AlcanceGlobal && alcance != CacheLimpieza.AlcanceUsuario)
        {
            return CommonErrors.Validation("alcance", "El alcance debe ser 'global' o 'usuario'.");
        }

        var motivo = string.IsNullOrWhiteSpace(motivoSolicitado) ? null : motivoSolicitado.Trim();
        if (motivo is { Length: > LargoMaximoMotivo })
        {
            return CommonErrors.Validation("motivo", $"El motivo no puede exceder {LargoMaximoMotivo} caracteres.");
        }

        if (alcance == CacheLimpieza.AlcanceGlobal)
        {
            return (alcance, null, null, motivo);
        }

        if (idUsuario is not > 0)
        {
            return CommonErrors.Validation("idUsuario", "Indica el usuario al que se le limpiará la caché.");
        }

        var usuario = await _asokam.Usuarios
            .AsNoTracking()
            .Where(u => u.IdUsuario == idUsuario.Value && u.EsActivo)
            .Select(u => new { u.IdUsuario, Nombre = u.NombreCompleto ?? u.SamAccountName })
            .FirstOrDefaultAsync(ct);
        if (usuario is null)
        {
            return CommonErrors.NotFound("Usuario", idUsuario.Value.ToString());
        }

        return (alcance, usuario.IdUsuario, usuario.Nombre, motivo);
    }

    public async Task<ErrorOr<EstadoCacheResponse>> ObtenerEstadoAsync(CancellationToken ct = default)
    {
        var idsConectados = _sse.GetConnectedUserIds();
        var usuariosConectados = await _asokam.Usuarios
            .AsNoTracking()
            .CountAsync(u => u.EsActivo && !u.EsAnonimo && !u.EsRobot && idsConectados.Contains(u.IdUsuario), ct);

        var ultimaGlobal = await _context.CacheLimpiezas
            .AsNoTracking()
            .Where(c => c.Alcance == CacheLimpieza.AlcanceGlobal)
            .OrderByDescending(c => c.IdCacheLimpieza)
            .FirstOrDefaultAsync(ct);

        var nombreCreacion = ultimaGlobal is null
            ? null
            : await _asokam.Usuarios
                .AsNoTracking()
                .Where(u => u.IdUsuario == ultimaGlobal.IdUsuarioCreacion)
                .Select(u => u.NombreCompleto ?? u.SamAccountName)
                .FirstOrDefaultAsync(ct);

        return new EstadoCacheResponse
        {
            Version = VersionApp,
            EpocaGlobal = ultimaGlobal?.IdCacheLimpieza ?? 0,
            ConexionesActivas = _sse.GetActiveConnectionsCount(),
            UsuariosConectados = usuariosConectados,
            UltimaLimpiezaGlobal = ultimaGlobal is null ? null : Mapear(ultimaGlobal, null, nombreCreacion)
        };
    }

    public async Task<IReadOnlyDictionary<int, LimpiezaCacheResponse>> ObtenerUltimasPersonalesAsync(
        IReadOnlyCollection<int> idsUsuario,
        CancellationToken ct = default)
    {
        if (idsUsuario.Count == 0)
        {
            return new Dictionary<int, LimpiezaCacheResponse>();
        }

        var idsUltimas = _context.CacheLimpiezas
            .Where(c => c.Alcance == CacheLimpieza.AlcanceUsuario && idsUsuario.Contains(c.IdUsuarioObjetivo!.Value))
            .GroupBy(c => c.IdUsuarioObjetivo)
            .Select(g => g.Max(c => c.IdCacheLimpieza));

        return await _context.CacheLimpiezas
            .AsNoTracking()
            .Where(c => idsUltimas.Contains(c.IdCacheLimpieza))
            .ToDictionaryAsync(c => c.IdUsuarioObjetivo!.Value, c => Mapear(c, null, null), ct);
    }

    public async Task<ErrorOr<List<LimpiezaCacheResponse>>> ObtenerHistorialAsync(
        int maximo,
        CancellationToken ct = default)
    {
        var limite = Math.Clamp(maximo, 1, 500);

        var filas = await _context.CacheLimpiezas
            .AsNoTracking()
            .OrderByDescending(c => c.IdCacheLimpieza)
            .Take(limite)
            .ToListAsync(ct);

        var nombres = await ObtenerNombresAsync(
            filas.SelectMany(c => new[] { c.IdUsuarioCreacion, c.IdUsuarioObjetivo ?? 0 }), ct);

        return filas
            .Select(c => Mapear(
                c,
                c.IdUsuarioObjetivo is int objetivo ? nombres.GetValueOrDefault(objetivo) : null,
                nombres.GetValueOrDefault(c.IdUsuarioCreacion)))
            .ToList();
    }

    private async Task<Dictionary<int, string?>> ObtenerNombresAsync(IEnumerable<int> idsUsuario, CancellationToken ct)
    {
        var ids = idsUsuario.Where(id => id > 0).Distinct().ToList();

        return await _asokam.Usuarios
            .AsNoTracking()
            .Where(u => ids.Contains(u.IdUsuario))
            .Select(u => new { u.IdUsuario, u.NombreCompleto, u.SamAccountName })
            .ToDictionaryAsync(u => u.IdUsuario, u => u.NombreCompleto ?? u.SamAccountName, ct);
    }

    private static LimpiezaProgramadaResponse MapearProgramada(
        CacheLimpiezaProgramada p,
        string? nombreObjetivo,
        string? nombreCreacion) => new()
    {
        IdCacheLimpiezaProgramada = p.IdCacheLimpiezaProgramada,
        Alcance = p.Alcance,
        IdUsuarioObjetivo = p.IdUsuarioObjetivo,
        NombreUsuarioObjetivo = nombreObjetivo,
        Motivo = p.Motivo,
        FechaProgramada = DateTime.SpecifyKind(p.FechaProgramada, DateTimeKind.Utc),
        FechaCreacion = DateTime.SpecifyKind(p.FechaCreacion, DateTimeKind.Utc),
        IdUsuarioCreacion = p.IdUsuarioCreacion,
        NombreUsuarioCreacion = nombreCreacion
    };

    private static LimpiezaCacheResponse Mapear(CacheLimpieza c, string? nombreObjetivo, string? nombreCreacion) => new()
    {
        IdCacheLimpieza = c.IdCacheLimpieza,
        Alcance = c.Alcance,
        IdUsuarioObjetivo = c.IdUsuarioObjetivo,
        NombreUsuarioObjetivo = nombreObjetivo,
        Motivo = c.Motivo,
        // Se guardan en UTC: se marcan como tales para que el JSON lleve la "Z".
        FechaCreacion = DateTime.SpecifyKind(c.FechaCreacion, DateTimeKind.Utc),
        FechaAplicacion = c.FechaAplicacion is DateTime aplicada ? DateTime.SpecifyKind(aplicada, DateTimeKind.Utc) : null,
        IdUsuarioCreacion = c.IdUsuarioCreacion,
        NombreUsuarioCreacion = nombreCreacion
    };
}
