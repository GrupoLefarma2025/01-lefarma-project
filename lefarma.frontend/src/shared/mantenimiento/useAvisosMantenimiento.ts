import { useCallback, useEffect, useMemo, useState } from 'react';
import { API } from '@/shared/api/apiClient';
import { sseService } from '@/services/sseService';

export interface AvisoMantenimiento {
  id: string;
  programadoPara: string;
  duracionMinutos: number;
  expiraEn: string;
}

const INTERVALO_CONSULTA_MS = 60_000;
const INTERVALO_RELOJ_MS = 15_000;

export function useAvisosMantenimiento() {
  const [avisos, setAvisos] = useState<AvisoMantenimiento[]>([]);
  const [ahora, setAhora] = useState(0);

  const cargar = useCallback(async () => {
    try {
      const respuesta = await API.get<AvisoMantenimiento[]>('/mantenimiento/avisos');
      const datos = Array.isArray(respuesta.data) ? respuesta.data : [];
      setAvisos(datos);
      setAhora(Date.now());
    } catch {
      setAhora(Date.now());
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial; los setState ocurren tras el await
    void cargar();

    const bajaSse = sseService.on('mantenimiento.changed', () => {
      void cargar();
    });
    const consulta = window.setInterval(() => {
      void cargar();
    }, INTERVALO_CONSULTA_MS);
    const reloj = window.setInterval(() => {
      setAhora(Date.now());
    }, INTERVALO_RELOJ_MS);
    const alEnfocar = () => {
      void cargar();
    };

    window.addEventListener('focus', alEnfocar);

    return () => {
      bajaSse();
      window.clearInterval(consulta);
      window.clearInterval(reloj);
      window.removeEventListener('focus', alEnfocar);
    };
  }, [cargar]);

  const avisosVigentes = useMemo(
    () =>
      avisos
        .filter(
          (aviso) =>
            new Date(aviso.expiraEn).getTime() > ahora &&
            new Date(aviso.programadoPara).getTime() < new Date(aviso.expiraEn).getTime(),
        )
        .sort(
          (a, b) =>
            new Date(a.programadoPara).getTime() - new Date(b.programadoPara).getTime(),
        ),
    [avisos, ahora],
  );

  return { avisos: avisosVigentes, ahora };
}
