import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { sseService } from '@/services/sseService';
import { useAuthStore } from '@/shared/auth/authStore';
import type { SseCacheLimpiarEvent } from '@/types/sse.types';
import { recargarSiHayVersionNueva } from './deteccionVersion';
import { recibirEpocaDelServidor, sincronizarEpocaConServidor } from './limpiezaCache';

export function RecargaPorVersionNueva() {
  const { pathname } = useLocation();
  const autenticado = useAuthStore((state) => state.isAuthenticated);

  useEffect(() => {
    recargarSiHayVersionNueva();
  }, [pathname]);

  // La orden de limpiar la envía el servidor al instante a quien tiene sesión abierta.
  useEffect(
    () =>
      sseService.on<SseCacheLimpiarEvent>('cache.limpiar', (evento) => {
        recibirEpocaDelServidor(evento.epoca);
      }),
    [],
  );

  // Al entrar: recoge una limpieza personal que se ordenó mientras no estaba conectado.
  useEffect(() => {
    if (autenticado) void sincronizarEpocaConServidor();
  }, [autenticado]);

  return null;
}
