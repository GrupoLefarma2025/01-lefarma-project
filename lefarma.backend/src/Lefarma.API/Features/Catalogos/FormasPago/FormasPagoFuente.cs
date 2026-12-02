using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.FormasPago;

/// <summary>Catálogo para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.formas-pago</c>).</summary>
public sealed class FormasPagoFuente : FuenteConsulta<FormaPago>
{
    public const string PermisoVer = "formas-pago.ver_listado";
    public const string PermisoEditar = "formas-pago.editar";
    public const string PermisoEliminar = "formas-pago.eliminar";

    private readonly ApplicationDbContext _context;

    public FormasPagoFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idFormaPago", "ID", TiposColumnaConsulta.Numero, x => x.IdFormaPago, ordenable: true, filtrable: true);
        Columna("nombre", "Nombre", TiposColumnaConsulta.Texto, x => x.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("clave", "Clave", TiposColumnaConsulta.Codigo, x => x.Clave, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("requiereCuenta", "Requiere cuenta", TiposColumnaConsulta.Booleano, x => x.RequiereCuenta, ordenable: true, filtrable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idFormaPago", x => x.IdFormaPago);
        OrdenPredeterminado("nombre");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.formas-pago";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<FormaPago> Query() => _context.FormasPago;
}
