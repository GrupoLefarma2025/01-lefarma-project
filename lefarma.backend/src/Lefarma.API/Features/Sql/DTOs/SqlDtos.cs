using System.Text.Json;

namespace Lefarma.API.Features.Sql.DTOs;

public sealed class CredencialInfoResponse
{
    public string Tipo { get; set; } = string.Empty;

    public bool TieneCredencial { get; set; }

    public string? UsuarioEnmascarado { get; set; }
}

public sealed class SqlConexionResponse
{
    public long IdConexion { get; set; }

    public string Nombre { get; set; } = string.Empty;

    public string Servidor { get; set; } = string.Empty;

    public int Puerto { get; set; }

    public string BaseDatos { get; set; } = string.Empty;

    public string Ambiente { get; set; } = string.Empty;

    public bool EsProductivo { get; set; }

    public string? Proyecto { get; set; }

    public string? ColorProyecto { get; set; }

    public bool Activo { get; set; }

    public CredencialInfoResponse? AccesoLectura { get; set; }

    public CredencialInfoResponse? AccesoEjecucion { get; set; }

    public DateTime FechaCreacion { get; set; }

    public DateTime FechaModificacion { get; set; }
}

public sealed class CrearConexionRequest
{
    public string Nombre { get; set; } = string.Empty;

    public string Servidor { get; set; } = string.Empty;

    public int Puerto { get; set; } = 1433;

    public string BaseDatos { get; set; } = string.Empty;

    public string Ambiente { get; set; } = string.Empty;

    public bool EsProductivo { get; set; }

    public string? Proyecto { get; set; }
}

public sealed class ActualizarConexionRequest
{
    public string Nombre { get; set; } = string.Empty;

    public string Servidor { get; set; } = string.Empty;

    public int Puerto { get; set; } = 1433;

    public string BaseDatos { get; set; } = string.Empty;

    public string Ambiente { get; set; } = string.Empty;

    public bool EsProductivo { get; set; }

    public string? Proyecto { get; set; }
}

public sealed class GuardarCredencialRequest
{
    public string Usuario { get; set; } = string.Empty;

    public string? Contrasena { get; set; }
}

public sealed class CambiarEstadoConexionRequest
{
    public bool Activo { get; set; }
}

public sealed class CambiarColorProyectoRequest
{
    public string Proyecto { get; set; } = string.Empty;

    public string? Color { get; set; }
}

public sealed class ExplorarServidorConexionRequest
{
    public string Servidor { get; set; } = string.Empty;

    public int Puerto { get; set; } = 1433;

    public string Usuario { get; set; } = string.Empty;

    public string Contrasena { get; set; } = string.Empty;
}

public sealed class PruebaConexionResponse
{
    public bool Ok { get; set; }

    public string Tipo { get; set; } = string.Empty;

    public string Mensaje { get; set; } = string.Empty;

    public DateTime FechaUtc { get; set; }
}

public class SqlConsultaResumenResponse
{
    public long IdConsulta { get; set; }

    public string Codigo { get; set; } = string.Empty;

    public string Nombre { get; set; } = string.Empty;

    public string? Resumen { get; set; }

    public string Estado { get; set; } = string.Empty;

    public string Riesgo { get; set; } = string.Empty;

    public string TipoCambio { get; set; } = string.Empty;

    public bool EsActualizacion { get; set; }

    public string? Proyecto { get; set; }

    public long IdConexion { get; set; }

    public string NombreConexion { get; set; } = string.Empty;

    public string BaseDatos { get; set; } = string.Empty;

    public string Ambiente { get; set; } = string.Empty;

    public bool EsProductivo { get; set; }

    public string? Solicitante { get; set; }

    public string? SesionId { get; set; }

    public int Version { get; set; }

    public DateTime FechaCreacion { get; set; }

    public DateTime FechaModificacion { get; set; }

    public DateTime? FechaEjecucion { get; set; }

    public int? IdUsuarioCreacion { get; set; }
}

public sealed class SqlConsultaVersionResponse
{
    public int Numero { get; set; }

    public string Sql { get; set; } = string.Empty;

    public string? RollbackSql { get; set; }

    public string? SinRollbackMotivo { get; set; }

    public string? Mensaje { get; set; }

    public DateTime FechaCreacion { get; set; }
}

public sealed class SqlConsultaMensajeResponse
{
    public long IdMensaje { get; set; }

    public string Texto { get; set; } = string.Empty;

    public string Autor { get; set; } = string.Empty;

    public bool EsAgente { get; set; }

    public DateTime FechaCreacion { get; set; }
}

public sealed class SqlResultadoSetResponse
{
    public List<string> Columnas { get; set; } = new();

    public List<Dictionary<string, object?>> Filas { get; set; } = new();

    public int TotalFilas { get; set; }

    public bool Truncado { get; set; }
}

public sealed class SqlResultadoEjecucionAlmacenado
{
    public string Mensaje { get; set; } = string.Empty;

    public List<SqlResultadoSetResponse> Resultados { get; set; } = new();

    public List<string> Mensajes { get; set; } = new();
}

public sealed class SqlConsultaDetalleResponse : SqlConsultaResumenResponse
{
    public string Sql { get; set; } = string.Empty;

    public string? RollbackSql { get; set; }

    public string? SinRollbackMotivo { get; set; }

    public string Servidor { get; set; } = string.Empty;

    public int Puerto { get; set; }

    public string? NotasEjecucion { get; set; }

    public string? ParametrosJson { get; set; }

    public string? Resultado { get; set; }

    public List<SqlResultadoSetResponse> Resultados { get; set; } = new();

    public List<string> MensajesEjecucion { get; set; } = new();

    public int? FilasAfectadas { get; set; }

    public int? IdUsuarioEjecucion { get; set; }

    public string? MotivoCancelacion { get; set; }

    public string? NotaArchivo { get; set; }

    public List<SqlConsultaVersionResponse> Versiones { get; set; } = new();

    public List<SqlConsultaMensajeResponse> Mensajes { get; set; } = new();
}

public sealed class CrearConsultaRequest
{
    public string Nombre { get; set; } = string.Empty;

    public string? Resumen { get; set; }

    public string Sql { get; set; } = string.Empty;

    public string? RollbackSql { get; set; }

    public string? SinRollbackMotivo { get; set; }

    public long IdConexion { get; set; }

    public string? Proyecto { get; set; }

    public string TipoCambio { get; set; } = "datos";

    public bool EsActualizacion { get; set; }

    public string Riesgo { get; set; } = "bajo";

    public string? NotasEjecucion { get; set; }

    public JsonElement? Parametros { get; set; }

    public string? Solicitante { get; set; }

    public string? SesionId { get; set; }
}

public sealed class ActualizarConsultaSqlRequest
{
    public string Sql { get; set; } = string.Empty;

    public string? Mensaje { get; set; }

    public string? RollbackSql { get; set; }

    public string? SinRollbackMotivo { get; set; }

    public int VersionEsperada { get; set; }
}

public sealed class EstablecerRollbackRequest
{
    public string? RollbackSql { get; set; }

    public string? SinRollbackMotivo { get; set; }

    public string? Mensaje { get; set; }

    public int VersionEsperada { get; set; }
}

public sealed class RestaurarVersionRequest
{
    public int VersionEsperada { get; set; }

    public string? Mensaje { get; set; }
}

public sealed class AgregarMensajeRequest
{
    public string Texto { get; set; } = string.Empty;
}

public sealed class ArchivarConsultaRequest
{
    public string? Nota { get; set; }
}

public sealed class CancelarConsultaRequest
{
    public string Motivo { get; set; } = string.Empty;
}

public sealed class ConsultaLecturaRequest
{
    public string Sql { get; set; } = string.Empty;

    public int? MaxFilas { get; set; }

    public string Proposito { get; set; } = string.Empty;

    public string? Expectativa { get; set; }

    public string? BaseDatos { get; set; }
}

public sealed class ValidarSintaxisRequest
{
    public string Sql { get; set; } = string.Empty;

    public string? BaseDatos { get; set; }
}

public sealed class DiagnosticoSqlResponse
{
    public int Linea { get; set; }

    public int? Columna { get; set; }

    public string Mensaje { get; set; } = string.Empty;

    public int? Numero { get; set; }
}

public sealed class ValidarSintaxisResponse
{
    public bool Valido { get; set; }

    public List<DiagnosticoSqlResponse> Diagnosticos { get; set; } = new();
}

public sealed class ExploradorBaseResponse
{
    public string Nombre { get; set; } = string.Empty;

    public string? Estado { get; set; }

    public bool EsSistema { get; set; }
}

public sealed class ExploradorServidorResponse
{
    public string Servidor { get; set; } = string.Empty;

    public int Puerto { get; set; }

    public string? Version { get; set; }

    public List<ExploradorBaseResponse> Bases { get; set; } = new();

    public string? Aviso { get; set; }
}

public sealed class ExploradorItemResponse
{
    public string Nombre { get; set; } = string.Empty;

    public string? Esquema { get; set; }

    public string? Tipo { get; set; }

    public string? Detalle { get; set; }

    public long? ObjectId { get; set; }
}

public sealed class ExploradorListaResponse
{
    public string Categoria { get; set; } = string.Empty;

    public string Ambito { get; set; } = string.Empty;

    public string? BaseDatos { get; set; }

    public List<ExploradorItemResponse> Items { get; set; } = new();

    public string? Aviso { get; set; }
}

public sealed class ExploradorLineaResponse
{
    public string Etiqueta { get; set; } = string.Empty;

    public string Valor { get; set; } = string.Empty;
}

public sealed class ExploradorDetalleResponse
{
    public string Titulo { get; set; } = string.Empty;

    public List<ExploradorLineaResponse> Lineas { get; set; } = new();

    public string? Definicion { get; set; }

    public string? Script { get; set; }

    public string? Aviso { get; set; }
}

public sealed class SqlCatalogoColumnaResponse
{
    public string Nombre { get; set; } = string.Empty;

    public string Tipo { get; set; } = string.Empty;

    public bool EsNulable { get; set; }
}

public sealed class SqlCatalogoObjetoResponse
{
    public string Esquema { get; set; } = string.Empty;

    public string Nombre { get; set; } = string.Empty;

    public string Tipo { get; set; } = string.Empty;

    public List<SqlCatalogoColumnaResponse> Columnas { get; set; } = new();

    public List<string> Parametros { get; set; } = new();
}

public sealed class SqlCatalogoResponse
{
    public string BaseDatos { get; set; } = string.Empty;

    public List<string> Esquemas { get; set; } = new();

    public List<SqlCatalogoObjetoResponse> Objetos { get; set; } = new();

    public string? Aviso { get; set; }
}

public sealed class ConsultaLecturaResponse
{
    public List<string> Columnas { get; set; } = new();

    public List<Dictionary<string, object?>> Filas { get; set; } = new();

    public int TotalFilas { get; set; }

    public bool Truncado { get; set; }

    public string? BaseDatos { get; set; }
}
