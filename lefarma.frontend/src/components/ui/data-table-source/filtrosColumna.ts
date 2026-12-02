import type { ColumnFilter } from '@/types/table.types';
import type { FiltroConsulta } from './types';

/**
 * Traduce los filtros del encabezado del DataTable a filtros seguros del motor de consultas.
 * Lo que no tiene equivalente en el servidor (p. ej. «termina con») se descarta.
 */
export function filtrosColumnaAConsulta(filtros: ColumnFilter[]): FiltroConsulta[] {
  return filtros.flatMap<FiltroConsulta>((filtro) => {
    const valor = filtro.value;

    if (filtro.type === 'text') {
      if (Array.isArray(valor)) {
        return valor.length > 0
          ? [{ campo: filtro.columnId, op: 'in' as const, valor }]
          : [];
      }
      const texto = typeof valor === 'string' ? valor.trim() : '';
      if (!texto || filtro.operator === 'endsWith') return [];
      return [
        {
          campo: filtro.columnId,
          op:
            filtro.operator === 'exact'
              ? ('eq' as const)
              : filtro.operator === 'startsWith'
                ? ('startsWith' as const)
                : ('contains' as const),
          valor: texto,
        },
      ];
    }

    if (filtro.type === 'number') {
      if (Array.isArray(valor)) {
        return valor.length === 2
          ? [{ campo: filtro.columnId, op: 'between' as const, valor }]
          : [];
      }
      if (typeof valor !== 'number' || !Number.isFinite(valor)) return [];
      const operadores = {
        equals: 'eq',
        notEquals: 'ne',
        greaterThan: 'gt',
        lessThan: 'lt',
      } as const;
      const op = operadores[filtro.operator as keyof typeof operadores];
      return op ? [{ campo: filtro.columnId, op, valor }] : [];
    }

    if (filtro.type === 'date') {
      if (Array.isArray(valor)) {
        return valor.length === 2
          ? [{ campo: filtro.columnId, op: 'between' as const, valor }]
          : [];
      }
      if (typeof valor !== 'string' || !valor) return [];
      return [
        {
          campo: filtro.columnId,
          op: filtro.operator === 'lte' ? ('lte' as const) : ('gte' as const),
          valor,
        },
      ];
    }

    if (filtro.type === 'boolean') {
      if (typeof valor === 'boolean') {
        return [{ campo: filtro.columnId, op: 'eq' as const, valor }];
      }
      if (valor === 'true' || valor === 'false') {
        return [{ campo: filtro.columnId, op: 'eq' as const, valor: valor === 'true' }];
      }
      return [];
    }

    if (filtro.type === 'select') {
      if (Array.isArray(valor)) {
        return valor.length > 0
          ? [{ campo: filtro.columnId, op: 'in' as const, valor }]
          : [];
      }
      return valor === '' ? [] : [{ campo: filtro.columnId, op: 'eq' as const, valor }];
    }

    return [];
  });
}
