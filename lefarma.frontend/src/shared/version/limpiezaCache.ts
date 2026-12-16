import { create } from 'zustand';
import { API } from '@/shared/api/apiClient';
import { useAuthStore } from '@/shared/auth/authStore';
import type { ApiResponse } from '@/types/api.types';
import type { CierreSesion, SseCacheLimpiarEvent } from '@/types/sse.types';
import {
  CLAVE_EPOCA,
  CLAVE_LIMPIAR_AL_ARRANCAR,
  CLAVE_PROGRAMADA_ADELANTADA,
  cerrarSesionYBorrarTodo,
  hayDatosTemporales,
  marcarCierreDeSesion,
} from './limpiezaAlArrancar';

/**
 * "Limpiar caché de usuarios" (Configuración → Caché de usuarios).
 *
 * El servidor numera cada limpieza (la "época"). Este navegador guarda la última
 * que aplicó; si el servidor tiene una mayor —por /api/version, por /sincronizar
 * o por el evento SSE cache.limpiar— se marca como pendiente y se aplica al
 * arrancar (antes de que la persona interactúe), cuando la persona lo pide en el
 * aviso o en el siguiente cambio de pantalla, salvo que haya elegido esperar:
 * recarga y, antes de que los stores lean localStorage, borra los datos
 * temporales y las cookies (conserva sesión y configuración de la interfaz y de
 * las tablas; ver limpiezaAlArrancar.ts). La recarga trae además la versión
 * publicada: index.html va con no-cache y los assets cambian de nombre. Al
 * volver a entrar, /sincronizar confirma la época al servidor. Solo una limpieza
 * inmediata, programada o que cierra la sesión recarga sin esperar a la persona; la
 * última borra también la sesión y las preferencias.
 */

export interface LimpiezaProgramada {
  idCacheLimpiezaProgramada: number;
  fechaProgramada: string;
}

interface AvisoLimpieza {
  epoca: number | null;
  cierre: CierreSesion | null;
  pospuesta: boolean;
  programada: LimpiezaProgramada | null;
}

export const useAvisoLimpieza = create<AvisoLimpieza>(() => ({
  epoca: null,
  cierre: null,
  pospuesta: false,
  programada: null,
}));

function leerEpocaLocal(): number {
  try {
    const numero = Number(localStorage.getItem(CLAVE_EPOCA) ?? 0);
    return Number.isFinite(numero) && numero > 0 ? numero : 0;
  } catch {
    return 0;
  }
}

function guardarEpocaLocal(epoca: number): boolean {
  try {
    localStorage.setItem(CLAVE_EPOCA, String(epoca));
    return localStorage.getItem(CLAVE_EPOCA) === String(epoca);
  } catch {
    return false;
  }
}

/**
 * Registra la época que reporta el servidor y decide si hay que limpiar. Un
 * navegador sin época guardada cuenta como época 0: puede traer datos de antes
 * de que existiera la limpieza, así que también limpia.
 */
export function recibirEpocaDelServidor(epoca: unknown, cierre?: CierreSesion | null) {
  if (typeof epoca !== 'number' || !Number.isFinite(epoca) || epoca < 0) return;

  const local = leerEpocaLocal();
  const { epoca: pendiente } = useAvisoLimpieza.getState();
  if (epoca > local && (pendiente === null || epoca > pendiente)) {
    useAvisoLimpieza.setState({ epoca, pospuesta: false });
  }
  if (cierre && cierre.epoca > local) useAvisoLimpieza.setState({ cierre });
}

export function hayLimpiezaPendiente(): boolean {
  return useAvisoLimpieza.getState().epoca !== null;
}

export function posponerLimpieza() {
  useAvisoLimpieza.setState({ pospuesta: true });
}

export function actualizarInterfazAhora() {
  aplicarLimpiezaPendiente();
  window.location.reload();
}

export function adelantarLimpiezaProgramada(idProgramada: number) {
  try {
    localStorage.setItem(CLAVE_PROGRAMADA_ADELANTADA, String(idProgramada));
    sessionStorage.setItem(CLAVE_LIMPIAR_AL_ARRANCAR, 'programada');
  } catch {}
  window.location.reload();
}

export function fueAdelantada(idProgramada: number): boolean {
  try {
    return localStorage.getItem(CLAVE_PROGRAMADA_ADELANTADA) === String(idProgramada);
  } catch {
    return false;
  }
}

export function recibirOrdenDeLimpieza({ epoca, modo, idProgramada, cierre }: SseCacheLimpiarEvent) {
  if (cierre) {
    cerrarSesionYBorrarTodo(cierre.epoca, cierre.fecha);
    return;
  }

  if (idProgramada && fueAdelantada(idProgramada) && !hayLimpiezaPendiente()) {
    if (guardarEpocaLocal(epoca)) void sincronizarEpocaConServidor();
    return;
  }

  recibirEpocaDelServidor(epoca);
  if (modo === 'inmediata') actualizarInterfazAhora();
}

/**
 * Con sesión: pregunta la época vigente de la persona (global o personal) y, de
 * paso, confirma al servidor las limpiezas que este navegador ya aplicó.
 */
export async function sincronizarEpocaConServidor() {
  if (!useAuthStore.getState().isAuthenticated) return;
  try {
    const local = leerEpocaLocal();
    const respuesta = await API.post<
      ApiResponse<{
        epoca: number;
        reiniciar?: boolean;
        programada?: LimpiezaProgramada | null;
        cierre?: CierreSesion | null;
      }>
    >('/configuracion/cache/sincronizar', { epocaLocal: local > 0 ? local : null });
    const datos = respuesta.data?.data;
    useAvisoLimpieza.setState({ programada: datos?.programada ?? null });
    if (datos?.reiniciar) {
      // La época guardada es mayor que cualquier limpieza del servidor (tabla
      // recreada o base restaurada): se vuelve a empezar desde la vigente.
      try {
        localStorage.removeItem(CLAVE_EPOCA);
      } catch {
        return;
      }
    }
    recibirEpocaDelServidor(datos?.epoca, datos?.cierre);
    if (useAvisoLimpieza.getState().cierre && aplicarLimpiezaPendiente()) window.location.reload();
  } catch {
    // Sin red o sin la tabla todavía: se reintenta en la siguiente revisión.
  }
}

/**
 * Prepara la limpieza pendiente. Devuelve true si la página debe recargarse; el
 * borrado ocurre al arrancar la página nueva (limpiezaAlArrancar.ts). No recarga
 * si no puede guardar la época (evita recargas en bucle).
 */
export function aplicarLimpiezaPendiente(): boolean {
  const { epoca, cierre } = useAvisoLimpieza.getState();
  if (epoca === null) return false;
  useAvisoLimpieza.setState({ epoca: null, cierre: null, pospuesta: false });

  // Otra pestaña ya la aplicó: comparten localStorage.
  if (leerEpocaLocal() >= epoca) return false;

  if (!cierre && !hayDatosTemporales()) {
    // Nada temporal que borrar (p. ej. un navegador nuevo): basta con registrarla
    // y confirmarla.
    if (guardarEpocaLocal(epoca)) void sincronizarEpocaConServidor();
    return false;
  }

  try {
    if (cierre) marcarCierreDeSesion(cierre.fecha);
    else sessionStorage.setItem(CLAVE_LIMPIAR_AL_ARRANCAR, String(epoca));
  } catch {
    return false;
  }
  if (!guardarEpocaLocal(epoca)) {
    sessionStorage.removeItem(CLAVE_LIMPIAR_AL_ARRANCAR);
    return false;
  }
  return true;
}
