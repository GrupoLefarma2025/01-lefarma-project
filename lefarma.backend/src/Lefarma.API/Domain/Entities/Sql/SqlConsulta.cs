namespace Lefarma.API.Domain.Entities.Sql;

public class SqlConsulta
{
    public const string EstadoPendiente = "pendiente";

    public const string EstadoEjecutada = "ejecutada";

    public const string EstadoError = "error";

    public const string EstadoArchivada = "archivada";

    public const string EstadoCancelada = "cancelada";

    public long IdConsulta { get; set; }

    public string Codigo { get; set; } = string.Empty;

    public string Nombre { get; set; } = string.Empty;

    public string? Resumen { get; set; }

    public string SqlTexto { get; set; } = string.Empty;

    public string? RollbackSql { get; set; }

    public string? SinRollbackMotivo { get; set; }

    public long IdConexion { get; set; }

    public string NombreConexion { get; set; } = string.Empty;

    public string Servidor { get; set; } = string.Empty;

    public int Puerto { get; set; } = 1433;

    public string BaseDatos { get; set; } = string.Empty;

    public string Ambiente { get; set; } = string.Empty;

    public bool EsProductivo { get; set; }

    public string? Proyecto { get; set; }

    public string TipoCambio { get; set; } = string.Empty;

    public bool EsActualizacion { get; set; }

    public string Riesgo { get; set; } = "bajo";

    public string? NotasEjecucion { get; set; }

    public string? ParametrosJson { get; set; }

    public string? Solicitante { get; set; }

    public string? SesionId { get; set; }

    public string Estado { get; set; } = EstadoPendiente;

    public string? Resultado { get; set; }

    public int? FilasAfectadas { get; set; }

    public DateTime? FechaEjecucion { get; set; }

    public int? IdUsuarioEjecucion { get; set; }

    public string? MotivoCancelacion { get; set; }

    public string? NotaArchivo { get; set; }

    public int Version { get; set; } = 1;

    public DateTime FechaCreacion { get; set; }

    public DateTime FechaModificacion { get; set; }

    public int? IdUsuarioCreacion { get; set; }

    public int? IdUsuarioModificacion { get; set; }

    public SqlConexion? Conexion { get; set; }

    public ICollection<SqlConsultaVersion> Versiones { get; set; } = new List<SqlConsultaVersion>();

    public ICollection<SqlConsultaMensaje> Mensajes { get; set; } = new List<SqlConsultaMensaje>();
}
