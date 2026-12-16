import type { AxiosResponse } from 'axios';
import apiClient from '@/shared/api/apiClient';
import type { ApiError, ApiResponse } from '@/types/api.types';
import type {
  ActualizarSqlPayload,
  CatalogoSql,
  ConsultaLecturaResultado,
  CrearConsultaPayload,
  DetalleExploradorParams,
  EstablecerRollbackPayload,
  ExploradorDetalle,
  ExploradorLista,
  ExploradorServidor,
  PruebaConexion,
  SqlBitacoraEvento,
  SqlConexion,
  SqlConexionPayload,
  SqlConocimiento,
  SqlConocimientoGrafo,
  SqlConocimientoResumen,
  SqlConsultaAprendida,
  SqlConsultaDetalle,
  SqlConsultaMensaje,
  SqlConsultaResumen,
  SqlUsuarioConDatos,
  TipoAccesoSql,
  ValidarSintaxisResultado,
} from '../types';

const BASE = '/sql';
const TIMEOUT_MS = 30000;
const TIMEOUT_LARGO_MS = 180000;

function desenvuelve<T>(respuesta: AxiosResponse<ApiResponse<T>>): T {
  const cuerpo = respuesta.data;

  if (cuerpo && typeof cuerpo === 'object' && 'success' in cuerpo && typeof cuerpo.success === 'boolean') {
    if (!cuerpo.success) {
      const error: ApiError = {
        message: cuerpo.message || 'La operación no se completó.',
        errors: cuerpo.errors,
        statusCode: 400,
      };
      throw error;
    }
    return cuerpo.data;
  }

  return cuerpo as unknown as T;
}

export function mensajeErrorSql(error: unknown): string {
  const candidato = error as {
    message?: string;
    response?: { data?: { message?: string; errors?: Array<{ description?: string }> } };
    errors?: Array<{ description?: string }>;
  } | null;

  const deApi = candidato?.response?.data?.errors?.[0]?.description
    || candidato?.response?.data?.message
    || candidato?.errors?.[0]?.description;
  if (deApi) return deApi;
  if (candidato?.message) return candidato.message;
  return 'No se pudo completar la operación.';
}

export async function listarConexiones(activo?: boolean): Promise<SqlConexion[]> {
  const respuesta = await apiClient.get<ApiResponse<SqlConexion[]>>(`${BASE}/conexiones`, {
    params: activo === undefined ? undefined : { activo: String(activo) },
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta) ?? [];
}

export async function crearConexion(payload: SqlConexionPayload): Promise<SqlConexion> {
  const respuesta = await apiClient.post<ApiResponse<SqlConexion>>(`${BASE}/conexiones`, payload, {
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta);
}

export async function actualizarConexion(id: number, payload: SqlConexionPayload): Promise<SqlConexion> {
  const respuesta = await apiClient.put<ApiResponse<SqlConexion>>(`${BASE}/conexiones/${id}`, payload, {
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta);
}

export async function guardarColorProyecto(proyecto: string, color: string | null): Promise<void> {
  const respuesta = await apiClient.put<ApiResponse<null>>(`${BASE}/proyectos/color`, { proyecto, color }, {
    timeout: TIMEOUT_MS,
  });
  desenvuelve(respuesta);
}

export async function eliminarConexion(id: number): Promise<void> {
  const respuesta = await apiClient.delete<ApiResponse<null>>(`${BASE}/conexiones/${id}`, {
    timeout: TIMEOUT_MS,
  });
  desenvuelve(respuesta);
}

export async function cambiarEstadoConexion(id: number, activo: boolean): Promise<SqlConexion> {
  const respuesta = await apiClient.post<ApiResponse<SqlConexion>>(
    `${BASE}/conexiones/${id}/cambiar-estado`,
    { activo },
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export async function guardarCredencial(
  idConexion: number,
  tipo: TipoAccesoSql,
  usuario: string,
  contrasena: string | null,
): Promise<SqlConexion> {
  const respuesta = await apiClient.put<ApiResponse<SqlConexion>>(
    `${BASE}/conexiones/${idConexion}/credenciales/${tipo}`,
    { usuario, contrasena },
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export async function eliminarCredencial(idConexion: number, tipo: TipoAccesoSql): Promise<SqlConexion> {
  const respuesta = await apiClient.delete<ApiResponse<SqlConexion>>(
    `${BASE}/conexiones/${idConexion}/credenciales/${tipo}`,
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export async function probarConexion(idConexion: number, tipo: TipoAccesoSql): Promise<PruebaConexion> {
  const respuesta = await apiClient.post<ApiResponse<PruebaConexion>>(
    `${BASE}/conexiones/${idConexion}/probar/${tipo}`,
    undefined,
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export async function consultarLectura(
  idConexion: number,
  sql: string,
  proposito: string,
  maxFilas = 100,
  baseDatos?: string,
): Promise<ConsultaLecturaResultado> {
  const respuesta = await apiClient.post<ApiResponse<ConsultaLecturaResultado>>(
    `${BASE}/conexiones/${idConexion}/consultar-lectura`,
    { sql, proposito, maxFilas, baseDatos: baseDatos ?? null },
    { timeout: TIMEOUT_LARGO_MS },
  );
  return desenvuelve(respuesta);
}

export async function listarBasesConexion(payload: {
  servidor: string;
  puerto: number;
  usuario: string;
  contrasena: string;
}): Promise<ExploradorServidor> {
  const respuesta = await apiClient.post<ApiResponse<ExploradorServidor>>(`${BASE}/conexiones/bases`, payload, {
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta);
}

export async function obtenerServidorExplorador(idConexion: number): Promise<ExploradorServidor> {
  const respuesta = await apiClient.get<ApiResponse<ExploradorServidor>>(
    `${BASE}/conexiones/${idConexion}/explorador/servidor`,
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export async function listarExplorador(
  idConexion: number,
  ambito: 'base' | 'servidor',
  categoria: string,
  baseDatos?: string,
): Promise<ExploradorLista> {
  const respuesta = await apiClient.get<ApiResponse<ExploradorLista>>(
    `${BASE}/conexiones/${idConexion}/explorador/lista`,
    {
      params: { ambito, categoria, baseDatos: ambito === 'base' ? baseDatos : undefined },
      timeout: TIMEOUT_MS,
    },
  );
  return desenvuelve(respuesta);
}

export async function obtenerDetalleExplorador(
  idConexion: number,
  params: DetalleExploradorParams,
): Promise<ExploradorDetalle> {
  const respuesta = await apiClient.get<ApiResponse<ExploradorDetalle>>(
    `${BASE}/conexiones/${idConexion}/explorador/detalle`,
    {
      params: {
        ambito: params.ambito,
        categoria: params.categoria,
        baseDatos: params.ambito === 'base' ? params.baseDatos : undefined,
        esquema: params.esquema || undefined,
        nombre: params.nombre || undefined,
        objectId: params.objectId ?? undefined,
      },
      timeout: TIMEOUT_MS,
    },
  );
  return desenvuelve(respuesta);
}

export async function obtenerCatalogo(
  idConexion: number,
  baseDatos: string,
  refrescar = false,
): Promise<CatalogoSql> {
  const respuesta = await apiClient.get<ApiResponse<CatalogoSql>>(
    `${BASE}/conexiones/${idConexion}/explorador/${encodeURIComponent(baseDatos)}/catalogo`,
    { params: refrescar ? { refrescar: 'true' } : undefined, timeout: TIMEOUT_LARGO_MS },
  );
  return desenvuelve(respuesta);
}

export async function validarSintaxis(
  idConexion: number,
  baseDatos: string | undefined,
  sql: string,
): Promise<ValidarSintaxisResultado> {
  const respuesta = await apiClient.post<ApiResponse<ValidarSintaxisResultado>>(
    `${BASE}/conexiones/${idConexion}/validar-sintaxis`,
    { sql, baseDatos: baseDatos ?? null },
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export interface FiltrosBandejaSql {
  buscar?: string;
  proyecto?: string;
  riesgo?: string;
  tipoCambio?: string;
  idConexion?: number;
  ambiente?: string;
  soloActualizaciones?: boolean;
}

export async function listarBandeja(filtros: FiltrosBandejaSql = {}): Promise<SqlConsultaResumen[]> {
  const params: Record<string, string> = {};
  if (filtros.buscar?.trim()) params.buscar = filtros.buscar.trim();
  if (filtros.proyecto) params.proyecto = filtros.proyecto;
  if (filtros.riesgo) params.riesgo = filtros.riesgo;
  if (filtros.tipoCambio) params.tipoCambio = filtros.tipoCambio;
  if (filtros.idConexion) params.idConexion = String(filtros.idConexion);
  if (filtros.ambiente) params.ambiente = filtros.ambiente;
  if (filtros.soloActualizaciones) params.soloActualizaciones = 'true';

  const respuesta = await apiClient.get<ApiResponse<SqlConsultaResumen[]>>(`${BASE}/bandeja`, {
    params,
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta) ?? [];
}

export async function obtenerConsulta(id: number): Promise<SqlConsultaDetalle> {
  const respuesta = await apiClient.get<ApiResponse<SqlConsultaDetalle>>(`${BASE}/bandeja/${id}`, {
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta);
}

export async function crearConsulta(payload: CrearConsultaPayload): Promise<SqlConsultaDetalle> {
  const respuesta = await apiClient.post<ApiResponse<SqlConsultaDetalle>>(`${BASE}/bandeja`, payload, {
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta);
}

export async function actualizarSql(id: number, payload: ActualizarSqlPayload): Promise<SqlConsultaDetalle> {
  const respuesta = await apiClient.put<ApiResponse<SqlConsultaDetalle>>(
    `${BASE}/bandeja/${id}/sql`,
    payload,
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export async function establecerRollback(
  id: number,
  payload: EstablecerRollbackPayload,
): Promise<SqlConsultaDetalle> {
  const respuesta = await apiClient.put<ApiResponse<SqlConsultaDetalle>>(
    `${BASE}/bandeja/${id}/rollback`,
    payload,
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export async function restaurarVersion(
  id: number,
  numero: number,
  versionEsperada: number,
): Promise<SqlConsultaDetalle> {
  const respuesta = await apiClient.post<ApiResponse<SqlConsultaDetalle>>(
    `${BASE}/bandeja/${id}/restaurar-version/${numero}`,
    { versionEsperada, mensaje: null },
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export async function agregarMensaje(id: number, texto: string): Promise<SqlConsultaMensaje> {
  const respuesta = await apiClient.post<ApiResponse<SqlConsultaMensaje>>(
    `${BASE}/bandeja/${id}/mensajes`,
    { texto },
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export async function ejecutarConsulta(id: number): Promise<SqlConsultaDetalle> {
  const respuesta = await apiClient.post<ApiResponse<SqlConsultaDetalle>>(
    `${BASE}/bandeja/${id}/ejecutar`,
    undefined,
    { timeout: TIMEOUT_LARGO_MS },
  );
  return desenvuelve(respuesta);
}

export async function ejecutarRollback(id: number): Promise<SqlConsultaDetalle> {
  const respuesta = await apiClient.post<ApiResponse<SqlConsultaDetalle>>(
    `${BASE}/bandeja/${id}/ejecutar-rollback`,
    undefined,
    { timeout: TIMEOUT_LARGO_MS },
  );
  return desenvuelve(respuesta);
}

export async function archivarConsulta(id: number, nota: string | null): Promise<SqlConsultaDetalle> {
  const respuesta = await apiClient.post<ApiResponse<SqlConsultaDetalle>>(
    `${BASE}/bandeja/${id}/archivar`,
    { nota },
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export async function cancelarConsulta(id: number, motivo: string): Promise<SqlConsultaDetalle> {
  const respuesta = await apiClient.post<ApiResponse<SqlConsultaDetalle>>(
    `${BASE}/bandeja/${id}/cancelar`,
    { motivo },
    { timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}

export interface FuenteMemoriaSql {
  todos?: boolean;
  idUsuario?: number | null;
}

function paramsMemoria(buscar: string, fuente: FuenteMemoriaSql): Record<string, string> {
  const params: Record<string, string> = {};
  if (buscar.trim()) params.buscar = buscar.trim();
  if (fuente.todos && fuente.idUsuario) params.idUsuario = String(fuente.idUsuario);
  return params;
}

export async function listarConsultasAprendidas(
  buscar: string,
  fuente: FuenteMemoriaSql = {},
): Promise<SqlConsultaAprendida[]> {
  const ruta = fuente.todos ? `${BASE}/todos/consultas-aprendidas` : `${BASE}/consultas-aprendidas`;
  const respuesta = await apiClient.get<ApiResponse<SqlConsultaAprendida[]>>(ruta, {
    params: paramsMemoria(buscar, fuente),
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta) ?? [];
}

export async function listarBitacora(buscar: string, fuente: FuenteMemoriaSql = {}): Promise<SqlBitacoraEvento[]> {
  const ruta = fuente.todos ? `${BASE}/todos/bitacora` : `${BASE}/bitacora`;
  const respuesta = await apiClient.get<ApiResponse<SqlBitacoraEvento[]>>(ruta, {
    params: paramsMemoria(buscar, fuente),
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta) ?? [];
}

export async function buscarConocimiento(q: string, baseDatos: string): Promise<SqlConocimientoResumen[]> {
  const params: Record<string, string> = {};
  if (q.trim()) params.q = q.trim();
  if (baseDatos.trim()) params.baseDatos = baseDatos.trim();
  const respuesta = await apiClient.get<ApiResponse<SqlConocimientoResumen[]>>(`${BASE}/conocimiento`, {
    params,
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta) ?? [];
}

export async function obtenerConocimiento(id: number): Promise<SqlConocimiento> {
  const respuesta = await apiClient.get<ApiResponse<SqlConocimiento>>(`${BASE}/conocimiento/${id}`, {
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta);
}

export async function obtenerGrafoConocimiento(): Promise<SqlConocimientoGrafo> {
  const respuesta = await apiClient.get<ApiResponse<SqlConocimientoGrafo>>(`${BASE}/conocimiento/grafo`, {
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta) ?? { nodos: [], enlaces: [] };
}

export async function listarUsuariosSql(): Promise<SqlUsuarioConDatos[]> {
  const respuesta = await apiClient.get<ApiResponse<SqlUsuarioConDatos[]>>(`${BASE}/todos/usuarios`, {
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta) ?? [];
}

export async function listarBandejaTodos(idUsuario: number | null, buscar: string): Promise<SqlConsultaResumen[]> {
  const params: Record<string, string> = {};
  if (idUsuario) params.idUsuario = String(idUsuario);
  if (buscar.trim()) params.buscar = buscar.trim();
  const respuesta = await apiClient.get<ApiResponse<SqlConsultaResumen[]>>(`${BASE}/todos/bandeja`, {
    params,
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta) ?? [];
}

export async function obtenerConsultaTodos(id: number): Promise<SqlConsultaDetalle> {
  const respuesta = await apiClient.get<ApiResponse<SqlConsultaDetalle>>(`${BASE}/todos/bandeja/${id}`, {
    timeout: TIMEOUT_MS,
  });
  return desenvuelve(respuesta);
}
