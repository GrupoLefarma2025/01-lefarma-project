using System.Security.Claims;
using Lefarma.API.Services.Identity;
using Lefarma.API.Shared.Extensions;
using Lefarma.API.Shared.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Swashbuckle.AspNetCore.Annotations;

namespace Lefarma.API.Shared.Consultas;

[ApiController]
[Route("api/consultas")]
[Authorize]
public sealed class ConsultasController : ControllerBase
{
    private readonly RegistroFuentesConsulta _fuentes;
    private readonly IServiceProvider _servicios;
    private readonly UserPermissionService _permissionService;

    public ConsultasController(
        RegistroFuentesConsulta fuentes,
        IServiceProvider servicios,
        UserPermissionService permissionService)
    {
        _fuentes = fuentes;
        _servicios = servicios;
        _permissionService = permissionService;
    }

    [HttpGet("{fuente}/esquema")]
    [SwaggerOperation(
        Summary = "Obtener esquema de una fuente de consulta",
        Description = "Devuelve las columnas, acciones y valores por defecto que el DataTable usa para pedir la fuente.")]
    [SwaggerResponse(200, "Esquema de la fuente", typeof(ApiResponse<ConsultaEsquema>))]
    [SwaggerResponse(403, "Sin permiso de lectura de la fuente")]
    [SwaggerResponse(404, "Fuente no registrada")]
    public async Task<IActionResult> ObtenerEsquema(string fuente)
    {
        var consulta = _fuentes.Resolver(_servicios, fuente);
        if (consulta is null)
        {
            return NotFound(new ApiResponse<ConsultaEsquema>
            {
                Success = false,
                Message = $"La fuente '{fuente}' no está registrada."
            });
        }

        var (_, error) = await ResolverPermisosAsync(consulta);
        if (error is not null)
        {
            return error;
        }

        return Ok(new ApiResponse<ConsultaEsquema>
        {
            Success = true,
            Message = "Esquema de consulta obtenido exitosamente.",
            Data = consulta.Esquema
        });
    }

    [HttpPost("{fuente}")]
    [SwaggerOperation(
        Summary = "Consultar una fuente de datos",
        Description = "Aplica columnas, búsqueda, filtros, orden, paginación y agregados declarados por la fuente.")]
    [SwaggerResponse(200, "Consulta ejecutada", typeof(ApiResponse<ConsultaResultado>))]
    [SwaggerResponse(400, "Solicitud inválida para la fuente")]
    [SwaggerResponse(403, "Sin permiso de lectura de la fuente")]
    [SwaggerResponse(404, "Fuente no registrada")]
    public async Task<IActionResult> Consultar(
        string fuente,
        [FromBody] ConsultaRequest request,
        CancellationToken ct)
    {
        var consulta = _fuentes.Resolver(_servicios, fuente);
        if (consulta is null)
        {
            return NotFound(new ApiResponse<ConsultaResultado>
            {
                Success = false,
                Message = $"La fuente '{fuente}' no está registrada."
            });
        }

        var (permisos, error) = await ResolverPermisosAsync(consulta);
        if (error is not null)
        {
            return error;
        }

        var resultado = await consulta.EjecutarAsync(request, permisos!, ct);

        return resultado.ToActionResult(this, data => Ok(new ApiResponse<ConsultaResultado>
        {
            Success = true,
            Message = "Consulta ejecutada exitosamente.",
            Data = data
        }));
    }

    private async Task<(HashSet<string>? Permisos, IActionResult? Error)> ResolverPermisosAsync(
        IFuenteConsulta consulta)
    {
        var idUsuario = ObtenerIdUsuario();
        if (idUsuario is null)
        {
            return (null, StatusCode(StatusCodes.Status403Forbidden, new ApiResponse<object>
            {
                Success = false,
                Message = "No se pudo identificar al usuario de la sesión."
            }));
        }

        var permisos = await _permissionService.GetPermissionsAsync(idUsuario.Value);
        if (!permisos.Contains(consulta.PermisoLectura))
        {
            return (null, StatusCode(StatusCodes.Status403Forbidden, new ApiResponse<object>
            {
                Success = false,
                Message = $"No tienes permiso para consultar la fuente '{consulta.Clave}'."
            }));
        }

        return (permisos, null);
    }

    private int? ObtenerIdUsuario()
    {
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return int.TryParse(claim, out var id) && id > 0 ? id : null;
    }
}
