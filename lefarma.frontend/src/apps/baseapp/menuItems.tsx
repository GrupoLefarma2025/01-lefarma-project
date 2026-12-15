import { Activity, Database, DatabaseZap, HardDriveDownload, LayoutDashboard, Settings, Users } from 'lucide-react';
import type { SidebarMenuItemConfig } from '@/components/layout/sidebar-types';

const inicioItem: SidebarMenuItemConfig = {
  title: 'Inicio',
  icon: LayoutDashboard,
  path: '/hub',
};

export const shellMenuItems: SidebarMenuItemConfig[] = [inicioItem];

export const configuracionMenuItems: SidebarMenuItemConfig[] = [
  inicioItem,
  {
    title: 'Configuración',
    icon: Settings,
    path: '/configuracion',
    permission: { require: 'configuracion.view' },
  },
  {
    title: 'Configuración de usuarios',
    icon: Users,
    path: '/configuracion/usuarios',
    permission: { requireAny: ['usuarios.view', 'usuarios.ver_listado'] },
  },
  {
    title: 'Telemetría',
    icon: Activity,
    path: '/configuracion/telemetria',
    permission: { require: 'telemetria.ver' },
  },
  {
    title: 'Caché de usuarios',
    icon: HardDriveDownload,
    path: '/configuracion/cache',
    permission: { require: 'configuracion.update' },
  },
  {
    title: 'SQL',
    icon: Database,
    path: '/configuracion/sql',
    permission: { require: 'sql.ver' },
  },
  {
    title: 'SQL · todos',
    icon: DatabaseZap,
    path: '/configuracion/sql/todos',
    permission: { require: 'sql.ver_todas' },
  },
];
