namespace Lefarma.API.Domain.Entities.Sql;

public class SqlConexion
{
    public long IdConexion { get; set; }

    public string Nombre { get; set; } = string.Empty;

    public string Servidor { get; set; } = string.Empty;

    public int Puerto { get; set; } = 1433;

    public string BaseDatos { get; set; } = string.Empty;

    public string Ambiente { get; set; } = string.Empty;

    public bool EsProductivo { get; set; }

    public string? Proyecto { get; set; }

    public bool Activo { get; set; } = true;

    public DateTime FechaCreacion { get; set; }

    public DateTime FechaModificacion { get; set; }

    public int? IdUsuarioCreacion { get; set; }

    public int? IdUsuarioModificacion { get; set; }

    public ICollection<SqlAcceso> Accesos { get; set; } = new List<SqlAcceso>();

    public ICollection<SqlConsulta> Consultas { get; set; } = new List<SqlConsulta>();
}
