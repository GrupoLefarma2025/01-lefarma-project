import { useState } from 'react';
import { ListX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SolicitudOpcion } from '../types/solicitud.types';
import { BoletoViajeDialog } from './BoletoViajeDialog';

export function BotonOpcionesNoElegidas({ opciones }: { opciones: SolicitudOpcion[] }) {
  const [abierto, setAbierto] = useState(false);
  if (opciones.length === 0) return null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 gap-1.5 text-xs"
        onClick={() => setAbierto(true)}
      >
        <ListX className="h-3.5 w-3.5" aria-hidden />
        Ver opciones que no eligió ({opciones.length})
      </Button>
      <BoletoViajeDialog
        abierto={abierto}
        onOpenChange={setAbierto}
        titulo="Opciones que no eligió el viajero"
        descripcion="Alternativas que se cotizaron para el viaje y se descartaron."
        opciones={opciones}
      />
    </>
  );
}
