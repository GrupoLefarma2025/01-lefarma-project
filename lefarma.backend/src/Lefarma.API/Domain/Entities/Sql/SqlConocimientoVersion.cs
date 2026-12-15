namespace Lefarma.API.Domain.Entities.Sql;

public class SqlConocimientoVersion
{
    public const string OrigenRegistro = "registro";
    public const string OrigenImportacion = "importacion";
    public const string OrigenDescartada = "descartada";

    public long IdVersion { get; set; }

    public long IdConocimiento { get; set; }

    public int Numero { get; set; }

    public string Titulo { get; set; } = string.Empty;

    public string Contenido { get; set; } = string.Empty;

    public string Hash { get; set; } = string.Empty;

    public string Origen { get; set; } = OrigenRegistro;

    public string? Nota { get; set; }

    public DateTime FechaCreacion { get; set; }

    public int? IdUsuario { get; set; }

    public SqlConocimiento? Conocimiento { get; set; }
}
