import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { sseService } from '@/services/sseService';
import { useAuthStore } from '@/shared/auth/authStore';
import type { SseCacheLimpiarEvent } from '@/types/sse.types';
import {
  recargarSiHayVersionNueva,
  recargarSiNoHayInteraccion,
  reiniciarInteraccion,
  revisarVersionAhora,
} from './deteccionVersion';
import { recibirOrdenDeLimpieza, sincronizarEpocaConServidor } from './limpiezaCache';

export function RecargaPorVersionNueva() {
  const { pathname } = useLocation();
  const autenticado = useAuthStore((state) => state.isAuthenticated);

  useEffect(() => {
    recargarSiHayVersionNueva();
    reiniciarInteraccion();
  }, [pathname]);

  // La orden de limpiar la envía el servidor al instante a quien tiene sesión abierta.
  useEffect(() => sseService.on<SseCacheLimpiarEvent>('cache.limpiar', recibirOrdenDeLimpieza), []);
  useEffect(
    () => sseService.on('cache.programada', () => void sincronizarEpocaConServidor()),
    [],
  );

  // Al publicar se reinicia el sitio y el canal SSE se reconecta: es la señal para
  // buscar la versión nueva sin esperar la revisión periódica.
  useEffect(() => sseService.on('connected', () => revisarVersionAhora()), []);

  // Al entrar: recoge una limpieza personal que se ordenó mientras no estaba
  // conectado y confirma las que este navegador ya aplicó. Si la página acaba de
  // abrir y la persona no ha tocado nada, la aplica de una vez.
  useEffect(() => {
    if (autenticado) void sincronizarEpocaConServidor().then(recargarSiNoHayInteraccion);
  }, [autenticado]);

  return null;
}
