import { API } from '@/shared/api/apiClient';
import { useAuthStore } from '@/shared/auth/authStore';
import type { ApiResponse } from '@/types/api.types';
import { CLAVE_EPOCA, CLAVE_LIMPIAR_AL_ARRANCAR, hayDatosTemporales } from './limpiezaAlArrancar';

/**
 * "Limpiar caché de usuarios" (Configuración → Caché de usuarios).
 *
 * El servidor numera cada limpieza (la "época"). Este navegador guarda la última
 * que aplicó; si el servidor tiene una mayor —por /api/version, por /sincronizar
 * o por el evento SSE cache.limpiar— se marca como pendiente y se aplica al
 * arrancar (antes de que la persona interactúe) o en el siguiente cambio de
 * pantalla: recarga y, antes de que los stores lean localStorage, borra los datos
 * temporales y las cookies (conserva sesión y configuración de la interfaz y de
 * las tablas; ver limpiezaAlArrancar.ts). La recarga trae además la versión
 * publicada: index.html va con no-cache y los assets cambian de nombre. Al
 * volver a entrar, /sincronizar confirma la época al servidor. Nunca recarga a
 * media captura.
 */

let epocaPendiente: number | null = null;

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
export function recibirEpocaDelServidor(epoca: unknown) {
  if (typeof epoca !== 'number' || !Number.isFinite(epoca) || epoca < 0) return;

  if (epoca > leerEpocaLocal() && (epocaPendiente === null || epoca > epocaPendiente)) {
    epocaPendiente = epoca;
  }
}

export function hayLimpiezaPendiente(): boolean {
  return epocaPendiente !== null;
}

/**
 * Con sesión: pregunta la época vigente de la persona (global o personal) y, de
 * paso, confirma al servidor las limpiezas que este navegador ya aplicó.
 */
export async function sincronizarEpocaConServidor() {
  if (!useAuthStore.getState().isAuthenticated) return;
  try {
    const local = leerEpocaLocal();
    const respuesta = await API.post<ApiResponse<{ epoca: number; reiniciar?: boolean }>>(
      '/configuracion/cache/sincronizar',
      { epocaLocal: local > 0 ? local : null },
    );
    const datos = respuesta.data?.data;
    if (datos?.reiniciar) {
      // La época guardada es mayor que cualquier limpieza del servidor (tabla
      // recreada o base restaurada): se vuelve a empezar desde la vigente.
      try {
        localStorage.removeItem(CLAVE_EPOCA);
      } catch {
        return;
      }
    }
    recibirEpocaDelServidor(datos?.epoca);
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
  if (epocaPendiente === null) return false;
  const epoca = epocaPendiente;
  epocaPendiente = null;

  // Otra pestaña ya la aplicó: comparten localStorage.
  if (leerEpocaLocal() >= epoca) return false;

  if (!hayDatosTemporales()) {
    // Nada temporal que borrar (p. ej. un navegador nuevo): basta con registrarla
    // y confirmarla.
    if (guardarEpocaLocal(epoca)) void sincronizarEpocaConServidor();
    return false;
  }

  try {
    sessionStorage.setItem(CLAVE_LIMPIAR_AL_ARRANCAR, String(epoca));
  } catch {
    return false;
  }
  if (!guardarEpocaLocal(epoca)) {
    sessionStorage.removeItem(CLAVE_LIMPIAR_AL_ARRANCAR);
    return false;
  }
  return true;
}
