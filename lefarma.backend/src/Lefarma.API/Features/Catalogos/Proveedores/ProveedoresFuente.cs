using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.Proveedores;

/// <summary>
/// Proveedores para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.proveedores</c>).
/// Las acciones de autorización solo se ofrecen en el estatus que les corresponde.
/// </summary>
public sealed class ProveedoresFuente : FuenteConsulta<Proveedor>
{
    public const string PermisoVer = "proveedores.ver_listado";
    public const string PermisoEditar = "proveedores.editar";
    public const string PermisoEliminar = "proveedores.eliminar";
    public const string PermisoAutorizar = "proveedores.autorizar";
    public const string PermisoRechazar = "proveedores.rechazar";

    public const int EstatusNuevo = 1;
    public const int EstatusAprobado = 2;
    public const int EstatusRechazado = 3;
    public const int EstatusEdicionPendiente = 4;

    private static readonly IReadOnlyList<OpcionEsquema> Estatus =
    [
        new() { Valor = EstatusNuevo, Etiqueta = "Nuevo" },
        new() { Valor = EstatusAprobado, Etiqueta = "Aprobado" },
        new() { Valor = EstatusRechazado, Etiqueta = "Rechazado" },
        new() { Valor = EstatusEdicionPendiente, Etiqueta = "Edición pendiente" }
    ];

    private readonly ApplicationDbContext _context;

    public ProveedoresFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idProveedor", "ID", TiposColumnaConsulta.Numero, x => x.IdProveedor, ordenable: true, filtrable: true);
        Columna("razonSocial", "Razón social", TiposColumnaConsulta.Texto, x => x.RazonSocial, ordenable: true, filtrable: true, buscable: true);
        Columna("rfc", "RFC", TiposColumnaConsulta.Codigo, x => x.RFC, ordenable: true, filtrable: true, buscable: true);
        Columna("codigoPostal", "Código postal", TiposColumnaConsulta.Codigo, x => x.CodigoPostal, ordenable: true, filtrable: true);
        Columna("regimenFiscalId", "ID de régimen fiscal", TiposColumnaConsulta.Numero, x => x.RegimenFiscalId, filtrable: true);
        Columna("regimenFiscal", "Régimen fiscal", TiposColumnaConsulta.Texto, x => x.RegimenFiscal != null ? x.RegimenFiscal.Clave + " - " + x.RegimenFiscal.Descripcion : null, ordenable: true, filtrable: true);
        Columna("usoCfdi", "Uso de CFDI", TiposColumnaConsulta.Codigo, x => x.UsoCfdi, ordenable: true, filtrable: true);
        Columna("sinDatosFiscales", "Sin datos fiscales", TiposColumnaConsulta.Booleano, x => x.SinDatosFiscales, ordenable: true, filtrable: true);
        Columna("cuentas", "Cuentas", TiposColumnaConsulta.Numero, x => x.CuentasFormaPago.Count(), ordenable: true, filtrable: true);
        Columna("caratulas", "Carátulas", TiposColumnaConsulta.Numero, x => x.CuentasFormaPago.Count(c => c.CaratulaPath != null), ordenable: true, filtrable: true);
        Columna("contacto", "Contacto", TiposColumnaConsulta.Texto, x => x.Detalle != null ? x.Detalle.PersonaContactoNombre : null, ordenable: true, filtrable: true, buscable: true);
        Columna("contactoTelefono", "Teléfono", TiposColumnaConsulta.Codigo, x => x.Detalle != null ? x.Detalle.ContactoTelefono : null, ordenable: true, filtrable: true);
        Columna("contactoEmail", "Correo", TiposColumnaConsulta.Texto, x => x.Detalle != null ? x.Detalle.ContactoEmail : null, ordenable: true, filtrable: true, buscable: true);
        Columna("comentario", "Comentario", TiposColumnaConsulta.Texto, x => x.Detalle != null ? x.Detalle.Comentario : null, filtrable: true);
        Columna("estatus", "Estatus", TiposColumnaConsulta.Numero, x => x.Estatus, ordenable: true, filtrable: true, opciones: Estatus);
        Columna("fechaRegistro", "Fecha de registro", TiposColumnaConsulta.FechaHora, x => x.FechaRegistro, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idProveedor", x => x.IdProveedor);
        OrdenPredeterminado("razonSocial");
        TamanoPredeterminado = 20;

        Accion("autorizar", "Autorizar", "check", PermisoAutorizar, x => x.Estatus == EstatusNuevo);
        Accion("rechazar", "Rechazar", "x", PermisoRechazar, x => x.Estatus == EstatusNuevo, "destructive");
        Accion("verCambios", "Ver cambios", "eye", PermisoAutorizar, x => x.Estatus == EstatusEdicionPendiente);
        Accion("rechazarEdicion", "Rechazar edición", "x", PermisoAutorizar, x => x.Estatus == EstatusEdicionPendiente, "destructive");
        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.proveedores";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<Proveedor> Query() => _context.Proveedores;
}
