using ErrorOr;

namespace Lefarma.API.Shared.Consultas;

public interface IFuenteConsulta
{
    string Clave { get; }

    string PermisoLectura { get; }

    ConsultaEsquema Esquema { get; }

    Task<ErrorOr<ConsultaResultado>> EjecutarAsync(
        ConsultaRequest request,
        IReadOnlySet<string> permisosUsuario,
        CancellationToken ct = default);
}
