import { API } from '@/shared/api/apiClient';
import { useAuthStore } from '@/shared/auth/authStore';
import type { ApiResponse } from '@/types/api.types';

/**
 * "Limpiar caché de usuarios" (Configuración → Caché de usuarios).
 *
 * El servidor numera cada limpieza (la "época"). Este navegador guarda la última
 * que aplicó; si el servidor tiene una mayor —por /api/version, por /sincronizar
 * o por el evento SSE cache.limpiar— se marca como pendiente y se aplica en el
 * siguiente cambio de pantalla: borra los datos temporales del navegador
 * (conserva sesión y preferencias), confirma al servidor y recarga la versión
 * publicada. Nunca recarga a media captura.
 */

const CLAVE_EPOCA = 'lefarma:cache-epoca';
const ESPERA_ACUSE_MS = 1500;

// Sesión y preferencias de la persona: sobreviven a la limpieza. Todo lo demás
// en localStorage se considera temporal (copias de datos que se vuelven a pedir).
const CLAVES_QUE_SE_CONSERVAN = new Set([
  CLAVE_EPOCA,
  // sesión
  'accessToken',
  'refreshToken',
  'token',
  'user',
  'empresa',
  'sucursal',
  'area',
  // tema y preferencias de interfaz
  'theme',
  'app-theme-preference',
  'config-storage',
  'hub-pinned-apps',
  'hub-app-order',
  'table-configs',
  'configuracion-tabla-servidor-v1',
  'bandeja.allowApproveWithoutComment',
  'telemetria:off',
  // trabajo o ajustes que solo viven en este navegador
  'viaticos.config',
  'lefarma-sql-editor-v1',
]);

let epocaPendiente: number | null = null;
let aplicando = false;

function leerEpocaLocal(): number | null {
  try {
    const valor = localStorage.getItem(CLAVE_EPOCA);
    if (valor === null) return null;
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : null;
  } catch {
    return null;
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

/** Registra la época que reporta el servidor y decide si hay que limpiar. */
export function recibirEpocaDelServidor(epoca: unknown) {
  if (typeof epoca !== 'number' || !Number.isFinite(epoca) || epoca < 0) return;

  const local = leerEpocaLocal();
  if (local === null) {
    // Primera vez con esta versión en este navegador: no hay nada viejo que limpiar.
    guardarEpocaLocal(epoca);
    return;
  }

  if (epoca > local && (epocaPendiente === null || epoca > epocaPendiente)) {
    epocaPendiente = epoca;
  }
}

export function hayLimpiezaPendiente(): boolean {
  return epocaPendiente !== null;
}

function borrarDatosTemporales() {
  const claves: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const clave = localStorage.key(i);
    if (clave !== null && !CLAVES_QUE_SE_CONSERVAN.has(clave)) claves.push(clave);
  }
  for (const clave of claves) localStorage.removeItem(clave);
}

async function enviarEpoca(epocaLocal: number | null): Promise<number | null> {
  const respuesta = await API.post<ApiResponse<{ epoca: number }>>(
    '/configuracion/cache/sincronizar',
    { epocaLocal },
  );
  return respuesta.data?.data?.epoca ?? null;
}

/**
 * Con sesión: pregunta la época vigente de la persona (global o personal) y, de
 * paso, confirma al servidor las limpiezas que este navegador ya aplicó.
 */
export async function sincronizarEpocaConServidor() {
  if (!useAuthStore.getState().isAuthenticated) return;
  try {
    const epoca = await enviarEpoca(leerEpocaLocal());
    recibirEpocaDelServidor(epoca);
  } catch {
    // Sin red o sin la tabla todavía: se reintenta en la siguiente revisión.
  }
}

/**
 * Aplica la limpieza pendiente. Devuelve true si la página debe recargarse.
 * No recarga si no pudo guardar la época (evita recargas en bucle).
 */
export async function aplicarLimpiezaPendiente(): Promise<boolean> {
  if (epocaPendiente === null || aplicando) return false;
  aplicando = true;

  const epoca = epocaPendiente;
  try {
    borrarDatosTemporales();
    if (!guardarEpocaLocal(epoca)) return false;
    epocaPendiente = null;

    if (useAuthStore.getState().isAuthenticated) {
      // Acuse para la pantalla de Caché de usuarios; si tarda, se recarga igual
      // y la siguiente sincronización lo vuelve a enviar.
      await Promise.race([
        enviarEpoca(epoca).catch(() => null),
        new Promise((resolver) => window.setTimeout(resolver, ESPERA_ACUSE_MS)),
      ]);
    }
    return true;
  } finally {
    aplicando = false;
  }
}
