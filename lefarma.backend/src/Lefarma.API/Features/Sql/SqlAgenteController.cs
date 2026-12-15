using System.Security.Claims;
using ErrorOr;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Shared.Authorization;
using Lefarma.API.Shared.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Swashbuckle.AspNetCore.Annotations;

namespace Lefarma.API.Features.Sql;

[ApiController]
[Route("api/sql-agente")]
[EndpointGroupName("Sql")]
[Authorize]
public class SqlAgenteController : ControllerBase
{
    private readonly ISqlConexionesService _conexiones;
    private readonly ISqlBandejaService _bandeja;
    private readonly ISqlEjecucionService _ejecucion;
    private readonly ISqlMemoriaService _memoria;

    public SqlAgenteController(
        ISqlConexionesService conexiones,
        ISqlBandejaService bandeja,
        ISqlEjecucionService ejecucion,
        ISqlMemoriaService memoria)
    {
        _conexiones = conexiones;
        _bandeja = bandeja;
        _ejecucion = ejecucion;
        _memoria = memoria;
    }

    [HttpGet("yo")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: identidad de la API key", Description = "Devuelve el usuario dueño de la API key personal (X-API-Key lfk_…).")]
    public IActionResult Yo()
        => Ok(new { idUsuario = IdUsuario, nombre = Autor });

    [HttpGet("conexiones")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: listar conexiones SQL", Description = "Requiere X-API-Key personal y el permiso sql.ver del dueño. Nunca devuelve credenciales.")]
    [SwaggerResponse(200, "Conexiones obtenidas", typeof(List<SqlConexionResponse>))]
    public async Task<IActionResult> ListarConexiones(CancellationToken ct)
        => Resultado(await _conexiones.ListarAsync(activo: true, ct));

    [HttpPost("conexiones/{id:long}/consultar-lectura")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: consulta de solo lectura", Description = "Solo SELECT/WITH con la credencial de lectura, transacción revertida y tope de filas. Exige propósito. Se guarda en las consultas aprendidas y el historial del dueño.")]
    [SwaggerResponse(200, "Resultado de la lectura", typeof(ConsultaLecturaResponse))]
    [SwaggerResponse(400, "SQL no es de solo lectura o faltan datos")]
    public async Task<IActionResult> ConsultarLectura(
        long id,
        [FromBody] ConsultaLecturaRequest request,
        CancellationToken ct)
    {
        var result = await _ejecucion.ConsultarLecturaAsync(id, request, ct);
        if (!result.IsError)
        {
            await _memoria.RegistrarLecturaAsync(IdUsuario, id, request, result.Value, ct);
        }

        return Resultado(result);
    }

    [HttpGet("bandeja")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: listar la bandeja del dueño de la API key")]
    [SwaggerResponse(200, "Bandeja obtenida", typeof(List<SqlConsultaResumenResponse>))]
    public async Task<IActionResult> ListarBandeja(
        [FromQuery] string? estado,
        [FromQuery] string? buscar,
        CancellationToken ct)
        => Resultado(await _bandeja.ListarAsync(new FiltrosBandeja
        {
            Estado = estado,
            Buscar = buscar,
            IdUsuarioDueno = IdUsuario
        }, ct));

    [HttpGet("bandeja/{id:long}")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: obtener una consulta propia con versiones y mensajes")]
    [SwaggerResponse(200, "Consulta obtenida", typeof(SqlConsultaDetalleResponse))]
    [SwaggerResponse(404, "Consulta no encontrada o de otro usuario")]
    public async Task<IActionResult> ObtenerConsulta(long id, CancellationToken ct)
        => Resultado(await _bandeja.ObtenerAsync(id, IdUsuario, ct));

    [HttpPost("bandeja")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "API agente: dejar una consulta en la bandeja", Description = "Exige rollback o el motivo de no tenerlo. No ejecuta nada: queda pendiente para la persona.")]
    [SwaggerResponse(200, "Consulta creada en bandeja", typeof(SqlConsultaDetalleResponse))]
    [SwaggerResponse(400, "Datos inválidos")]
    [SwaggerResponse(409, "Ya existe una consulta pendiente igual")]
    public async Task<IActionResult> CrearConsulta([FromBody] CrearConsultaRequest request, CancellationToken ct)
        => Resultado(await _bandeja.CrearAsync(request, Autor, IdUsuario, ct));

    [HttpPut("bandeja/{id:long}/sql")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "API agente: guardar una versión nueva del SQL", Description = "Solo consultas propias y pendientes. Requiere versionEsperada.")]
    [SwaggerResponse(200, "Versión guardada", typeof(SqlConsultaDetalleResponse))]
    [SwaggerResponse(409, "Conflicto de versión o estado no pendiente")]
    public async Task<IActionResult> ActualizarSql(
        long id,
        [FromBody] ActualizarConsultaSqlRequest request,
        CancellationToken ct)
        => Resultado(await _bandeja.ActualizarSqlAsync(id, request, Autor, IdUsuario, ct));

    [HttpPut("bandeja/{id:long}/rollback")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "API agente: guardar el rollback o el motivo de no tenerlo")]
    [SwaggerResponse(200, "Rollback guardado", typeof(SqlConsultaDetalleResponse))]
    public async Task<IActionResult> EstablecerRollback(
        long id,
        [FromBody] EstablecerRollbackRequest request,
        CancellationToken ct)
        => Resultado(await _bandeja.EstablecerRollbackAsync(id, request, Autor, IdUsuario, ct));

    [HttpPost("bandeja/{id:long}/mensajes")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: responder en el hilo de una consulta propia")]
    [SwaggerResponse(200, "Mensaje agregado", typeof(SqlConsultaMensajeResponse))]
    public async Task<IActionResult> AgregarMensaje(
        long id,
        [FromBody] AgregarMensajeRequest request,
        CancellationToken ct)
        => Resultado(await _bandeja.AgregarMensajeAsync(id, request, Autor, true, IdUsuario, ct));

    [HttpPost("bandeja/{id:long}/archivar")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "API agente: archivar una consulta propia")]
    [SwaggerResponse(200, "Consulta archivada", typeof(SqlConsultaDetalleResponse))]
    public async Task<IActionResult> Archivar(
        long id,
        [FromBody] ArchivarConsultaRequest? request,
        CancellationToken ct)
        => Resultado(await _bandeja.ArchivarAsync(id, request ?? new ArchivarConsultaRequest(), IdUsuario, ct));

    [HttpPost("bandeja/importar")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "API agente: importar consultas de la bandeja anterior como historial", Description = "Conserva código, estado, versiones y mensajes; no ejecuta nada. Omite los códigos que ya existen. Máximo 500 por lote.")]
    [SwaggerResponse(200, "Importación terminada", typeof(ImportarBandejaResponse))]
    public async Task<IActionResult> ImportarBandeja([FromBody] ImportarBandejaRequest request, CancellationToken ct)
        => Resultado(await _memoria.ImportarBandejaAsync(request, IdUsuario, ct));

    [HttpGet("conocimiento")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: buscar en el conocimiento general de las bases", Description = "Busca por palabras en objeto, título y contenido. Filtros opcionales: baseDatos y tipo.")]
    [SwaggerResponse(200, "Resultados", typeof(List<SqlConocimientoResumenResponse>))]
    public async Task<IActionResult> BuscarConocimiento(
        [FromQuery] string? q,
        [FromQuery] string? baseDatos,
        [FromQuery] string? tipo,
        [FromQuery] int maximo = 20,
        CancellationToken ct = default)
        => Ok(await _memoria.BuscarConocimientoAsync(q, baseDatos, tipo, maximo, ct));

    [HttpGet("conocimiento/{id:long}")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: obtener una ficha de conocimiento con sus versiones")]
    [SwaggerResponse(200, "Ficha obtenida", typeof(SqlConocimientoResponse))]
    [SwaggerResponse(404, "No existe")]
    public async Task<IActionResult> ObtenerConocimiento(long id, CancellationToken ct)
        => Resultado(await _memoria.ObtenerConocimientoAsync(id, ct));

    [HttpGet("conocimiento/objeto")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: obtener la ficha de un objeto", Description = "Clave: tipo + baseDatos + esquema + objeto.")]
    [SwaggerResponse(200, "Ficha obtenida", typeof(SqlConocimientoResponse))]
    [SwaggerResponse(404, "No existe")]
    public async Task<IActionResult> ObtenerConocimientoPorObjeto(
        [FromQuery] string tipo,
        [FromQuery] string? baseDatos,
        [FromQuery] string? esquema,
        [FromQuery] string objeto,
        CancellationToken ct)
        => Resultado(await _memoria.ObtenerConocimientoPorObjetoAsync(tipo, baseDatos, esquema, objeto, ct));

    [HttpPost("conocimiento")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "API agente: registrar o actualizar conocimiento general", Description = "Si el contenido cambia se guarda una versión nueva y la anterior queda en el historial con su autor.")]
    [SwaggerResponse(200, "Ficha guardada", typeof(SqlConocimientoResponse))]
    [SwaggerResponse(400, "Datos inválidos")]
    public async Task<IActionResult> RegistrarConocimiento([FromBody] RegistrarConocimientoRequest request, CancellationToken ct)
        => Resultado(await _memoria.RegistrarConocimientoAsync(request, IdUsuario, ct));

    [HttpPost("conocimiento/relaciones")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "API agente: conectar dos fichas de conocimiento", Description = "Tipos: relacionada, usa, alimenta, fk, documenta. Si la conexión ya existe la devuelve sin duplicarla.")]
    [SwaggerResponse(200, "Conexión", typeof(SqlConocimientoRelacionResponse))]
    public async Task<IActionResult> CrearRelacion([FromBody] CrearRelacionConocimientoRequest request, CancellationToken ct)
        => Resultado(await _memoria.CrearRelacionAsync(request, IdUsuario, ct));

    [HttpPost("conocimiento/relaciones/{id:long}/quitar")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "API agente: quitar una conexión manual entre fichas", Description = "El motivo es obligatorio y queda en el historial de quien la quita.")]
    [SwaggerResponse(200, "Conexión quitada", typeof(SqlConocimientoRelacionResponse))]
    public async Task<IActionResult> QuitarRelacion(long id, [FromBody] QuitarRelacionConocimientoRequest request, CancellationToken ct)
        => Resultado(await _memoria.QuitarRelacionAsync(id, request.Motivo, IdUsuario, ct));

    [HttpPost("consultas-aprendidas/parecidas")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: consultas aprendidas parecidas a un SQL", Description = "Compara tablas e identificadores con las consultas del dueño de la API key; devuelve las de parecido ≥ 0.2.")]
    [SwaggerResponse(200, "Consultas parecidas", typeof(List<SqlConsultaParecidaResponse>))]
    public async Task<IActionResult> BuscarConsultasParecidas([FromBody] ConsultasParecidasRequest request, CancellationToken ct)
        => Ok(await _memoria.BuscarConsultasParecidasAsync(IdUsuario, request, ct));

    [HttpPut("consultas-aprendidas/{id:long}")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: corregir título, propósito o etiquetas de una consulta aprendida propia", Description = "El SQL no cambia: es la identidad de la consulta.")]
    [SwaggerResponse(200, "Consulta", typeof(SqlConsultaAprendidaResponse))]
    [SwaggerResponse(404, "No existe o no es tuya")]
    public async Task<IActionResult> ActualizarConsultaAprendida(
        long id,
        [FromBody] ActualizarConsultaAprendidaRequest request,
        CancellationToken ct)
        => Resultado(await _memoria.ActualizarConsultaAprendidaAsync(id, request, IdUsuario, ct));

    [HttpGet("consultas-aprendidas")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: consultas de lectura aprendidas del dueño de la API key")]
    [SwaggerResponse(200, "Consultas", typeof(List<SqlConsultaAprendidaResponse>))]
    public async Task<IActionResult> ListarConsultasAprendidas(
        [FromQuery] string? buscar,
        [FromQuery] string? baseDatos,
        [FromQuery] int maximo = 50,
        CancellationToken ct = default)
        => Ok(await _memoria.ListarConsultasAprendidasAsync(IdUsuario, buscar, baseDatos, maximo, ct));

    [HttpGet("bitacora")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: historial del dueño de la API key")]
    [SwaggerResponse(200, "Historial", typeof(List<SqlBitacoraResponse>))]
    public async Task<IActionResult> ListarBitacora(
        [FromQuery] string? tipo,
        [FromQuery] string? buscar,
        [FromQuery] int maximo = 50,
        CancellationToken ct = default)
        => Ok(await _memoria.ListarBitacoraAsync(IdUsuario, tipo, buscar, maximo, ct));

    [HttpPost("bitacora")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "API agente: registrar un evento en el historial propio", Description = "Tipos: lectura, resultado, snapshot, cambio, drift, evento, bandeja. Un evento idéntico no se duplica.")]
    [SwaggerResponse(200, "Evento guardado", typeof(SqlBitacoraResponse))]
    public async Task<IActionResult> RegistrarBitacora([FromBody] RegistrarBitacoraRequest request, CancellationToken ct)
        => Resultado(await _memoria.RegistrarBitacoraAsync(request, IdUsuario, ct));

    [HttpPost("memoria/importar")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "API agente: importar memoria (conocimiento, consultas e historial)", Description = "Idempotente por hash: repetir el mismo lote no duplica nada. Máximo 500 elementos por lote.")]
    [SwaggerResponse(200, "Importación terminada", typeof(ImportarMemoriaResponse))]
    public async Task<IActionResult> ImportarMemoria([FromBody] ImportarMemoriaRequest request, CancellationToken ct)
        => Resultado(await _memoria.ImportarMemoriaAsync(request, IdUsuario, ct));

    private int IdUsuario
        => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    private string Autor
        => string.IsNullOrWhiteSpace(User.Identity?.Name) ? $"Usuario {IdUsuario}" : User.Identity.Name;

    private IActionResult Resultado<T>(ErrorOr<T> result)
    {
        if (!result.IsError)
        {
            return Ok(result.Value);
        }

        var error = result.FirstError;
        return error.Type switch
        {
            ErrorType.Unauthorized => Unauthorized(new { error = error.Description }),
            ErrorType.Forbidden => StatusCode(StatusCodes.Status403Forbidden, new { error = error.Description }),
            ErrorType.NotFound => NotFound(new { error = error.Description }),
            ErrorType.Validation => BadRequest(new { error = error.Description }),
            ErrorType.Conflict => Conflict(new { error = error.Description }),
            ErrorType.Failure => UnprocessableEntity(new { error = error.Description }),
            _ => StatusCode(StatusCodes.Status500InternalServerError, new { error = "No se pudo completar la operación." })
        };
    }
}
