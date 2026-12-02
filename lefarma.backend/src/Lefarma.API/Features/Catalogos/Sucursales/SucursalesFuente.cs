using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.Sucursales;

/// <summary>Catálogo para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.sucursales</c>).</summary>
public sealed class SucursalesFuente : FuenteConsulta<Sucursal>
{
    public const string PermisoVer = "sucursales.ver_listado";
    public const string PermisoEditar = "sucursales.editar";
    public const string PermisoEliminar = "sucursales.eliminar";

    private readonly ApplicationDbContext _context;

    public SucursalesFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idSucursal", "ID", TiposColumnaConsulta.Numero, x => x.IdSucursal, ordenable: true, filtrable: true);
        Columna("idEmpresa", "ID de empresa", TiposColumnaConsulta.Numero, x => x.IdEmpresa, filtrable: true);
        Columna("empresa", "Empresa", TiposColumnaConsulta.Texto, x => x.Empresa != null ? x.Empresa.Nombre : null, ordenable: true, filtrable: true);
        Columna("nombre", "Nombre", TiposColumnaConsulta.Texto, x => x.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("clave", "Clave", TiposColumnaConsulta.Codigo, x => x.Clave, ordenable: true, filtrable: true, buscable: true);
        Columna("claveContable", "Clave contable", TiposColumnaConsulta.Codigo, x => x.ClaveContable, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("direccion", "Dirección", TiposColumnaConsulta.Texto, x => x.Direccion, ordenable: true, filtrable: true);
        Columna("ciudad", "Ciudad", TiposColumnaConsulta.Texto, x => x.Ciudad, ordenable: true, filtrable: true, buscable: true);
        Columna("entidad", "Entidad", TiposColumnaConsulta.Texto, x => x.Estado, ordenable: true, filtrable: true);
        Columna("codigoPostal", "Código postal", TiposColumnaConsulta.Codigo, x => x.CodigoPostal, ordenable: true, filtrable: true);
        Columna("telefono", "Teléfono", TiposColumnaConsulta.Codigo, x => x.Telefono, ordenable: true, filtrable: true);
        Columna("latitud", "Latitud", TiposColumnaConsulta.Numero, x => x.Latitud, ordenable: true);
        Columna("longitud", "Longitud", TiposColumnaConsulta.Numero, x => x.Longitud, ordenable: true);
        Columna("numeroEmpleados", "Empleados", TiposColumnaConsulta.Numero, x => x.NumeroEmpleados, ordenable: true, filtrable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idSucursal", x => x.IdSucursal);
        OrdenPredeterminado("nombre");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.sucursales";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<Sucursal> Query() => _context.Sucursales;
}
