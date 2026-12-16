using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Lefarma.API.Features.Mantenimiento;

[ApiController]
[Route("api/mantenimiento/avisos")]
[Authorize]
[EndpointGroupName("Mantenimiento")]
public sealed class AvisosMantenimientoController(AvisosMantenimientoServicio servicio) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<AvisoMantenimientoDto>), StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<AvisoMantenimientoDto>> Obtener()
    {
        Response.Headers.CacheControl = "no-store";
        return Ok(servicio.ObtenerVigentes(DateTimeOffset.UtcNow));
    }
}
