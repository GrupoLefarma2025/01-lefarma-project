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
    [HasPermission(Permissions.Configuracion.Update)]
    [SwaggerOperation(
        Summary = "Estado de la caché de usuarios",
        Description = "Versión publicada, época global, conexiones activas y usuarios conectados. La lista por usuario se pide paginada a la fuente configuracion.cache-usuarios.")]
    [SwaggerResponse(200, "Estado obtenido", typeof(ApiResponse<EstadoCacheResponse>))]
    [SwaggerResponse(403, "Sin permiso configuracion.update")]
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
    [HasPermission(Permissions.Configuracion.Update)]
    [SwaggerOperation(Summary = "Historial de limpiezas de caché", Description = "Las limpiezas más recientes primero.")]
    [SwaggerResponse(200, "Historial obtenido", typeof(ApiResponse<List<LimpiezaCacheResponse>>))]
    [SwaggerResponse(403, "Sin permiso configuracion.update")]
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
    [HasPermission(Permissions.Configuracion.Update)]
    [SwaggerOperation(
        Summary = "Limpiar la caché de los usuarios",
        Description = "Registra la limpieza y la envía por SSE (cache.limpiar) a todos o a un usuario. Quien no esté conectado la aplica al volver a entrar. Con modo 'sesion' además cierra la sesión en el servidor y borra todo lo guardado en el navegador.")]
    [SwaggerResponse(200, "Limpieza registrada y enviada", typeof(ApiResponse<LimpiezaCacheResponse>))]
    [SwaggerResponse(400, "Datos inválidos")]
    [SwaggerResponse(403, "Sin permiso configuracion.update")]
    [SwaggerResponse(404, "Usuario no encontrado o inactivo")]
    public async Task<IActionResult> Limpiar([FromBody] LimpiarCacheRequest request, CancellationToken ct)
    {
        var result = await _service.LimpiarAsync(request, User.GetUserId(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<LimpiezaCacheResponse>
        {
            Success = true,
            Message = data.CierraSesion
                ? data.Alcance == "global" ? "Se cerró la sesión de todos los usuarios." : "Se cerró la sesión del usuario."
                : data.Alcance == "global"
                ? "Limpieza enviada a todos los usuarios."
                : data.Conectado == true
                    ? "Limpieza enviada al usuario."
                    : "Limpieza registrada: el usuario no está conectado y la aplicará al volver a entrar.",
            Data = data
        }));
    }

    [HttpGet("programadas")]
    [HasPermission(Permissions.Configuracion.Update)]
    [SwaggerOperation(Summary = "Limpiezas de caché programadas", Description = "Las que aún no se ejecutan ni se cancelan, la más próxima primero.")]
    [SwaggerResponse(200, "Programadas obtenidas", typeof(ApiResponse<List<LimpiezaProgramadaResponse>>))]
    [SwaggerResponse(403, "Sin permiso configuracion.update")]
    public async Task<IActionResult> Programadas(CancellationToken ct)
    {
        var result = await _service.ObtenerProgramadasAsync(ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<List<LimpiezaProgramadaResponse>>
        {
            Success = true,
            Message = "Limpiezas programadas obtenidas.",
            Data = data
        }));
    }

    [HttpPost("programadas")]
    [HasPermission(Permissions.Configuracion.Update)]
    [SwaggerOperation(
        Summary = "Programar una limpieza de caché",
        Description = "Avisa desde ahora a quien esté conectado y, al llegar la hora, la envía como limpieza inmediata.")]
    [SwaggerResponse(200, "Limpieza programada", typeof(ApiResponse<LimpiezaProgramadaResponse>))]
    [SwaggerResponse(400, "Datos inválidos")]
    [SwaggerResponse(403, "Sin permiso configuracion.update")]
    [SwaggerResponse(404, "Usuario no encontrado o inactivo")]
    public async Task<IActionResult> Programar([FromBody] ProgramarLimpiezaRequest request, CancellationToken ct)
    {
        var result = await _service.ProgramarAsync(request, User.GetUserId(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<LimpiezaProgramadaResponse>
        {
            Success = true,
            Message = "Limpieza programada.",
            Data = data
        }));
    }

    [HttpDelete("programadas/{idProgramada:long}")]
    [HasPermission(Permissions.Configuracion.Update)]
    [SwaggerOperation(Summary = "Cancelar una limpieza de caché programada")]
    [SwaggerResponse(200, "Limpieza cancelada", typeof(ApiResponse<object>))]
    [SwaggerResponse(403, "Sin permiso configuracion.update")]
    [SwaggerResponse(404, "Limpieza programada no encontrada")]
    [SwaggerResponse(409, "Ya se ejecutó o ya estaba cancelada")]
    public async Task<IActionResult> CancelarProgramada(long idProgramada, CancellationToken ct)
    {
        var result = await _service.CancelarProgramadaAsync(idProgramada, User.GetUserId(), ct);

        return result.ToActionResult(this, _ => Ok(new ApiResponse<object>
        {
            Success = true,
            Message = "Limpieza programada cancelada."
        }));
    }
}
