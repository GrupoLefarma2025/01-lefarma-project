export type TipoPuntoMapa = 'origen' | 'punto' | 'hotel' | 'regreso' | 'terminal';

export interface PuntoMapa {
  lat: number;
  lng: number;
  nombre: string;
  tipo: TipoPuntoMapa;
}

export type TipoSegmentoMapa = 'taxi' | 'transporte' | 'carretera';

export interface SegmentoMapa {
  tipo: TipoSegmentoMapa;
  puntos: [number, number][];
  etiqueta?: string;
}

export const COLOR_POR_TIPO: Record<TipoPuntoMapa, string> = {
  origen: '#1d3a8d',
  punto: '#eb6c36',
  hotel: '#0f766e',
  regreso: '#6b7280',
  terminal: '#7c3aed',
};

export const ETIQUETA_TIPO: Record<TipoPuntoMapa, string> = {
  origen: 'Origen',
  punto: 'Punto',
  hotel: 'Hotel',
  regreso: 'Regreso',
  terminal: 'Terminal',
};

export const ESTILO_SEGMENTO: Record<TipoSegmentoMapa, { color: string; weight: number; dashArray?: string; opacity: number }> = {
  taxi: { color: '#6b7280', weight: 3, dashArray: '6 6', opacity: 0.9 },
  transporte: { color: '#eb6c36', weight: 4, opacity: 0.95 },
  carretera: { color: '#eb6c36', weight: 4, opacity: 0.95 },
};

export const COLORES_SEGMENTO = [
  '#eb6c36',
  '#2563eb',
  '#16a34a',
  '#9333ea',
  '#dc2626',
  '#0891b2',
  '#ca8a04',
  '#db2777',
] as const;

function mismoPunto(a: [number, number], b: [number, number]): boolean {
  return Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4;
}

function distanciaMinimaA(punto: [number, number], puntos: [number, number][]): number {
  let menor = Infinity;
  for (const otro of puntos) {
    const dLat = punto[0] - otro[0];
    const dLng = punto[1] - otro[1];
    const distancia = dLat * dLat + dLng * dLng;
    if (distancia < menor) menor = distancia;
  }
  return Math.sqrt(menor);
}

function esSegmentoInverso(segmentos: SegmentoMapa[], indice: number): boolean {
  const puntos = segmentos[indice]?.puntos;
  if (!puntos || puntos.length < 2) return false;
  const inicio = puntos[0];
  const fin = puntos[puntos.length - 1];
  const muestras = [0.25, 0.5, 0.75].map(
    (fraccion) => puntos[Math.round((puntos.length - 1) * fraccion)],
  );
  return segmentos.slice(0, indice).some((otro) => {
    if (otro.puntos.length < 2) return false;
    if (mismoPunto(otro.puntos[0], fin) && mismoPunto(otro.puntos[otro.puntos.length - 1], inicio)) {
      return true;
    }
    const cercanas = muestras.filter((muestra) => distanciaMinimaA(muestra, otro.puntos) < 0.01).length;
    return cercanas >= 2;
  });
}

export function estiloSegmento(
  segmento: SegmentoMapa,
  indice: number,
  segmentos: SegmentoMapa[] = [],
): { color: string; weight: number; dashArray?: string; opacity: number } {
  const base = ESTILO_SEGMENTO[segmento.tipo];
  const color = COLORES_SEGMENTO[indice % COLORES_SEGMENTO.length];
  const inverso = esSegmentoInverso(segmentos, indice);
  return {
    color,
    weight: base.weight,
    dashArray: inverso ? (base.dashArray ?? '10 8') : base.dashArray,
    opacity: base.opacity,
  };
}

export const ETIQUETA_SEGMENTO: Record<TipoSegmentoMapa, string> = {
  taxi: 'Taxi',
  transporte: 'Vuelo o autobús',
  carretera: 'Carretera',
};
