namespace Lefarma.API.Domain.Entities.Sql;

public class SqlConocimiento
{
    public long IdConocimiento { get; set; }

    public string Tipo { get; set; } = string.Empty;

    public string BaseDatos { get; set; } = string.Empty;

    public string Esquema { get; set; } = string.Empty;

    public string Objeto { get; set; } = string.Empty;

    public string Titulo { get; set; } = string.Empty;

    public string Contenido { get; set; } = string.Empty;

    public string Hash { get; set; } = string.Empty;

    public int Version { get; set; } = 1;

    public bool Activo { get; set; } = true;

    public DateTime FechaCreacion { get; set; }

    public DateTime FechaModificacion { get; set; }

    public int? IdUsuarioCreacion { get; set; }

    public int? IdUsuarioModificacion { get; set; }

    public List<SqlConocimientoVersion> Versiones { get; set; } = new();
}
