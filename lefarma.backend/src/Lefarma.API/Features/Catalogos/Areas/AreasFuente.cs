using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.Areas;

/// <summary>Catálogo para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.areas</c>).</summary>
public sealed class AreasFuente : FuenteConsulta<Area>
{
    public const string PermisoVer = "areas.ver_listado";
    public const string PermisoEditar = "areas.editar";
    public const string PermisoEliminar = "areas.eliminar";

    private readonly ApplicationDbContext _context;

    public AreasFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idArea", "ID", TiposColumnaConsulta.Numero, x => x.IdArea, ordenable: true, filtrable: true);
        Columna("idEmpresa", "ID de empresa", TiposColumnaConsulta.Numero, x => x.IdEmpresa, filtrable: true);
        Columna("empresa", "Empresa", TiposColumnaConsulta.Texto, x => x.Empresa != null ? x.Empresa.Nombre : null, ordenable: true, filtrable: true);
        Columna("nombre", "Nombre", TiposColumnaConsulta.Texto, x => x.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("clave", "Clave", TiposColumnaConsulta.Codigo, x => x.Clave, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("idSupervisorResponsable", "Supervisor (ID)", TiposColumnaConsulta.Numero, x => x.IdSupervisorResponsable, ordenable: true, filtrable: true);
        Columna("numeroEmpleados", "Empleados", TiposColumnaConsulta.Numero, x => x.NumeroEmpleados, ordenable: true, filtrable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idArea", x => x.IdArea);
        OrdenPredeterminado("nombre");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.areas";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<Area> Query() => _context.Areas;
}
