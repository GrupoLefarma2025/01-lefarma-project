import { hayPrecargaEnCurso } from '@/shared/precarga/precarga';
import {
  aplicarLimpiezaPendiente,
  hayLimpiezaPendiente,
  recibirEpocaDelServidor,
  sincronizarEpocaConServidor,
} from './limpiezaCache';

const CLAVE_VERSION = 'lefarma:recarga-por-version';
const CLAVE_CHUNK = 'lefarma:recarga-por-chunk';
const ESPERA_ENTRE_RECARGAS_MS = 30_000;
const INTERVALO_REVISION_MS = 5 * 60_000;

let versionNueva: string | null = null;

/** Se llama en cada cambio de pantalla: es el momento seguro para recargar. */
export function recargarSiHayVersionNueva() {
  if (hayLimpiezaPendiente()) {
    // La limpieza también trae la versión publicada al recargar.
    void aplicarLimpiezaPendiente().then((recargar) => {
      if (recargar) window.location.reload();
    });
    return;
  }

  if (!versionNueva) return;
  sessionStorage.setItem(CLAVE_VERSION, versionNueva);
  window.location.reload();
}

async function revisarVersion() {
  try {
    const respuesta = await fetch(`${import.meta.env.VITE_API_URL}/version`, { cache: 'no-store' });
    if (!respuesta.ok) return;
    const { version, epocaCache } = (await respuesta.json()) as {
      version?: string;
      epocaCache?: number;
    };
    recibirEpocaDelServidor(epocaCache);
    if (
      version &&
      version !== import.meta.env.VITE_APP_VERSION &&
      sessionStorage.getItem(CLAVE_VERSION) !== version
    ) {
      versionNueva = version;
    }
  } catch {}

  await sincronizarEpocaConServidor();
}

export function iniciarDeteccionDeVersion() {
  if (!import.meta.env.PROD) return;

  window.addEventListener('vite:preloadError', (evento) => {
    // Si falló una descarga de la precarga en segundo plano, la precarga se detiene
    // sola; no se recarga a la persona mientras escribe.
    if (hayPrecargaEnCurso()) return;

    const ultima = Number(sessionStorage.getItem(CLAVE_CHUNK) ?? 0);
    if (Date.now() - ultima < ESPERA_ENTRE_RECARGAS_MS) return;
    sessionStorage.setItem(CLAVE_CHUNK, String(Date.now()));
    evento.preventDefault();
    window.location.reload();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void revisarVersion();
  });
  window.setInterval(() => void revisarVersion(), INTERVALO_REVISION_MS);
  void revisarVersion();
}
