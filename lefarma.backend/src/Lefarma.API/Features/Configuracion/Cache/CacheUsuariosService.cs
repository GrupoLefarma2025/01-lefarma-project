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

    Task<ErrorOr<EstadoCacheResponse>> ObtenerEstadoAsync(CancellationToken ct = default);

    Task<IReadOnlyDictionary<int, LimpiezaCacheResponse>> ObtenerUltimasPersonalesAsync(IReadOnlyCollection<int> idsUsuario, CancellationToken ct = default);

    Task<ErrorOr<List<LimpiezaCacheResponse>>> ObtenerHistorialAsync(int maximo, CancellationToken ct = default);
}

public sealed class CacheUsuariosService : ICacheUsuariosService
{
    public const string EventoSse = "cache.limpiar";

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
                return new SincronizarCacheResponse { Epoca = Math.Max(global, personal), Reiniciar = true };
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

            return new SincronizarCacheResponse { Epoca = Math.Max(global, personal) };
        }
        catch (SqlException ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "No se pudo sincronizar la época de caché del usuario {IdUsuario}.", idUsuario);
            return new SincronizarCacheResponse { Epoca = global };
        }
    }

    public async Task<ErrorOr<LimpiezaCacheResponse>> LimpiarAsync(
        LimpiarCacheRequest request,
        int idUsuarioCreacion,
        CancellationToken ct = default)
    {
        if (idUsuarioCreacion <= 0)
        {
            return CommonErrors.Validation("idUsuario", "No se pudo identificar al usuario autenticado.");
        }

        var alcance = request.Alcance?.Trim().ToLowerInvariant() ?? string.Empty;
        if (alcance != CacheLimpieza.AlcanceGlobal && alcance != CacheLimpieza.AlcanceUsuario)
        {
            return CommonErrors.Validation("alcance", "El alcance debe ser 'global' o 'usuario'.");
        }

        var motivo = string.IsNullOrWhiteSpace(request.Motivo) ? null : request.Motivo.Trim();
        if (motivo is { Length: > LargoMaximoMotivo })
        {
            return CommonErrors.Validation("motivo", $"El motivo no puede exceder {LargoMaximoMotivo} caracteres.");
        }

        string? nombreObjetivo = null;
        int? idObjetivo = null;
        if (alcance == CacheLimpieza.AlcanceUsuario)
        {
            if (request.IdUsuario is not > 0)
            {
                return CommonErrors.Validation("idUsuario", "Indica el usuario al que se le limpiará la caché.");
            }

            var usuario = await _asokam.Usuarios
                .AsNoTracking()
                .Where(u => u.IdUsuario == request.IdUsuario.Value && u.EsActivo)
                .Select(u => new { u.IdUsuario, u.NombreCompleto, u.SamAccountName })
                .FirstOrDefaultAsync(ct);

            if (usuario is null)
            {
                return CommonErrors.NotFound("Usuario", request.IdUsuario.Value.ToString());
            }

            idObjetivo = usuario.IdUsuario;
            nombreObjetivo = usuario.NombreCompleto ?? usuario.SamAccountName;
        }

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

        var aviso = new { epoca = limpieza.IdCacheLimpieza, alcance };
        var respuesta = Mapear(limpieza, nombreObjetivo, null);

        // La orden la envía el servidor: al instante a quien tenga sesión abierta. Quien
        // no esté conectado la recibe al volver a entrar, porque la época quedó guardada.
        if (alcance == CacheLimpieza.AlcanceGlobal)
        {
            _memoria.Set(ClaveEpocaGlobal, limpieza.IdCacheLimpieza, DuracionEpocaGlobal);
            respuesta.ConexionesAvisadas = _sse.GetActiveConnectionsCount();
            await _sse.BroadcastAsync(EventoSse, aviso, ct);
        }
        else
        {
            respuesta.Conectado = _sse.IsUserConnected(idObjetivo!.Value);
            await _sse.NotifyAsync(idObjetivo.Value, EventoSse, aviso, ct);
        }

        _logger.LogInformation(
            "Limpieza de caché {IdCacheLimpieza} ({Alcance}) creada por {IdUsuarioCreacion} para {IdUsuarioObjetivo}.",
            limpieza.IdCacheLimpieza, alcance, idUsuarioCreacion, idObjetivo);

        return respuesta;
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

        var ids = filas
            .SelectMany(c => new[] { c.IdUsuarioCreacion, c.IdUsuarioObjetivo ?? 0 })
            .Where(id => id > 0)
            .Distinct()
            .ToList();

        var nombres = await _asokam.Usuarios
            .AsNoTracking()
            .Where(u => ids.Contains(u.IdUsuario))
            .Select(u => new { u.IdUsuario, u.NombreCompleto, u.SamAccountName })
            .ToDictionaryAsync(u => u.IdUsuario, u => u.NombreCompleto ?? u.SamAccountName, ct);

        return filas
            .Select(c => Mapear(
                c,
                c.IdUsuarioObjetivo is int objetivo ? nombres.GetValueOrDefault(objetivo) : null,
                nombres.GetValueOrDefault(c.IdUsuarioCreacion)))
            .ToList();
    }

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
