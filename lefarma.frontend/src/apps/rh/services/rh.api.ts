import { API } from '@/shared/api/apiClient';
import type { ApiResponse } from '@/types/api.types';
import type {
  AutorizacionesIncidenciasResponse,
  CalendarioGlobalEvento,
  CalendarioGlobalRequest,
  CalendarioLaboralRequest,
  CalendarioLaboralResponse,
  CreateIncidenciaChecadoConfigRequest,
  CreateTipoSolicitudRequest,
  DiasJornadaRequest,
  DiasJornadaResponse,
  IncidenciaChecadoConfigResponse,
  IncidenciaChecadoResponse,
  IncidenciasChecadoConsultaRequest,
  IncidenciasChecadoResumenEmpleadoRequest,
  IncidenciasChecadoResumenEmpleadoResponse,
  MisIncidenciasChecadoResponse,
  MisLimitesResponse,
  NotificarIncidenciasResumenRequest,
  NotificarIncidenciasResumenResponse,
  PagedResult,
  PlantillaIncidenciaChecado,
  ReglasDescuentoResponse,
  SolicitudPersonalFilterParams,
  SolicitudPersonalResponse,
  TipoSolicitudRequest,
  TipoSolicitudResponse,
  UpdateIncidenciaChecadoConfigRequest,
  UpdateTipoSolicitudRequest,
  EmpleadoDestinatariosResponse
} from '@/types/solicitudPersonal.types';
import type { DiaHabilFilters, DiaHabilResponse } from '@/types/vacaciones.types';
import type {
  EmpleadoJefesConfigListItem,
  EmpleadoJefesConfigResponse,
  EmpleadoJefesCadenaResponse,
  UpdateEmpleadoJefesConfigRequest,
} from '@/types/jefesNiveles.types';

export interface UsuarioCatalogo {
  idUsuario: number;
  samAccountName?: string | null;
  nombreCompleto?: string | null;
  correo?: string | null;
  esActivo: boolean;
}

export interface EmpleadoChecadoResponse {
  checa: boolean;
}

const LIMITES_ENDPOINT = '/solicitudes-personal/limites-solicitudes';
const TIPOS_SOLICITUD_ENDPOINT = '/rh/TiposSolicitud';

export const misLimitesApi = {
  get: (idUsuario?: number) =>
    API.get<ApiResponse<MisLimitesResponse>>(LIMITES_ENDPOINT, {
      params: idUsuario ? { idUsuario } : undefined,
    }),
};

export const calendarioApi = {
  get: (request: CalendarioGlobalRequest) =>
    API.get<ApiResponse<CalendarioGlobalEvento[]>>('/solicitudes-personal/calendario', {
      params: request,
    }),
};

export const calendarioLaboralApi = {
  get: (request: CalendarioLaboralRequest) =>
    API.get<ApiResponse<CalendarioLaboralResponse[]>>('/calendario/laboral', {
      params: request,
    }),
};

export const misDiasJornadaApi = {
  get: (request: DiasJornadaRequest) =>
    API.get<ApiResponse<DiasJornadaResponse>>('/calendario/mis-dias-jornada', {
      params: request,
    }),
};

export const diasHabilesApi = {
  get: (request: DiaHabilFilters) =>
    API.get<ApiResponse<DiaHabilResponse[]>>('/rh/vacaciones/dias-habiles', {
      params: request,
    }),
};

const misIncidenciasEnCurso = new Map<
  string,
  ReturnType<typeof API.get<ApiResponse<MisIncidenciasChecadoResponse>>>
>();

export const misIncidenciasChecadoApi = {
  get: (request: { anio: number; mes: number } | { fechaDesde: string; fechaHasta: string }) => {
    const clave = JSON.stringify(request);
    const enCurso = misIncidenciasEnCurso.get(clave);
    if (enCurso) return enCurso;
    const peticion = API.get<ApiResponse<MisIncidenciasChecadoResponse>>(
      '/rh/mis-incidencias-checado',
      { params: request }
    ).finally(() => misIncidenciasEnCurso.delete(clave));
    misIncidenciasEnCurso.set(clave, peticion);
    return peticion;
  },
};

export const incidenciasChecadoApi = {
  get: (request: IncidenciasChecadoConsultaRequest, signal?: AbortSignal) =>
    API.get<ApiResponse<PagedResult<IncidenciaChecadoResponse>>>('/rh/incidencias-checado', {
      params: request,
      signal,
    }),
  getByEmpleado: (nomina: number, fechaInicio: string, fechaFin: string, signal?: AbortSignal) =>
    API.get<ApiResponse<IncidenciaChecadoResponse[]>>(
      `/rh/incidencias-checado/empleado/${nomina}`,
      {
        params: { fechaInicio, fechaFin, limite: 1000 },
        signal,
      }
    ),
  getResumen: (request: IncidenciasChecadoResumenEmpleadoRequest, signal?: AbortSignal) =>
    API.get<ApiResponse<PagedResult<IncidenciasChecadoResumenEmpleadoResponse>>>(
      '/rh/incidencias-checado/resumen-empleados',
      {
        params: request,
        signal,
      }
    ),
  getReglas: () =>
    API.get<ApiResponse<ReglasDescuentoResponse>>('/rh/incidencias-checado/reglas-descuento'),
};

export const solicitudesPersonalApi = {
  getAll: (params: SolicitudPersonalFilterParams = { verTodas: true }) =>
    API.get<ApiResponse<PagedResult<SolicitudPersonalResponse>>>('/solicitudes-personal', {
      params,
    }),
  getById: (id: number) =>
    API.get<ApiResponse<SolicitudPersonalResponse>>(`/solicitudes-personal/${id}`),
};

export const autorizacionesIncidenciasApi = {
  get: (params: { anio: number; mes: number }) =>
    API.get<ApiResponse<AutorizacionesIncidenciasResponse>>(
      '/solicitudes-personal/autorizaciones-incidencias',
      { params }
    ),
};

export const tipoSolicitudApi = {
  getAll: (query: TipoSolicitudRequest) =>
    API.get<ApiResponse<TipoSolicitudResponse[]>>(TIPOS_SOLICITUD_ENDPOINT, { params: query }),
  getActivos: () =>
    API.get<ApiResponse<TipoSolicitudResponse[]>>(`${TIPOS_SOLICITUD_ENDPOINT}/activos`),
  getById: (id: number) =>
    API.get<ApiResponse<TipoSolicitudResponse>>(`${TIPOS_SOLICITUD_ENDPOINT}/${id}`),
  create: (payload: CreateTipoSolicitudRequest) =>
    API.post<ApiResponse<TipoSolicitudResponse>>(TIPOS_SOLICITUD_ENDPOINT, payload),
  update: (id: number, payload: UpdateTipoSolicitudRequest) =>
    API.put<ApiResponse<TipoSolicitudResponse>>(`${TIPOS_SOLICITUD_ENDPOINT}/${id}`, payload),
  remove: (id: number) => API.delete<ApiResponse<void>>(`${TIPOS_SOLICITUD_ENDPOINT}/${id}`),
};

export const usuariosCatalogoApi = {
  getAll: () =>
    API.get<ApiResponse<UsuarioCatalogo[]>>('/admin/usuarios').then((res) =>
      res.data.success ? (res.data.data ?? []) : []
    ),
  getDestinatariosDefault: () =>
    API.get<ApiResponse<number[]>>('/auth/usuarios/destinatarios-default').then((res) =>
      res.data.success ? (res.data.data ?? []) : []
    ),
};

const INCIDENCIAS_CHECADO_CONFIG_ENDPOINT = '/rh/incidencias-checado-config';

export const incidenciaChecadoConfigApi = {
  getAll: () =>
    API.get<ApiResponse<IncidenciaChecadoConfigResponse[]>>(INCIDENCIAS_CHECADO_CONFIG_ENDPOINT),
  getById: (id: number) =>
    API.get<ApiResponse<IncidenciaChecadoConfigResponse>>(`${INCIDENCIAS_CHECADO_CONFIG_ENDPOINT}/${id}`),
  create: (payload: CreateIncidenciaChecadoConfigRequest) =>
    API.post<ApiResponse<IncidenciaChecadoConfigResponse>>(INCIDENCIAS_CHECADO_CONFIG_ENDPOINT, payload),
  update: (id: number, payload: UpdateIncidenciaChecadoConfigRequest) =>
    API.put<ApiResponse<IncidenciaChecadoConfigResponse>>(`${INCIDENCIAS_CHECADO_CONFIG_ENDPOINT}/${id}`, payload),
};

export const notificarIncidenciaChecadoApi = {
  getPlantillas: () =>
    API.get<ApiResponse<PlantillaIncidenciaChecado[]>>('/rh/incidencias-checado/plantillas'),
  getDestinatariosPorNominas: (nominas: number[]) =>
  API.get<ApiResponse<EmpleadoDestinatariosResponse[]>>(
    `/rh/incidencias-checado/destinatarios-default?${nominas.map(n => `nominas=${n}`).join('&')}`
  ).then(res => res.data.success ? (res.data.data ?? []) : []),
  sendResumen: (payload: NotificarIncidenciasResumenRequest) =>
    API.post<ApiResponse<NotificarIncidenciasResumenResponse>>(
      '/rh/incidencias-checado/notificar-resumen',
      payload
    ),
};

export const empleadoApi = {
  getMiChequeo: () => API.get<ApiResponse<EmpleadoChecadoResponse>>('/rh/empleados/mi-chequeo'),
};

const JEFES_NIVELES_ENDPOINT = '/config/empleados/jefes-config';

export const empleadoJefesConfigApi = {
  getList: () =>
    API.get<ApiResponse<EmpleadoJefesConfigListItem[]>>(`${JEFES_NIVELES_ENDPOINT}/list`),
  getByUsuario: (idUsuario: number) =>
    API.get<ApiResponse<EmpleadoJefesConfigResponse>>(
      `/config/empleados/${idUsuario}/jefes-config`
    ),
  getCadena: (idUsuario: number) =>
    API.get<ApiResponse<EmpleadoJefesCadenaResponse>>(
      `/config/empleados/${idUsuario}/jefes-cadena`
    ),
  update: (idUsuario: number, payload: UpdateEmpleadoJefesConfigRequest) =>
    API.put<ApiResponse<EmpleadoJefesConfigResponse>>(
      `/config/empleados/${idUsuario}/jefes-config`,
      payload
    ),
};

export default {
  misLimitesApi,
  calendarioApi,
  calendarioLaboralApi,
  misDiasJornadaApi,
  diasHabilesApi,
  misIncidenciasChecadoApi,
  incidenciasChecadoApi,
  notificarIncidenciaChecadoApi,
  empleadoApi,
  incidenciaChecadoConfigApi,
  solicitudesPersonalApi,
  autorizacionesIncidenciasApi,
  tipoSolicitudApi,
  usuariosCatalogoApi,
  empleadoJefesConfigApi,
};
