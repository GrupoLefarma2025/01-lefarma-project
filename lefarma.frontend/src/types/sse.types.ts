export type SseEventType = 'connected' | 'user.updated' | 'configuracion.changed' | 'cache.limpiar';
export type UpdateType = 'profile' | 'permissions';

export interface SseConnectedEvent {
  timestamp: string;
}

export interface SseUserInfo {
  id: number;
  username: string;
  nombre?: string;
  correo?: string;
  dominio?: string;
  roles: Array<{ idRol: number; nombreRol: string; descripcion?: string }>;
  permisos: Array<{ idPermiso: number; codigoPermiso: string; nombrePermiso: string; categoria?: string; recurso?: string; accion?: string }>;
}

export interface SseUserUpdatedEvent {
  type: UpdateType;
  user: SseUserInfo;
}

export interface SseConfiguracionChangedEvent {
  revision: number;
}

/** Orden del servidor de limpiar la caché del navegador (Configuración → Caché de usuarios). */
export interface SseCacheLimpiarEvent {
  epoca: number;
  alcance: 'global' | 'usuario';
}

export type SseEvent =
  | SseConnectedEvent
  | SseUserUpdatedEvent
  | SseConfiguracionChangedEvent
  | SseCacheLimpiarEvent;

export interface SseConnectionState {
  isConnected: boolean;
  lastConnected: Date | null;
  reconnectAttempts: number;
  error: string | null;
}
