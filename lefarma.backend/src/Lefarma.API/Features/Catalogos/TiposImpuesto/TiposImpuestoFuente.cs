using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.TiposImpuesto;

/// <summary>Catálogo para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.tipos-impuesto</c>).</summary>
public sealed class TiposImpuestoFuente : FuenteConsulta<TipoImpuesto>
{
    public const string PermisoVer = "tipos-impuesto.ver_listado";
    public const string PermisoEditar = "tipos-impuesto.editar";
    public const string PermisoEliminar = "tipos-impuesto.eliminar";

    private readonly ApplicationDbContext _context;

    public TiposImpuestoFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idTipoImpuesto", "ID", TiposColumnaConsulta.Numero, x => x.IdTipoImpuesto, ordenable: true, filtrable: true);
        Columna("nombre", "Nombre", TiposColumnaConsulta.Texto, x => x.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("clave", "Clave", TiposColumnaConsulta.Codigo, x => x.Clave, ordenable: true, filtrable: true, buscable: true);
        Columna("tasa", "Tasa", TiposColumnaConsulta.Numero, x => x.Tasa, ordenable: true, filtrable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idTipoImpuesto", x => x.IdTipoImpuesto);
        OrdenPredeterminado("nombre");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.tipos-impuesto";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<TipoImpuesto> Query() => _context.TiposImpuesto;
}
