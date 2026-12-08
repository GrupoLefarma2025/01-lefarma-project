const CLAVE_VERSION = 'lefarma:recarga-por-version';
const CLAVE_CHUNK = 'lefarma:recarga-por-chunk';
const ESPERA_ENTRE_RECARGAS_MS = 30_000;
const INTERVALO_REVISION_MS = 5 * 60_000;

let versionNueva: string | null = null;

export function recargarSiHayVersionNueva() {
  if (!versionNueva) return;
  sessionStorage.setItem(CLAVE_VERSION, versionNueva);
  window.location.reload();
}

async function revisarVersion() {
  try {
    const respuesta = await fetch(`${import.meta.env.VITE_API_URL}/version`, { cache: 'no-store' });
    if (!respuesta.ok) return;
    const { version } = (await respuesta.json()) as { version?: string };
    if (
      version &&
      version !== import.meta.env.VITE_APP_VERSION &&
      sessionStorage.getItem(CLAVE_VERSION) !== version
    ) {
      versionNueva = version;
    }
  } catch {}
}

export function iniciarDeteccionDeVersion() {
  if (!import.meta.env.PROD) return;

  window.addEventListener('vite:preloadError', (evento) => {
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
