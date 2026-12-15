import { lazy } from 'react';
import type { AppId } from '@/apps/_accesoApps';

/**
 * Precarga progresiva de pantallas.
 *
 * Cada `lazy()` de las rutas se registra en un grupo (una app del hub o el
 * armazón común). Mientras la persona escribe usuario y contraseña, y después
 * de entrar, se descargan en segundo plano, de una en una y en tiempo ocioso,
 * las pantallas de los grupos que le tocan. Quedan en la caché HTTP del
 * navegador (assets con hash, `immutable` un año): al abrirlas ya no esperan
 * la red, y tras un despliegue solo baja lo que cambió.
 *
 * Por HTTP sin TLS no hay Service Worker: el caché que se usa es el del navegador.
 */

export type GrupoPrecarga = AppId | 'armazon';

type Importador = () => Promise<unknown>;

const CLAVE_GRUPOS_RECORDADOS = 'lefarma:precarga-grupos';
const ESPERA_OCIOSA_MAXIMA_MS = 3000;

const importadoresPorGrupo = new Map<GrupoPrecarga, Importador[]>();
const yaPedidos = new Set<Importador>();
const cola: Importador[] = [];
let corriendo = false;
let detenida = false;
let importandoEnSegundoPlano = false;

function registrar(grupo: GrupoPrecarga, importador: Importador) {
  const lista = importadoresPorGrupo.get(grupo);
  if (lista) lista.push(importador);
  else importadoresPorGrupo.set(grupo, [importador]);
}

/**
 * Se dispara cuando no se pudo descargar una pantalla que abrió la persona.
 * `vite:preloadError` no distingue si el fallo fue de la precarga o de la
 * persona; este evento sí, porque solo lo lanza el `lazy` de la ruta.
 */
export const EVENTO_PANTALLA_NO_CARGO = 'lefarma:pantalla-no-cargo';

/**
 * Devuelve un `lazy` que además registra la pantalla en el grupo indicado. En
 * un archivo de rutas basta con `const lazy = crearLazyDeGrupo('cxp');`.
 * Las pantallas muy pesadas de uso raro (p. ej. el editor SQL) se declaran con
 * el `lazy` de React para que nunca se precarguen.
 */
export function crearLazyDeGrupo(grupo: GrupoPrecarga): typeof lazy {
  return ((importador: Parameters<typeof lazy>[0]) => {
    registrar(grupo, importador);
    return lazy(() =>
      importador().catch((error: unknown) => {
        window.dispatchEvent(new Event(EVENTO_PANTALLA_NO_CARGO));
        throw error;
      }),
    );
  }) as typeof lazy;
}

/** true mientras se descarga una pantalla por precarga (no por un clic de la persona). */
export function hayPrecargaEnCurso(): boolean {
  return importandoEnSegundoPlano;
}

function conexionPermitePrecargar(): boolean {
  const conexion = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  if (conexion?.saveData) return false;
  return conexion?.effectiveType !== 'slow-2g' && conexion?.effectiveType !== '2g';
}

function esperarPestanaVisible(): Promise<void> {
  if (document.visibilityState === 'visible') return Promise.resolve();
  return new Promise((resolver) => {
    const alCambiar = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', alCambiar);
      resolver();
    };
    document.addEventListener('visibilitychange', alCambiar);
  });
}

function esperarMomentoOcioso(): Promise<void> {
  return new Promise((resolver) => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => resolver(), { timeout: ESPERA_OCIOSA_MAXIMA_MS });
    } else {
      window.setTimeout(resolver, 200);
    }
  });
}

async function procesarCola() {
  if (corriendo || detenida) return;
  corriendo = true;
  try {
    while (cola.length > 0 && !detenida) {
      await esperarPestanaVisible();
      await esperarMomentoOcioso();
      const importador = cola.shift();
      if (!importador) continue;
      importandoEnSegundoPlano = true;
      try {
        await importador();
      } catch {
        // Un chunk que ya no existe suele significar que hubo despliegue: se deja
        // de precargar y la detección de versión se encarga de recargar.
        detenida = true;
      } finally {
        importandoEnSegundoPlano = false;
      }
    }
  } finally {
    corriendo = false;
  }
}

/** Encola, sin repetir, las pantallas de los grupos en el orden dado. */
export function precargarGrupos(grupos: GrupoPrecarga[]) {
  if (detenida || !conexionPermitePrecargar()) return;

  for (const grupo of grupos) {
    for (const importador of importadoresPorGrupo.get(grupo) ?? []) {
      if (yaPedidos.has(importador)) continue;
      yaPedidos.add(importador);
      cola.push(importador);
    }
  }
  void procesarCola();
}

/** Grupos de la última sesión en este navegador: se precargan desde el login. */
export function leerGruposRecordados(): GrupoPrecarga[] {
  try {
    const crudo = localStorage.getItem(CLAVE_GRUPOS_RECORDADOS);
    const lista: unknown = crudo ? JSON.parse(crudo) : [];
    return Array.isArray(lista) ? lista.filter((g): g is GrupoPrecarga => typeof g === 'string') : [];
  } catch {
    return [];
  }
}

export function recordarGrupos(grupos: GrupoPrecarga[]) {
  try {
    localStorage.setItem(CLAVE_GRUPOS_RECORDADOS, JSON.stringify(grupos));
  } catch {
    // almacenamiento lleno o bloqueado: solo se pierde la precarga desde el login
  }
}
