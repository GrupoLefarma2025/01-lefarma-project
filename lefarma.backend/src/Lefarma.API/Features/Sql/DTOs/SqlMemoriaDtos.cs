namespace Lefarma.API.Features.Sql.DTOs;

public sealed class SqlConocimientoResumenResponse
{
    public long IdConocimiento { get; set; }

    public string Tipo { get; set; } = string.Empty;

    public string BaseDatos { get; set; } = string.Empty;

    public string Esquema { get; set; } = string.Empty;

    public string Objeto { get; set; } = string.Empty;

    public string Titulo { get; set; } = string.Empty;

    public string Extracto { get; set; } = string.Empty;

    public int Version { get; set; }

    public DateTime FechaModificacion { get; set; }
}

public sealed class SqlConocimientoResponse
{
    public long IdConocimiento { get; set; }

    public string Tipo { get; set; } = string.Empty;

    public string BaseDatos { get; set; } = string.Empty;

    public string Esquema { get; set; } = string.Empty;

    public string Objeto { get; set; } = string.Empty;

    public string Titulo { get; set; } = string.Empty;

    public string Contenido { get; set; } = string.Empty;

    public int Version { get; set; }

    public DateTime FechaCreacion { get; set; }

    public DateTime FechaModificacion { get; set; }

    public int? IdUsuarioModificacion { get; set; }

    public List<SqlConocimientoVersionResponse> Versiones { get; set; } = new();

    public List<SqlConocimientoRelacionResponse> Relaciones { get; set; } = new();
}

public sealed class SqlConocimientoVersionResponse
{
    public int Numero { get; set; }

    public string Titulo { get; set; } = string.Empty;

    public string Contenido { get; set; } = string.Empty;

    public string Origen { get; set; } = string.Empty;

    public string? Nota { get; set; }

    public DateTime FechaCreacion { get; set; }

    public int? IdUsuario { get; set; }
}

public sealed class RegistrarConocimientoRequest
{
    public string Tipo { get; set; } = string.Empty;

    public string? BaseDatos { get; set; }

    public string? Esquema { get; set; }

    public string Objeto { get; set; } = string.Empty;

    public string? Titulo { get; set; }

    public string Contenido { get; set; } = string.Empty;

    public string? Nota { get; set; }
}

public sealed class SqlConsultaAprendidaResponse
{
    public long IdConsultaAprendida { get; set; }

    public int IdUsuario { get; set; }

    public string BaseDatos { get; set; } = string.Empty;

    public string Titulo { get; set; } = string.Empty;

    public string? Proposito { get; set; }

    public string SqlTexto { get; set; } = string.Empty;

    public string? Tablas { get; set; }

    public string? Etiquetas { get; set; }

    public int Usos { get; set; }

    public int? UltimasFilas { get; set; }

    public string? UltimoResultado { get; set; }

    public string Origen { get; set; } = string.Empty;

    public DateTime FechaPrimerUso { get; set; }

    public DateTime FechaUltimoUso { get; set; }
}

public sealed class SqlBitacoraResponse
{
    public long IdBitacora { get; set; }

    public int IdUsuario { get; set; }

    public string Tipo { get; set; } = string.Empty;

    public string? BaseDatos { get; set; }

    public string? Objeto { get; set; }

    public string? Referencia { get; set; }

    public string Titulo { get; set; } = string.Empty;

    public string Contenido { get; set; } = string.Empty;

    public DateTime FechaEvento { get; set; }
}

public sealed class RegistrarBitacoraRequest
{
    public string Tipo { get; set; } = string.Empty;

    public string? BaseDatos { get; set; }

    public string? Objeto { get; set; }

    public string? Referencia { get; set; }

    public string Titulo { get; set; } = string.Empty;

    public string Contenido { get; set; } = string.Empty;

    public DateTime? FechaEvento { get; set; }
}

public sealed class ImportarVersionConocimiento
{
    public string? Titulo { get; set; }

    public string Contenido { get; set; } = string.Empty;

    public DateTime? Fecha { get; set; }

    public string? Origen { get; set; }

    public string? Nota { get; set; }
}

public sealed class ImportarConocimientoItem
{
    public string Tipo { get; set; } = string.Empty;

    public string? BaseDatos { get; set; }

    public string? Esquema { get; set; }

    public string Objeto { get; set; } = string.Empty;

    public string? Titulo { get; set; }

    public string Contenido { get; set; } = string.Empty;

    public DateTime? Fecha { get; set; }

    public List<ImportarVersionConocimiento> Historial { get; set; } = new();
}

public sealed class ImportarConsultaAprendidaItem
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

    public DateTime? FechaPrimerUso { get; set; }

    public DateTime? FechaUltimoUso { get; set; }
}

public sealed class ImportarMemoriaRequest
{
    public List<ImportarConocimientoItem> Conocimiento { get; set; } = new();

    public List<ImportarConsultaAprendidaItem> Consultas { get; set; } = new();

    public List<RegistrarBitacoraRequest> Bitacora { get; set; } = new();
}

public sealed class ImportarMemoriaResponse
{
    public int ConocimientoNuevo { get; set; }

    public int ConocimientoActualizado { get; set; }

    public int VersionesAgregadas { get; set; }

    public int ConsultasNuevas { get; set; }

    public int BitacoraNueva { get; set; }

    public int Omitidos { get; set; }

    public List<string> Errores { get; set; } = new();
}

public sealed class ImportarVersionBandeja
{
    public string SqlTexto { get; set; } = string.Empty;

    public string? RollbackSql { get; set; }

    public string? Mensaje { get; set; }

    public DateTime? Fecha { get; set; }
}

public sealed class ImportarMensajeBandeja
{
    public string Texto { get; set; } = string.Empty;

    public string Autor { get; set; } = string.Empty;

    public bool EsAgente { get; set; }

    public DateTime? Fecha { get; set; }
}

public sealed class ImportarBandejaItem
{
    public string Codigo { get; set; } = string.Empty;

    public string Nombre { get; set; } = string.Empty;

    public string? Resumen { get; set; }

    public string Sql { get; set; } = string.Empty;

    public string? RollbackSql { get; set; }

    public string? SinRollbackMotivo { get; set; }

    public string? NombreConexion { get; set; }

    public string? Servidor { get; set; }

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

    public DateTime? FechaCreacion { get; set; }

    public DateTime? FechaModificacion { get; set; }

    public DateTime? FechaEjecucion { get; set; }

    public List<ImportarVersionBandeja> Versiones { get; set; } = new();

    public List<ImportarMensajeBandeja> Mensajes { get; set; } = new();
}

public sealed class ImportarBandejaRequest
{
    public List<ImportarBandejaItem> Consultas { get; set; } = new();
}

public sealed class ImportarBandejaResponse
{
    public int Nuevas { get; set; }

    public int Omitidas { get; set; }

    public List<string> Errores { get; set; } = new();
}

public sealed class SqlUsuarioConDatosResponse
{
    public int IdUsuario { get; set; }

    public string Nombre { get; set; } = string.Empty;

    public int Bandeja { get; set; }

    public int Consultas { get; set; }

    public int Bitacora { get; set; }
}

public sealed class SqlConocimientoNodoResponse
{
    public long IdConocimiento { get; set; }

    public string Tipo { get; set; } = string.Empty;

    public string BaseDatos { get; set; } = string.Empty;

    public string Esquema { get; set; } = string.Empty;

    public string Objeto { get; set; } = string.Empty;

    public string Titulo { get; set; } = string.Empty;

    public int Grado { get; set; }
}

public sealed class SqlConocimientoEnlaceResponse
{
    public long Origen { get; set; }

    public long Destino { get; set; }

    public string Tipo { get; set; } = string.Empty;

    public bool Automatica { get; set; }

    public long? IdRelacion { get; set; }

    public string? Motivo { get; set; }

    public int? IdUsuario { get; set; }

    public DateTime? Fecha { get; set; }
}

public sealed class SqlConocimientoGrafoResponse
{
    public List<SqlConocimientoNodoResponse> Nodos { get; set; } = new();

    public List<SqlConocimientoEnlaceResponse> Enlaces { get; set; } = new();
}

public sealed class SqlConocimientoRelacionResponse
{
    public long? IdRelacion { get; set; }

    public string Tipo { get; set; } = string.Empty;

    public bool Automatica { get; set; }

    public string Direccion { get; set; } = string.Empty;

    public SqlConocimientoNodoResponse Ficha { get; set; } = new();

    public string? Motivo { get; set; }

    public int? IdUsuario { get; set; }

    public DateTime? Fecha { get; set; }
}

public sealed class CrearRelacionConocimientoRequest
{
    public long IdOrigen { get; set; }

    public long IdDestino { get; set; }

    public string? Tipo { get; set; }

    public string? Motivo { get; set; }
}

public sealed class QuitarRelacionConocimientoRequest
{
    public string? Motivo { get; set; }
}

public sealed class ConsultasParecidasRequest
{
    public string Sql { get; set; } = string.Empty;

    public string? BaseDatos { get; set; }

    public int Maximo { get; set; } = 10;
}

public sealed class SqlConsultaParecidaResponse
{
    public double Parecido { get; set; }

    public SqlConsultaAprendidaResponse Consulta { get; set; } = new();
}

public sealed class ActualizarConsultaAprendidaRequest
{
    public string? Titulo { get; set; }

    public string? Proposito { get; set; }

    public string? Etiquetas { get; set; }
}
