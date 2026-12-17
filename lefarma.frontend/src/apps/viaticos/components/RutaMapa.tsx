import { useEffect, useMemo } from 'react';
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip as MapTooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  COLOR_POR_TIPO,
  estiloSegmento,
  type PuntoMapa,
  type SegmentoMapa,
} from './rutaMapa.types';
import { useTrazoCarretera } from '../services/trazoRuta';

type Limites = [[number, number], [number, number]];

function AjustarLimites({ limites }: { limites: Limites | undefined }) {
  const mapa = useMap();

  useEffect(() => {
    if (limites) mapa.fitBounds(limites, { padding: [32, 32] });
  }, [mapa, limites]);

  return null;
}

export function RutaMapa({
  puntos,
  segmentos,
  alto = 380,
}: {
  puntos: PuntoMapa[];
  segmentos: SegmentoMapa[];
  alto?: number;
}) {
  const ruta = useTrazoCarretera(segmentos);
  const centro = puntos.length > 0 ? [puntos[0].lat, puntos[0].lng] as [number, number] : [19.43, -99.13] as [number, number];
  const limites = useMemo<Limites | undefined>(() => {
    const trazo = ruta.segmentos.flatMap((s) => s.puntos);
    if (trazo.length < 2) return undefined;
    const lats = trazo.map((p) => p[0]);
    const lngs = trazo.map((p) => p[1]);
    return [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]];
  }, [ruta.segmentos]);

  return (
    <div className="space-y-1.5">
      <div className="overflow-hidden rounded-lg border">
        <MapContainer
          center={centro}
          bounds={limites}
          zoom={6}
          scrollWheelZoom
          dragging
          doubleClickZoom
          touchZoom
          boxZoom
          keyboard
          style={{ height: alto }}
          className="w-full"
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <AjustarLimites limites={limites} />
          {ruta.segmentos.map((segmento, i) => (
            segmento.puntos.length > 1 ? (
              <Polyline
                key={`seg-${segmento.tipo}-${i}`}
                positions={segmento.puntos}
                pathOptions={estiloSegmento(segmento, i, ruta.segmentos)}
              />
            ) : null
          ))}
          {puntos.map((p, i) => (
            <CircleMarker
              key={`${p.lat}-${p.lng}-${i}`}
              center={[p.lat, p.lng]}
              radius={6}
              pathOptions={{ color: '#ffffff', weight: 2, fillColor: COLOR_POR_TIPO[p.tipo], fillOpacity: 1 }}
            >
              <MapTooltip permanent direction="top">
                {i + 1}. {p.nombre}
              </MapTooltip>
            </CircleMarker>
          ))}
        </MapContainer>
      </div>
      {ruta.trazando ? (
        <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          Trazando la ruta por carretera…
        </p>
      ) : ruta.estimados > 0 ? (
        <p role="status" className="text-xs text-amber-700">
          No se pudo consultar la carretera de {ruta.estimados === 1 ? 'un tramo' : `${ruta.estimados} tramos`}: se
          muestra en línea recta.
        </p>
      ) : null}
    </div>
  );
}

export function RutaMapaDialog({
  abierto,
  onOpenChange,
  titulo,
  descripcion,
  puntos,
  segmentos,
}: {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  titulo: string;
  descripcion?: string;
  puntos: PuntoMapa[];
  segmentos: SegmentoMapa[];
}) {
  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[95vw] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {descripcion ? <DialogDescription>{descripcion}</DialogDescription> : null}
        </DialogHeader>
        <RutaMapa puntos={puntos} segmentos={segmentos} alto={460} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BotonVerMapa({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={onClick}>
      <MapPin className="h-4 w-4" aria-hidden />
      Ver mapa
    </Button>
  );
}

export default RutaMapa;
