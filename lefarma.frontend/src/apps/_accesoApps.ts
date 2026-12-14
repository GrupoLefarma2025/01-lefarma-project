// Permiso que da acceso a cada app del hub. Vive aparte de _registry.ts (iconos y
// textos) para que la precarga lo use sin meter los iconos en el chunk de arranque.
export const PERMISO_POR_APP = {
  cxp: 'baseapp.hub.puede_ver_cxp',
  rh: 'baseapp.hub.puede_ver_rh',
  'educacion-medica': 'baseapp.hub.puede_ver_educacion_medica',
  viaticos: 'baseapp.hub.puede_ver_viaticos',
  sigma: undefined,
  configuracion: 'configuracion.view',
} as const satisfies Record<string, string | undefined>;

export type AppId = keyof typeof PERMISO_POR_APP;

export const APP_IDS = Object.keys(PERMISO_POR_APP) as AppId[];
