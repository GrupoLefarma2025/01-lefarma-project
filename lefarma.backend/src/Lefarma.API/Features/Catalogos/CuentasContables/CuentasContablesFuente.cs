using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.CuentasContables;

/// <summary>Catálogo para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.cuentas-contables</c>).</summary>
public sealed class CuentasContablesFuente : FuenteConsulta<CuentaContable>
{
    public const string PermisoVer = "cuentas-contables.ver_listado";
    public const string PermisoEditar = "cuentas-contables.editar";
    public const string PermisoEliminar = "cuentas-contables.eliminar";

    private readonly ApplicationDbContext _context;

    public CuentasContablesFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idCuentaContable", "ID", TiposColumnaConsulta.Numero, x => x.IdCuentaContable, ordenable: true, filtrable: true);
        Columna("cuenta", "Cuenta", TiposColumnaConsulta.Codigo, x => x.Cuenta, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("nivel1", "Nivel 1", TiposColumnaConsulta.Codigo, x => x.Nivel1, ordenable: true, filtrable: true);
        Columna("nivel2", "Nivel 2", TiposColumnaConsulta.Codigo, x => x.Nivel2, ordenable: true, filtrable: true);
        Columna("idEmpresa", "ID de empresa", TiposColumnaConsulta.Numero, x => x.IdEmpresa, filtrable: true);
        Columna("empresa", "Empresa", TiposColumnaConsulta.Texto, x => x.Empresa != null ? x.Empresa.Nombre : null, ordenable: true, filtrable: true);
        Columna("centroCostoId", "ID de centro de costo", TiposColumnaConsulta.Numero, x => x.CentroCostoId, filtrable: true);
        Columna("centroCosto", "Centro de costo", TiposColumnaConsulta.Texto, x => x.CentroCosto != null ? x.CentroCosto.Nombre : null, ordenable: true, filtrable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idCuentaContable", x => x.IdCuentaContable);
        OrdenPredeterminado("cuenta");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.cuentas-contables";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<CuentaContable> Query() => _context.CuentasContables;
}
