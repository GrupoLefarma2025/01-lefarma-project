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
public class SqlExploradorController : ControllerBase
{
    private readonly ISqlExploradorService _explorador;
    private readonly ISqlEjecucionService _ejecucion;

    public SqlExploradorController(
        ISqlExploradorService explorador,
        ISqlEjecucionService ejecucion)
    {
        _explorador = explorador;
        _ejecucion = ejecucion;
    }

    [HttpGet("conexiones/{id:long}/explorador/servidor")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Servidor y bases del explorador", Description = "Lista las bases visibles del servidor con la credencial de lectura de la conexión.")]
    [SwaggerResponse(200, "Servidor obtenido", typeof(ApiResponse<ExploradorServidorResponse>))]
    public async Task<IActionResult> ObtenerServidor(long id, CancellationToken ct)
    {
        var result = await _explorador.ObtenerServidorAsync(id, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<ExploradorServidorResponse>
        {
            Success = true,
            Message = "Servidor obtenido exitosamente.",
            Data = data
        }));
    }

    [HttpPost("conexiones/bases")]
    [HasPermission(Permissions.Sql.VerTodas)]
    [SwaggerOperation(Summary = "Listar bases de un servidor con una credencial", Description = "Se usa al crear o editar conexiones para elegir la base de datos principal. No guarda la credencial.")]
    [SwaggerResponse(200, "Bases obtenidas", typeof(ApiResponse<ExploradorServidorResponse>))]
    public async Task<IActionResult> ObtenerBasesConCredenciales(
        [FromBody] ExplorarServidorConexionRequest request,
        CancellationToken ct)
    {
        var result = await _explorador.ObtenerServidorConCredencialesAsync(request, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<ExploradorServidorResponse>
        {
            Success = true,
            Message = "Bases de datos obtenidas exitosamente.",
            Data = data
        }));
    }

    [HttpGet("conexiones/{id:long}/explorador/lista")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Lista de objetos de una categoría", Description = "Ambito base|servidor, base y categoria (tablas, vistas, procedimientos, logins…). Solo lectura, con queries fijas del servidor.")]
    [SwaggerResponse(200, "Lista obtenida", typeof(ApiResponse<ExploradorListaResponse>))]
    public async Task<IActionResult> Listar(
        long id,
        [FromQuery] string ambito,
        [FromQuery] string? baseDatos,
        [FromQuery] string categoria,
        CancellationToken ct)
    {
        var result = await _explorador.ListarAsync(id, ambito, baseDatos, categoria, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<ExploradorListaResponse>
        {
            Success = true,
            Message = "Lista del explorador obtenida exitosamente.",
            Data = data
        }));
    }

    [HttpGet("conexiones/{id:long}/explorador/detalle")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Detalle de un objeto del explorador", Description = "Metadatos y, según el objeto, definición (vistas/procs/funciones/disparadores) o script CREATE (tablas).")]
    [SwaggerResponse(200, "Detalle obtenido", typeof(ApiResponse<ExploradorDetalleResponse>))]
    public async Task<IActionResult> ObtenerDetalle(
        long id,
        [FromQuery] string ambito,
        [FromQuery] string? baseDatos,
        [FromQuery] string categoria,
        [FromQuery] string? esquema,
        [FromQuery] string? nombre,
        [FromQuery] long? objectId,
        CancellationToken ct)
    {
        var result = await _explorador.ObtenerDetalleAsync(id, ambito, baseDatos, categoria, esquema, nombre, objectId, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<ExploradorDetalleResponse>
        {
            Success = true,
            Message = "Detalle del explorador obtenido exitosamente.",
            Data = data
        }));
    }

    [HttpGet("conexiones/{id:long}/explorador/{baseDatos}/catalogo")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Catálogo completo de una base para autocompletar", Description = "Esquemas, objetos y columnas de la base. Se cachea 2 minutos en el servidor; refrescar=true lo recalcula.")]
    [SwaggerResponse(200, "Catálogo obtenido", typeof(ApiResponse<SqlCatalogoResponse>))]
    public async Task<IActionResult> ObtenerCatalogo(
        long id,
        string baseDatos,
        [FromQuery] bool refrescar,
        CancellationToken ct)
    {
        var result = await _explorador.ObtenerCatalogoAsync(id, baseDatos, refrescar, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<SqlCatalogoResponse>
        {
            Success = true,
            Message = "Catálogo SQL obtenido exitosamente.",
            Data = data
        }));
    }

    [HttpPost("conexiones/{id:long}/validar-sintaxis")]
    [HasPermission(Permissions.Sql.Ver)]
    [SwaggerOperation(Summary = "Validar sintaxis T-SQL sin ejecutar", Description = "Usa SET PARSEONLY con la credencial de lectura: no ejecuta nada, solo reporta errores de sintaxis con su línea.")]
    [SwaggerResponse(200, "Validación completada", typeof(ApiResponse<ValidarSintaxisResponse>))]
    public async Task<IActionResult> ValidarSintaxis(
        long id,
        [FromBody] ValidarSintaxisRequest request,
        CancellationToken ct)
    {
        var result = await _ejecucion.ValidarSintaxisAsync(id, request.BaseDatos, request.Sql, ct);

        return result.ToActionResult(this, data => Ok(new ApiResponse<ValidarSintaxisResponse>
        {
            Success = true,
            Message = data.Valido ? "La sintaxis es válida." : "La sintaxis tiene errores.",
            Data = data
        }));
    }
}
