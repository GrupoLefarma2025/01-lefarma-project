import type { AxiosResponse } from 'axios';
import apiClient from '@/shared/api/apiClient';
import type { ApiError, ApiResponse } from '@/types/api.types';
import type { ConsultaEsquema, ConsultaRequest, ConsultaResultado } from './types';

const BASE = '/consultas';
export const TIMEOUT_MS = 20000;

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

export async function obtenerEsquema(
  fuente: string,
  signal?: AbortSignal,
): Promise<ConsultaEsquema> {
  const respuesta = await apiClient.get<ApiResponse<ConsultaEsquema>>(
    `${BASE}/${encodeURIComponent(fuente)}/esquema`,
    { signal, timeout: TIMEOUT_MS },
  );
  return desenvuelve(respuesta);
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
