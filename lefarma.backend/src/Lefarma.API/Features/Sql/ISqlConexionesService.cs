using ErrorOr;
using Lefarma.API.Features.Sql.DTOs;

namespace Lefarma.API.Features.Sql;

public interface ISqlConexionesService
{
    Task<ErrorOr<List<SqlConexionResponse>>> ListarAsync(bool? activo, CancellationToken ct = default);

    Task<ErrorOr<SqlConexionResponse>> ObtenerAsync(long id, CancellationToken ct = default);

    Task<ErrorOr<SqlConexionResponse>> CrearAsync(
        CrearConexionRequest request,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConexionResponse>> ActualizarAsync(
        long id,
        ActualizarConexionRequest request,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConexionResponse>> CambiarEstadoAsync(
        long id,
        bool activo,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<bool>> CambiarColorProyectoAsync(
        CambiarColorProyectoRequest request,
        CancellationToken ct = default);

    Task<ErrorOr<bool>> EliminarAsync(
        long id,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConexionResponse>> GuardarCredencialAsync(
        long idConexion,
        string tipo,
        GuardarCredencialRequest request,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConexionResponse>> EliminarCredencialAsync(
        long idConexion,
        string tipo,
        int? idUsuario,
        CancellationToken ct = default);
}
