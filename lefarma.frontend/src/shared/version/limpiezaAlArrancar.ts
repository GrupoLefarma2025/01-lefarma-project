/**
 * Primera importación de main.tsx: corre antes de que cualquier store lea
 * localStorage. Si la página se recargó para aplicar una limpieza de caché
 * (Configuración → Caché de usuarios), aquí se borran los datos temporales, así
 * ningún store los vuelve a cargar ni a escribir con su copia vieja en memoria.
 *
 * Sin importaciones a propósito: importar un store aquí lo cargaría antes de limpiar.
 */

export const CLAVE_EPOCA = 'lefarma:cache-epoca';
export const CLAVE_LIMPIAR_AL_ARRANCAR = 'lefarma:limpiar-al-arrancar';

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

export function clavesTemporales(): string[] {
  const claves: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const clave = localStorage.key(i);
    if (clave !== null && !CLAVES_QUE_SE_CONSERVAN.has(clave)) claves.push(clave);
  }
  return claves;
}

function aplicarLimpiezaAlArrancar() {
  try {
    if (sessionStorage.getItem(CLAVE_LIMPIAR_AL_ARRANCAR) === null) return;
    sessionStorage.removeItem(CLAVE_LIMPIAR_AL_ARRANCAR);
    for (const clave of clavesTemporales()) localStorage.removeItem(clave);
  } catch {
    // almacenamiento bloqueado: no hay nada que limpiar
  }
}

aplicarLimpiezaAlArrancar();
