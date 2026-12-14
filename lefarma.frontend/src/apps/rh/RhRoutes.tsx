import { Route } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayoutDiferido';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { createAppRoutes } from '@/shared/router/createAppRoutes';
import type { SubtreeRoutesProps } from '@/shared/router/types';
import { rhMenuItems } from './menuItems';
import { crearLazyDeGrupo } from '@/shared/precarga/precarga';

// Cada pantalla perezosa queda registrada para precargarse en segundo plano.
const lazy = crearLazyDeGrupo('rh');

// Rutas con carga diferida: cada página viaja en su propio chunk.
const RhDashboard = lazy(() => import('./pages/RhDashboard'));
const SolicitudesPersonal = lazy(() => import('./pages/SolicitudesPersonal'));
const GestionSolicitudes = lazy(() => import('./pages/GestionSolicitudes'));
const TiposSolicitudList = lazy(() => import('./pages/TiposSolicitudList'));
const IncidenciasChecadoConfigList = lazy(() => import('./pages/IncidenciasChecadoConfigList'));
const IncidenciasChecadoList = lazy(() => import('./pages/IncidenciasChecadoList'));
const MisIncidenciasPage = lazy(() => import('./pages/MisIncidenciasPage'));
const DiasHabilesPage = lazy(() =>
  import('./pages/Vacaciones/DiasHabilesPage').then((m) => ({ default: m.DiasHabilesPage }))
);
const SaldosVacacionesPage = lazy(() =>
  import('./pages/Vacaciones/SaldosVacacionesPage').then((m) => ({ default: m.SaldosVacacionesPage }))
);
const JefesNivelesList = lazy(() => import('./pages/JefesNivelesList'));
const FirmasUsuariosPage = lazy(() => import('./pages/FirmasUsuariosPage'));
const PerfilConfig = lazy(() =>
  import('@/pages/configuracion/PerfilConfig').then((m) => ({ default: m.PerfilConfig }))
);
const Perfil = lazy(() => import('@/pages/Perfil'));

export function RhRoutes({ variant, loginPath }: SubtreeRoutesProps) {
  const resolvedBlockedPath = variant === 'root' ? undefined : '/rh/bloqueado';

  return createAppRoutes({
    appKey: 'rh',
    variant,
    loginPath,
    loginSubtitle: 'Sistema de Gestión de Recursos Humanos',
    layout: (
      <MainLayout
        items={rhMenuItems}
        brandTitle="Grupo Lefarma RH"
        brandPath="/rh/dashboard"
        configPath="/rh/perfil/configuracion"
      />
    ),
    routes: (
      <>
        <Route path="dashboard" element={<RhDashboard />} />

        <Route path="solicitudes" element={<SolicitudesPersonal />} />

        <Route
          path="solicitudes/gestion"
          element={
            <PermissionGuard blockedPath={resolvedBlockedPath} require="solicitud_personal.puede_ver_todas">
              <GestionSolicitudes />
            </PermissionGuard>
          }
        />

        <Route
          path="catalogos/tipos-solicitud"
          element={
            <PermissionGuard blockedPath={resolvedBlockedPath} requireAny={['tipos-solicitud.ver_listado']}>
              <TiposSolicitudList />
            </PermissionGuard>
          }
        />

        <Route
          path="catalogos/incidencias-checado-config"
          element={
            <PermissionGuard blockedPath={resolvedBlockedPath} require="incidencias_checado.crear">
              <IncidenciasChecadoConfigList />
            </PermissionGuard>
          }
        />

        <Route
          path="mis-incidencias"
          element={
            <PermissionGuard blockedPath={resolvedBlockedPath} require="incidencias_checado.ver_mias">
              <MisIncidenciasPage />
            </PermissionGuard>
          }
        />

        <Route
          path="incidencias-checado"
          element={
            <PermissionGuard blockedPath={resolvedBlockedPath} require="incidencias_checado.ver_todas">
              <IncidenciasChecadoList />
            </PermissionGuard>
          }
        />

        <Route
          path="vacaciones/dias-habiles"
          element={
            <PermissionGuard blockedPath={resolvedBlockedPath} require="vacaciones.dias_habiles.ver">
              <DiasHabilesPage />
            </PermissionGuard>
          }
        />

        <Route
          path="vacaciones/saldos"
          element={
            <PermissionGuard blockedPath={resolvedBlockedPath} require="vacaciones.saldos.ver">
              <SaldosVacacionesPage />
            </PermissionGuard>
          }
        />

        <Route
          path="jefes-niveles"
          element={
            <PermissionGuard blockedPath={resolvedBlockedPath} require="solicitud_personal.jefes_niveles.ver">
              <JefesNivelesList />
            </PermissionGuard>
          }
        />

        <Route
          path="firmas"
          element={
            <PermissionGuard blockedPath={resolvedBlockedPath} require="usuarios.firma.habilitar_cambio">
              <FirmasUsuariosPage />
            </PermissionGuard>
          }
        />

        <Route path="perfil" element={<Perfil />} />

        <Route path="perfil/configuracion" element={<PerfilConfig />} />
      </>
    ),
  });
}
