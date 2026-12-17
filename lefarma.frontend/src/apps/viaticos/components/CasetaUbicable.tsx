import { useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toApiError } from '@/utils/errors';
import { costosRutaApi } from '../services/costosRuta.api';
import type { CoordenadaRuta, UbicacionCaseta } from '../types/costosRuta.types';
import { MapaPuntoMini } from './MapaPuntoMini';

export interface ExtremosTramo {
  origen: CoordenadaRuta;
  destino: CoordenadaRuta;
}

export function CasetaUbicable({
  nombre,
  km,
  kmTotal,
  extremos,
}: {
  nombre: string;
  km: number;
  kmTotal?: number | null;
  extremos: ExtremosTramo | null;
}) {
  const [ubicacion, setUbicacion] = useState<UbicacionCaseta | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!extremos) return <>{nombre}</>;

  const ubicar = async () => {
    if (ubicacion || buscando) return;
    setBuscando(true);
    setError(null);
    try {
      const { data } = await costosRutaApi.ubicarCaseta({ nombre, km, kmTotal, ...extremos });
      if (data.success && data.data) setUbicacion(data.data);
      else setError(data.message || 'No se pudo ubicar la caseta.');
    } catch (falla: unknown) {
      setError(toApiError(falla).message || 'No se pudo ubicar la caseta.');
    } finally {
      setBuscando(false);
    }
  };

  return (
    <Popover
      onOpenChange={(abierto) => {
        if (abierto) void ubicar();
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-baseline gap-1 text-left underline decoration-dotted decoration-muted-foreground/60 underline-offset-2 transition-colors hover:text-primary"
          aria-label={`Ver la caseta ${nombre} en el mapa`}
        >
          <MapPin className="h-3 w-3 shrink-0 self-center text-muted-foreground" aria-hidden />
          {nombre}
        </button>
      </PopoverTrigger>
      <PopoverContent side="right" align="start" collisionPadding={12} className="w-auto max-w-[90vw] p-2">
        {ubicacion ? (
          <>
            <MapaPuntoMini lat={ubicacion.lat} lng={ubicacion.lng} alto={300} ancho={440} />
            <p className="px-1 pt-1.5 text-xs font-medium">
              {nombre} · {ubicacion.lat.toFixed(5)}, {ubicacion.lng.toFixed(5)}
            </p>
            <p className={ubicacion.aproximada ? 'px-1 text-[11px] text-amber-700' : 'px-1 text-[11px] text-muted-foreground'}>
              {ubicacion.aproximada
                ? `Ubicación aproximada · ${ubicacion.fuente}.`
                : `Ubicación de la caseta según ${ubicacion.fuente}.`}
            </p>
          </>
        ) : error ? (
          <p role="alert" className="max-w-xs p-2 text-sm text-destructive">{error}</p>
        ) : (
          <p role="status" className="flex items-center gap-2 p-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Ubicando la caseta…
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
