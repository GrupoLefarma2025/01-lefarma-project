namespace Lefarma.API.Features.OrdenesCompra.Bandeja;

/// <summary>Una opción de los selectores de la bandeja: el id que se filtra y el nombre que se muestra.</summary>
public class OrdenCompraBandejaFiltroOpcion
{
    public int Id { get; set; }
    public string Nombre { get; set; } = string.Empty;
}

/// <summary>
/// Catálogos de la bandeja de Autorizaciones OC. Salen de las órdenes que la persona alcanza a ver y no dependen de
/// los filtros que tenga puestos en ese momento, para que las opciones no desaparezcan al filtrar.
/// </summary>
public class OrdenCompraBandejaFiltrosResponse
{
    public List<OrdenCompraBandejaFiltroOpcion> Creadores { get; set; } = new();
    public List<OrdenCompraBandejaFiltroOpcion> Empresas { get; set; } = new();
    public List<OrdenCompraBandejaFiltroOpcion> Flujos { get; set; } = new();
    public List<OrdenCompraBandejaFiltroOpcion> Estados { get; set; } = new();
}
