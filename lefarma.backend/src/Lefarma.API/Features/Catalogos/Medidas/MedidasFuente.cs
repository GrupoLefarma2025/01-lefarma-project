using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.Medidas;

/// <summary>Catálogo para el DataTable con fuente del servidor (<c>POST /api/consultas/catalogos.medidas</c>).</summary>
public sealed class MedidasFuente : FuenteConsulta<Medida>
{
    public const string PermisoVer = "medidas.ver_listado";
    public const string PermisoEditar = "medidas.editar";
    public const string PermisoEliminar = "medidas.eliminar";

    private readonly ApplicationDbContext _context;

    public MedidasFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idMedida", "ID", TiposColumnaConsulta.Numero, x => x.IdMedida, ordenable: true, filtrable: true);
        Columna("nombre", "Nombre", TiposColumnaConsulta.Texto, x => x.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("unidades", "Unidades", TiposColumnaConsulta.Numero, x => x.UnidadesMedida.Count(), ordenable: true, filtrable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idMedida", x => x.IdMedida);
        OrdenPredeterminado("nombre");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.medidas";

    public override string PermisoLectura => PermisoVer;

    public override IQueryable<Medida> Query() => _context.Medidas;
}
