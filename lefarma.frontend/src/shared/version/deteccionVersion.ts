import { EVENTO_PANTALLA_NO_CARGO, hayPrecargaEnCurso } from '@/shared/precarga/precarga';
import type { CierreSesion } from '@/types/sse.types';
import {
  aplicarLimpiezaPendiente,
  hayLimpiezaPendiente,
  recibirEpocaDelServidor,
  sincronizarEpocaConServidor,
  useAvisoLimpieza,
} from './limpiezaCache';

const CLAVE_VERSION = 'lefarma:recarga-por-version';
const CLAVE_CHUNK = 'lefarma:recarga-por-chunk';
const ESPERA_ENTRE_RECARGAS_MS = 30_000;
// index.html va con no-cache y los assets cambian de nombre en cada build: para ver
// una versión publicada basta recargar. Lo que hay que acortar es cuánto tarda una
// pestaña abierta en enterarse.
const INTERVALO_REVISION_MS = 60_000;

let versionNueva: string | null = null;

// Hasta la primera tecla o clic la persona no ha capturado nada: recargar es seguro.
let huboInteraccion = false;
for (const tipo of ['keydown', 'pointerdown'] as const) {
  window.addEventListener(
    tipo,
    () => {
      huboInteraccion = true;
    },
    { capture: true, passive: true },
  );
}

export function reiniciarInteraccion() {
  huboInteraccion = false;
}

/** Se llama en cada cambio de pantalla: es el momento seguro para recargar. */
export function recargarSiHayVersionNueva() {
  if (useAvisoLimpieza.getState().pospuesta) return;

  // La limpieza también trae la versión publicada al recargar.
  if (hayLimpiezaPendiente() && aplicarLimpiezaPendiente()) {
    window.location.reload();
    return;
  }

  if (!versionNueva) return;
  sessionStorage.setItem(CLAVE_VERSION, versionNueva);
  window.location.reload();
}

/**
 * Al arrancar, si la persona aún no toca nada, aplica de una vez lo pendiente:
 * así una limpieza llega aunque un dato dañado impida navegar.
 */
export function recargarSiNoHayInteraccion() {
  if (!huboInteraccion) recargarSiHayVersionNueva();
}

async function revisarVersion() {
  try {
    const respuesta = await fetch(`${import.meta.env.VITE_API_URL}/version`, { cache: 'no-store' });
    if (respuesta.ok) {
      const { version, epocaCache, cierre } = (await respuesta.json()) as {
        version?: string;
        epocaCache?: number;
        cierre?: CierreSesion | null;
      };
      recibirEpocaDelServidor(epocaCache, cierre);
      if (
        version &&
        version !== import.meta.env.VITE_APP_VERSION &&
        sessionStorage.getItem(CLAVE_VERSION) !== version
      ) {
        versionNueva = version;
      }
    }
  } catch {}

  // Aunque /api/version falle, con sesión la época se pide aparte.
  await sincronizarEpocaConServidor();
}

/**
 * Revisa ya. Se llama cada vez que el canal SSE se (re)conecta: al publicar se
 * reinicia el sitio, el canal se cae y al volver la pestaña se entera en segundos.
 */
export function revisarVersionAhora() {
  if (import.meta.env.PROD) void revisarVersion();
}

function recargarPorArchivoPerdido(evento?: Event) {
  const ultima = Number(sessionStorage.getItem(CLAVE_CHUNK) ?? 0);
  if (Date.now() - ultima < ESPERA_ENTRE_RECARGAS_MS) return;
  sessionStorage.setItem(CLAVE_CHUNK, String(Date.now()));
  evento?.preventDefault();
  window.location.reload();
}

export function iniciarDeteccionDeVersion() {
  if (!import.meta.env.PROD) return;

  window.addEventListener('vite:preloadError', (evento) => {
    // Si falló una descarga de la precarga en segundo plano, la precarga se detiene
    // sola; no se recarga a la persona mientras escribe. Si en ese momento también
    // falla la pantalla que abrió la persona, lo avisa EVENTO_PANTALLA_NO_CARGO.
    if (hayPrecargaEnCurso()) return;
    recargarPorArchivoPerdido(evento);
  });
  window.addEventListener(EVENTO_PANTALLA_NO_CARGO, () => recargarPorArchivoPerdido());

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void revisarVersion();
  });
  window.setInterval(() => void revisarVersion(), INTERVALO_REVISION_MS);
  void revisarVersion().then(recargarSiNoHayInteraccion);
}
