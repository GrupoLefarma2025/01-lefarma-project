using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.TiposGasto;

/// <summary>Catálogo para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.tipos-gasto</c>).</summary>
public sealed class TiposGastoFuente : FuenteConsulta<TipoGasto>
{
    public const string PermisoVer = "tipos-gasto.ver_listado";
    public const string PermisoEditar = "tipos-gasto.editar";
    public const string PermisoEliminar = "tipos-gasto.eliminar";

    private readonly ApplicationDbContext _context;

    public TiposGastoFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idTipoGasto", "ID", TiposColumnaConsulta.Numero, x => x.IdTipoGasto, ordenable: true, filtrable: true);
        Columna("nombre", "Nombre", TiposColumnaConsulta.Texto, x => x.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("clave", "Clave", TiposColumnaConsulta.Codigo, x => x.Clave, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("requiereComprobacionPago", "Comprobación de pago", TiposColumnaConsulta.Booleano, x => x.RequiereComprobacionPago, ordenable: true, filtrable: true);
        Columna("requiereComprobacionGasto", "Comprobación de gasto", TiposColumnaConsulta.Booleano, x => x.RequiereComprobacionGasto, ordenable: true, filtrable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idTipoGasto", x => x.IdTipoGasto);
        OrdenPredeterminado("nombre");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.tipos-gasto";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<TipoGasto> Query() => _context.TiposGasto;
}
