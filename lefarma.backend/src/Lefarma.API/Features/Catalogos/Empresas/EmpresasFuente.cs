using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.Empresas;

/// <summary>Catálogo para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.empresas</c>).</summary>
public sealed class EmpresasFuente : FuenteConsulta<Empresa>
{
    public const string PermisoVer = "empresas.ver_listado";
    public const string PermisoEditar = "empresas.editar";
    public const string PermisoEliminar = "empresas.eliminar";

    private readonly ApplicationDbContext _context;

    public EmpresasFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idEmpresa", "ID", TiposColumnaConsulta.Numero, x => x.IdEmpresa, ordenable: true, filtrable: true);
        Columna("nombre", "Nombre", TiposColumnaConsulta.Texto, x => x.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("clave", "Clave", TiposColumnaConsulta.Codigo, x => x.Clave, ordenable: true, filtrable: true, buscable: true);
        Columna("razonSocial", "Razón social", TiposColumnaConsulta.Texto, x => x.RazonSocial, ordenable: true, filtrable: true, buscable: true);
        Columna("rfc", "RFC", TiposColumnaConsulta.Codigo, x => x.RFC, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("direccion", "Dirección", TiposColumnaConsulta.Texto, x => x.Direccion, ordenable: true, filtrable: true);
        Columna("colonia", "Colonia", TiposColumnaConsulta.Texto, x => x.Colonia, ordenable: true, filtrable: true);
        Columna("ciudad", "Ciudad", TiposColumnaConsulta.Texto, x => x.Ciudad, ordenable: true, filtrable: true, buscable: true);
        Columna("entidad", "Entidad", TiposColumnaConsulta.Texto, x => x.Estado, ordenable: true, filtrable: true);
        Columna("codigoPostal", "Código postal", TiposColumnaConsulta.Codigo, x => x.CodigoPostal, ordenable: true, filtrable: true);
        Columna("telefono", "Teléfono", TiposColumnaConsulta.Codigo, x => x.Telefono, ordenable: true, filtrable: true);
        Columna("email", "Correo", TiposColumnaConsulta.Texto, x => x.Email, ordenable: true, filtrable: true, buscable: true);
        Columna("paginaWeb", "Página web", TiposColumnaConsulta.Texto, x => x.PaginaWeb, ordenable: true, filtrable: true);
        Columna("numeroEmpleados", "Empleados", TiposColumnaConsulta.Numero, x => x.NumeroEmpleados, ordenable: true, filtrable: true);
        Columna("puedeSeleccionarEmpresas", "Selecciona empresas", TiposColumnaConsulta.Booleano, x => x.PuedeSeleccionarEmpresas, ordenable: true, filtrable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idEmpresa", x => x.IdEmpresa);
        OrdenPredeterminado("nombre");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.empresas";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<Empresa> Query() => _context.Empresas;
}
