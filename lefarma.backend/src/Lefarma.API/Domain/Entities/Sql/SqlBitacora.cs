namespace Lefarma.API.Domain.Entities.Sql;

public class SqlBitacora
{
    public long IdBitacora { get; set; }

    public int IdUsuario { get; set; }

    public string Tipo { get; set; } = string.Empty;

    public string? BaseDatos { get; set; }

    public string? Objeto { get; set; }

    public string? Referencia { get; set; }

    public string Titulo { get; set; } = string.Empty;

    public string Contenido { get; set; } = string.Empty;

    public string Hash { get; set; } = string.Empty;

    public DateTime FechaEvento { get; set; }

    public DateTime FechaCreacion { get; set; }
}
