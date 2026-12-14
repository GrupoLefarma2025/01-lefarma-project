namespace Lefarma.API.Domain.Entities.Sql;

public class SqlAcceso
{
    public const string TipoLectura = "lectura";

    public const string TipoEjecucion = "ejecucion";

    public long IdAcceso { get; set; }

    public long IdConexion { get; set; }

    public string Tipo { get; set; } = string.Empty;

    public string UsuarioCifrado { get; set; } = string.Empty;

    public string ContrasenaCifrada { get; set; } = string.Empty;

    public DateTime FechaCreacion { get; set; }

    public DateTime FechaModificacion { get; set; }

    public int? IdUsuarioCreacion { get; set; }

    public int? IdUsuarioModificacion { get; set; }

    public SqlConexion? Conexion { get; set; }
}
