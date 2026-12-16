using ErrorOr;
using Lefarma.API.Features.Sql.DTOs;

namespace Lefarma.API.Features.Sql;

public interface ISqlMemoriaService
{
    Task<List<SqlConocimientoResumenResponse>> BuscarConocimientoAsync(
        string? terminos,
        string? baseDatos,
        string? tipo,
        int maximo,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConocimientoResponse>> ObtenerConocimientoAsync(long idConocimiento, CancellationToken ct = default);

    Task<ErrorOr<SqlConocimientoResponse>> ObtenerConocimientoPorObjetoAsync(
        string tipo,
        string? baseDatos,
        string? esquema,
        string objeto,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConocimientoResponse>> RegistrarConocimientoAsync(
        RegistrarConocimientoRequest request,
        int idUsuario,
        CancellationToken ct = default);

    Task<List<SqlConsultaAprendidaResponse>> ListarConsultasAprendidasAsync(
        int? idUsuario,
        string? buscar,
        string? baseDatos,
        int maximo,
        CancellationToken ct = default);

    Task RegistrarLecturaAsync(
        int idUsuario,
        long idConexion,
        ConsultaLecturaRequest request,
        ConsultaLecturaResponse respuesta,
        CancellationToken ct = default);

    Task RegistrarEjecucionBandejaAsync(
        int idUsuario,
        SqlConsultaDetalleResponse consulta,
        bool esRollback,
        CancellationToken ct = default);

    Task<List<SqlBitacoraResponse>> ListarBitacoraAsync(
        int? idUsuario,
        string? tipo,
        string? buscar,
        int maximo,
        CancellationToken ct = default);

    Task<ErrorOr<SqlBitacoraResponse>> RegistrarBitacoraAsync(
        RegistrarBitacoraRequest request,
        int idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<ImportarMemoriaResponse>> ImportarMemoriaAsync(
        ImportarMemoriaRequest request,
        int idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<ImportarBandejaResponse>> ImportarBandejaAsync(
        ImportarBandejaRequest request,
        int idUsuario,
        CancellationToken ct = default);

    Task<List<SqlUsuarioConDatosResponse>> UsuariosConDatosAsync(CancellationToken ct = default);

    Task<SqlConocimientoGrafoResponse> ObtenerGrafoAsync(CancellationToken ct = default);

    Task<ErrorOr<SqlConocimientoRelacionResponse>> CrearRelacionAsync(
        CrearRelacionConocimientoRequest request,
        int idUsuario,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConocimientoRelacionResponse>> QuitarRelacionAsync(
        long idRelacion,
        string? motivo,
        int idUsuario,
        CancellationToken ct = default);

    Task<List<SqlConsultaParecidaResponse>> BuscarConsultasParecidasAsync(
        int idUsuario,
        ConsultasParecidasRequest request,
        CancellationToken ct = default);

    Task<ErrorOr<SqlConsultaAprendidaResponse>> ActualizarConsultaAprendidaAsync(
        long idConsultaAprendida,
        ActualizarConsultaAprendidaRequest request,
        int idUsuario,
        CancellationToken ct = default);
}
