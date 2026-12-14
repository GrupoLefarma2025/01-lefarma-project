using Lefarma.API.Shared.Authorization;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Extensions;
using Lefarma.API.Shared.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Swashbuckle.AspNetCore.Annotations;

namespace Lefarma.API.Features.Configuracion.Cache;

[ApiController]
[Route("api/configuracion/cache")]
[EndpointGroupName("Configuracion")]
[Authorize]
public class CacheUsuariosController : ControllerBase
{
    private readonly ICacheUsuariosService _service;

    public CacheUsuariosController(ICacheUsuariosService service)
    {
        _service = service;
    }

    [HttpPost("sincronizar")]
    [SwaggerOperation(
        Summary = "Sincronizar la época de caché del navegador",
        Description = "Devuelve la época vigente del usuario (máx. entre la global y la suya) y confirma las limpiezas personales que el navegador ya aplicó.")]
    [SwaggerResponse(200, "Época vigente", typeof(ApiResponse<SincronizarCacheResponse>))]
    public async Task<IActionResult> Sincronizar([FromBody] SincronizarCacheRequest request, CancellationToken ct)
    {
        var result = await _service.SincronizarAsync(User.GetUserId(), request?.EpocaLocal, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SincronizarCacheResponse>
        {
            Success = true,
            Message = "Época de caché sincronizada.",
            Data = data
        }));
    }

    [HttpGet("estado")]
    [HasPermission(Permissions.Configuracion.LimpiarCache)]
    [SwaggerOperation(
        Summary = "Estado de la caché de usuarios",
        Description = "Versión publicada, época global, conexiones activas y, por usuario, si está conectado y su última limpieza.")]
    [SwaggerResponse(200, "Estado obtenido", typeof(ApiResponse<EstadoCacheResponse>))]
    [SwaggerResponse(403, "Sin permiso baseapp.configuracion.limpiar_cache")]
    public async Task<IActionResult> Estado(CancellationToken ct)
    {
        var result = await _service.ObtenerEstadoAsync(ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<EstadoCacheResponse>
        {
            Success = true,
            Message = "Estado de la caché obtenido.",
            Data = data
        }));
    }

    [HttpGet("historial")]
    [HasPermission(Permissions.Configuracion.LimpiarCache)]
    [SwaggerOperation(Summary = "Historial de limpiezas de caché", Description = "Las limpiezas más recientes primero.")]
    [SwaggerResponse(200, "Historial obtenido", typeof(ApiResponse<List<LimpiezaCacheResponse>>))]
    [SwaggerResponse(403, "Sin permiso baseapp.configuracion.limpiar_cache")]
    public async Task<IActionResult> Historial([FromQuery] int maximo = 100, CancellationToken ct = default)
    {
        var result = await _service.ObtenerHistorialAsync(maximo, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<List<LimpiezaCacheResponse>>
        {
            Success = true,
            Message = "Historial de limpiezas obtenido.",
            Data = data
        }));
    }

    [HttpPost("limpiar")]
    [HasPermission(Permissions.Configuracion.LimpiarCache)]
    [SwaggerOperation(
        Summary = "Limpiar la caché de los usuarios",
        Description = "Registra la limpieza y la envía por SSE (cache.limpiar) a todos o a un usuario. Quien no esté conectado la aplica al volver a entrar.")]
    [SwaggerResponse(200, "Limpieza registrada y enviada", typeof(ApiResponse<LimpiezaCacheResponse>))]
    [SwaggerResponse(400, "Datos inválidos")]
    [SwaggerResponse(403, "Sin permiso baseapp.configuracion.limpiar_cache")]
    [SwaggerResponse(404, "Usuario no encontrado o inactivo")]
    public async Task<IActionResult> Limpiar([FromBody] LimpiarCacheRequest request, CancellationToken ct)
    {
        var result = await _service.LimpiarAsync(request, User.GetUserId(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<LimpiezaCacheResponse>
        {
            Success = true,
            Message = data.Alcance == "global"
                ? "Limpieza enviada a todos los usuarios."
                : data.Conectado == true
                    ? "Limpieza enviada: el usuario la aplicará al cambiar de pantalla."
                    : "Limpieza registrada: el usuario no está conectado y la aplicará al volver a entrar.",
            Data = data
        }));
    }
}
