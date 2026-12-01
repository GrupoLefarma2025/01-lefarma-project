namespace Lefarma.API.Shared.Consultas;

public sealed class ConsultaRequest
{
    public List<string>? Columnas { get; set; }

    public string? Buscar { get; set; }

    public List<FiltroConsulta>? Filtros { get; set; }

    public List<OrdenConsulta>? Orden { get; set; }

    public int? Pagina { get; set; }

    public int? Tamano { get; set; }

    public List<AgregadoConsulta>? Agregados { get; set; }
}

public sealed class FiltroConsulta
{
    public string Campo { get; set; } = string.Empty;

    public string Op { get; set; } = string.Empty;

    public object? Valor { get; set; }
}

public sealed class OrdenConsulta
{
    public string Campo { get; set; } = string.Empty;

    public bool Desc { get; set; }
}

public sealed class AgregadoConsulta
{
    public string Campo { get; set; } = string.Empty;

    public string Fn { get; set; } = string.Empty;
}

public sealed class ConsultaEsquema
{
    public string Fuente { get; set; } = string.Empty;

    public string RowKey { get; set; } = string.Empty;

    public List<ColumnaEsquema> Columnas { get; set; } = [];

    public List<AccionEsquema> Acciones { get; set; } = [];

    public List<OrdenConsulta> OrdenDefault { get; set; } = [];

    public int TamanoDefault { get; set; } = 20;
}

public sealed class ColumnaEsquema
{
    public string Id { get; set; } = string.Empty;

    public string Etiqueta { get; set; } = string.Empty;

    public string Tipo { get; set; } = string.Empty;

    public bool Ordenable { get; set; }

    public bool Filtrable { get; set; }

    public bool Buscable { get; set; }

    public List<OpcionEsquema>? Opciones { get; set; }
}

public sealed class OpcionEsquema
{
    public object? Valor { get; set; }

    public string Etiqueta { get; set; } = string.Empty;
}

public sealed class AccionEsquema
{
    public string Id { get; set; } = string.Empty;

    public string Etiqueta { get; set; } = string.Empty;

    public string Icono { get; set; } = string.Empty;

    public string Variante { get; set; } = "default";

    public string? Confirmar { get; set; }
}

public sealed class ConsultaResultado
{
    public List<Dictionary<string, object?>> Filas { get; set; } = [];

    public int TotalCount { get; set; }

    public int Pagina { get; set; }

    public int Tamano { get; set; }

    public int TotalPages { get; set; }

    public Dictionary<string, object?> Agregados { get; set; } = new(StringComparer.Ordinal);

    public Dictionary<string, List<string>> AccionesPorFila { get; set; } = new(StringComparer.Ordinal);
}

public static class TiposColumnaConsulta
{
    public const string Texto = "texto";
    public const string Numero = "numero";
    public const string Moneda = "moneda";
    public const string Fecha = "fecha";
    public const string FechaHora = "fechaHora";
    public const string Booleano = "booleano";
    public const string Badge = "badge";
    public const string Codigo = "codigo";
    public const string Json = "json";

    public static readonly IReadOnlySet<string> Todos = new HashSet<string>(StringComparer.Ordinal)
    {
        Texto,
        Numero,
        Moneda,
        Fecha,
        FechaHora,
        Booleano,
        Badge,
        Codigo,
        Json
    };
}
