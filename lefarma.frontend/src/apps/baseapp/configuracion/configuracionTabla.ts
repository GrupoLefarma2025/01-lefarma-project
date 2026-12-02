import type { FiltroConsulta } from '@/components/ui/data-table-source/types';
import type { ColumnFilter, ColumnFilterConfig } from '@/types/table.types';
import {
  cargarConfiguracion,
  crearConfiguracionInicial,
  guardarConfiguracion,
  type ColumnaConfigurable,
  type ConfiguracionTabla,
  type DefinicionTabla,
  type FiltroConfigurable,
} from '@/components/table/configuracionTabla';
import { DESTINOS } from './types';

export {
  ALTURA_TABLA_MAXIMA,
  ALTURA_TABLA_MINIMA,
  ALTURA_TABLA_PREDETERMINADA,
  TAMANOS_PAGINA,
  TAMANO_PAGINA_PREDETERMINADO,
  limitarAlturaTabla,
} from '@/components/table/configuracionTabla';
export type { ColumnaConfigurable, FiltroConfigurable };
export type ConfiguracionTablaServidor = ConfiguracionTabla;


export const COLUMNAS_CONFIGURABLES: ColumnaConfigurable[] = [
  { id: 'nombre', etiqueta: 'Variable', ordenable: true, filtrable: true },
  { id: 'clave', etiqueta: 'Clave', ordenable: true, filtrable: true },
  { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
  { id: 'modulo', etiqueta: 'Módulo', ordenable: true, filtrable: true },
  { id: 'namespace', etiqueta: 'Namespace', ordenable: true, filtrable: true },
  { id: 'tipoDato', etiqueta: 'Tipo', ordenable: true, filtrable: true, extra: true },
  {
    id: 'valor',
    etiqueta: 'Valor',
    ordenable: false,
    filtrable: false,
    sinOrdenNiFiltro: 'El servidor calcula esta columna y no puede ordenarla ni filtrarla.',
  },
  { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true, extra: true },
  { id: 'destinos', etiqueta: 'Destinos', ordenable: false, filtrable: false, extra: true },
  { id: 'version', etiqueta: 'Versión', ordenable: true, filtrable: true },
  {
    id: 'fechaModificacion',
    etiqueta: 'Actualizado',
    ordenable: true,
    filtrable: true,
    extra: true,
  },
];

export const COLUMNAS_TECNICAS = [
  'idVariable',
  'idModulo',
  'valorJson',
  'esquema',
  'disponibleBackend',
  'disponibleFrontend',
  'disponibleSql',
  'disponibleIntegraciones',
  'moduloNombre',
  'moduloColor',
] as const;

/** Destinos no existe en el servidor: se ordena por sus cuatro banderas. */
export const CAMPOS_ORDEN_COLUMNAS: Record<string, string[]> = {
  destinos: DESTINOS.map((destino) => destino.campo),
};

/** Tipo de filtro de encabezado para columnas que no son texto libre. */
export const TIPOS_FILTRO_COLUMNAS: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  destinos: {
    type: 'select',
    options: DESTINOS.map((destino) => ({ value: destino.clave, label: destino.etiqueta })),
  },
};

export const FILTROS_CONFIGURABLES: FiltroConfigurable[] = [
  { id: 'namespace', etiqueta: 'Namespace' },
  { id: 'modulo', etiqueta: 'Módulo' },
  { id: 'tipo', etiqueta: 'Tipo' },
  { id: 'destino', etiqueta: 'Destino' },
  { id: 'estado', etiqueta: 'Estado' },
  { id: 'actualizado', etiqueta: 'Fecha de actualización' },
];

export function filtrosDeColumnas(filtros: ColumnFilter[]): FiltroConsulta[] {
  return filtros.flatMap<FiltroConsulta>((filtro) => {
    const valor = filtro.value;

    if (filtro.columnId === 'destinos') {
      // Varias opciones = la variable debe tener todos los destinos elegidos.
      const claves = new Set((Array.isArray(valor) ? valor : [valor]).map(String));
      return DESTINOS.filter((destino) => claves.has(destino.clave)).map((destino) => ({
        campo: destino.campo,
        op: 'eq' as const,
        valor: true,
      }));
    }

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

export const DEFINICION_TABLA_VARIABLES: DefinicionTabla = {
  tableId: 'configuracion.variables',
  titulo: 'configuración.variables',
  columnas: COLUMNAS_CONFIGURABLES,
  filtros: FILTROS_CONFIGURABLES,
  columnasVisibles: [
    'nombre',
    'modulo',
    'namespace',
    'tipoDato',
    'valor',
    'activo',
    'destinos',
    'version',
    'fechaModificacion',
  ],
  ordenInicial: { campo: 'fechaModificacion', desc: true },
  anchosColumnas: {
    nombre: 340,
    clave: 260,
    descripcion: 280,
    modulo: 120,
    namespace: 160,
    tipoDato: 130,
    valor: 300,
    activo: 100,
    destinos: 120,
    version: 110,
    fechaModificacion: 190,
    copiar: 56,
    acciones: 80,
  },
};

export function crearConfiguracionTablaInicial(): ConfiguracionTablaServidor {
  return crearConfiguracionInicial(DEFINICION_TABLA_VARIABLES);
}

export function cargarConfiguracionTabla(): ConfiguracionTablaServidor {
  return cargarConfiguracion(DEFINICION_TABLA_VARIABLES);
}

export function guardarConfiguracionTabla(configuracion: ConfiguracionTablaServidor): void {
  guardarConfiguracion(DEFINICION_TABLA_VARIABLES, configuracion);
}
