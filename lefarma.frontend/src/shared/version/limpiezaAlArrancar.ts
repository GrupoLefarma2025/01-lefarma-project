/**
 * Primera importación de main.tsx: corre antes de que cualquier store lea
 * localStorage. Si la página se recargó para aplicar una limpieza de caché
 * (Configuración → Caché de usuarios), aquí se borran los datos temporales de
 * localStorage y las cookies que JavaScript puede ver, así ningún store los vuelve
 * a cargar ni a escribir con su copia vieja en memoria. Se conservan la sesión, la
 * configuración de la interfaz y la de las tablas, salvo que la limpieza cierre la
 * sesión: entonces se borra todo, y solo se respeta una sesión iniciada después.
 *
 * Sin importaciones a propósito: importar un store aquí lo cargaría antes de limpiar.
 */

export const CLAVE_EPOCA = 'lefarma:cache-epoca';
export const CLAVE_LIMPIAR_AL_ARRANCAR = 'lefarma:limpiar-al-arrancar';
export const CLAVE_PROGRAMADA_ADELANTADA = 'lefarma:cache-programada-adelantada';
const MARCA_CIERRE_SESION = 'cierre:';
export const BD_TELEMETRIA = 'lefarma-telemetria';

const CLAVES_DE_SESION = [
  'accessToken',
  'refreshToken',
  'token',
  'user',
  'empresa',
  'sucursal',
  'area',
];

// Sesión y preferencias de la persona: sobreviven a la limpieza. Todo lo demás
// en localStorage se considera temporal (copias de datos que se vuelven a pedir).
const CLAVES_QUE_SE_CONSERVAN = new Set([
  CLAVE_EPOCA,
  CLAVE_PROGRAMADA_ADELANTADA,
  ...CLAVES_DE_SESION,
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

// Cookies de configuración de la interfaz; las demás se borran. Las HttpOnly no
// son visibles para JavaScript (hoy el servidor no pone ninguna).
const COOKIES_QUE_SE_CONSERVAN = new Set(['sidebar_state']);

export function clavesTemporales(conservadas = CLAVES_QUE_SE_CONSERVAN): string[] {
  const claves: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const clave = localStorage.key(i);
    if (clave !== null && !conservadas.has(clave)) claves.push(clave);
  }
  return claves;
}

function cookiesTemporales(conservadas = COOKIES_QUE_SE_CONSERVAN): string[] {
  return document.cookie
    .split(';')
    .map((par) => par.split('=')[0].trim())
    .filter((nombre) => nombre.length > 0 && !conservadas.has(nombre));
}

/** Expira la cookie en la raíz y en cada carpeta de la ruta actual, por si se creó ahí. */
function borrarCookie(nombre: string) {
  const partes = window.location.pathname.split('/').filter(Boolean);
  const rutas = ['/', ...partes.map((_, i) => `/${partes.slice(0, i + 1).join('/')}`)];
  for (const ruta of rutas) {
    document.cookie = `${nombre}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=${ruta}`;
  }
}

/** true si hay algo que la limpieza borraría: claves temporales o cookies. */
export function hayDatosTemporales(): boolean {
  return clavesTemporales().length > 0 || cookiesTemporales().length > 0;
}

export function marcarCierreDeSesion(fecha: string) {
  sessionStorage.setItem(CLAVE_LIMPIAR_AL_ARRANCAR, `${MARCA_CIERRE_SESION}${Date.parse(fecha)}`);
}

export function cerrarSesionYBorrarTodo(epoca: number, fecha: string) {
  try {
    marcarCierreDeSesion(fecha);
    localStorage.setItem(CLAVE_EPOCA, String(epoca));
  } catch {}
  window.location.reload();
}

function haySesionPosteriorA(cierre: number): boolean {
  try {
    const carga = (localStorage.getItem('accessToken') ?? '').split('.')[1];
    const { iat } = JSON.parse(atob(carga.replace(/-/g, '+').replace(/_/g, '/')));
    return iat * 1000 >= cierre;
  } catch {
    return false;
  }
}

function borrarTodo(cierre: number) {
  const conservadas = new Set([
    CLAVE_EPOCA,
    ...(haySesionPosteriorA(cierre) ? CLAVES_DE_SESION : []),
  ]);
  for (const clave of clavesTemporales(conservadas)) localStorage.removeItem(clave);
  for (const nombre of cookiesTemporales(new Set())) borrarCookie(nombre);
  sessionStorage.clear();
  indexedDB.deleteDatabase(BD_TELEMETRIA);
}

function aplicarLimpiezaAlArrancar() {
  try {
    const marca = sessionStorage.getItem(CLAVE_LIMPIAR_AL_ARRANCAR);
    if (marca === null) return;
    sessionStorage.removeItem(CLAVE_LIMPIAR_AL_ARRANCAR);
    if (marca.startsWith(MARCA_CIERRE_SESION)) {
      borrarTodo(Number(marca.slice(MARCA_CIERRE_SESION.length)));
      return;
    }
    for (const clave of clavesTemporales()) localStorage.removeItem(clave);
    for (const nombre of cookiesTemporales()) borrarCookie(nombre);
  } catch {
    // almacenamiento bloqueado: no hay nada que limpiar
  }
}

aplicarLimpiezaAlArrancar();
