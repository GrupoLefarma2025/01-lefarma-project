using ErrorOr;
using Lefarma.API.Features.Configuracion;
using Lefarma.API.Features.Sql.DTOs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Swashbuckle.AspNetCore.Annotations;

namespace Lefarma.API.Features.Sql;

[ApiController]
[Route("api/sql-agente")]
[EndpointGroupName("Sql")]
[AllowAnonymous]
public class SqlAgenteController : ControllerBase
{
    private const string EncabezadoApiKey = "X-API-Key";
    private const string ClaveBandeja = "sql.bandeja";
    private const string ClaveLectura = "sql.lectura";

    private readonly IIntegracionApiKeyService _apiKeyService;
    private readonly ISqlConexionesService _conexiones;
    private readonly ISqlBandejaService _bandeja;
    private readonly ISqlEjecucionService _ejecucion;

    public SqlAgenteController(
        IIntegracionApiKeyService apiKeyService,
        ISqlConexionesService conexiones,
        ISqlBandejaService bandeja,
        ISqlEjecucionService ejecucion)
    {
        _apiKeyService = apiKeyService;
        _conexiones = conexiones;
        _bandeja = bandeja;
        _ejecucion = ejecucion;
    }

    [HttpGet("conexiones")]
    [SwaggerOperation(Summary = "API agente: listar conexiones SQL", Description = "Requiere X-API-Key con alcance sql.bandeja o sql.lectura. Nunca devuelve credenciales: solo metadatos y si cada acceso existe.")]
    [SwaggerResponse(200, "Conexiones obtenidas", typeof(List<SqlConexionResponse>))]
    [SwaggerResponse(401, "API key inválida o sin alcance")]
    public async Task<IActionResult> ListarConexiones(CancellationToken ct)
    {
        var autenticacion = await AutenticarAsync(ClaveBandeja, ct);
        if (autenticacion.IsError)
        {
            return ResultadoExterno(autenticacion.Errors);
        }

        var result = await _conexiones.ListarAsync(activo: true, ct);

        return ResultadoExterno(result);
    }

    [HttpPost("conexiones/{id:long}/consultar-lectura")]
    [SwaggerOperation(Summary = "API agente: consulta de solo lectura", Description = "Requiere X-API-Key con alcance sql.lectura. Solo SELECT/WITH con la credencial de lectura, transacción revertida y tope de filas. Exige propósito.")]
    [SwaggerResponse(200, "Resultado de la lectura", typeof(ConsultaLecturaResponse))]
    [SwaggerResponse(400, "SQL no es de solo lectura o faltan datos")]
    [SwaggerResponse(401, "API key inválida o sin alcance")]
    public async Task<IActionResult> ConsultarLectura(
        long id,
        [FromBody] ConsultaLecturaRequest request,
        CancellationToken ct)
    {
        var autenticacion = await AutenticarAsync(ClaveLectura, ct);
        if (autenticacion.IsError)
        {
            return ResultadoExterno(autenticacion.Errors);
        }

        var result = await _ejecucion.ConsultarLecturaAsync(id, request, ct);

        return ResultadoExterno(result);
    }

    [HttpPost("bandeja")]
    [SwaggerOperation(Summary = "API agente: dejar una consulta en la bandeja", Description = "Requiere X-API-Key con alcance sql.bandeja. Exige rollback o el motivo de no tenerlo. No ejecuta nada: queda pendiente para la persona.")]
    [SwaggerResponse(200, "Consulta creada en bandeja", typeof(SqlConsultaDetalleResponse))]
    [SwaggerResponse(400, "Datos inválidos")]
    [SwaggerResponse(401, "API key inválida o sin alcance")]
    [SwaggerResponse(409, "Ya existe una consulta pendiente igual")]
    public async Task<IActionResult> CrearConsulta([FromBody] CrearConsultaRequest request, CancellationToken ct)
    {
        var autenticacion = await AutenticarAsync(ClaveBandeja, ct);
        if (autenticacion.IsError)
        {
            return ResultadoExterno(autenticacion.Errors);
        }

        var result = await _bandeja.CrearAsync(request, autenticacion.Value.Nombre, null, ct);

        return ResultadoExterno(result);
    }

    [HttpGet("bandeja")]
    [SwaggerOperation(Summary = "API agente: listar la bandeja")]
    [SwaggerResponse(200, "Bandeja obtenida", typeof(List<SqlConsultaResumenResponse>))]
    [SwaggerResponse(401, "API key inválida o sin alcance")]
    public async Task<IActionResult> ListarBandeja(
        [FromQuery] string? estado,
        [FromQuery] string? buscar,
        CancellationToken ct)
    {
        var autenticacion = await AutenticarAsync(ClaveBandeja, ct);
        if (autenticacion.IsError)
        {
            return ResultadoExterno(autenticacion.Errors);
        }

        var result = await _bandeja.ListarAsync(new FiltrosBandeja
        {
            Estado = estado,
            Buscar = buscar
        }, ct);

        return ResultadoExterno(result);
    }

    [HttpGet("bandeja/{id:long}")]
    [SwaggerOperation(Summary = "API agente: obtener una consulta con versiones y mensajes")]
    [SwaggerResponse(200, "Consulta obtenida", typeof(SqlConsultaDetalleResponse))]
    [SwaggerResponse(401, "API key inválida o sin alcance")]
    [SwaggerResponse(404, "Consulta no encontrada")]
    public async Task<IActionResult> ObtenerConsulta(long id, CancellationToken ct)
    {
        var autenticacion = await AutenticarAsync(ClaveBandeja, ct);
        if (autenticacion.IsError)
        {
            return ResultadoExterno(autenticacion.Errors);
        }

        var result = await _bandeja.ObtenerAsync(id, ct);

        return ResultadoExterno(result);
    }

    [HttpPut("bandeja/{id:long}/sql")]
    [SwaggerOperation(Summary = "API agente: guardar una versión nueva del SQL", Description = "Solo consultas pendientes. Requiere versionEsperada.")]
    [SwaggerResponse(200, "Versión guardada", typeof(SqlConsultaDetalleResponse))]
    [SwaggerResponse(401, "API key inválida o sin alcance")]
    [SwaggerResponse(409, "Conflicto de versión o estado no pendiente")]
    public async Task<IActionResult> ActualizarSql(
        long id,
        [FromBody] ActualizarConsultaSqlRequest request,
        CancellationToken ct)
    {
        var autenticacion = await AutenticarAsync(ClaveBandeja, ct);
        if (autenticacion.IsError)
        {
            return ResultadoExterno(autenticacion.Errors);
        }

        var result = await _bandeja.ActualizarSqlAsync(id, request, autenticacion.Value.Nombre, null, ct);

        return ResultadoExterno(result);
    }

    [HttpPut("bandeja/{id:long}/rollback")]
    [SwaggerOperation(Summary = "API agente: guardar el rollback o el motivo de no tenerlo")]
    [SwaggerResponse(200, "Rollback guardado", typeof(SqlConsultaDetalleResponse))]
    [SwaggerResponse(401, "API key inválida o sin alcance")]
    public async Task<IActionResult> EstablecerRollback(
        long id,
        [FromBody] EstablecerRollbackRequest request,
        CancellationToken ct)
    {
        var autenticacion = await AutenticarAsync(ClaveBandeja, ct);
        if (autenticacion.IsError)
        {
            return ResultadoExterno(autenticacion.Errors);
        }

        var result = await _bandeja.EstablecerRollbackAsync(id, request, autenticacion.Value.Nombre, null, ct);

        return ResultadoExterno(result);
    }

    [HttpPost("bandeja/{id:long}/mensajes")]
    [SwaggerOperation(Summary = "API agente: responder en el hilo de la consulta")]
    [SwaggerResponse(200, "Mensaje agregado", typeof(SqlConsultaMensajeResponse))]
    [SwaggerResponse(401, "API key inválida o sin alcance")]
    public async Task<IActionResult> AgregarMensaje(
        long id,
        [FromBody] AgregarMensajeRequest request,
        CancellationToken ct)
    {
        var autenticacion = await AutenticarAsync(ClaveBandeja, ct);
        if (autenticacion.IsError)
        {
            return ResultadoExterno(autenticacion.Errors);
        }

        var result = await _bandeja.AgregarMensajeAsync(id, request, autenticacion.Value.Nombre, true, null, ct);

        return ResultadoExterno(result);
    }

    private async Task<ErrorOr<IntegracionAutenticada>> AutenticarAsync(string claveRequerida, CancellationToken ct)
    {
        var apiKey = Request.Headers[EncabezadoApiKey].FirstOrDefault();
        var autenticacion = await _apiKeyService.AutenticarAsync(
            string.IsNullOrWhiteSpace(apiKey) ? null : apiKey,
            ct);
        if (autenticacion.IsError)
        {
            return autenticacion.Errors;
        }

        if (!IntegracionLlaves.ClavePermitida(autenticacion.Value.ClavesPermitidas, claveRequerida))
        {
            return Error.Unauthorized(
                "Integracion.ClaveNoPermitida",
                $"El cliente de integración no tiene el alcance '{claveRequerida}'.");
        }

        return autenticacion.Value;
    }

    private IActionResult ResultadoExterno<T>(ErrorOr<T> result)
    {
        if (!result.IsError)
        {
            return Ok(result.Value);
        }

        return ResultadoExterno(result.Errors);
    }

    private IActionResult ResultadoExterno(List<Error> errores)
    {
        var error = errores[0];

        return error.Type switch
        {
            ErrorType.Unauthorized => Unauthorized(new { error = error.Description }),
            ErrorType.NotFound => NotFound(new { error = error.Description }),
            ErrorType.Validation => BadRequest(new { error = error.Description }),
            ErrorType.Conflict => Conflict(new { error = error.Description }),
            _ => StatusCode(
                StatusCodes.Status500InternalServerError,
                new { error = "No se pudo completar la operación." })
        };
    }
}
