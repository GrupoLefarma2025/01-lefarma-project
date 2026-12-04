using Lefarma.API.Features.Config.Workflows.DTOs;
using Lefarma.API.Features.Rh.SolicitudesPersonal.DTOs;
using Lefarma.API.Shared.Extensions;
using Lefarma.API.Shared.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Swashbuckle.AspNetCore.Annotations;
using System.Security.Claims;

namespace Lefarma.API.Features.Rh.SolicitudesPersonal;

[Route("api/solicitudes-personal")]
[ApiController]
[EndpointGroupName("SolicitudesPersonal")]
public class SolicitudPersonalController : ControllerBase
{
    private readonly ISolicitudPersonalService _service;
    private readonly ISolicitudPersonalFirmasService _firmasService;
    private readonly ITipoSolicitudService _tipoSolicitudService;

    public SolicitudPersonalController(
        ISolicitudPersonalService service,
        ISolicitudPersonalFirmasService firmasService,
        ITipoSolicitudService tipoSolicitudService)
    {
        _service = service;
        _firmasService = firmasService;
        _tipoSolicitudService = tipoSolicitudService;
    }

    private int GetUserId() =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    private bool TienePermiso(string permiso) =>
        User.Claims.Any(c => c.Type == "permission" && c.Value == permiso);

    [HttpGet]
    [SwaggerOperation(Summary = "Obtener solicitudes de personal con filtros")]
    public async Task<IActionResult> GetAll([FromQuery] SolicitudPersonalRequest? query)
    {
        if (query == null)
            query = new SolicitudPersonalRequest();

        var puedeVerTodas = TienePermiso("solicitud_personal.puede_ver_todas");
        var rolesUsuario = User.Claims
            .Where(c => c.Type == ClaimTypes.Role)
            .Select(c => int.TryParse(c.Value, out var r) ? r : 0)
            .Where(r => r > 0)
            .ToList();

        var result = await _service.GetAllAsync(query, GetUserId(), rolesUsuario, puedeVerTodas);
        return result.ToActionResult(this, data => Ok(new ApiResponse<PagedResult<SolicitudPersonalResponse>>
        { Success = true, Message = "Solicitudes obtenidas exitosamente.", Data = data }));
    }

    [HttpGet("conteo")]
    [SwaggerOperation(Summary = "Contar solicitudes de personal con filtros")]
    public async Task<IActionResult> GetConteo([FromQuery] SolicitudPersonalRequest? query)
    {
        query ??= new SolicitudPersonalRequest();
        query.SoloConteo = true;

        var puedeVerTodas = TienePermiso("solicitud_personal.puede_ver_todas");
        var rolesUsuario = User.Claims
            .Where(c => c.Type == ClaimTypes.Role)
            .Select(c => int.TryParse(c.Value, out var r) ? r : 0)
            .Where(r => r > 0)
            .ToList();

        var result = await _service.GetAllAsync(query, GetUserId(), rolesUsuario, puedeVerTodas);
        return result.ToActionResult(this, data => Ok(new ApiResponse<int>
        { Success = true, Message = "Conteo obtenido exitosamente.", Data = data.TotalCount }));
    }

    [HttpGet("bandeja")]
    [SwaggerOperation(Summary = "Bandeja paginada de solicitudes de personal con resumen")]
    public async Task<IActionResult> GetBandeja([FromQuery] SolicitudPersonalRequest? query)
    {
        query ??= new SolicitudPersonalRequest();

        var puedeVerTodas = TienePermiso("solicitud_personal.puede_ver_todas");
        var rolesUsuario = User.Claims
            .Where(c => c.Type == ClaimTypes.Role)
            .Select(c => int.TryParse(c.Value, out var r) ? r : 0)
            .Where(r => r > 0)
            .ToList();

        var result = await _service.GetBandejaAsync(query, GetUserId(), rolesUsuario, puedeVerTodas);
        return result.ToActionResult(this, data => Ok(new ApiResponse<SolicitudPersonalBandejaResponse>
        { Success = true, Message = "Bandeja de solicitudes obtenida exitosamente.", Data = data }));
    }

    [HttpGet("conteos")]
    [SwaggerOperation(Summary = "Conteos globales de la bandeja de solicitudes de personal")]
    public async Task<IActionResult> GetConteos()
    {
        var puedeVerTodas = TienePermiso("solicitud_personal.puede_ver_todas");
        var rolesUsuario = User.Claims
            .Where(c => c.Type == ClaimTypes.Role)
            .Select(c => int.TryParse(c.Value, out var r) ? r : 0)
            .Where(r => r > 0)
            .ToList();

        var result = await _service.GetConteosAsync(GetUserId(), rolesUsuario, puedeVerTodas);
        return result.ToActionResult(this, data => Ok(new ApiResponse<SolicitudesPersonalConteosResponse>
        { Success = true, Message = "Conteos obtenidos exitosamente.", Data = data }));
    }

    [HttpGet("autorizaciones-incidencias")]
    [SwaggerOperation(Summary = "Incidencias que el usuario ha autorizado en un mes (contadas por el día de la incidencia).")]
    public async Task<IActionResult> GetAutorizacionesIncidencias([FromQuery] int? anio, [FromQuery] int? mes)
    {
        var hoy = DateTime.Now;
        var anioFinal = anio ?? hoy.Year;
        var mesFinal = mes ?? hoy.Month;

        if (anioFinal < 2000 || anioFinal > 2100 || mesFinal < 1 || mesFinal > 12)
        {
            return BadRequest(new ApiResponse<object>
            {
                Success = false,
                Message = "El año debe estar entre 2000 y 2100 y el mes entre 1 y 12."
            });
        }

        var result = await _service.ObtenerAutorizacionesIncidenciasAsync(GetUserId(), anioFinal, mesFinal);
        return result.ToActionResult(this, data => Ok(new ApiResponse<AutorizacionesIncidenciasResponse>
        { Success = true, Message = "Incidencias autorizadas obtenidas exitosamente.", Data = data }));
    }

    [HttpGet("{id}")]
    [SwaggerOperation(Summary = "Obtener solicitud de personal por ID")]
    public async Task<IActionResult> GetById(int id)
    {
        var result = await _service.GetByIdAsync(id);
        return result.ToActionResult(this, data => Ok(new ApiResponse<SolicitudPersonalResponse>
        { Success = true, Message = "Solicitud obtenida exitosamente.", Data = data }));
    }

    [HttpPost]
    [SwaggerOperation(Summary = "Crear nueva solicitud de personal")]
    public async Task<IActionResult> Create([FromBody] CreateSolicitudPersonalRequest request)
    {
        var puedeCrearParaOtro = TienePermiso("solicitud_personal.crear_para_otro");
        var result = await _service.CreateAsync(request, GetUserId(), puedeCrearParaOtro, HttpContext.RequestAborted);
        return result.ToActionResult(this, data => CreatedAtAction(nameof(GetById),
            new { id = data.IdSolicitud },
            new ApiResponse<SolicitudPersonalResponse> { Success = true, Message = "Solicitud creada exitosamente.", Data = data }));
    }

    [HttpPut("{id}")]
    [SwaggerOperation(Summary = "Actualizar solicitud de personal")]
    public async Task<IActionResult> Update(int id, [FromBody] CreateSolicitudPersonalRequest? request)
    {
        if (request == null)
            return BadRequest(new ApiResponse<object> { Success = false, Message = "Datos requeridos" });

        var result = await _service.UpdateAsync(id, request, GetUserId(), HttpContext.RequestAborted);
        return result.ToActionResult(this, data => Ok(new ApiResponse<SolicitudPersonalResponse>
        { Success = true, Message = "Solicitud actualizada exitosamente.", Data = data }));
    }

    [HttpDelete("{id}")]
    [SwaggerOperation(Summary = "Eliminar solicitud de personal (solo sin enviar)")]
    public async Task<IActionResult> Delete(int id)
    {
        var result = await _service.DeleteAsync(id);
        return result.ToActionResult(this, _ => Ok(new ApiResponse<object>
        { Success = true, Message = "Solicitud eliminada exitosamente.", Data = null }));
    }

    [HttpPost("{id}/firmar")]
    [SwaggerOperation(Summary = "Ejecutar acción de workflow sobre una solicitud")]
    public async Task<IActionResult> Firmar(int id, [FromBody] FirmarRequest request)
    {
        var result = await _firmasService.FirmarAsync(id, request, GetUserId());
        return result.ToActionResult(this, data => Ok(new ApiResponse<FirmarResponse>
        { Success = true, Message = data?.Mensaje ?? "", Data = data }));
    }

    [HttpGet("{id}/acciones-disponibles")]
    [SwaggerOperation(Summary = "Obtener acciones disponibles para una solicitud según su estado actual")]
    public async Task<IActionResult> GetAccionesDisponibles(int id)
    {
        var result = await _firmasService.GetAccionesDisponiblesAsync(id, GetUserId());
        return result.ToActionResult(this, data => Ok(new ApiResponse<IEnumerable<AccionDisponibleResponse>>
        { Success = true, Message = "Acciones obtenidas.", Data = data }));
    }

    [HttpGet("{id}/acciones/{idAccion}/metadata")]
    [SwaggerOperation(Summary = "Obtener metadata de una acción para construir modal dinámico")]
    public async Task<IActionResult> GetAccionMetadata(int id, int idAccion)
    {
        var result = await _firmasService.GetAccionMetadataAsync(id, idAccion, GetUserId());
        return result.ToActionResult(this, data => Ok(new ApiResponse<AccionMetadataResponse>
        { Success = true, Message = "Metadata obtenida.", Data = data }));
    }

    [HttpGet("{id}/historial")]
    [SwaggerOperation(Summary = "Obtener historial de transiciones del workflow para una solicitud")]
    public async Task<IActionResult> GetHistorial(int id)
    {
        var result = await _firmasService.GetHistorialAsync(id);
        return result.ToActionResult(this, data => Ok(new ApiResponse<IEnumerable<HistorialWorkflowItemResponse>>
        { Success = true, Message = "Historial obtenido.", Data = data }));
    }

    [HttpGet("tipos-solicitud")]
    [SwaggerOperation(Summary = "Listar tipos de solicitud activos disponibles")]
    public async Task<IActionResult> ListarTipos()
    {
        var result = await _tipoSolicitudService.GetActivosAsync();
        return result.ToActionResult(this, data => Ok(new ApiResponse<IEnumerable<TipoSolicitudResponse>>
        { Success = true, Message = "Tipos de solicitud obtenidos.", Data = data }));
    }

    [HttpGet("limites-solicitudes")]
    [SwaggerOperation(Summary = "Obtener límites de solicitudes del usuario para el periodo actual. Si se envía idUsuario, devuelve los del usuario indicado (requiere ver todas).")]
    public async Task<IActionResult> ObtenerLimitesSolicitudes([FromQuery] int? idUsuario)
    {
        var puedeVerTodas = TienePermiso("solicitud_personal.puede_ver_todas");
        var idActual = GetUserId();
        var idObjetivo = idUsuario ?? idActual;

        var result = await _service.ObtenerLimitesSolicitudesAsync(idActual, idObjetivo, puedeVerTodas);
        return result.ToActionResult(this, data => Ok(new ApiResponse<MisLimitesResponse>
        { Success = true, Message = "Límites obtenidos exitosamente.", Data = data }));
    }

    [HttpGet("calendario")]
    [SwaggerOperation(Summary = "Obtener calendario mensual de solicitudes del usuario autenticado.")]
    public async Task<IActionResult> ObtenerCalendario([FromQuery] CalendarioGlobalRequest request)
    {
        var idUsuario = GetUserId();
        var result = await _service.ObtenerCalendarioAsync(request, idUsuario);
        return result.ToActionResult(this, data => Ok(new ApiResponse<IEnumerable<CalendarioGlobalEvento>>
        { Success = true, Message = "Calendario obtenido exitosamente.", Data = data }));
    }

    [HttpPost("{id}/enviar-director")]
    [Consumes("multipart/form-data")]
    [SwaggerOperation(Summary = "Enviar solicitud al director con PDF")]
    public async Task<IActionResult> EnviarDirector(int id, [FromForm] EnviarDirectorRequest request)
    {
        var result = await _firmasService.EnviarDirectorAsync(id, request, GetUserId());
        return result.ToActionResult(this, data => Ok(new ApiResponse<EnviarDirectorResponse>
        { Success = true, Message = "Solicitud enviada al director.", Data = data }));
    }

    [HttpPost("externo/respuesta")]
    [AllowAnonymous]
    [SwaggerOperation(Summary = "Recibir respuesta del sistema externo")]
    public async Task<IActionResult> RecibirRespuestaExterna([FromBody] RespuestaSolicitudPersonalExternaRequest request)
    {
        var result = await _firmasService.ProcesarRespuestaAsync(request);
        return result.ToActionResult(this, data => Ok(new ApiResponse<RespuestaSolicitudPersonalExternaResponse>
        { Success = true, Message = "Respuesta procesada.", Data = data }));
    }
}
