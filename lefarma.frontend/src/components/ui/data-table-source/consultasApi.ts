import type { AxiosResponse } from 'axios';
import apiClient from '@/shared/api/apiClient';
import { useAuthStore } from '@/shared/auth/authStore';
import type { ApiError, ApiResponse } from '@/types/api.types';
import type { ConsultaEsquema, ConsultaRequest, ConsultaResultado } from './types';

const BASE = '/consultas';
export const TIMEOUT_MS = 20000;
const VIGENCIA_ESQUEMA_MS = 5 * 60 * 1000;

const esquemasEnCache = new Map<string, { promesa: Promise<ConsultaEsquema>; expira: number }>();

useAuthStore.subscribe((estado, previo) => {
  if (estado.isAuthenticated !== previo.isAuthenticated) esquemasEnCache.clear();
});

function desenvuelve<T>(respuesta: AxiosResponse<ApiResponse<T>>): T {
  const cuerpo = respuesta.data;

  if (cuerpo && typeof cuerpo === 'object' && 'success' in cuerpo && typeof cuerpo.success === 'boolean') {
    if (!cuerpo.success) {
      const error: ApiError = {
        message: cuerpo.message || 'La consulta no se completó.',
        errors: cuerpo.errors,
        statusCode: 400,
      };
      throw error;
    }
    return cuerpo.data;
  }

  const error: ApiError = {
    message: 'El servidor devolvió una respuesta inesperada.',
    statusCode: respuesta.status,
  };
  throw error;
}

export function obtenerEsquema(fuente: string): Promise<ConsultaEsquema> {
  const enCache = esquemasEnCache.get(fuente);
  if (enCache && enCache.expira > Date.now()) return enCache.promesa;

  const promesa = apiClient
    .get<ApiResponse<ConsultaEsquema>>(`${BASE}/${encodeURIComponent(fuente)}/esquema`, {
      timeout: TIMEOUT_MS,
    })
    .then((respuesta) => desenvuelve(respuesta));
  esquemasEnCache.set(fuente, { promesa, expira: Date.now() + VIGENCIA_ESQUEMA_MS });
  promesa.catch(() => {
    if (esquemasEnCache.get(fuente)?.promesa === promesa) esquemasEnCache.delete(fuente);
  });
  return promesa;
}

export function invalidarEsquema(fuente: string): void {
  esquemasEnCache.delete(fuente);
}

export async function consultar(
  fuente: string,
  request: ConsultaRequest,
  signal?: AbortSignal,
): Promise<ConsultaResultado> {
  const respuesta = await apiClient.post<ApiResponse<ConsultaResultado>>(
    `${BASE}/${encodeURIComponent(fuente)}`,
    request,
    { signal, timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
}
