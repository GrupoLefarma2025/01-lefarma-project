import type {
  FiltroConsulta,
  OrdenConsulta,
} from '@/components/ui/data-table-source/types';
import type { ColumnFilter } from '@/types/table.types';

export interface ColumnaConfigurable {
  id: string;
  etiqueta: string;
  ordenable: boolean;
  filtrable: boolean;
  extra?: boolean;
}

export interface FiltroConfigurable {
  id: string;
  etiqueta: string;
}

export interface ConfiguracionTablaServidor {
  version: 1;
  columnasVisibles: string[];
  columnasNoOrdenables: string[];
  columnasNoFiltrables: string[];
  filtrosVisibles: string[];
  ordenInicial: OrdenConsulta;
  mostrarCabeceras: boolean;
}

export const COLUMNAS_CONFIGURABLES: ColumnaConfigurable[] = [
  { id: 'nombre', etiqueta: 'Variable', ordenable: true, filtrable: true },
  { id: 'clave', etiqueta: 'Clave', ordenable: true, filtrable: true },
  { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
  { id: 'modulo', etiqueta: 'Módulo', ordenable: true, filtrable: true },
  { id: 'namespace', etiqueta: 'Namespace', ordenable: true, filtrable: true },
  { id: 'tipoDato', etiqueta: 'Tipo', ordenable: true, filtrable: true, extra: true },
  { id: 'valor', etiqueta: 'Valor', ordenable: false, filtrable: false },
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

const STORAGE_KEY = 'configuracion-tabla-servidor-v1';
const TABLE_ID = 'configuracion.variables';

interface ConfiguracionGuardada extends ConfiguracionTablaServidor {
  tableId: string;
}

function idsValidos(ids: unknown, permitidos: Set<string>): string[] {
  if (!Array.isArray(ids)) return [];
  return [
    ...new Set(
      ids.filter((id): id is string => typeof id === 'string' && permitidos.has(id))
    ),
  ];
}

function normalizarConfiguracion(valor: unknown): ConfiguracionTablaServidor | null {
  if (!valor || typeof valor !== 'object') return null;
  const bruto = valor as Partial<ConfiguracionTablaServidor>;
  const columnasPermitidas = new Set(COLUMNAS_CONFIGURABLES.map((columna) => columna.id));
  const filtrosPermitidos = new Set(FILTROS_CONFIGURABLES.map((filtro) => filtro.id));
  const columnasVisibles = idsValidos(bruto.columnasVisibles, columnasPermitidas);
  const columnasNoOrdenables = idsValidos(bruto.columnasNoOrdenables, columnasPermitidas);
  const columnasNoFiltrables = idsValidos(bruto.columnasNoFiltrables, columnasPermitidas);
  const filtrosVisibles = idsValidos(bruto.filtrosVisibles, filtrosPermitidos);
  const ordenBruto = bruto.ordenInicial;
  let columnaOrden =
    ordenBruto && typeof ordenBruto.campo === 'string' && columnasPermitidas.has(ordenBruto.campo)
      ? ordenBruto.campo
      : 'fechaModificacion';
  const noOrdenables = new Set(columnasNoOrdenables);
  if (noOrdenables.has(columnaOrden)) {
    columnaOrden =
      COLUMNAS_CONFIGURABLES.find(
        (columna) => columna.ordenable && !noOrdenables.has(columna.id)
      )?.id ?? columnaOrden;
  }

  if (columnasVisibles.length === 0) return null;

  return {
    version: 1,
    columnasVisibles,
    columnasNoOrdenables,
    columnasNoFiltrables,
    filtrosVisibles,
    ordenInicial: {
      campo: columnaOrden,
      desc: ordenBruto?.desc !== false,
    },
    mostrarCabeceras: bruto.mostrarCabeceras !== false,
  };
}

export function crearConfiguracionTablaInicial(): ConfiguracionTablaServidor {
  return {
    version: 1,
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
    columnasNoOrdenables: [],
    columnasNoFiltrables: [],
    filtrosVisibles: FILTROS_CONFIGURABLES.map((filtro) => filtro.id),
    ordenInicial: { campo: 'fechaModificacion', desc: true },
    mostrarCabeceras: true,
  };
}

export function cargarConfiguracionTabla(): ConfiguracionTablaServidor {
  try {
    const guardadas = localStorage.getItem(STORAGE_KEY);
    if (!guardadas) return crearConfiguracionTablaInicial();
    const configuraciones: unknown = JSON.parse(guardadas);
    if (!Array.isArray(configuraciones)) return crearConfiguracionTablaInicial();
    const encontrada = configuraciones.find(
      (configuracion): configuracion is ConfiguracionGuardada =>
        Boolean(
          configuracion &&
          typeof configuracion === 'object' &&
          (configuracion as { tableId?: unknown }).tableId === TABLE_ID
        )
    );
    return normalizarConfiguracion(encontrada) ?? crearConfiguracionTablaInicial();
  } catch {
    return crearConfiguracionTablaInicial();
  }
}

export function guardarConfiguracionTabla(configuracion: ConfiguracionTablaServidor): void {
  try {
    const guardadas = localStorage.getItem(STORAGE_KEY);
    const configuraciones: unknown = guardadas ? JSON.parse(guardadas) : [];
    const lista = Array.isArray(configuraciones) ? configuraciones : [];
    const restantes = lista.filter(
      (item) =>
        !(item && typeof item === 'object' && (item as { tableId?: unknown }).tableId === TABLE_ID)
    );
    restantes.push({ ...configuracion, tableId: TABLE_ID });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(restantes));
  } catch {
    return;
  }
}
