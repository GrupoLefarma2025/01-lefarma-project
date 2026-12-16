export type TipoAccesoSql = 'lectura' | 'ejecucion';

export type EstadoConsultaSql =
  | 'pendiente'
  | 'ejecutada'
  | 'error'
  | 'archivada'
  | 'cancelada';

export interface CredencialInfo {
  tipo: string;
  tieneCredencial: boolean;
  usuarioEnmascarado: string | null;
}

export interface SqlConexion {
  idConexion: number;
  nombre: string;
  servidor: string;
  puerto: number;
  baseDatos: string;
  ambiente: string;
  esProductivo: boolean;
  proyecto: string | null;
  colorProyecto: string | null;
  activo: boolean;
  accesoLectura: CredencialInfo | null;
  accesoEjecucion: CredencialInfo | null;
  fechaCreacion: string;
  fechaModificacion: string;
}

export interface SqlConexionPayload {
  nombre: string;
  servidor: string;
  puerto: number;
  baseDatos: string;
  ambiente: string;
  esProductivo: boolean;
  proyecto: string | null;
}

export interface SqlConsultaResumen {
  idConsulta: number;
  codigo: string;
  nombre: string;
  resumen: string | null;
  estado: string;
  riesgo: string;
  tipoCambio: string;
  esActualizacion: boolean;
  proyecto: string | null;
  idConexion: number;
  nombreConexion: string;
  baseDatos: string;
  ambiente: string;
  esProductivo: boolean;
  solicitante: string | null;
  sesionId: string | null;
  version: number;
  fechaCreacion: string;
  fechaModificacion: string;
  fechaEjecucion: string | null;
  idUsuarioCreacion: number | null;
}

export interface SqlConsultaVersion {
  numero: number;
  sql: string;
  rollbackSql: string | null;
  sinRollbackMotivo: string | null;
  mensaje: string | null;
  fechaCreacion: string;
}

export interface SqlConsultaMensaje {
  idMensaje: number;
  texto: string;
  autor: string;
  esAgente: boolean;
  fechaCreacion: string;
}

export interface SqlResultadoSet {
  columnas: string[];
  filas: Array<Record<string, unknown>>;
  totalFilas: number;
  truncado: boolean;
}

export interface SqlConsultaDetalle extends SqlConsultaResumen {
  sql: string;
  rollbackSql: string | null;
  sinRollbackMotivo: string | null;
  servidor: string;
  puerto: number;
  notasEjecucion: string | null;
  parametrosJson: string | null;
  resultado: string | null;
  resultados?: SqlResultadoSet[];
  mensajesEjecucion?: string[];
  filasAfectadas: number | null;
  idUsuarioEjecucion: number | null;
  motivoCancelacion: string | null;
  notaArchivo: string | null;
  versiones: SqlConsultaVersion[];
  mensajes: SqlConsultaMensaje[];
}

export interface CrearConsultaPayload {
  nombre: string;
  resumen: string | null;
  sql: string;
  rollbackSql: string | null;
  sinRollbackMotivo: string | null;
  idConexion: number;
  proyecto: string | null;
  tipoCambio: string;
  esActualizacion: boolean;
  riesgo: string;
  notasEjecucion: string | null;
  parametros?: unknown;
}

export interface ActualizarSqlPayload {
  sql: string;
  mensaje: string | null;
  rollbackSql: string | null;
  sinRollbackMotivo: string | null;
  versionEsperada: number;
}

export interface EstablecerRollbackPayload {
  rollbackSql: string | null;
  sinRollbackMotivo: string | null;
  mensaje: string | null;
  versionEsperada: number;
}

export interface PruebaConexion {
  ok: boolean;
  tipo: string;
  mensaje: string;
  fechaUtc: string;
}

export interface ConsultaLecturaResultado {
  columnas: string[];
  filas: Array<Record<string, unknown>>;
  totalFilas: number;
  truncado: boolean;
  baseDatos?: string | null;
}

export interface ExploradorBase {
  nombre: string;
  estado: string | null;
  esSistema: boolean;
}

export interface ExploradorServidor {
  servidor: string;
  puerto: number;
  version: string | null;
  bases: ExploradorBase[];
  aviso: string | null;
}

export interface ExploradorItem {
  nombre: string;
  esquema: string | null;
  tipo: string | null;
  detalle: string | null;
  objectId: number | null;
}

export interface ExploradorLista {
  categoria: string;
  ambito: string;
  baseDatos: string | null;
  items: ExploradorItem[];
  aviso: string | null;
}

export interface ExploradorLinea {
  etiqueta: string;
  valor: string;
}

export interface ExploradorDetalle {
  titulo: string;
  lineas: ExploradorLinea[];
  definicion: string | null;
  script: string | null;
  aviso: string | null;
}

export interface CatalogoColumna {
  nombre: string;
  tipo: string;
  esNulable: boolean;
}

export interface CatalogoObjeto {
  esquema: string;
  nombre: string;
  tipo: string;
  columnas: CatalogoColumna[];
  parametros: string[];
}

export interface CatalogoSql {
  baseDatos: string;
  esquemas: string[];
  objetos: CatalogoObjeto[];
  aviso: string | null;
}

export interface DiagnosticoSql {
  linea: number;
  columna: number | null;
  mensaje: string;
  numero: number | null;
}

export interface ValidarSintaxisResultado {
  valido: boolean;
  diagnosticos: DiagnosticoSql[];
}

export interface DetalleExploradorParams {
  ambito: 'base' | 'servidor';
  baseDatos?: string;
  categoria: string;
  esquema?: string;
  nombre?: string;
  objectId?: number | null;
}

export interface SqlConsultaAprendida {
  idConsultaAprendida: number;
  idUsuario: number;
  baseDatos: string;
  titulo: string;
  proposito: string | null;
  sqlTexto: string;
  tablas: string | null;
  etiquetas: string | null;
  usos: number;
  ultimasFilas: number | null;
  ultimoResultado: string | null;
  origen: string;
  fechaPrimerUso: string;
  fechaUltimoUso: string;
}

export interface SqlBitacoraEvento {
  idBitacora: number;
  idUsuario: number;
  tipo: string;
  baseDatos: string | null;
  objeto: string | null;
  referencia: string | null;
  titulo: string;
  contenido: string;
  fechaEvento: string;
}

export interface SqlConocimientoResumen {
  idConocimiento: number;
  tipo: string;
  baseDatos: string;
  esquema: string;
  objeto: string;
  titulo: string;
  extracto: string;
  version: number;
  fechaModificacion: string;
}

export interface SqlConocimientoVersion {
  numero: number;
  titulo: string;
  contenido: string;
  origen: string;
  nota: string | null;
  fechaCreacion: string;
  idUsuario: number | null;
}

export interface SqlConocimiento {
  idConocimiento: number;
  tipo: string;
  baseDatos: string;
  esquema: string;
  objeto: string;
  titulo: string;
  contenido: string;
  version: number;
  fechaCreacion: string;
  fechaModificacion: string;
  idUsuarioModificacion: number | null;
  versiones: SqlConocimientoVersion[];
  relaciones: SqlConocimientoRelacion[];
}

export interface SqlConocimientoNodo {
  idConocimiento: number;
  tipo: string;
  baseDatos: string;
  esquema: string;
  objeto: string;
  titulo: string;
  grado: number;
}

export interface SqlConocimientoEnlace {
  origen: number;
  destino: number;
  tipo: string;
  automatica: boolean;
  idRelacion: number | null;
  motivo: string | null;
  idUsuario: number | null;
  fecha: string | null;
}

export interface SqlConocimientoGrafo {
  nodos: SqlConocimientoNodo[];
  enlaces: SqlConocimientoEnlace[];
}

export interface SqlConocimientoRelacion {
  idRelacion: number | null;
  tipo: string;
  automatica: boolean;
  direccion: 'sale' | 'entra';
  ficha: SqlConocimientoNodo;
  motivo: string | null;
  idUsuario: number | null;
  fecha: string | null;
}

export interface SqlUsuarioConDatos {
  idUsuario: number;
  nombre: string;
  bandeja: number;
  consultas: number;
  bitacora: number;
}
