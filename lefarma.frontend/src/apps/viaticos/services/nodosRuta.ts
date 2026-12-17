const PARADA = /^(\d+\.|regreso$)/i;
const COORDENADAS = /(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/;

export function dividirPorParadas<T extends { titulo: string }>(nodos: T[]): T[][] {
  const grupos: T[][] = [];
  let actual: T[] = [];
  for (const nodo of nodos) {
    actual.push(nodo);
    if (PARADA.test(nodo.titulo.trim())) {
      grupos.push(actual);
      actual = [];
    }
  }
  if (actual.length > 0) grupos.push(actual);
  return grupos;
}

export function coordenadasDeNodo(detalles: unknown[]): [number, number] | null {
  for (const detalle of [...detalles].reverse()) {
    const coincidencia = typeof detalle === 'string' ? COORDENADAS.exec(detalle) : null;
    if (coincidencia) return [Number(coincidencia[1]), Number(coincidencia[2])];
  }
  return null;
}
