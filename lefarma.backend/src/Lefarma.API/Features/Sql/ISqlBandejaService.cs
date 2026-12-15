using ErrorOr;
using Lefarma.API.Features.Sql.DTOs;

namespace Lefarma.API.Features.Sql;

public sealed class FiltrosBandeja
{
    public string? Estado { get; set; }

    public string? Buscar { get; set; }

    public string? Proyecto { get; set; }

    public string? Riesgo { get; set; }

    public string? TipoCambio { get; set; }

    public long? IdConexion { get; set; }

    public string? Ambiente { get; set; }

    public bool SoloActualizaciones { get; set; }

    public int? IdUsuarioDueno { get; set; }
}

public interface ISqlBandejaService
{
    Task<ErrorOr<List<SqlConsultaResumenResponse>>> ListarAsync(
        FiltrosBandeja filtros,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaDetalleResponse>> ObtenerAsync(long id, int? idUsuarioDueno, CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaDetalleResponse>> CrearAsync(
        CrearConsultaRequest request,
        string? solicitanteDefecto,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaDetalleResponse>> ActualizarSqlAsync(
        long id,
        ActualizarConsultaSqlRequest request,
        string autor,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaDetalleResponse>> EstablecerRollbackAsync(
        long id,
        EstablecerRollbackRequest request,
        string autor,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaDetalleResponse>> RestaurarVersionAsync(
        long id,
        int numeroVersion,
        RestaurarVersionRequest request,
        string autor,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaMensajeResponse>> AgregarMensajeAsync(
        long id,
        AgregarMensajeRequest request,
        string autor,
        bool esAgente,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaDetalleResponse>> EjecutarAsync(
        long id,
        string autor,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaDetalleResponse>> EjecutarRollbackAsync(
        long id,
        string autor,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaDetalleResponse>> ArchivarAsync(
        long id,
        ArchivarConsultaRequest request,
        int? idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaDetalleResponse>> CancelarAsync(
        long id,
        CancelarConsultaRequest request,
        int? idUsuario,
        CancellationToken ct = default);
}
