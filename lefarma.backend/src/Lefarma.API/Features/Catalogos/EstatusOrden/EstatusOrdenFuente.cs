using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.EstatusOrden;

/// <summary>Catálogo para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.estatus-orden</c>).</summary>
public sealed class EstatusOrdenFuente : FuenteConsulta<Lefarma.API.Domain.Entities.Catalogos.EstatusOrden>
{
    public const string PermisoVer = "estatus-orden.ver_listado";

    private readonly ApplicationDbContext _context;

    public EstatusOrdenFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idEstatusOrden", "ID", TiposColumnaConsulta.Numero, x => x.IdEstatusOrden, ordenable: true, filtrable: true);
        Columna("nombre", "Nombre", TiposColumnaConsulta.Texto, x => x.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("siguienteEstatusId", "Siguiente estatus (ID)", TiposColumnaConsulta.Numero, x => x.SiguienteEstatusId, filtrable: true);
        Columna("siguienteEstatus", "Siguiente estatus", TiposColumnaConsulta.Texto, x => x.SiguienteEstatus != null ? x.SiguienteEstatus.Nombre : null, ordenable: true, filtrable: true);
        Columna("requiereAccion", "Requiere acción", TiposColumnaConsulta.Booleano, x => x.RequiereAccion, ordenable: true, filtrable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);

        RowKey("idEstatusOrden", x => x.IdEstatusOrden);
        OrdenPredeterminado("idEstatusOrden");
        TamanoPredeterminado = 20;
    }

    public override string Clave => "catalogos.estatus-orden";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<Lefarma.API.Domain.Entities.Catalogos.EstatusOrden> Query() => _context.EstatusOrden;
}
