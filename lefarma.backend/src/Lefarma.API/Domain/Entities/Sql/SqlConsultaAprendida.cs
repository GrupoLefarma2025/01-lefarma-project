namespace Lefarma.API.Domain.Entities.Sql;

public class SqlConsultaAprendida
{
    public long IdConsultaAprendida { get; set; }

    public int IdUsuario { get; set; }

    public string BaseDatos { get; set; } = string.Empty;

    public string Titulo { get; set; } = string.Empty;

    public string? Proposito { get; set; }

    public string SqlTexto { get; set; } = string.Empty;

    public string Hash { get; set; } = string.Empty;

    public string? Tablas { get; set; }

    public string? Etiquetas { get; set; }

    public int Usos { get; set; } = 1;

    public int? UltimasFilas { get; set; }

    public string? UltimoResultado { get; set; }

    public long? IdConexion { get; set; }

    public string Origen { get; set; } = "agente";

    public DateTime FechaPrimerUso { get; set; }

    public DateTime FechaUltimoUso { get; set; }
}
