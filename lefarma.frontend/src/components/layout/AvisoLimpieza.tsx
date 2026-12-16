import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  actualizarInterfazAhora,
  adelantarLimpiezaProgramada,
  fueAdelantada,
  posponerLimpieza,
  useAvisoLimpieza,
} from '@/shared/version/limpiezaCache';

const formatoDia = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
const formatoHora = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function FranjaAviso({ children, acciones }: { children: ReactNode; acciones: ReactNode }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-amber-300/80 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200 sm:px-6"
    >
      <p className="flex min-w-0 items-center gap-2 leading-snug">
        <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{children}</span>
      </p>
      <div className="flex flex-wrap gap-2">{acciones}</div>
    </div>
  );
}

export function AvisoLimpieza() {
  const { epoca, pospuesta, programada } = useAvisoLimpieza();

  if (epoca !== null && !pospuesta) {
    return (
      <FranjaAviso
        acciones={
          <>
            <Button size="sm" className="h-7" onClick={actualizarInterfazAhora}>
              Actualizar ahora
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-foreground" onClick={posponerLimpieza}>
              Esperar a que yo actualice
            </Button>
          </>
        }
      >
        Hay una actualización de tu interfaz. Se aplicará en tu próxima recarga o cambio de pantalla.
      </FranjaAviso>
    );
  }

  if (programada && !fueAdelantada(programada.idCacheLimpiezaProgramada)) {
    const fecha = new Date(programada.fechaProgramada);
    return (
      <FranjaAviso
        acciones={
          <Button
            size="sm"
            className="h-7"
            onClick={() => adelantarLimpiezaProgramada(programada.idCacheLimpiezaProgramada)}
          >
            Actualizar ahora
          </Button>
        }
      >
        Tu interfaz se actualizará el{' '}
        <strong>
          {formatoDia.format(fecha)} a las {formatoHora.format(fecha)}
        </strong>
        . Guarda tu trabajo antes de esa hora.
      </FranjaAviso>
    );
  }

  return null;
}
