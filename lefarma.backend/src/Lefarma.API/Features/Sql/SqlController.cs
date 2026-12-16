using System.Security.Claims;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Shared.Authorization;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Extensions;
using Lefarma.API.Shared.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Swashbuckle.AspNetCore.Annotations;

namespace Lefarma.API.Features.Sql;

[ApiController]
[Route("api/sql")]
[EndpointGroupName("Sql")]
[Authorize]
public class SqlController : ControllerBase
{
    private readonly ISqlConexionesService _conexiones;
    private readonly ISqlBandejaService _bandeja;
    private readonly ISqlEjecucionService _ejecucion;
    private readonly ISqlMemoriaService _memoria;

    public SqlController(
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

    [HttpGet("conexiones")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Listar conexiones SQL", Description = "Incluye el estado de las 2 credenciales (lectura y ejecución) sin usuario ni contraseña en claro; solo el usuario enmascarado.")]
    [SwaggerResponse(200, "Conexiones obtenidas", typeof(ApiResponse<List<SqlConexionResponse>>))]
    [SwaggerResponse(403, "Sin permiso sql.ver")]
    public async Task<IActionResult> ListarConexiones([FromQuery] bool? activo, CancellationToken ct)
    {
        var result = await _conexiones.ListarAsync(activo, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<List<SqlConexionResponse>>
        {
            Success = true,
            Message = "Conexiones SQL obtenidas exitosamente.",
            Data = data
        }));
    }

    [HttpGet("conexiones/{id:long}")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Obtener conexión SQL")]
    [SwaggerResponse(200, "Conexión obtenida", typeof(ApiResponse<SqlConexionResponse>))]
    [SwaggerResponse(404, "Conexión no encontrada")]
    public async Task<IActionResult> ObtenerConexion(long id, CancellationToken ct)
    {
        var result = await _conexiones.ObtenerAsync(id, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConexionResponse>
        {
            Success = true,
            Message = "Conexión SQL obtenida exitosamente.",
            Data = data
        }));
    }

    [HttpPost("conexiones")]
    [HasPermission(Permissions.Sql.VerTodas)]
    [SwaggerOperation(Summary = "Crear conexión SQL", Description = "Alta el servidor, la base de datos principal y el ambiente. Las credenciales se capturan aparte en la bóveda cifrada.")]
    [SwaggerResponse(200, "Conexión creada", typeof(ApiResponse<SqlConexionResponse>))]
    [SwaggerResponse(400, "Datos inválidos")]
    [SwaggerResponse(409, "El nombre ya existe")]
    public async Task<IActionResult> CrearConexion([FromBody] CrearConexionRequest request, CancellationToken ct)
    {
        var result = await _conexiones.CrearAsync(request, ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConexionResponse>
        {
            Success = true,
            Message = "Conexión SQL creada exitosamente.",
            Data = data
        }));
    }

    [HttpPut("conexiones/{id:long}")]
    [HasPermission(Permissions.Sql.VerTodas)]
    [SwaggerOperation(Summary = "Actualizar conexión SQL")]
    [SwaggerResponse(200, "Conexión actualizada", typeof(ApiResponse<SqlConexionResponse>))]
    [SwaggerResponse(404, "Conexión no encontrada")]
    public async Task<IActionResult> ActualizarConexion(
        long id,
        [FromBody] ActualizarConexionRequest request,
        CancellationToken ct)
    {
        var result = await _conexiones.ActualizarAsync(id, request, ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConexionResponse>
        {
            Success = true,
            Message = "Conexión SQL actualizada exitosamente.",
            Data = data
        }));
    }

    [HttpPost("conexiones/{id:long}/cambiar-estado")]
    [HasPermission(Permissions.Sql.VerTodas)]
    [SwaggerOperation(Summary = "Activar o desactivar una conexión SQL")]
    [SwaggerResponse(200, "Estado actualizado", typeof(ApiResponse<SqlConexionResponse>))]
    [SwaggerResponse(404, "Conexión no encontrada")]
    public async Task<IActionResult> CambiarEstadoConexion(
        long id,
        [FromBody] CambiarEstadoConexionRequest request,
        CancellationToken ct)
    {
        var result = await _conexiones.CambiarEstadoAsync(id, request.Activo, ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConexionResponse>
        {
            Success = true,
            Message = "Estado de la conexión SQL actualizado exitosamente.",
            Data = data
        }));
    }

    [HttpPut("proyectos/color")]
    [HasPermission(Permissions.Sql.VerTodas)]
    [SwaggerOperation(Summary = "Cambiar el color de un proyecto", Description = "El color identifica a todas las conexiones del proyecto. Sin color, se quita el que tenía.")]
    [SwaggerResponse(200, "Color actualizado", typeof(ApiResponse<object>))]
    [SwaggerResponse(400, "Datos inválidos")]
    [SwaggerResponse(404, "Ninguna conexión tiene ese proyecto")]
    public async Task<IActionResult> CambiarColorProyecto(
        [FromBody] CambiarColorProyectoRequest request,
        CancellationToken ct)
    {
        var result = await _conexiones.CambiarColorProyectoAsync(request, ct);

        return result.ToActionResult(this, _ => Ok(new ApiResponse<object>
        {
            Success = true,
            Message = "Color del proyecto actualizado exitosamente.",
            Data = null
        }));
    }

    [HttpDelete("conexiones/{id:long}")]
    [HasPermission(Permissions.Sql.VerTodas)]
    [SwaggerOperation(Summary = "Eliminar conexión SQL", Description = "Borra la conexión y sus 2 credenciales de la bóveda. Las consultas de la bandeja conservan su historial, pero las pendientes de esta conexión ya no se podrán ejecutar.")]
    [SwaggerResponse(200, "Conexión eliminada", typeof(ApiResponse<object>))]
    [SwaggerResponse(404, "Conexión no encontrada")]
    public async Task<IActionResult> EliminarConexion(long id, CancellationToken ct)
    {
        var result = await _conexiones.EliminarAsync(id, ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, _ => Ok(new ApiResponse<object>
        {
            Success = true,
            Message = "Conexión SQL eliminada exitosamente.",
            Data = null
        }));
    }

    [HttpPut("conexiones/{id:long}/credenciales/{tipo}")]
    [HasPermission(Permissions.Sql.VerTodas)]
    [SwaggerOperation(Summary = "Guardar credencial en la bóveda", Description = "Tipo: lectura o ejecucion. Usuario y contraseña se cifran (AES-GCM) antes de guardarse y nunca se devuelven en claro. Si la contraseña viene vacía en una edición, se conserva la guardada.")]
    [SwaggerResponse(200, "Credencial guardada", typeof(ApiResponse<SqlConexionResponse>))]
    [SwaggerResponse(400, "Datos inválidos")]
    [SwaggerResponse(404, "Conexión no encontrada")]
    public async Task<IActionResult> GuardarCredencial(
        long id,
        string tipo,
        [FromBody] GuardarCredencialRequest request,
        CancellationToken ct)
    {
        var result = await _conexiones.GuardarCredencialAsync(id, tipo, request, ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConexionResponse>
        {
            Success = true,
            Message = "Credencial SQL guardada en la bóveda.",
            Data = data
        }));
    }

    [HttpDelete("conexiones/{id:long}/credenciales/{tipo}")]
    [HasPermission(Permissions.Sql.VerTodas)]
    [SwaggerOperation(Summary = "Borrar credencial de la bóveda")]
    [SwaggerResponse(200, "Credencial borrada", typeof(ApiResponse<SqlConexionResponse>))]
    [SwaggerResponse(404, "Conexión no encontrada")]
    public async Task<IActionResult> EliminarCredencial(long id, string tipo, CancellationToken ct)
    {
        var result = await _conexiones.EliminarCredencialAsync(id, tipo, ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConexionResponse>
        {
            Success = true,
            Message = "Credencial SQL eliminada de la bóveda.",
            Data = data
        }));
    }

    [HttpPost("conexiones/{id:long}/probar/{tipo}")]
    [HasPermission(Permissions.Sql.VerTodas)]
    [SwaggerOperation(Summary = "Probar conexión con una credencial", Description = "Abre la conexión con la credencial indicada (lectura o ejecucion) y ejecuta SELECT 1. Nunca devuelve el usuario ni la contraseña.")]
    [SwaggerResponse(200, "Resultado de la prueba", typeof(ApiResponse<PruebaConexionResponse>))]
    public async Task<IActionResult> ProbarConexion(long id, string tipo, CancellationToken ct)
    {
        var result = await _ejecucion.ProbarConexionAsync(id, tipo, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<PruebaConexionResponse>
        {
            Success = true,
            Message = data.Ok ? "Prueba de conexión correcta." : "La prueba de conexión no se completó.",
            Data = data
        }));
    }

    [HttpPost("conexiones/{id:long}/consultar-lectura")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Consulta de solo lectura", Description = "Ejecuta un SELECT/WITH con la credencial de lectura, en transacción revertida y con tope de filas. Exige propósito.")]
    [SwaggerResponse(200, "Resultado de la lectura", typeof(ApiResponse<ConsultaLecturaResponse>))]
    [SwaggerResponse(400, "SQL no es de solo lectura o faltan datos")]
    public async Task<IActionResult> ConsultarLectura(
        long id,
        [FromBody] ConsultaLecturaRequest request,
        CancellationToken ct)
    {
        var result = await _ejecucion.ConsultarLecturaAsync(id, request, ct);
        if (!result.IsError && ObtenerIdUsuario() is { } idUsuario)
        {
            await _memoria.RegistrarLecturaAsync(idUsuario, id, request, result.Value, ct);
        }

        return result.ToActionResult(this, data => Ok(new ApiResponse<ConsultaLecturaResponse>
        {
            Success = true,
            Message = "Consulta de lectura ejecutada exitosamente.",
            Data = data
        }));
    }

    [HttpGet("bandeja")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Listar la bandeja del agente", Description = "Encabezados sin el SQL completo. Filtros: estado, buscar, proyecto, riesgo, tipoCambio, idConexion, ambiente, soloActualizaciones.")]
    [SwaggerResponse(200, "Bandeja obtenida", typeof(ApiResponse<List<SqlConsultaResumenResponse>>))]
    public async Task<IActionResult> ListarBandeja(
        [FromQuery] string? estado,
        [FromQuery] string? buscar,
        [FromQuery] string? proyecto,
        [FromQuery] string? riesgo,
        [FromQuery] string? tipoCambio,
        [FromQuery] long? idConexion,
        [FromQuery] string? ambiente,
        [FromQuery] bool soloActualizaciones,
        CancellationToken ct)
    {
        var result = await _bandeja.ListarAsync(new FiltrosBandeja
        {
            Estado = estado,
            Buscar = buscar,
            Proyecto = proyecto,
            Riesgo = riesgo,
            TipoCambio = tipoCambio,
            IdConexion = idConexion,
            Ambiente = ambiente,
            SoloActualizaciones = soloActualizaciones,
            IdUsuarioDueno = ObtenerIdUsuario() ?? 0
        }, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<List<SqlConsultaResumenResponse>>
        {
            Success = true,
            Message = "Bandeja del agente obtenida exitosamente.",
            Data = data
        }));
    }

    [HttpGet("bandeja/{id:long}")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Obtener una consulta de la bandeja con SQL, versiones y mensajes")]
    [SwaggerResponse(200, "Consulta obtenida", typeof(ApiResponse<SqlConsultaDetalleResponse>))]
    [SwaggerResponse(404, "Consulta no encontrada")]
    public async Task<IActionResult> ObtenerConsulta(long id, CancellationToken ct)
    {
        var result = await _bandeja.ObtenerAsync(id, ObtenerIdUsuario() ?? 0, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaDetalleResponse>
        {
            Success = true,
            Message = "Consulta de la bandeja obtenida exitosamente.",
            Data = data
        }));
    }

    [HttpPost("bandeja")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "Dejar una consulta en la bandeja (manual)", Description = "Exige rollback o el motivo de no tenerlo. Queda pendiente hasta que una persona con sql.ejecutar la ejecute.")]
    [SwaggerResponse(200, "Consulta creada en bandeja", typeof(ApiResponse<SqlConsultaDetalleResponse>))]
    [SwaggerResponse(400, "Datos inválidos")]
    [SwaggerResponse(409, "Ya existe una consulta pendiente igual")]
    public async Task<IActionResult> CrearConsulta([FromBody] CrearConsultaRequest request, CancellationToken ct)
    {
        var result = await _bandeja.CrearAsync(request, ObtenerAutor(), ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaDetalleResponse>
        {
            Success = true,
            Message = "Consulta creada en la bandeja.",
            Data = data
        }));
    }

    [HttpPut("bandeja/{id:long}/sql")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "Guardar una versión nueva del SQL", Description = "Solo consultas pendientes. Requiere versionEsperada (control de concurrencia).")]
    [SwaggerResponse(200, "Versión guardada", typeof(ApiResponse<SqlConsultaDetalleResponse>))]
    [SwaggerResponse(409, "Conflicto de versión o estado no pendiente")]
    public async Task<IActionResult> ActualizarSql(
        long id,
        [FromBody] ActualizarConsultaSqlRequest request,
        CancellationToken ct)
    {
        var result = await _bandeja.ActualizarSqlAsync(id, request, ObtenerAutor(), ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaDetalleResponse>
        {
            Success = true,
            Message = "Nueva versión del SQL guardada.",
            Data = data
        }));
    }

    [HttpPut("bandeja/{id:long}/rollback")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "Guardar el rollback o el motivo de no tenerlo")]
    [SwaggerResponse(200, "Rollback guardado", typeof(ApiResponse<SqlConsultaDetalleResponse>))]
    public async Task<IActionResult> EstablecerRollback(
        long id,
        [FromBody] EstablecerRollbackRequest request,
        CancellationToken ct)
    {
        var result = await _bandeja.EstablecerRollbackAsync(id, request, ObtenerAutor(), ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaDetalleResponse>
        {
            Success = true,
            Message = "Rollback guardado.",
            Data = data
        }));
    }

    [HttpPost("bandeja/{id:long}/restaurar-version/{numero:int}")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "Restaurar una versión anterior como versión nueva")]
    [SwaggerResponse(200, "Versión restaurada", typeof(ApiResponse<SqlConsultaDetalleResponse>))]
    public async Task<IActionResult> RestaurarVersion(
        long id,
        int numero,
        [FromBody] RestaurarVersionRequest request,
        CancellationToken ct)
    {
        var result = await _bandeja.RestaurarVersionAsync(id, numero, request, ObtenerAutor(), ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaDetalleResponse>
        {
            Success = true,
            Message = "Versión restaurada.",
            Data = data
        }));
    }

    [HttpPost("bandeja/{id:long}/mensajes")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Escribir en el hilo de la consulta")]
    [SwaggerResponse(200, "Mensaje agregado", typeof(ApiResponse<SqlConsultaMensajeResponse>))]
    public async Task<IActionResult> AgregarMensaje(
        long id,
        [FromBody] AgregarMensajeRequest request,
        CancellationToken ct)
    {
        var result = await _bandeja.AgregarMensajeAsync(id, request, ObtenerAutor(), false, ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaMensajeResponse>
        {
            Success = true,
            Message = "Mensaje agregado.",
            Data = data
        }));
    }

    [HttpPost("bandeja/{id:long}/ejecutar")]
    [HasPermission(Permissions.Sql.Ejecutar)]
    [SwaggerOperation(Summary = "Ejecutar la consulta de la bandeja", Description = "Solo personas con sql.ejecutar. Usa la credencial de ejecución de la bóveda, descifrada solo en el servidor. El resultado queda registrado en la consulta y en su hilo.")]
    [SwaggerResponse(200, "Ejecución registrada", typeof(ApiResponse<SqlConsultaDetalleResponse>))]
    [SwaggerResponse(409, "La consulta no está pendiente ni en error")]
    public async Task<IActionResult> Ejecutar(long id, CancellationToken ct)
    {
        var idUsuario = ObtenerIdUsuario();
        var result = await _bandeja.EjecutarAsync(id, ObtenerAutor(), idUsuario, ct);
        if (!result.IsError && idUsuario is { } usuario)
        {
            await _memoria.RegistrarEjecucionBandejaAsync(usuario, result.Value, false, ct);
        }

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaDetalleResponse>
        {
            Success = true,
            Message = "Ejecución registrada.",
            Data = data
        }));
    }

    [HttpPost("bandeja/{id:long}/ejecutar-rollback")]
    [HasPermission(Permissions.Sql.Ejecutar)]
    [SwaggerOperation(Summary = "Ejecutar el rollback de una consulta ya ejecutada")]
    [SwaggerResponse(200, "Rollback registrado", typeof(ApiResponse<SqlConsultaDetalleResponse>))]
    public async Task<IActionResult> EjecutarRollback(long id, CancellationToken ct)
    {
        var idUsuario = ObtenerIdUsuario();
        var result = await _bandeja.EjecutarRollbackAsync(id, ObtenerAutor(), idUsuario, ct);
        if (!result.IsError && idUsuario is { } usuario)
        {
            await _memoria.RegistrarEjecucionBandejaAsync(usuario, result.Value, true, ct);
        }

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaDetalleResponse>
        {
            Success = true,
            Message = "Rollback registrado.",
            Data = data
        }));
    }

    [HttpPost("bandeja/{id:long}/archivar")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "Archivar una consulta de la bandeja")]
    [SwaggerResponse(200, "Consulta archivada", typeof(ApiResponse<SqlConsultaDetalleResponse>))]
    public async Task<IActionResult> Archivar(
        long id,
        [FromBody] ArchivarConsultaRequest? request,
        CancellationToken ct)
    {
        var result = await _bandeja.ArchivarAsync(id, request ?? new ArchivarConsultaRequest(), ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaDetalleResponse>
        {
            Success = true,
            Message = "Consulta archivada.",
            Data = data
        }));
    }

    [HttpPost("bandeja/{id:long}/cancelar")]
    [HasPermission(Permissions.Sql.Gestionar)]
    [SwaggerOperation(Summary = "Cancelar una consulta de la bandeja")]
    [SwaggerResponse(200, "Consulta cancelada", typeof(ApiResponse<SqlConsultaDetalleResponse>))]
    public async Task<IActionResult> Cancelar(
        long id,
        [FromBody] CancelarConsultaRequest request,
        CancellationToken ct)
    {
        var result = await _bandeja.CancelarAsync(id, request, ObtenerIdUsuario(), ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConsultaDetalleResponse>
        {
            Success = true,
            Message = "Consulta cancelada.",
            Data = data
        }));
    }

    [HttpGet("consultas-aprendidas")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Mis consultas de lectura aprendidas", Description = "Las del usuario en sesión, desde la pantalla o desde su API key.")]
    [SwaggerResponse(200, "Consultas obtenidas", typeof(ApiResponse<List<SqlConsultaAprendidaResponse>>))]
    public async Task<IActionResult> ListarConsultasAprendidas(
        [FromQuery] string? buscar,
        [FromQuery] string? baseDatos,
        [FromQuery] int maximo = 200,
        CancellationToken ct = default)
        => Ok(new ApiResponse<List<SqlConsultaAprendidaResponse>>
        {
            Success = true,
            Message = "Consultas aprendidas obtenidas exitosamente.",
            Data = await _memoria.ListarConsultasAprendidasAsync(ObtenerIdUsuario() ?? 0, buscar, baseDatos, maximo, ct)
        });

    [HttpGet("bitacora")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Mi historial SQL", Description = "Lecturas, resultados y eventos registrados por el usuario en sesión.")]
    [SwaggerResponse(200, "Historial obtenido", typeof(ApiResponse<List<SqlBitacoraResponse>>))]
    public async Task<IActionResult> ListarBitacora(
        [FromQuery] string? tipo,
        [FromQuery] string? buscar,
        [FromQuery] int maximo = 200,
        CancellationToken ct = default)
        => Ok(new ApiResponse<List<SqlBitacoraResponse>>
        {
            Success = true,
            Message = "Historial obtenido exitosamente.",
            Data = await _memoria.ListarBitacoraAsync(ObtenerIdUsuario() ?? 0, tipo, buscar, maximo, ct)
        });

    [HttpGet("conocimiento")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Buscar en el conocimiento general de las bases")]
    [SwaggerResponse(200, "Resultados", typeof(ApiResponse<List<SqlConocimientoResumenResponse>>))]
    public async Task<IActionResult> BuscarConocimiento(
        [FromQuery] string? q,
        [FromQuery] string? baseDatos,
        [FromQuery] string? tipo,
        [FromQuery] int maximo = 50,
        CancellationToken ct = default)
        => Ok(new ApiResponse<List<SqlConocimientoResumenResponse>>
        {
            Success = true,
            Message = "Conocimiento obtenido exitosamente.",
            Data = await _memoria.BuscarConocimientoAsync(q, baseDatos, tipo, maximo, ct)
        });

    [HttpGet("conocimiento/grafo")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Grafo del conocimiento", Description = "Todas las fichas activas como nodos y sus conexiones: manuales (las crean los agentes) y automáticas (una ficha menciona a otra).")]
    [SwaggerResponse(200, "Grafo", typeof(ApiResponse<SqlConocimientoGrafoResponse>))]
    public async Task<IActionResult> ObtenerGrafo(CancellationToken ct)
        => Ok(new ApiResponse<SqlConocimientoGrafoResponse>
        {
            Success = true,
            Message = "Grafo obtenido exitosamente.",
            Data = await _memoria.ObtenerGrafoAsync(ct)
        });

    [HttpGet("conocimiento/{id:long}")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Obtener una ficha de conocimiento con sus versiones")]
    [SwaggerResponse(200, "Ficha obtenida", typeof(ApiResponse<SqlConocimientoResponse>))]
    [SwaggerResponse(404, "No existe")]
    public async Task<IActionResult> ObtenerConocimiento(long id, CancellationToken ct)
    {
        var result = await _memoria.ObtenerConocimientoAsync(id, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlConocimientoResponse>
        {
            Success = true,
            Message = "Ficha obtenida exitosamente.",
            Data = data
        }));
    }

    private int? ObtenerIdUsuario()
        => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) && id > 0
            ? id
            : null;

    private string ObtenerAutor()
    {
        var nombre = User.Identity?.Name;
        if (!string.IsNullOrWhiteSpace(nombre))
        {
            return nombre;
        }

        var id = ObtenerIdUsuario();
        return id.HasValue ? $"Usuario {id.Value}" : "Usuario";
    }
}
