import { Megaphone } from 'lucide-react';
import { useAvisosMantenimiento } from '@/shared/mantenimiento/useAvisosMantenimiento';

const formatoFecha = new Intl.DateTimeFormat('es-MX', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const formatoHora = new Intl.DateTimeFormat('es-MX', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function AvisoMantenimiento() {
  const { avisos, ahora } = useAvisosMantenimiento();
  const aviso = avisos[0];

  if (!aviso) {
    return null;
  }

  const programado = new Date(aviso.programadoPara);
  const enCurso = ahora >= programado.getTime();
  const duracion = aviso.duracionMinutos;
  const textoDuracion = `${duracion} ${duracion === 1 ? 'minuto' : 'minutos'}`;
  const fecha = formatoFecha.format(programado);
  const fechaCapitalizada = fecha.charAt(0).toUpperCase() + fecha.slice(1);
  const hora = formatoHora.format(programado);

  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-amber-300/80 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200 sm:px-6"
    >
      <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 leading-snug">
        {enCurso ? (
          `La actualización está en curso. El sistema puede dejar de estar disponible durante aproximadamente ${textoDuracion}.`
        ) : (
          <>
            Actualización programada para el{' '}
            <strong>
              {fechaCapitalizada} a las {hora}
            </strong>
            . El sistema estará abajo un par de minutos.
          </>
        )}
      </p>
    </div>
  );
}
