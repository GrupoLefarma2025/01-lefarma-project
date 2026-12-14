namespace Lefarma.API.Domain.Entities.Sql;

public class SqlConsultaVersion
{
    public long IdVersion { get; set; }

    public long IdConsulta { get; set; }

    public int Numero { get; set; }

    public string SqlTexto { get; set; } = string.Empty;

    public string? RollbackSql { get; set; }

    public string? SinRollbackMotivo { get; set; }

    public string? Mensaje { get; set; }

    public DateTime FechaCreacion { get; set; }

    public int? IdUsuario { get; set; }

    public SqlConsulta? Consulta { get; set; }
}
