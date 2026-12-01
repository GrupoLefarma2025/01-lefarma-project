    using Lefarma.API.Features.OrdenesCompra.Bandeja;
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
            { Success = true, Message = "Órdenes obtenidas exitosamente.", Data = data }));
        }

        [HttpGet("bandeja")]
        [SwaggerOperation(
            Summary = "Bandeja paginada de Autorizaciones OC",
            Description = "Devuelve una página de órdenes con búsqueda, filtros y la misma visibilidad que /ordenes. Sin filtros de estado omite Pagada y Rechazada.")]
        [SwaggerResponse(200, "Bandeja obtenida", typeof(ApiResponse<PagedResult<OrdenCompraResponse>>))]
        [SwaggerResponse(400, "Combinación de filtros no válida")]
        public async Task<IActionResult> GetBandeja([FromQuery] OrdenCompraBandejaQuery query)
        {
            if (query.Validar() is { } rechazo)
            {
                return BadRequest(new ApiResponse<object>
                {
                    Success = false,
                    Message = rechazo
                });
            }

            var idUsuario = GetUserId();
            var alcance = await _visibilidad.ResolverAsync(idUsuario, HttpContext.RequestAborted);
            var result = await _service.GetBandejaAsync(query, idUsuario, alcance, HttpContext.RequestAborted);
            return result.ToActionResult(this, data => Ok(new ApiResponse<PagedResult<OrdenCompraResponse>>
            {
                Success = true,
                Message = "Bandeja obtenida exitosamente.",
                Data = data
            }));
        }

        [HttpGet("bandeja/filtros")]
        [SwaggerOperation(
            Summary = "Catálogos de filtros de la bandeja",
            Description = "Creadores, empresas, flujos y estados de las órdenes visibles para la persona, sin aplicar sus filtros actuales.")]
        [SwaggerResponse(200, "Filtros obtenidos", typeof(ApiResponse<OrdenCompraBandejaFiltrosResponse>))]
        public async Task<IActionResult> GetBandejaFiltros()
        {
            var idUsuario = GetUserId();
            var alcance = await _visibilidad.ResolverAsync(idUsuario, HttpContext.RequestAborted);
            var result = await _service.GetBandejaFiltrosAsync(idUsuario, alcance, HttpContext.RequestAborted);
            return result.ToActionResult(this, data => Ok(new ApiResponse<OrdenCompraBandejaFiltrosResponse>
            {
                Success = true,
                Message = "Filtros obtenidos exitosamente.",
                Data = data
            }));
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
                        Message = "Usuario no autenticado o identificador inválido, revise su sesión."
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
                    Message = "Usuario no autenticado o identificador inválido, revise su sesión."
                });
            }

            var result = await _service.UpdateAsync(id, request, idUsuario, HttpContext.RequestAborted);
            return result.ToActionResult(this, data => Ok(new ApiResponse<OrdenCompraResponse>
            { Success = true, Message = "Orden actualizada exitosamente.", Data = data }));
        }

}
}
