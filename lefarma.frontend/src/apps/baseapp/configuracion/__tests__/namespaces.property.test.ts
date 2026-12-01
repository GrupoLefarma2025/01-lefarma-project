import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { namespaceDeClave, namespacesDeVariables, segmentosDeClave } from '../utils';

const LETRAS = 'abcdefghijklmnopqrstuvwxyz';
const ALFANUMERICOS = `${LETRAS}0123456789`;
const SEED = 20261201;

const letra = fc.integer({ min: 0, max: LETRAS.length - 1 }).map((indice) => LETRAS[indice]);
const alfanumerico = fc
  .integer({ min: 0, max: ALFANUMERICOS.length - 1 })
  .map((indice) => ALFANUMERICOS[indice]);

const segmento = fc
  .tuple(letra, fc.array(alfanumerico, { maxLength: 7 }))
  .map(([inicial, resto]) => inicial + resto.join(''));

const clave = fc.array(segmento, { minLength: 1, maxLength: 6 }).map((partes) => partes.join('.'));

const variables = fc
  .array(clave, { maxLength: 20 })
  .map((claves) => claves.map((c) => ({ clave: c })));

describe('utils de configuración: namespaces (property-based)', () => {
  it('toma el segundo segmento cuando hay módulo y el primero en claves cortas', () => {
    fc.assert(
      fc.property(clave, (valor) => {
        const partes = segmentosDeClave(valor);

        expect(partes.length).toBeGreaterThan(0);
        expect(partes.every((parte) => parte.length > 0)).toBe(true);

        const esperado = partes.length >= 3 ? partes[1] : partes[0];
        expect(namespaceDeClave(valor)).toBe(esperado);
      }),
      { numRuns: 300, seed: SEED }
    );
  });

  it('nunca devuelve cadena vacía para una clave con segmentos no vacíos', () => {
    fc.assert(
      fc.property(clave, (valor) => {
        expect(segmentosDeClave(valor).every((parte) => parte.length > 0)).toBe(true);
        expect(namespaceDeClave(valor)).not.toBe('');
        expect(namespaceDeClave(valor).length).toBeGreaterThan(0);
      }),
      { numRuns: 300, seed: SEED }
    );
  });

  it('devuelve namespaces únicos, ordenados con localeCompare y solo de entradas existentes', () => {
    fc.assert(
      fc.property(variables, (entradas) => {
        const resultado = namespacesDeVariables(entradas);
        const esperados = new Set(entradas.map((entrada) => namespaceDeClave(entrada.clave)));

        expect(new Set(resultado).size).toBe(resultado.length);
        expect(resultado).toEqual([...resultado].sort((a, b) => a.localeCompare(b, 'es')));

        for (const namespace of resultado) {
          expect(esperados.has(namespace)).toBe(true);
        }

        for (const namespace of esperados) {
          expect(resultado).toContain(namespace);
        }
      }),
      { numRuns: 300, seed: SEED }
    );
  });

  it('no depende del orden de entrada', () => {
    fc.assert(
      fc.property(
        variables.chain((entradas) =>
          fc
            .shuffledSubarray(entradas, {
              minLength: entradas.length,
              maxLength: entradas.length,
            })
            .map((barajadas) => ({ originales: entradas, barajadas }))
        ),
        ({ originales, barajadas }) => {
          expect(namespacesDeVariables(barajadas)).toEqual(namespacesDeVariables(originales));
        }
      ),
      { numRuns: 200, seed: SEED }
    );
  });
});
