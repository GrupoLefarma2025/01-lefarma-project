using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Shared.Authorization;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Extensions;
using Lefarma.API.Shared.Models;
using Microsoft.AspNetCore.Mvc;
using Swashbuckle.AspNetCore.Annotations;

namespace Lefarma.API.Features.Sql;

[ApiController]
[Route("api/sql/todos")]
[EndpointGroupName("Sql")]
[HasPermission(Permissions.Sql.VerTodas)]
public class SqlSupervisionController : ControllerBase
{
    private readonly ISqlBandejaService _bandeja;
    private readonly ISqlMemoriaService _memoria;

    public SqlSupervisionController(ISqlBandejaService bandeja, ISqlMemoriaService memoria)
    {
        _bandeja = bandeja;
        _memoria = memoria;
    }

    [HttpGet("usuarios")]
    [SwaggerOperation(Summary = "Supervisión SQL: usuarios con datos", Description = "Solo lectura. Requiere sql.ver_todas.")]
    [SwaggerResponse(200, "Usuarios", typeof(ApiResponse<List<SqlUsuarioConDatosResponse>>))]
    public async Task<IActionResult> Usuarios(CancellationToken ct)
        => Ok(new ApiResponse<List<SqlUsuarioConDatosResponse>>
        {
            Success = true,
            Message = "Usuarios obtenidos exitosamente.",
            Data = await _memoria.UsuariosConDatosAsync(ct)
        });

    [HttpGet("bandeja")]
    [SwaggerOperation(Summary = "Supervisión SQL: bandeja de todos", Description = "Filtro opcional idUsuario. Solo lectura.")]
    [SwaggerResponse(200, "Bandeja", typeof(ApiResponse<List<SqlConsultaResumenResponse>>))]
    public async Task<IActionResult> Bandeja(
        [FromQuery] int? idUsuario,
        [FromQuery] string? estado,
        [FromQuery] string? buscar,
        CancellationToken ct)
    {
        var result = await _bandeja.ListarAsync(new FiltrosBandeja
        {
            Estado = estado,
            Buscar = buscar,
            IdUsuarioDueno = idUsuario
        }, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<List<SqlConsultaResumenResponse>>
        {
            Success = true,
            Message = "Bandeja obtenida exitosamente.",
            Data = data
        }));
    }

    [HttpGet("bandeja/{id:long}")]
    [SwaggerOperation(Summary = "Supervisión SQL: detalle de una consulta de cualquier usuario")]
    [SwaggerResponse(200, "Consulta", typeof(ApiResponse<SqlConsultaDetalleResponse>))]
    [SwaggerResponse(404, "No existe")]
    public async Task<IActionResult> Consulta(long id, CancellationToken ct)
    {
        var result = await _bandeja.ObtenerAsync(id, null, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaDetalleResponse>
        {
            Success = true,
            Message = "Consulta obtenida exitosamente.",
            Data = data
        }));
    }

    [HttpGet("consultas-aprendidas")]
    [SwaggerOperation(Summary = "Supervisión SQL: consultas aprendidas de todos", Description = "Filtro opcional idUsuario.")]
    [SwaggerResponse(200, "Consultas", typeof(ApiResponse<List<SqlConsultaAprendidaResponse>>))]
    public async Task<IActionResult> ConsultasAprendidas(
        [FromQuery] int? idUsuario,
        [FromQuery] string? buscar,
        [FromQuery] string? baseDatos,
        [FromQuery] int maximo = 200,
        CancellationToken ct = default)
        => Ok(new ApiResponse<List<SqlConsultaAprendidaResponse>>
        {
            Success = true,
            Message = "Consultas aprendidas obtenidas exitosamente.",
            Data = await _memoria.ListarConsultasAprendidasAsync(idUsuario, buscar, baseDatos, maximo, ct)
        });

    [HttpGet("bitacora")]
    [SwaggerOperation(Summary = "Supervisión SQL: historial de todos", Description = "Filtro opcional idUsuario.")]
    [SwaggerResponse(200, "Historial", typeof(ApiResponse<List<SqlBitacoraResponse>>))]
    public async Task<IActionResult> Bitacora(
        [FromQuery] int? idUsuario,
        [FromQuery] string? tipo,
        [FromQuery] string? buscar,
        [FromQuery] int maximo = 200,
        CancellationToken ct = default)
        => Ok(new ApiResponse<List<SqlBitacoraResponse>>
        {
            Success = true,
            Message = "Historial obtenido exitosamente.",
            Data = await _memoria.ListarBitacoraAsync(idUsuario, tipo, buscar, maximo, ct)
        });
}
