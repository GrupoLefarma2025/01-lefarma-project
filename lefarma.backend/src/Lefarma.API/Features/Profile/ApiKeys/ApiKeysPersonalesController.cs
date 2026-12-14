using System.Security.Claims;
using Lefarma.API.Shared.Extensions;
using Lefarma.API.Shared.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Swashbuckle.AspNetCore.Annotations;

namespace Lefarma.API.Features.Profile.ApiKeys;

[ApiController]
[Route("api/profile/api-keys")]
[Authorize]
[EndpointGroupName("Profile")]
public class ApiKeysPersonalesController : ControllerBase
{
    private readonly IApiKeysPersonalesService _service;

    public ApiKeysPersonalesController(IApiKeysPersonalesService service)
    {
        _service = service;
    }

    [HttpGet]
    [SwaggerOperation(Summary = "Mis API keys", Description = "Lista las API keys personales del usuario autenticado. Nunca devuelve la llave.")]
    [ProducesResponseType(typeof(ApiResponse<List<ApiKeyPersonalResponse>>), StatusCodes.Status200OK)]
    public async Task<IActionResult> Listar(CancellationToken ct)
    {
        var idUsuario = ObtenerIdUsuario();
        if (idUsuario is null)
        {
            return Unauthorized(new ApiResponse<object> { Success = false, Message = "Usuario no autenticado" });
        }

        return Ok(new ApiResponse<List<ApiKeyPersonalResponse>>
        {
            Success = true,
            Data = await _service.ListarAsync(idUsuario.Value, ct)
        });
    }

    [HttpPost]
    [SwaggerOperation(Summary = "Crear una API key personal", Description = "Solo con sesión iniciada (no con otra API key). La llave se devuelve una sola vez y actúa con los permisos del usuario. Sin fechaExpiracion no expira.")]
    [ProducesResponseType(typeof(ApiResponse<ApiKeyPersonalCreadaResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Crear([FromBody] CrearApiKeyPersonalRequest request, CancellationToken ct)
    {
        var idUsuario = ObtenerIdUsuario();
        if (idUsuario is null)
        {
            return Unauthorized(new ApiResponse<object> { Success = false, Message = "Usuario no autenticado" });
        }

        if (User.HasClaim(c => c.Type == ApiKeysPersonalesLlaves.ClaimIdApiKey))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new ApiResponse<object>
            {
                Success = false,
                Message = "Una API key no puede crear otras API keys. Inicia sesión para crearla."
            });
        }

        var result = await _service.CrearAsync(idUsuario.Value, request, ct);
        return result.ToActionResult(this, data => Ok(new ApiResponse<ApiKeyPersonalCreadaResponse>
        {
            Success = true,
            Data = data,
            Message = "API key creada. Cópiala ahora: no se volverá a mostrar."
        }));
    }

    [HttpDelete("{id:int}")]
    [SwaggerOperation(Summary = "Revocar una API key personal")]
    [ProducesResponseType(typeof(ApiResponse<ApiKeyPersonalResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Revocar(int id, CancellationToken ct)
    {
        var idUsuario = ObtenerIdUsuario();
        if (idUsuario is null)
        {
            return Unauthorized(new ApiResponse<object> { Success = false, Message = "Usuario no autenticado" });
        }

        var result = await _service.RevocarAsync(idUsuario.Value, id, ct);
        return result.ToActionResult(this, data => Ok(new ApiResponse<ApiKeyPersonalResponse>
        {
            Success = true,
            Data = data,
            Message = "API key revocada."
        }));
    }

    private int? ObtenerIdUsuario()
        => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) && id > 0 ? id : null;
}
