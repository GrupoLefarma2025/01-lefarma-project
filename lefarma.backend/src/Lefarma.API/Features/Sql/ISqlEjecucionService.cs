using ErrorOr;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Sql.DTOs;

namespace Lefarma.API.Features.Sql;

public sealed record ResultadoLoteSql(
    bool Ok,
    string Mensaje,
    int? FilasAfectadas,
    List<SqlResultadoSetResponse>? Resultados = null,
    List<string>? Mensajes = null);

public interface ISqlEjecucionService
{
    Task<ErrorOr<ResultadoLoteSql>> EjecutarLoteAsync(
        SqlConsulta consulta,
        string sql,
        CancellationToken ct = default);

    Task<ErrorOr<ResultadoLoteSql>> EjecutarLoteEnConexionAsync(
        long idConexion,
        string tipoAcceso,
        string sql,
        CancellationToken ct = default);

    Task<ErrorOr<PruebaConexionResponse>> ProbarConexionAsync(
        long idConexion,
        string tipoAcceso,
        CancellationToken ct = default);

    Task<ErrorOr<ConsultaLecturaResponse>> ConsultarLecturaAsync(
        long idConexion,
        ConsultaLecturaRequest request,
        CancellationToken ct = default);

    Task<ErrorOr<ValidarSintaxisResponse>> ValidarSintaxisAsync(
        long idConexion,
        string? baseDatos,
        string sql,
        CancellationToken ct = default);
}
