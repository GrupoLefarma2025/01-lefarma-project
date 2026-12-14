import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { APP_IDS, PERMISO_POR_APP, type AppId } from '@/apps/_accesoApps';
import { useAuthStore } from '@/shared/auth/authStore';
import { checkPermission, hasPermissionsLoaded, usePermissionVersion } from '@/utils/permissions';
import {
  leerGruposRecordados,
  precargarGrupos,
  recordarGrupos,
  type GrupoPrecarga,
} from './precarga';

// En el login se empieza casi de inmediato (la persona tarda en escribir); con
// sesión se deja pasar primero lo que pide la pantalla recién abierta.
const ESPERA_SIN_SESION_MS = 800;
const ESPERA_CON_SESION_MS = 2500;

function appDeRuta(pathname: string): AppId | null {
  const segmento = pathname.split('/')[1]?.toLowerCase() ?? '';
  return (APP_IDS as string[]).includes(segmento) ? (segmento as AppId) : null;
}

function appsVisibles(): AppId[] {
  return APP_IDS.filter((app) => {
    const permiso = PERMISO_POR_APP[app];
    return !permiso || checkPermission({ require: permiso });
  });
}

function conLaActualPrimero(apps: AppId[], actual: AppId | null): AppId[] {
  if (!actual || !apps.includes(actual)) return apps;
  return [actual, ...apps.filter((app) => app !== actual)];
}

/**
 * Orquesta la precarga: sin sesión, el armazón y las apps de la última sesión
 * en este navegador; con sesión, el armazón y las apps a las que la persona
 * tiene permiso, empezando por la que tiene abierta.
 */
export function PrecargaProgresiva() {
  const autenticado = useAuthStore((state) => state.isAuthenticated);
  const versionPermisos = usePermissionVersion();
  const { pathname } = useLocation();
  const appActual = appDeRuta(pathname);

  useEffect(() => {
    // En desarrollo cada import() obliga a Vite a transformar módulos: no aporta.
    if (!import.meta.env.PROD) return;

    const temporizador = window.setTimeout(
      () => {
        let grupos: GrupoPrecarga[];
        if (autenticado) {
          if (!hasPermissionsLoaded()) return;
          const apps = conLaActualPrimero(appsVisibles(), appActual);
          recordarGrupos(apps);
          grupos = ['armazon', ...apps];
        } else {
          const recordados = leerGruposRecordados();
          grupos = ['armazon', ...(appActual ? [appActual] : []), ...recordados];
        }
        precargarGrupos(grupos);
      },
      autenticado ? ESPERA_CON_SESION_MS : ESPERA_SIN_SESION_MS,
    );

    return () => window.clearTimeout(temporizador);
  }, [autenticado, versionPermisos, appActual]);

  return null;
}
