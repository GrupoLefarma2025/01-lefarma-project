using ErrorOr;
using Lefarma.API.Features.Sql.DTOs;

namespace Lefarma.API.Features.Sql;

public interface ISqlExploradorService
{
    Task<ErrorOr<ExploradorServidorResponse>> ObtenerServidorAsync(
        long idConexion,
        CancellationToken ct = default);

    Task<ErrorOr<ExploradorServidorResponse>> ObtenerServidorConCredencialesAsync(
        ExplorarServidorConexionRequest request,
        CancellationToken ct = default);

    Task<ErrorOr<ExploradorListaResponse>> ListarAsync(
        long idConexion,
        string ambito,
        string? baseDatos,
        string categoria,
        CancellationToken ct = default);

    Task<ErrorOr<ExploradorDetalleResponse>> ObtenerDetalleAsync(
        long idConexion,
        string ambito,
        string? baseDatos,
        string categoria,
        string? esquema,
        string? nombre,
        long? objectId,
        CancellationToken ct = default);

    Task<ErrorOr<SqlCatalogoResponse>> ObtenerCatalogoAsync(
        long idConexion,
        string baseDatos,
        bool refrescar = false,
        CancellationToken ct = default);
}
