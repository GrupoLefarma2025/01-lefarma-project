using ErrorOr;
using Lefarma.API.Domain.Entities.Configuracion;
using Lefarma.API.Features.Configuracion;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Errors;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace Lefarma.API.Features.Profile.ApiKeys;

public sealed class ApiKeysPersonalesService : IApiKeysPersonalesService
{
    private const int MaximoActivasPorUsuario = 20;
    private static readonly TimeSpan VigenciaCache = TimeSpan.FromMinutes(1);

    private readonly ApplicationDbContext _context;
    private readonly AsokamDbContext _asokam;
    private readonly IMemoryCache _cache;
    private readonly ILogger<ApiKeysPersonalesService> _logger;

    public ApiKeysPersonalesService(
        ApplicationDbContext context,
        AsokamDbContext asokam,
        IMemoryCache cache,
        ILogger<ApiKeysPersonalesService> logger)
    {
        _context = context;
        _asokam = asokam;
        _cache = cache;
        _logger = logger;
    }

    public async Task<List<ApiKeyPersonalResponse>> ListarAsync(int idUsuario, CancellationToken ct = default)
    {
        var llaves = await _context.ApiKeysPersonales
            .AsNoTracking()
            .Where(k => k.IdUsuario == idUsuario)
            .OrderByDescending(k => k.Activo)
            .ThenByDescending(k => k.FechaCreacion)
            .ToListAsync(ct);

        return llaves.Select(k => Mapear<ApiKeyPersonalResponse>(k)).ToList();
    }

    public async Task<ErrorOr<ApiKeyPersonalCreadaResponse>> CrearAsync(
        int idUsuario,
        CrearApiKeyPersonalRequest request,
        CancellationToken ct = default)
    {
        var nombre = (request.Nombre ?? string.Empty).Trim();
        if (nombre.Length == 0)
        {
            return CommonErrors.Validation("nombre", "El nombre es obligatorio.");
        }

        if (nombre.Length > 200)
        {
            return CommonErrors.Validation("nombre", "El nombre no puede exceder 200 caracteres.");
        }

        var ahora = DateTime.UtcNow;
        if (request.FechaExpiracion.HasValue && request.FechaExpiracion.Value.ToUniversalTime() <= ahora)
        {
            return CommonErrors.Validation("fechaExpiracion", "La fecha de expiración debe ser futura.");
        }

        var activas = await _context.ApiKeysPersonales
            .CountAsync(k => k.IdUsuario == idUsuario && k.Activo, ct);
        if (activas >= MaximoActivasPorUsuario)
        {
            return CommonErrors.Validation(
                "nombre",
                $"Ya tienes {MaximoActivasPorUsuario} API keys activas. Revoca alguna antes de crear otra.");
        }

        var llave = ApiKeysPersonalesLlaves.Generar();
        var entidad = new ApiKeyPersonal
        {
            IdUsuario = idUsuario,
            Nombre = nombre,
            PrefijoLlave = IntegracionLlaves.ObtenerPrefijoVisible(llave),
            HashLlave = IntegracionLlaves.CalcularHash(llave),
            Activo = true,
            FechaCreacion = ahora,
            FechaExpiracion = request.FechaExpiracion?.ToUniversalTime()
        };

        _context.ApiKeysPersonales.Add(entidad);
        await _context.SaveChangesAsync(ct);

        _logger.LogInformation(
            "El usuario {IdUsuario} creó la API key personal {IdApiKey} ({Prefijo}).",
            idUsuario,
            entidad.IdApiKey,
            entidad.PrefijoLlave);

        var respuesta = Mapear<ApiKeyPersonalCreadaResponse>(entidad);
        respuesta.Llave = llave;
        return respuesta;
    }

    public async Task<ErrorOr<ApiKeyPersonalResponse>> RevocarAsync(
        int idUsuario,
        int idApiKey,
        CancellationToken ct = default)
    {
        var entidad = await _context.ApiKeysPersonales
            .FirstOrDefaultAsync(k => k.IdApiKey == idApiKey && k.IdUsuario == idUsuario, ct);
        if (entidad is null)
        {
            return CommonErrors.NotFound("API key", idApiKey.ToString());
        }

        if (entidad.Activo)
        {
            entidad.Activo = false;
            entidad.FechaRevocacion = DateTime.UtcNow;
            await _context.SaveChangesAsync(ct);
            _logger.LogInformation("El usuario {IdUsuario} revocó la API key personal {IdApiKey}.", idUsuario, idApiKey);
        }

        _cache.Remove(ClaveCache(entidad.HashLlave));
        return Mapear<ApiKeyPersonalResponse>(entidad);
    }

    public async Task<ApiKeyPersonalIdentidad?> AutenticarAsync(string llave, CancellationToken ct = default)
    {
        if (!ApiKeysPersonalesLlaves.EsPersonal(llave))
        {
            return null;
        }

        var hash = IntegracionLlaves.CalcularHash(llave.Trim());
        var clave = ClaveCache(hash);

        if (_cache.TryGetValue(clave, out CacheIdentidad? enCache) && enCache is not null)
        {
            return Vigente(enCache.FechaExpiracion, DateTime.UtcNow) ? enCache.Identidad : null;
        }

        var ahora = DateTime.UtcNow;
        var entidad = await _context.ApiKeysPersonales
            .FirstOrDefaultAsync(k => k.HashLlave == hash, ct);

        if (entidad is null || !IntegracionLlaves.HashesIguales(entidad.HashLlave, hash))
        {
            _logger.LogWarning(
                "Intento con una API key personal desconocida (prefijo {Prefijo}).",
                IntegracionLlaves.ObtenerPrefijoVisible(llave.Trim()));
            return null;
        }

        if (!entidad.Activo || !Vigente(entidad.FechaExpiracion, ahora))
        {
            return null;
        }

        var usuario = await _asokam.Usuarios
            .AsNoTracking()
            .Include(u => u.UsuariosRoles.Where(ur => ur.FechaExpiracion == null || ur.FechaExpiracion > ahora))
                .ThenInclude(ur => ur.Rol)
            .FirstOrDefaultAsync(u => u.IdUsuario == entidad.IdUsuario, ct);

        if (usuario is null || !usuario.EsActivo)
        {
            _logger.LogWarning(
                "API key personal {IdApiKey} rechazada: el usuario {IdUsuario} no existe o está inactivo.",
                entidad.IdApiKey,
                entidad.IdUsuario);
            return null;
        }

        var identidad = new ApiKeyPersonalIdentidad(
            entidad.IdApiKey,
            usuario.IdUsuario,
            usuario.SamAccountName ?? usuario.NombreCompleto ?? usuario.IdUsuario.ToString(),
            usuario.Correo,
            usuario.Dominio,
            usuario.UsuariosRoles
                .Where(ur => ur.Rol.EsActivo && !string.IsNullOrWhiteSpace(ur.Rol.NombreRol))
                .Select(ur => ur.Rol.NombreRol)
                .Distinct()
                .ToList());

        entidad.FechaUltimoUso = ahora;
        await _context.SaveChangesAsync(ct);

        _cache.Set(clave, new CacheIdentidad(identidad, entidad.FechaExpiracion), VigenciaCache);
        return identidad;
    }

    private static bool Vigente(DateTime? fechaExpiracion, DateTime ahora)
        => fechaExpiracion is null || fechaExpiracion.Value > ahora;

    private static string ClaveCache(string hash) => $"api-key-personal:{hash}";

    private static T Mapear<T>(ApiKeyPersonal k) where T : ApiKeyPersonalResponse, new()
        => new()
        {
            IdApiKey = k.IdApiKey,
            Nombre = k.Nombre,
            PrefijoLlave = k.PrefijoLlave,
            Activo = k.Activo,
            Vigente = k.Activo && Vigente(k.FechaExpiracion, DateTime.UtcNow),
            FechaCreacion = k.FechaCreacion,
            FechaExpiracion = k.FechaExpiracion,
            FechaUltimoUso = k.FechaUltimoUso,
            FechaRevocacion = k.FechaRevocacion
        };

    private sealed record CacheIdentidad(ApiKeyPersonalIdentidad Identidad, DateTime? FechaExpiracion);
}
