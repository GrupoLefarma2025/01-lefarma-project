import { API } from '@/shared/api/apiClient';
import type { ApiResponse } from '@/types/api.types';

const BASE = '/configuracion/cache';

export interface LimpiezaCache {
  idCacheLimpieza: number;
  alcance: 'global' | 'usuario';
  idUsuarioObjetivo: number | null;
  nombreUsuarioObjetivo: string | null;
  motivo: string | null;
  cierraSesion: boolean;
  fechaCreacion: string;
  fechaAplicacion: string | null;
  idUsuarioCreacion: number;
  nombreUsuarioCreacion: string | null;
  conectado?: boolean | null;
  conexionesAvisadas?: number | null;
}

export interface UsuarioCache {
  idUsuario: number;
  samAccountName: string | null;
  nombreCompleto: string;
  correo: string | null;
  conectado: boolean;
  ultimaLimpieza: LimpiezaCache | null;
}

export interface EstadoCache {
  version: string;
  epocaGlobal: number;
  conexionesActivas: number;
  usuariosConectados: number;
  ultimaLimpiezaGlobal: LimpiezaCache | null;
}

export interface LimpiarCachePayload {
  alcance: 'global' | 'usuario';
  idUsuario?: number;
  motivo?: string;
  modo: 'aviso' | 'inmediata' | 'sesion';
}

export interface ProgramarLimpiezaPayload {
  alcance: 'global' | 'usuario';
  idUsuario?: number;
  motivo?: string;
  fechaProgramada: string;
}

export interface LimpiezaCacheProgramada {
  idCacheLimpiezaProgramada: number;
  alcance: 'global' | 'usuario';
  idUsuarioObjetivo: number | null;
  nombreUsuarioObjetivo: string | null;
  motivo: string | null;
  fechaProgramada: string;
  fechaCreacion: string;
  idUsuarioCreacion: number;
  nombreUsuarioCreacion: string | null;
}

export async function obtenerEstadoCache(): Promise<EstadoCache> {
  const respuesta = await API.get<ApiResponse<EstadoCache>>(`${BASE}/estado`);
  return respuesta.data.data;
}

export async function obtenerHistorialCache(maximo = 100): Promise<LimpiezaCache[]> {
  const respuesta = await API.get<ApiResponse<LimpiezaCache[]>>(`${BASE}/historial`, {
    params: { maximo },
  });
  return respuesta.data.data ?? [];
}

export async function limpiarCache(
  payload: LimpiarCachePayload,
): Promise<{ mensaje: string; limpieza: LimpiezaCache }> {
  const respuesta = await API.post<ApiResponse<LimpiezaCache>>(`${BASE}/limpiar`, payload);
  return { mensaje: respuesta.data.message ?? 'Limpieza enviada.', limpieza: respuesta.data.data };
}

export async function programarLimpiezaCache(
  payload: ProgramarLimpiezaPayload,
): Promise<LimpiezaCacheProgramada> {
  const respuesta = await API.post<ApiResponse<LimpiezaCacheProgramada>>(`${BASE}/programadas`, payload);
  return respuesta.data.data;
}

export async function obtenerLimpiezasProgramadas(): Promise<LimpiezaCacheProgramada[]> {
  const respuesta = await API.get<ApiResponse<LimpiezaCacheProgramada[]>>(`${BASE}/programadas`);
  return respuesta.data.data ?? [];
}

export async function cancelarLimpiezaProgramada(idProgramada: number): Promise<void> {
  await API.delete(`${BASE}/programadas/${idProgramada}`);
}
