import { API } from '@/shared/api/apiClient';
import type { ApiResponse } from '@/types/api.types';

const BASE = '/configuracion/cache';

export interface LimpiezaCache {
  idCacheLimpieza: number;
  alcance: 'global' | 'usuario';
  idUsuarioObjetivo: number | null;
  nombreUsuarioObjetivo: string | null;
  motivo: string | null;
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
