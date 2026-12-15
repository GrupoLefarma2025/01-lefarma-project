using System.Text.Json.Serialization;

namespace SqlLefarma.Mcp;

public sealed class Paquete
{
    public DateTimeOffset Generado { get; set; }

    public string Origen { get; set; } = string.Empty;

    public string Cola { get; set; } = string.Empty;

    public List<ConocimientoMig> Conocimiento { get; set; } = [];

    public List<ConsultaMig> Consultas { get; set; } = [];

    public List<BitacoraMig> Bitacora { get; set; } = [];

    public List<BandejaMig> Bandeja { get; set; } = [];

    public List<ConflictoMig> Conflictos { get; set; } = [];

    public Dictionary<string, int> Conteos { get; set; } = [];

    public List<string> Avisos { get; set; } = [];
}

public sealed class VersionMig
{
    public string? Titulo { get; set; }

    public string Contenido { get; set; } = string.Empty;

    public DateTimeOffset? Fecha { get; set; }

    public string? Origen { get; set; }

    public string? Nota { get; set; }
}

public sealed class ConocimientoMig
{
    public string Tipo { get; set; } = string.Empty;

    public string BaseDatos { get; set; } = string.Empty;

    public string Esquema { get; set; } = string.Empty;

    public string Objeto { get; set; } = string.Empty;

    public string? Titulo { get; set; }

    public string Contenido { get; set; } = string.Empty;

    public DateTimeOffset? Fecha { get; set; }

    public List<VersionMig> Historial { get; set; } = [];

    public string Fuente { get; set; } = string.Empty;

    [JsonIgnore]
    public string Clave => $"{Tipo}|{BaseDatos}|{Esquema}|{Objeto}".ToLowerInvariant();

    [JsonIgnore]
    public string Nombre => string.Join('.', new[] { BaseDatos, Esquema, Objeto }.Where(p => p.Length > 0));
}

public sealed class ConsultaMig
{
    public string BaseDatos { get; set; } = string.Empty;

    public string Titulo { get; set; } = string.Empty;

    public string? Proposito { get; set; }

    public string Sql { get; set; } = string.Empty;

    public string? Tablas { get; set; }

    public string? Etiquetas { get; set; }

    public int Usos { get; set; } = 1;

    public int? UltimasFilas { get; set; }

    public string? UltimoResultado { get; set; }

    public DateTimeOffset? FechaPrimerUso { get; set; }

    public DateTimeOffset? FechaUltimoUso { get; set; }

    public string Fuente { get; set; } = string.Empty;

    public int Variantes { get; set; } = 1;
}

public sealed class BitacoraMig
{
    public string Tipo { get; set; } = string.Empty;

    public string? BaseDatos { get; set; }

    public string? Objeto { get; set; }

    public string? Referencia { get; set; }

    public string Titulo { get; set; } = string.Empty;

    public string Contenido { get; set; } = string.Empty;

    public DateTimeOffset? FechaEvento { get; set; }
}

public sealed class VersionBandejaMig
{
    public string SqlTexto { get; set; } = string.Empty;

    public string? RollbackSql { get; set; }

    public string? Mensaje { get; set; }

    public DateTimeOffset? Fecha { get; set; }
}

public sealed class MensajeBandejaMig
{
    public string Texto { get; set; } = string.Empty;

    public string Autor { get; set; } = string.Empty;

    public bool EsAgente { get; set; }

    public DateTimeOffset? Fecha { get; set; }
}

public sealed class BandejaMig
{
    public string Codigo { get; set; } = string.Empty;

    public string Nombre { get; set; } = string.Empty;

    public string? Resumen { get; set; }

    public string Sql { get; set; } = string.Empty;

    public string? RollbackSql { get; set; }

    public string? SinRollbackMotivo { get; set; }

    public string? NombreConexion { get; set; }

    public string BaseDatos { get; set; } = string.Empty;

    public string Ambiente { get; set; } = string.Empty;

    public bool EsProductivo { get; set; }

    public string? Proyecto { get; set; }

    public string? TipoCambio { get; set; }

    public bool EsActualizacion { get; set; }

    public string? Riesgo { get; set; }

    public string Estado { get; set; } = string.Empty;

    public string? Resultado { get; set; }

    public int? FilasAfectadas { get; set; }

    public string? Solicitante { get; set; }

    public string? SesionId { get; set; }

    public string? NotasEjecucion { get; set; }

    public string? MotivoCancelacion { get; set; }

    public string? NotaArchivo { get; set; }

    public DateTimeOffset? FechaCreacion { get; set; }

    public DateTimeOffset? FechaModificacion { get; set; }

    public DateTimeOffset? FechaEjecucion { get; set; }

    public List<VersionBandejaMig> Versiones { get; set; } = [];

    public List<MensajeBandejaMig> Mensajes { get; set; } = [];
}

public sealed class ConflictoMig
{
    public string Id { get; set; } = string.Empty;

    public string Clase { get; set; } = string.Empty;

    public string Clave { get; set; } = string.Empty;

    public string Motivo { get; set; } = string.Empty;

    public string Sugerida { get; set; } = string.Empty;

    public List<ConocimientoMig> Conocimiento { get; set; } = [];

    public List<ConsultaMig> Consultas { get; set; } = [];

    [JsonIgnore]
    public int Opciones => Clase == "conocimiento" ? Conocimiento.Count : Consultas.Count;
}
