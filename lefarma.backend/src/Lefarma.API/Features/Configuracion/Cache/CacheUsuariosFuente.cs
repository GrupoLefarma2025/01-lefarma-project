using ErrorOr;
using Lefarma.API.Domain.Entities.Auth;
using Lefarma.API.Features.Auth;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Configuracion.Cache;

public sealed class CacheUsuariosFuente : FuenteConsulta<Usuario>
{
    private const string ColumnaIdUsuario = "idUsuario";
    private const string ColumnaUltimaLimpieza = "ultimaLimpieza";

    private readonly AsokamDbContext _asokam;
    private readonly ICacheUsuariosService _cache;
    private readonly IReadOnlyCollection<int> _conectados;

    public CacheUsuariosFuente(AsokamDbContext asokam, ICacheUsuariosService cache, ISseService sse)
    {
        _asokam = asokam;
        _cache = cache;
        _conectados = sse.GetConnectedUserIds();

        Columna(ColumnaIdUsuario, "ID", TiposColumnaConsulta.Numero, u => u.IdUsuario, ordenable: true, filtrable: true);
        Columna("nombreCompleto", "Usuario", TiposColumnaConsulta.Texto, u => u.NombreCompleto ?? u.SamAccountName ?? "Usuario " + u.IdUsuario, ordenable: true, filtrable: true, buscable: true);
        Columna("samAccountName", "Cuenta", TiposColumnaConsulta.Codigo, u => u.SamAccountName, ordenable: true, filtrable: true, buscable: true);
        Columna("correo", "Correo", TiposColumnaConsulta.Texto, u => u.Correo, ordenable: true, filtrable: true, buscable: true);
        Columna("conectado", "Conexión", TiposColumnaConsulta.Booleano, u => _conectados.Contains(u.IdUsuario), ordenable: true, filtrable: true);
        Columna(ColumnaUltimaLimpieza, "Última limpieza personal", TiposColumnaConsulta.Json, u => null);

        RowKey(ColumnaIdUsuario, u => u.IdUsuario);
        OrdenPredeterminado("nombreCompleto");
        TamanoPredeterminado = 20;
    }

    public override string Clave => "configuracion.cache-usuarios";

    public override string PermisoLectura => Permissions.Configuracion.Update;

    public override IQueryable<Usuario> Query()
        => _asokam.Usuarios.Where(u => u.EsActivo && !u.EsAnonimo && !u.EsRobot);

    public override async Task<ErrorOr<ConsultaResultado>> EjecutarAsync(
        ConsultaRequest request,
        IReadOnlySet<string> permisosUsuario,
        CancellationToken ct = default)
    {
        var resultado = await base.EjecutarAsync(request, permisosUsuario, ct);
        if (resultado.IsError)
        {
            return resultado;
        }

        var porUsuario = resultado.Value.Filas
            .Where(fila => fila.ContainsKey(ColumnaUltimaLimpieza))
            .ToDictionary(fila => (int)fila[ColumnaIdUsuario]!);
        var ultimas = await _cache.ObtenerUltimasPersonalesAsync(porUsuario.Keys, ct);

        foreach (var (idUsuario, limpieza) in ultimas)
        {
            porUsuario[idUsuario][ColumnaUltimaLimpieza] = limpieza;
        }

        return resultado;
    }
}
