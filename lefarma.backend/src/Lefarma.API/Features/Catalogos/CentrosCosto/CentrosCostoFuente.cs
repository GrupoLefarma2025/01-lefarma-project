using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.CentrosCosto;

/// <summary>Catálogo para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.centros-costo</c>).</summary>
public sealed class CentrosCostoFuente : FuenteConsulta<CentroCosto>
{
    public const string PermisoVer = "centros-costo.ver_listado";
    public const string PermisoEditar = "centros-costo.editar";
    public const string PermisoEliminar = "centros-costo.eliminar";

    private readonly ApplicationDbContext _context;

    public CentrosCostoFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idCentroCosto", "ID", TiposColumnaConsulta.Numero, x => x.IdCentroCosto, ordenable: true, filtrable: true);
        Columna("nombre", "Nombre", TiposColumnaConsulta.Texto, x => x.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("limitePresupuesto", "Límite de presupuesto", TiposColumnaConsulta.Moneda, x => x.LimitePresupuesto, ordenable: true, filtrable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idCentroCosto", x => x.IdCentroCosto);
        OrdenPredeterminado("nombre");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.centros-costo";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<CentroCosto> Query() => _context.CentrosCosto;
}
