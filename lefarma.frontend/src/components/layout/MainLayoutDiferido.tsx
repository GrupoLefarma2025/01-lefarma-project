import { crearLazyDeGrupo } from '@/shared/precarga/precarga';

const lazy = crearLazyDeGrupo('armazon');

// El armazón (sidebar, header, notificaciones) no hace falta en el login: viaja en
// su propio chunk y se precarga mientras la persona escribe sus credenciales.
export const MainLayout = lazy(() =>
  import('./MainLayout').then((modulo) => ({ default: modulo.MainLayout })),
);
