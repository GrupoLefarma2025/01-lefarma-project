import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import type { NodoRutaTimeline } from './RutaViajeTimeline';
import { RutaPorTramos } from './RutaPorTramos';
import {
  ETIQUETA_SEGMENTO,
  ETIQUETA_TIPO,
  COLOR_POR_TIPO,
  estiloSegmento,
  type PuntoMapa,
  type SegmentoMapa,
  type TipoPuntoMapa,
} from './rutaMapa.types';
import { RutaMapa } from './RutaMapa';
import type { OpcionCotizacion } from '../types/solicitud.types';

const CONCEPTO: Record<string, string> = {
  vuelo: 'Vuelo',
  autobus: 'Autobús',
  auto: 'Gasolina',
  renta: 'Renta de auto',
  taxi: 'Taxi',
  publico: 'Transporte público',
  hotel: 'Hospedaje',
};

const formatoMxn = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

function CostosDelViaje({
  opciones,
  comidas,
  nota,
}: {
  opciones: OpcionCotizacion[];
  comidas: number | null;
  nota?: string;
}) {
  const total = opciones.reduce((suma, opcion) => suma + (opcion.precio ?? 0), comidas ?? 0);
  const sinPrecio = opciones.filter((opcion) => opcion.precio === null).length;

  return (
    <section aria-labelledby="costos-del-viaje" className="rounded-lg border bg-card p-4">
      <h3 id="costos-del-viaje" className="mb-2 font-semibold">Costos del viaje</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead>
            <tr className="border-b text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Concepto</th>
              <th className="px-3 py-2 font-medium">Tramo</th>
              <th className="px-3 py-2 font-medium">Precio</th>
              <th className="py-2 pl-3 text-right font-medium">Importe</th>
            </tr>
          </thead>
          <tbody>
            {opciones.map((opcion, indice) => {
              const real = opcion.datos?.tipo_precio === 'cotizado';
              return (
                <tr key={`${opcion.tipo}-${opcion.linea}-${indice}`} className="border-b align-top last:border-0">
                  <td className="py-2 pr-3">
                    <span className="font-medium">{CONCEPTO[opcion.tipo] ?? opcion.tipo}</span>
                    <span className="block text-xs text-muted-foreground">{opcion.linea}</span>
                  </td>
                  <td className="px-3 py-2 text-xs">{opcion.datos?.de} → {opcion.datos?.a}</td>
                  <td className={real ? 'px-3 py-2 text-xs text-emerald-700' : 'px-3 py-2 text-xs text-amber-700'}>
                    {real ? 'Real' : 'Estimado'}
                  </td>
                  <td className="py-2 pl-3 text-right font-medium tabular-nums">
                    {opcion.precio === null ? 'Sin precio' : formatoMxn.format(opcion.precio)}
                  </td>
                </tr>
              );
            })}
            {comidas !== null ? (
              <tr className="border-b align-top last:border-0">
                <td className="py-2 pr-3 font-medium">Comidas</td>
                <td className="px-3 py-2 text-xs">Todo el viaje</td>
                <td className="px-3 py-2 text-xs text-muted-foreground">Según política</td>
                <td className="py-2 pl-3 text-right font-medium tabular-nums">{formatoMxn.format(comidas)}</td>
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            <tr className="border-t-2">
              <td colSpan={3} className="py-2.5 pr-3 text-base font-semibold">Total</td>
              <td data-testid="resumen-ruta-total" className="py-2.5 pl-3 text-right text-base font-semibold tabular-nums">
                {formatoMxn.format(total)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {sinPrecio > 0 ? (
        <p className="text-xs text-amber-700">
          El total no incluye {sinPrecio === 1 ? 'un concepto' : `${sinPrecio} conceptos`} sin precio.
        </p>
      ) : null}
      {nota ? <p className="text-xs text-muted-foreground">{nota}</p> : null}
    </section>
  );
}

export type TipoPuntoRuta = TipoPuntoMapa;

export interface PuntoRutaResumen extends PuntoMapa {
  detalle?: string;
}

export type SegmentoRuta = SegmentoMapa;

interface ResumenRutaModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  puntos: PuntoRutaResumen[];
  segmentos: SegmentoRuta[];
  nodos: NodoRutaTimeline[];
  costos: OpcionCotizacion[];
  comidas: number | null;
  notaCostos?: string;
  onEnviar: () => void;
  enviando: boolean;
  textoAccion?: string;
  textoEnviando?: string;
}

export function ResumenRutaModal({
  open,
  onOpenChange,
  puntos,
  segmentos,
  nodos,
  costos,
  comidas,
  notaCostos,
  onEnviar,
  enviando,
  textoAccion = 'Enviar a concentrado',
  textoEnviando = 'Enviando…',
}: ResumenRutaModalProps) {
  const [tramoAislado, setTramoAislado] = useState<number | null>(null);
  const tramoAisladoActivo = tramoAislado !== null && tramoAislado < segmentos.length ? tramoAislado : null;
  const cambiarApertura = (abierto: boolean) => {
    if (!abierto) setTramoAislado(null);
    onOpenChange(abierto);
  };

  return (
    <Dialog open={open} onOpenChange={cambiarApertura}>
      <DialogContent className="max-h-[92vh] w-[90vw] max-w-[90vw] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Resumen reconstruido</DialogTitle>
          <DialogDescription>
            Ruta completa: origen, terminal, vuelo o autobús, hotel y regreso, ya recalculada.
            Puedes mover el mapa y hacer zoom; es de solo lectura.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {puntos.length > 0 ? (
            <RutaMapa
              puntos={puntos}
              segmentos={segmentos}
              alto={360}
              tramoAislado={tramoAisladoActivo}
              onAislarTramo={setTramoAislado}
            />
          ) : (
            <p className="text-sm text-muted-foreground">Todavía no hay puntos para trazar.</p>
          )}

          <div data-testid="resumen-ruta-diagrama" className="rounded-lg border bg-card p-4">
            <h3 className="mb-3 font-semibold">Ruta del viaje</h3>
            <RutaPorTramos nodos={nodos} />
          </div>

          <CostosDelViaje opciones={costos} comidas={comidas} nota={notaCostos} />

          {segmentos.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {segmentos.map((segmento, indice) => {
                  const estilo = estiloSegmento(segmento, indice, segmentos);
                  const activo = tramoAisladoActivo === indice;
                  return (
                    <button
                      key={`seg-leyenda-${indice}`}
                      type="button"
                      aria-pressed={activo}
                      title={activo ? 'Mostrar toda la ruta' : 'Mostrar solo este tramo'}
                      className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => setTramoAislado(activo ? null : indice)}
                    >
                      <Badge variant={activo ? 'default' : 'outline'} className="gap-1 font-normal">
                        <span className="inline-block h-0.5 w-4" style={{ backgroundColor: estilo.color }} />
                        {segmento.etiqueta ?? ETIQUETA_SEGMENTO[segmento.tipo]}
                      </Badge>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {tramoAisladoActivo !== null
                  ? 'Mostrando solo ese tramo. Haz clic de nuevo para ver toda la ruta.'
                  : 'Haz clic en un tramo del mapa o en su etiqueta para aislarlo.'}
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-1.5">
            {puntos.map((p, i) => (
              <Badge key={`${p.nombre}-${i}`} variant="outline" className="gap-1 font-normal">
                <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: COLOR_POR_TIPO[p.tipo] }} />
                {ETIQUETA_TIPO[p.tipo]}: {p.nombre}
              </Badge>
            ))}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Volver
          </Button>
          <Button type="button" onClick={onEnviar} disabled={enviando} className="gap-1.5">
            <Send className="h-4 w-4" aria-hidden />
            {enviando ? textoEnviando : textoAccion}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ResumenRutaModal;
