    using Lefarma.API.Features.OrdenesCompra.Captura.DTOs;
using Lefarma.API.Features.OrdenesCompra.Visibilidad;
using Lefarma.API.Shared.Authorization;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Extensions;
using Lefarma.API.Shared.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Swashbuckle.AspNetCore.Annotations;
using System.Security.Claims;

namespace Lefarma.API.Features.OrdenesCompra.Captura
{
[Route("api/ordenes")]
    [ApiController]
    [EndpointGroupName("OrdenesCompra")]
    public class OrdenCompraController : ControllerBase
    {
        private readonly IOrdenCompraService _service;
        private readonly IOrdenCompraVisibilidadService _visibilidad;
        private readonly IConfiguration _configuration;

        public OrdenCompraController(
            IOrdenCompraService service,
            IOrdenCompraVisibilidadService visibilidad,
            IConfiguration configuration)
        {
            _service = service;
            _visibilidad = visibilidad;
            _configuration = configuration;
        }

        private int GetUserId() =>
            int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

        private IActionResult RespuestaSinPermiso() =>
            StatusCode(403, new ApiResponse<object>
            {
                Success = false,
                Message = "No tiene permiso para ver esta orden."
            });

        [HttpGet]
        [SwaggerOperation(Summary = "Obtener ordenes de compra con filtros")]
        public async Task<IActionResult> GetAll([FromQuery] OrdenCompraRequest? query)
        {
            if(query == null)
            {
                query = new OrdenCompraRequest();
            }

            var idUsuario = GetUserId();
            var alcance = await _visibilidad.ResolverAsync(idUsuario, HttpContext.RequestAborted);
            var result = await _service.GetAllAsync(query, idUsuario, alcance, HttpContext.RequestAborted);
            return result.ToActionResult(this, data => Ok(new ApiResponse<IEnumerable<OrdenCompraResponse>>
            { Success = true, Message = "├ôrdenes obtenidas exitosamente.", Data = data }));
        }

        [HttpGet("conteo")]
        [SwaggerOperation(Summary = "Contar ordenes de compra pendientes y terminadas")]
        public async Task<IActionResult> GetConteo([FromQuery] OrdenCompraRequest? query)
        {
            query ??= new OrdenCompraRequest();

            var alcance = await _visibilidad.ResolverAsync(GetUserId(), HttpContext.RequestAborted);
            var result = await _service.GetConteoAsync(query, alcance, HttpContext.RequestAborted);
            return result.ToActionResult(this, data => Ok(new ApiResponse<OrdenCompraConteoResponse>
            { Success = true, Message = "Conteo de ├│rdenes obtenido exitosamente.", Data = data }));
        }

        [HttpGet("bandeja")]
        [SwaggerOperation(Summary = "Bandeja de ordenes de compra paginada")]
        public async Task<IActionResult> GetBandeja([FromQuery] OrdenCompraRequest? query)
        {
            query ??= new OrdenCompraRequest();

            var alcance = await _visibilidad.ResolverAsync(GetUserId(), HttpContext.RequestAborted);
            var result = await _service.GetBandejaAsync(query, alcance, HttpContext.RequestAborted);
            return result.ToActionResult(this, data => Ok(new ApiResponse<OrdenCompraBandejaResponse>
            { Success = true, Message = "Bandeja de ├│rdenes obtenida exitosamente.", Data = data }));
        }

        [HttpGet("creadores")]
        [SwaggerOperation(Summary = "Creadores de ordenes de compra visibles para el usuario")]
        public async Task<IActionResult> GetCreadores()
        {
            var alcance = await _visibilidad.ResolverAsync(GetUserId(), HttpContext.RequestAborted);
            var result = await _service.GetCreadoresAsync(alcance, HttpContext.RequestAborted);
            return result.ToActionResult(this, data => Ok(new ApiResponse<IEnumerable<OrdenCompraCreadorResponse>>
            { Success = true, Message = "Creadores obtenidos exitosamente.", Data = data }));
        }

        [HttpGet("flujos")]
        [SwaggerOperation(Summary = "Flujos de ordenes de compra visibles para el usuario")]
        public async Task<IActionResult> GetFlujos()
        {
            var alcance = await _visibilidad.ResolverAsync(GetUserId(), HttpContext.RequestAborted);
            var result = await _service.GetFlujosAsync(alcance, HttpContext.RequestAborted);
            return result.ToActionResult(this, data => Ok(new ApiResponse<IEnumerable<OrdenCompraFlujoResponse>>
            { Success = true, Message = "Flujos obtenidos exitosamente.", Data = data }));
        }

        [HttpGet("{id}")]
        [SwaggerOperation(Summary = "Obtener orden de compra por ID")]
        public async Task<IActionResult> GetById(int id)
        {
            if (!await _visibilidad.PuedeVerAsync(id, GetUserId(), HttpContext.RequestAborted))
                return RespuestaSinPermiso();

            var result = await _service.GetByIdAsync(id);
            return result.ToActionResult(this, data => Ok(new ApiResponse<OrdenCompraResponse>
            { Success = true, Message = "Orden obtenida exitosamente.", Data = data }));
        }

            [HttpPost]
            [SwaggerOperation(Summary = "Crear nueva orden de compra")]
            public async Task<IActionResult> Create( CreateOrdenCompraRequest request)
            {
                if (request == null)
                    return BadRequest(new ApiResponse<object> { Success = false, Message = "Datos requeridos" });

                var idUsuario = GetUserId();
                if (idUsuario <= 0)
                {
                    return Unauthorized(new ApiResponse<object>
                    {
                        Success = false,
                        Message = "Usuario no autenticado o identificador inv├ílido, revise su sesi├│n."
                    });
                }

                var result = await _service.CreateAsync(request, idUsuario, HttpContext.RequestAborted);
                return result.ToActionResult(this, data => CreatedAtAction(nameof(GetById),
                    new { id = data.IdOrden },
                    new ApiResponse<OrdenCompraResponse> { Success = true, Message = "Orden creada exitosamente.", Data = data }));
            }

[HttpDelete("{id}")]
        [SwaggerOperation(Summary = "Eliminar orden de compra (solo estado Creada)")]
        public async Task<IActionResult> Delete(int id)
        {
            var result = await _service.DeleteAsync(id);
            return result.ToActionResult(this, _ => Ok(new ApiResponse<object>
            { Success = true, Message = "Orden eliminada exitosamente.", Data = null }));
        }

        [HttpPut("{id}")]
        [SwaggerOperation(Summary = "Actualizar orden de compra")]
        public async Task<IActionResult> Update(int id, [FromBody] CreateOrdenCompraRequest? request)
        {
            if (request == null)
                return BadRequest(new ApiResponse<object> { Success = false, Message = "Datos requeridos" });

            var idUsuario = GetUserId();
            if (idUsuario <= 0)
            {
                return Unauthorized(new ApiResponse<object>
                {
                    Success = false,
                    Message = "Usuario no autenticado o identificador inv├ílido, revise su sesi├│n."
                });
            }

            var result = await _service.UpdateAsync(id, request, idUsuario, HttpContext.RequestAborted);
            return result.ToActionResult(this, data => Ok(new ApiResponse<OrdenCompraResponse>
            { Success = true, Message = "Orden actualizada exitosamente.", Data = data }));
        }

}
}
