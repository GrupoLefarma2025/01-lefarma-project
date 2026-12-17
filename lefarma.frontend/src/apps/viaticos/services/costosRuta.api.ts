import { API } from '@/shared/api/apiClient';
import type { ApiResponse } from '@/types/api.types';
import type {
  CoordenadaRuta,
  CostosRutaRequest,
  CostosRutaResponse,
  TrazoRuta,
  UbicacionCaseta,
  UbicacionCasetaPayload,
} from '../types/costosRuta.types';

const BASE = '/viaticos/costos-ruta';

export const costosRutaApi = {
  calcular: (payload: CostosRutaRequest) =>
    API.post<ApiResponse<CostosRutaResponse>>(`${BASE}/calcular`, payload, { timeout: 120_000 }),
  trazo: (puntos: CoordenadaRuta[]) =>
    API.post<ApiResponse<TrazoRuta>>(`${BASE}/trazo`, { puntos }),
  ubicarCaseta: (payload: UbicacionCasetaPayload) =>
    API.post<ApiResponse<UbicacionCaseta>>(`${BASE}/casetas/ubicacion`, payload),
};
