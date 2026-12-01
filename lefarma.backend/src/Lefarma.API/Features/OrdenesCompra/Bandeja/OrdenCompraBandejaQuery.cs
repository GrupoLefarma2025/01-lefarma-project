using System.Globalization;

namespace Lefarma.API.Features.OrdenesCompra.Bandeja;

/// <summary>
/// Consulta de la bandeja paginada de Autorizaciones OC. Llega por query string; los valores fuera de rango se
/// normalizan aquí y las combinaciones imposibles se rechazan con <see cref="Validar"/> antes de tocar la base.
/// </summary>
public class OrdenCompraBandejaQuery
{
    public const int PageSizePorDefecto = 10;
    public const int PageSizeMaximo = 100;
    public const int BusquedaMaxima = 200;

    private int _page = 1;
    private int _pageSize = PageSizePorDefecto;

    /// <summary>Página pedida, 1-based. Un valor menor que 1 vuelve a la primera.</summary>
    public int Page
    {
        get => _page;
        set => _page = value < 1 ? 1 : value;
    }

    /// <summary>Renglones por página. 0 o menos toma el valor por defecto; nunca pasa de 100.</summary>
    public int PageSize
    {
        get => _pageSize;
        set => _pageSize = value <= 0 ? PageSizePorDefecto : Math.Min(value, PageSizeMaximo);
    }

    /// <summary>Texto libre: folio, razón social o contacto del proveedor, notas y partidas.</summary>
    public string? Search { get; set; }

    /// <summary>fechaCreacion (por defecto), folio, empresa, total, fechaLimitePago, fechaSolicitud o idEstado.</summary>
    public string? SortBy { get; set; }

    /// <summary>asc o desc (por defecto desc).</summary>
    public string? SortDir { get; set; }

    public int? IdEmpresa { get; set; }
    public int? IdSucursal { get; set; }
    public int? IdWorkflow { get; set; }
    public int? IdUsuarioCreador { get; set; }

    /// <summary>Un solo estado. No se combina con <see cref="Estados"/> ni con <see cref="ExcluirEstados"/>.</summary>
    public int? IdEstado { get; set; }

    /// <summary>Ids de estado separados por coma; se suman entre sí.</summary>
    public string? Estados { get; set; }

    /// <summary>Ids de estado separados por coma; se restan después de los anteriores.</summary>
    public string? ExcluirEstados { get; set; }

    /// <summary>Sin filtros de estado, la bandeja omite Pagada y Rechazada salvo que esto sea cierto.</summary>
    public bool IncluirFinalizadas { get; set; }

    public IReadOnlyList<int> IdsEstados => Parsear(Estados);

    public IReadOnlyList<int> IdsExcluirEstados => Parsear(ExcluirEstados);

    /// <summary>Motivo del 400, o null cuando la consulta se puede atender.</summary>
    public string? Validar()
    {
        if (Search is { Length: > BusquedaMaxima })
            return $"La búsqueda no puede pasar de {BusquedaMaxima} caracteres.";

        if (!IntentarParsear(Estados, out _) || !IntentarParsear(ExcluirEstados, out _))
            return "Los estados van como ids separados por coma.";

        if (IdEstado.HasValue && (!string.IsNullOrWhiteSpace(Estados) || !string.IsNullOrWhiteSpace(ExcluirEstados)))
            return "No combines idEstado con estados o excluirEstados: manda solo uno.";

        return null;
    }

    private static IReadOnlyList<int> Parsear(string? csv)
        => IntentarParsear(csv, out var ids) ? ids : Array.Empty<int>();

    private static bool IntentarParsear(string? csv, out int[] ids)
    {
        ids = Array.Empty<int>();
        if (string.IsNullOrWhiteSpace(csv)) return true;

        var partes = csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var leidos = new List<int>(partes.Length);
        foreach (var parte in partes)
        {
            if (!int.TryParse(parte, NumberStyles.Integer, CultureInfo.InvariantCulture, out var id) || id <= 0)
                return false;
            leidos.Add(id);
        }

        ids = leidos.Distinct().ToArray();
        return true;
    }
}
