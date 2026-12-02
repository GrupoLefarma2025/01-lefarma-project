import type { ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

export type TipoColumnaConsulta =
  'texto' | 'numero' | 'moneda' | 'fecha' | 'fechaHora' | 'booleano' | 'badge' | 'codigo' | 'json';

export type OperadorConsulta =
  | 'eq'
  | 'ne'
  | 'contains'
  | 'startsWith'
  | 'in'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'between'
  | 'isNull'
  | 'notNull';

export type FuncionAgregado = 'sum' | 'avg' | 'min' | 'max' | 'count';

export type VarianteAccion = 'default' | 'destructive';

export interface OpcionEsquema {
  valor: string | number | boolean;
  etiqueta: string;
}

export interface ColumnaEsquema {
  id: string;
  etiqueta: string;
  tipo: TipoColumnaConsulta;
  ordenable: boolean;
  filtrable: boolean;
  buscable: boolean;
  opciones: OpcionEsquema[] | null;
}

export interface AccionEsquema {
  id: string;
  etiqueta: string;
  icono: string | null;
  variante: VarianteAccion;
  confirmar: string | null;
}

export interface OrdenConsulta {
  campo: string;
  desc: boolean;
}

export interface ConsultaEsquema {
  fuente: string;
  rowKey: string;
  columnas: ColumnaEsquema[];
  acciones: AccionEsquema[];
  ordenDefault: OrdenConsulta[];
  tamanoDefault: number;
}

export interface FiltroConsulta {
  campo: string;
  op: OperadorConsulta;
  valor?: unknown;
}

export interface AgregadoConsulta {
  campo: string;
  fn: FuncionAgregado;
}

export interface ConsultaRequest {
  columnas?: string[];
  buscar?: string;
  filtros?: FiltroConsulta[];
  orden?: OrdenConsulta[];
  pagina?: number;
  tamano?: number;
  agregados?: AgregadoConsulta[];
}

export type FilaConsulta = Record<string, unknown>;

export interface ConsultaResultado {
  filas: FilaConsulta[];
  totalCount: number;
  pagina: number;
  tamano: number;
  totalPages: number;
  agregados: Record<string, unknown>;
  accionesPorFila: Record<string, string[]>;
}

export interface DataTableSource<TFila = FilaConsulta> {
  fuente: string;
  columnas?: string[];
  columnasOcultas?: string[];
  columnasNoOrdenables?: string[];
  /** Columnas que no existen en el servidor: al ordenar por ellas se envían estos campos. */
  camposOrden?: Record<string, string[]>;
  columnasExtra?: ColumnDef<FilaConsulta, unknown>[];
  filtros?: FiltroConsulta[];
  buscar?: string;
  orden?: OrdenConsulta[];
  renderers?: Record<string, (fila: TFila) => ReactNode>;
  acciones?: Record<string, (fila: TFila) => void>;
  /** Botones propios de la página que van en la columna Acciones, antes del menú del servidor. */
  accionesExtra?: (fila: TFila) => ReactNode;
  refreshKey?: unknown;
  tamano?: number;
}
