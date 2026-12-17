import { cn } from '@/lib/utils';
import { dividirPorParadas } from '../services/nodosRuta';
import { RutaViajeTimeline, type NodoRutaTimeline } from './RutaViajeTimeline';

interface ColumnaRuta {
  clave: string;
  etiqueta: string;
  nodos: NodoRutaTimeline[];
}

const ESTILO: Record<'ida' | 'destino' | 'regreso', { caja: string; punto: string; texto: string }> = {
  ida: { caja: 'border-primary/15 bg-primary/[0.02]', punto: 'bg-primary', texto: 'text-primary' },
  destino: { caja: 'border-violet-200/70 bg-violet-50/30', punto: 'bg-violet-500', texto: 'text-violet-700' },
  regreso: { caja: 'border-sky-200/70 bg-sky-50/40', punto: 'bg-sky-500', texto: 'text-sky-700' },
};

function nombreDeParada(nodo: NodoRutaTimeline): string {
  const ubicacion = nodo.detalles[nodo.detalles.length - 1];
  const nombre = typeof ubicacion === 'string' ? ubicacion.split(' · ')[0].trim() : '';
  return nombre || nodo.titulo.replace(/^\d+\.\s*/, '');
}

function comoSalida(nodo: NodoRutaTimeline): NodoRutaTimeline {
  return {
    id: `${nodo.id}-salida`,
    titulo: `Salida de ${nombreDeParada(nodo)}`,
    detalles: nodo.detalles.slice(-1),
    fase: nodo.fase,
  };
}

function columnasDeRuta(nodos: NodoRutaTimeline[]): ColumnaRuta[] {
  const grupos = dividirPorParadas(nodos);
  return grupos.map((grupo, indice) => {
    const anterior = grupos[indice - 1]?.at(-1);
    const ultimo = grupo[grupo.length - 1];
    const esRegreso = /^regreso$/i.test(ultimo.titulo.trim()) || ultimo.fase === 'regreso';
    return {
      clave: ultimo.id,
      etiqueta: esRegreso ? 'Regreso' : indice === 0 ? 'Ida' : `Destino ${indice + 1}`,
      nodos: anterior ? [comoSalida(anterior), ...grupo] : grupo,
    };
  });
}

export function RutaPorTramos({ nodos }: { nodos: NodoRutaTimeline[] }) {
  const columnas = columnasDeRuta(nodos);
  if (columnas.length <= 1) return <RutaViajeTimeline nodos={nodos} mostrarFase={false} />;

  return (
    <div
      data-testid="ruta-por-tramos"
      className="grid items-start gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))]"
    >
      {columnas.map((columna) => {
        const estilo = ESTILO[
          columna.etiqueta === 'Regreso' ? 'regreso' : columna.etiqueta === 'Ida' ? 'ida' : 'destino'
        ];
        return (
          <section key={columna.clave} className={cn('min-w-0 rounded-xl border p-3', estilo.caja)}>
            <div className="mb-2 flex items-center gap-2">
              <span className={cn('h-2 w-2 rounded-full', estilo.punto)} aria-hidden />
              <h4 className={cn('text-[11px] font-semibold uppercase tracking-wide', estilo.texto)}>
                {columna.etiqueta}
              </h4>
            </div>
            <RutaViajeTimeline nodos={columna.nodos} mostrarFase={false} />
          </section>
        );
      })}
    </div>
  );
}
