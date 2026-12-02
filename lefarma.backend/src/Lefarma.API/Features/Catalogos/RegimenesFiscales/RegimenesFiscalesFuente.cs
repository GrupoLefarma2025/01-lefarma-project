using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.RegimenesFiscales;

/// <summary>
/// Catálogo SAT de regímenes fiscales para el DataTable con fuente del servidor
/// (<c>POST /api/consultas/catalogos.regimenes-fiscales</c>).
/// </summary>
public sealed class RegimenesFiscalesFuente : FuenteConsulta<RegimenFiscal>
{
    public const string PermisoVer = "regimenes-fiscales.ver_listado";
    public const string PermisoEditar = "regimenes-fiscales.editar";
    public const string PermisoEliminar = "regimenes-fiscales.eliminar";

    private static readonly IReadOnlyList<OpcionEsquema> TiposPersona =
    [
        new() { Valor = "Moral", Etiqueta = "Persona moral" },
        new() { Valor = "Física", Etiqueta = "Persona física" }
    ];

    private readonly ApplicationDbContext _context;

    public RegimenesFiscalesFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idRegimenFiscal", "ID", TiposColumnaConsulta.Numero, r => r.IdRegimenFiscal, ordenable: true, filtrable: true);
        Columna("clave", "Clave SAT", TiposColumnaConsulta.Codigo, r => r.Clave, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, r => r.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("tipoPersona", "Tipo de persona", TiposColumnaConsulta.Codigo, r => r.TipoPersona, ordenable: true, filtrable: true, opciones: TiposPersona);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, r => r.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, r => r.FechaCreacion, ordenable: true, filtrable: true);

        RowKey("idRegimenFiscal", r => r.IdRegimenFiscal);
        OrdenPredeterminado("clave");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.regimenes-fiscales";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<RegimenFiscal> Query() => _context.RegimenesFiscales;
}
