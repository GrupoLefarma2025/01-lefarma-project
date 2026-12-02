using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Features.Catalogos.Medidas;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Catalogos.UnidadesMedida;

/// <summary>
/// Unidades de medida para el DataTable con fuente del servidor
/// (<c>POST /api/consultas/catalogos.unidades-medida</c>). Se leen con el permiso de la página de medidas.
/// </summary>
public sealed class UnidadesMedidaFuente : FuenteConsulta<UnidadMedida>
{
    public const string PermisoEditar = "unidades-medida.editar";
    public const string PermisoEliminar = "unidades-medida.eliminar";

    private readonly ApplicationDbContext _context;

    public UnidadesMedidaFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idUnidadMedida", "ID", TiposColumnaConsulta.Numero, x => x.IdUnidadMedida, ordenable: true, filtrable: true);
        Columna("idMedida", "ID de medida", TiposColumnaConsulta.Numero, x => x.IdMedida, filtrable: true);
        Columna("medida", "Medida", TiposColumnaConsulta.Texto, x => x.Medida != null ? x.Medida.Nombre : null, ordenable: true, filtrable: true, buscable: true);
        Columna("nombre", "Nombre", TiposColumnaConsulta.Texto, x => x.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("abreviatura", "Abreviatura", TiposColumnaConsulta.Codigo, x => x.Abreviatura, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, x => x.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("activo", "Estado", TiposColumnaConsulta.Booleano, x => x.Activo, ordenable: true, filtrable: true);
        Columna("fechaCreacion", "Fecha de alta", TiposColumnaConsulta.FechaHora, x => x.FechaCreacion, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, x => x.FechaModificacion, ordenable: true, filtrable: true);

        RowKey("idUnidadMedida", x => x.IdUnidadMedida);
        OrdenPredeterminado("nombre");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", PermisoEditar);
        Accion("eliminar", "Eliminar", "trash", PermisoEliminar, variante: "destructive");
    }

    public override string Clave => "catalogos.unidades-medida";

    public override string PermisoLectura => MedidasFuente.PermisoVer;

    public override IQueryable<UnidadMedida> Query() => _context.UnidadesMedida;
}
