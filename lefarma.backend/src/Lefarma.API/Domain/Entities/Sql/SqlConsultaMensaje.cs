namespace Lefarma.API.Domain.Entities.Sql;

public class SqlConsultaMensaje
{
    public long IdMensaje { get; set; }

    public long IdConsulta { get; set; }

    public string Texto { get; set; } = string.Empty;

    public string Autor { get; set; } = string.Empty;

    public bool EsAgente { get; set; }

    public DateTime FechaCreacion { get; set; }

    public int? IdUsuario { get; set; }

    public SqlConsulta? Consulta { get; set; }
}
