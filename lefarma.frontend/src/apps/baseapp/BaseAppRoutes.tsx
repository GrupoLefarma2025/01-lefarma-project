import { Navigate, Outlet, Routes, Route } from 'react-router-dom';
import { lazy as lazySinPrecarga, Suspense } from 'react';
import { PageLoader } from '@/components/ui/page-loader';
import { RequireAuth } from '@/shared/auth/RequireAuth';
import { useAuthStore } from '@/shared/auth/authStore';
import { MainLayout } from '@/components/layout/MainLayoutDiferido';
import { PermissionGuard } from '@/components/auth/PermissionGuard';
import { InlineLoader } from '@/components/ui/inline-loader';
import { configuracionMenuItems, shellMenuItems } from './menuItems';
import { CxpRoutes } from '@/apps/cxp/CxpRoutes';
import { RhRoutes } from '@/apps/rh/RhRoutes';
import { EducacionMedicaRoutes } from '@/apps/educacion-medica/EducacionMedicaRoutes';
import { ViaticosRoutes } from '@/apps/viaticos/ViaticosRoutes';
import { SigmaRoutes } from '@/apps/sigma/SigmaRoutes';
import BaseAppLogin from './BaseAppLogin';
import { crearLazyDeGrupo } from '@/shared/precarga/precarga';

// Hub y perfil forman parte del armazón; las pantallas de Configuración, de su app.
const lazyArmazon = crearLazyDeGrupo('armazon');
const lazyConfiguracion = crearLazyDeGrupo('configuracion');

const Home = lazyArmazon(() => import('./Home').then((modulo) => ({ default: modulo.Home })));
const Profile = lazyArmazon(() => import('./Profile').then((modulo) => ({ default: modulo.Profile })));
const ConfiguracionVariablesPage = lazyConfiguracion(() =>
  import('./configuracion/pages/ConfiguracionVariablesPage').then((modulo) => ({
    default: modulo.ConfiguracionVariablesPage,
  }))
);
const PerfilConfig = lazyArmazon(() =>
  import('@/pages/configuracion/PerfilConfig').then((modulo) => ({
    default: modulo.PerfilConfig,
  }))
);
const TelemetriaPage = lazyConfiguracion(() =>
  import('@/apps/telemetria/TelemetriaPage').then((modulo) => ({
    default: modulo.TelemetriaPage,
  })),
);
// El editor SQL (Monaco, ~4.5 MB) nunca se precarga: solo baja al abrirlo.
const SqlPage = lazySinPrecarga(() =>
  import('@/apps/baseapp/sql/pages/SqlPage').then((modulo) => ({
    default: modulo.SqlPage,
  })),
);
const SqlTodosPage = lazyConfiguracion(() =>
  import('@/apps/baseapp/sql/pages/SqlTodosPage').then((modulo) => ({
    default: modulo.SqlTodosPage,
  })),
);
const UsuariosList = lazyConfiguracion(() => import('@/pages/admin/Usuarios/UsuariosList'));
const CachePage = lazyConfiguracion(() =>
  import('./configuracion/pages/CachePage').then((modulo) => ({ default: modulo.CachePage })),
);

export function BaseAppRoutes() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
      {}
      <Route
        path="/"
        element={<Navigate to={isAuthenticated ? '/hub' : '/login'} replace />}
      />

      {}
      <Route
        path="/login"
        element={<BaseAppLogin />}
      />

      {}
      <Route
        element={
          <RequireAuth loginPath="/login">
            <MainLayout
              items={shellMenuItems}
              brandTitle="Grupo Lefarma"
              brandPath="/hub"
            />
          </RequireAuth>
        }
      >
        <Route path="/hub" element={<Home />} />
        <Route path="/perfil" element={<Profile />} />
        <Route path="/perfil/configuracion" element={<PerfilConfig />} />
      </Route>

      {}
      <Route
        element={
          <RequireAuth loginPath="/login">
            <MainLayout
              items={configuracionMenuItems}
              brandTitle="Grupo Lefarma"
              brandPath="/hub"
            />
          </RequireAuth>
        }
      >
        <Route
          path="/configuracion"
          element={
            <PermissionGuard require="configuracion.view" blockedPath="/hub">
              <ConfiguracionVariablesPage />
            </PermissionGuard>
          }
        />
        <Route
          path="/configuracion/usuarios"
          element={
            <PermissionGuard
              requireAny={['usuarios.view', 'usuarios.ver_listado']}
              blockedPath="/hub"
            >
              <Suspense fallback={<InlineLoader message="Cargando usuarios…" />}>
                <UsuariosList pageTitle="Configuración de usuarios" />
              </Suspense>
            </PermissionGuard>
          }
        />
        <Route
          path="/configuracion/telemetria"
          element={
            <PermissionGuard require="telemetria.ver" blockedPath="/hub">
              <Suspense fallback={<InlineLoader message="Cargando telemetría…" />}>
                <TelemetriaPage />
              </Suspense>
            </PermissionGuard>
          }
        />
        <Route
          path="/configuracion/cache"
          element={
            <PermissionGuard require="configuracion.update" blockedPath="/hub">
              <Suspense fallback={<InlineLoader message="Cargando caché de usuarios…" />}>
                <CachePage />
              </Suspense>
            </PermissionGuard>
          }
        />
        <Route
          path="/configuracion/sql"
          element={
            <PermissionGuard require="sql.ver" blockedPath="/hub">
              <Suspense fallback={<InlineLoader message="Cargando SQL…" />}>
                <SqlPage />
              </Suspense>
            </PermissionGuard>
          }
        />
        <Route
          path="/configuracion/sql/todos"
          element={
            <PermissionGuard require="sql.ver_todas" blockedPath="/configuracion/sql">
              <Suspense fallback={<InlineLoader message="Cargando SQL de todos…" />}>
                <SqlTodosPage />
              </Suspense>
            </PermissionGuard>
          }
        />
      </Route>

      {}
      <Route path="cxp" element={<Outlet />}>
        {CxpRoutes({ variant: 'subtree', loginPath: '/cxp/login' })}
      </Route>

      {}
      <Route path="rh" element={<Outlet />}>
        {RhRoutes({ variant: 'subtree', loginPath: '/rh/login' })}
      </Route>

      {}
      <Route path="educacion-medica" element={<Outlet />}>
        {EducacionMedicaRoutes({ variant: 'subtree', loginPath: '/educacion-medica/login' })}
      </Route>

      {}
      <Route path="viaticos" element={<Outlet />}>
        {ViaticosRoutes({ variant: 'subtree', loginPath: '/viaticos/login' })}
      </Route>

      {}
      <Route path="sigma" element={<Outlet />}>
        {SigmaRoutes({ variant: 'subtree', loginPath: '/login' })}
      </Route>
      </Routes>
    </Suspense>
  );
}
