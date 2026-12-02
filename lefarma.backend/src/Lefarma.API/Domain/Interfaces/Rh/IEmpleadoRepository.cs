using Lefarma.API.Domain.Entities.Asistencias;

namespace Lefarma.API.Domain.Interfaces.Rh;

public interface IEmpleadoRepository
{

    Task<long?> ResolverNominaPorUsuarioAsync(
        int idUsuario,
        CancellationToken cancellationToken = default);

    Task<Dictionary<int, long>> ResolverNominasPorUsuariosAsync(
        IEnumerable<int> idsUsuarios,
        CancellationToken cancellationToken = default);

    Task<int?> ResolverIdUsuarioPorNominaAsync(
        long nomina,
        CancellationToken cancellationToken = default);

    Task<Dictionary<long, int>> ResolverIdsUsuarioPorNominasAsync(
        IEnumerable<long> nominas,
        CancellationToken cancellationToken = default);

    Task<List<long>> ObtenerNominasSubordinadosAsync(
        long nomina,
        CancellationToken cancellationToken = default);

    Task<Dictionary<int, long>> ResolverNominaDeCadaUsuarioAsync(
        IEnumerable<int> idsUsuarios,
        CancellationToken cancellationToken = default);

    Task<List<int>> ResolverIdsUsuarioPorFiltroEmpleadoAsync(
        string? nombre,
        string? empresa,
        string? departamento,
        string? puesto,
        CancellationToken cancellationToken = default);

    Task<VwEmpleado?> ObtenerEmpleadoPorUsuarioAsync(
        int idUsuario,
        CancellationToken cancellationToken = default);

    Task<Dictionary<int, VwEmpleado>> ObtenerEmpleadosPorUsuariosAsync(
        IEnumerable<int> idsUsuarios,
        CancellationToken cancellationToken = default);

    Task<string?> ObtenerNombreEmpleadoAsync(
    long? nomina = null,
    int? idUsuario = null,
    CancellationToken cancellationToken = default);
}
