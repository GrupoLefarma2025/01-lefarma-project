import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Arbitrary } from 'fast-check';
import type { ColumnDef } from '@tanstack/react-table';
import { columnasDesdeEsquema } from './columnasDesdeEsquema';
import type { AccionEsquema, ColumnaEsquema, FilaConsulta, TipoColumnaConsulta } from './types';

const LETRAS = 'abcdefghijklmnopqrstuvwxyz';
const ALFANUMERICOS = `${LETRAS}0123456789`;
const SEED = 20261201;
const ID_ACCIONES = 'acciones';
const FILA_VACIA: FilaConsulta = {};

const letra = fc.integer({ min: 0, max: LETRAS.length - 1 }).map((indice) => LETRAS[indice]);
const alfanumerico = fc
  .integer({ min: 0, max: ALFANUMERICOS.length - 1 })
  .map((indice) => ALFANUMERICOS[indice]);

const segmento = fc
  .tuple(letra, fc.array(alfanumerico, { maxLength: 7 }))
  .map(([inicial, resto]) => inicial + resto.join(''));

const idColumna = segmento.filter((id) => id !== ID_ACCIONES);

const tipoColumna = fc.constantFrom<TipoColumnaConsulta>(
  'texto',
  'numero',
  'moneda',
  'fecha',
  'fechaHora',
  'booleano',
  'badge',
  'codigo',
  'json'
);

interface CasoColumnas {
  columnas: ColumnaEsquema[];
  extras: ColumnDef<FilaConsulta, unknown>[];
  acciones: AccionEsquema[];
  conAcciones: boolean;
}

type CeldaEjecutable = (contexto: { row: { original: FilaConsulta } }) => unknown;
type CabeceraEjecutable = (contexto: unknown) => unknown;

function crearExtra(
  id: string,
  destino: string | null | undefined
): ColumnDef<FilaConsulta, unknown> {
  const meta = destino === null ? undefined : { despuesDe: destino };
  return {
    id,
    header: `Extra ${id}`,
    cell: () => null,
    ...(meta ? { meta } : {}),
  };
}

const ancla = (idsEsquema: string[]): Arbitrary<string | null | undefined> =>
  fc.oneof(
    fc.constantFrom(...idsEsquema),
    segmento.map((parte) => `inexistente_${parte}`),
    fc.constant<string | null>(null),
    fc.constant<string | undefined>(undefined)
  );

const caso: Arbitrary<CasoColumnas> = fc
  .tuple(fc.integer({ min: 1, max: 8 }), fc.integer({ min: 0, max: 4 }))
  .chain(([totalEsquema, totalExtra]) =>
    fc
      .uniqueArray(idColumna, {
        minLength: totalEsquema + totalExtra,
        maxLength: totalEsquema + totalExtra,
      })
      .chain((ids) => {
        const idsEsquema = ids.slice(0, totalEsquema);
        const idsExtra = ids.slice(totalEsquema);

        return fc
          .record({
            tipos: fc.array(tipoColumna, { minLength: totalEsquema, maxLength: totalEsquema }),
            etiquetas: fc.array(fc.string({ maxLength: 12 }), {
              minLength: totalEsquema,
              maxLength: totalEsquema,
            }),
            banderas: fc.array(fc.tuple(fc.boolean(), fc.boolean(), fc.boolean()), {
              minLength: totalEsquema,
              maxLength: totalEsquema,
            }),
            destinos: fc.array(ancla(idsEsquema), {
              minLength: totalExtra,
              maxLength: totalExtra,
            }),
            conAcciones: fc.boolean(),
            totalAcciones: fc.integer({ min: 0, max: 3 }),
          })
          .map(({ tipos, etiquetas, banderas, destinos, conAcciones, totalAcciones }) => ({
            columnas: idsEsquema.map((id, indice) => ({
              id,
              etiqueta: etiquetas[indice],
              tipo: tipos[indice],
              ordenable: banderas[indice][0],
              filtrable: banderas[indice][1],
              buscable: banderas[indice][2],
              opciones: null,
            })),
            extras: idsExtra.map((id, indice) => crearExtra(id, destinos[indice])),
            acciones: Array.from({ length: totalAcciones }, (_, indice): AccionEsquema => ({
              id: `accion_${indice}`,
              etiqueta: `Acción ${indice}`,
              icono: null,
              variante: 'default',
              confirmar: null,
            })),
            conAcciones,
          }));
      })
  );

interface CasoEncadenado {
  columnas: ColumnaEsquema[];
  idAncla: string;
  idA: string;
  idB: string;
  bPrimero: boolean;
}

const casoEncadenado: Arbitrary<CasoEncadenado> = fc.integer({ min: 1, max: 8 }).chain((total) =>
  fc.uniqueArray(idColumna, { minLength: total + 2, maxLength: total + 2 }).chain((ids) => {
    const idsEsquema = ids.slice(0, total);
    const [idA, idB] = ids.slice(total);

    return fc
      .tuple(fc.integer({ min: 0, max: total - 1 }), fc.boolean())
      .map(([indiceAncla, bPrimero]) => ({
        columnas: idsEsquema.map((id): ColumnaEsquema => ({
          id,
          etiqueta: id,
          tipo: 'texto',
          ordenable: true,
          filtrable: true,
          buscable: true,
          opciones: null,
        })),
        idAncla: idsEsquema[indiceAncla],
        idA,
        idB,
        bPrimero,
      }));
  })
);

function construir(generado: CasoColumnas): ColumnDef<FilaConsulta, unknown>[] {
  return columnasDesdeEsquema<FilaConsulta>(generado.columnas, {
    rowKey: 'id',
    accionesEsquema: generado.acciones,
    columnasExtra: generado.extras,
    ...(generado.conAcciones ? { ejecutarAccion: () => undefined } : {}),
  });
}

describe('columnasDesdeEsquema (property-based)', () => {
  it('conserva cada columna del esquema una vez y en su orden relativo', () => {
    fc.assert(
      fc.property(caso, (generado) => {
        const idsSalida = construir(generado).map((columna) => String(columna.id));
        const idsEsquema = generado.columnas.map((columna) => columna.id);

        for (const id of idsEsquema) {
          expect(idsSalida.filter((candidato) => candidato === id)).toHaveLength(1);
        }
        expect(idsSalida.filter((id) => idsEsquema.includes(id))).toEqual(idsEsquema);
      }),
      { numRuns: 200, seed: SEED }
    );
  });

  it('agrega cada columna extra exactamente una vez', () => {
    fc.assert(
      fc.property(caso, (generado) => {
        const idsSalida = construir(generado).map((columna) => String(columna.id));
        const idsExtra = generado.extras.map((extra) => String(extra.id));

        for (const id of idsExtra) {
          expect(idsSalida.filter((candidato) => candidato === id)).toHaveLength(1);
        }
      }),
      { numRuns: 200, seed: SEED }
    );
  });

  it('no coloca ninguna extra antes de la primera columna del esquema', () => {
    fc.assert(
      fc.property(caso, (generado) => {
        const idsSalida = construir(generado).map((columna) => String(columna.id));
        const idsEsquema = generado.columnas.map((columna) => columna.id);
        const idsExtra = generado.extras.map((extra) => String(extra.id));

        const indicePrimeraEsquema = idsSalida.indexOf(idsEsquema[0]);
        expect(indicePrimeraEsquema).toBeGreaterThanOrEqual(0);

        for (const id of idsExtra) {
          expect(idsSalida.indexOf(id)).toBeGreaterThan(indicePrimeraEsquema);
        }
      }),
      { numRuns: 200, seed: SEED }
    );
  });

  it('solo agrega la columna de acciones cuando hay manejador, y la deja al final', () => {
    fc.assert(
      fc.property(caso, (generado) => {
        const idsSalida = construir(generado).map((columna) => String(columna.id));

        expect(idsSalida.includes(ID_ACCIONES)).toBe(generado.conAcciones);
        if (generado.conAcciones) {
          expect(idsSalida[idsSalida.length - 1]).toBe(ID_ACCIONES);
        }
      }),
      { numRuns: 200, seed: SEED }
    );
  });

  it('ejecuta las celdas y cabeceras generadas con una fila vacía sin lanzar', () => {
    fc.assert(
      fc.property(caso, (generado) => {
        const idsEsquema = generado.columnas.map((columna) => columna.id);
        const salida = construir(generado).filter((columna) => {
          const id = String(columna.id);
          return idsEsquema.includes(id) || id === ID_ACCIONES;
        });

        for (const columna of salida) {
          if (typeof columna.cell === 'function') {
            const celda = columna.cell as unknown as CeldaEjecutable;
            expect(() => celda({ row: { original: FILA_VACIA } })).not.toThrow();
          }
          if (typeof columna.header === 'function') {
            const cabecera = columna.header as unknown as CabeceraEjecutable;
            expect(() => cabecera({})).not.toThrow();
          }
        }
      }),
      { numRuns: 200, seed: SEED }
    );
  });

  it('encadena una extra tras otra sin importar el orden de declaración', () => {
    fc.assert(
      fc.property(casoEncadenado, ({ columnas, idAncla, idA, idB, bPrimero }) => {
        const extraA = crearExtra(idA, idAncla);
        const extraB = crearExtra(idB, idA);
        const ordenes = bPrimero
          ? [
              [extraB, extraA],
              [extraA, extraB],
            ]
          : [
              [extraA, extraB],
              [extraB, extraA],
            ];

        for (const extras of ordenes) {
          const salida = columnasDesdeEsquema<FilaConsulta>(columnas, {
            rowKey: 'id',
            columnasExtra: extras,
          });
          const idsSalida = salida.map((columna) => String(columna.id));

          for (const id of [idAncla, idA, idB]) {
            expect(idsSalida.filter((candidato) => candidato === id)).toHaveLength(1);
          }

          expect(idsSalida.indexOf(idA)).toBe(idsSalida.indexOf(idAncla) + 1);
          expect(idsSalida.indexOf(idB)).toBe(idsSalida.indexOf(idA) + 1);
        }
      }),
      { numRuns: 200, seed: SEED }
    );
  });
});
