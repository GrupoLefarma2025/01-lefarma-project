import { API } from '@/shared/api/apiClient';
import type { ApiResponse } from '@/types/api.types';
import type { DataTableComboBoxOption } from '@/components/ui/data-table-combobox';
import type { FilaConsulta, FiltroConsulta } from '@/components/ui/data-table-source/types';

/** Valor de los filtros de la barra que significa «sin filtrar». */
export const SIN_FILTRO = 'todos';

/** Filtro de la barra superior de una `TablaServidor`: un combo que se traduce a filtros del servidor. */
export interface FiltroBarraServidor {
  /** Id del filtro en la definición de la tabla (`definicion.filtros`). */
  id: string;
  /** Nombre accesible del combo. */
  label: string;
  placeholder?: string;
  className?: string;
  /** Opciones fijas; la primera debe ser `SIN_FILTRO`. */
  opciones?: readonly DataTableComboBoxOption[];
  /** Opciones que se piden al servidor; la primera debe ser `SIN_FILTRO`. */
  cargarOpciones?: (signal: AbortSignal) => Promise<readonly DataTableComboBoxOption[]>;
  /** Filtros que se mandan al servidor con el valor elegido (nunca se llama con `SIN_FILTRO`). */
  aFiltros: (valor: string) => FiltroConsulta[];
}

/** Filtro Activo/Inactivo sobre la columna `activo`. */
export const FILTRO_ESTADO: FiltroBarraServidor = {
  id: 'estado',
  label: 'Filtrar por estado',
  placeholder: 'Estado',
  className: 'w-[150px]',
  opciones: [
    { value: SIN_FILTRO, label: 'Todos los estados' },
    { value: 'activos', label: 'Activos' },
    { value: 'inactivos', label: 'Inactivos' },
  ],
  aFiltros: (valor) => [{ campo: 'activo', op: 'eq', valor: valor === 'activos' }],
};

/** Filtro Sí/No sobre una columna booleana; `id` es también el campo del servidor. */
export function filtroSiNo(
  id: string,
  nombre: string,
  etiquetas: { todos: string; si: string; no: string }
): FiltroBarraServidor {
  return {
    id,
    label: `Filtrar por ${nombre.toLowerCase()}`,
    placeholder: nombre,
    className: 'w-[190px]',
    opciones: [
      { value: SIN_FILTRO, label: etiquetas.todos },
      { value: 'si', label: etiquetas.si },
      { value: 'no', label: etiquetas.no },
    ],
    aFiltros: (valor) => [{ campo: id, op: 'eq', valor: valor === 'si' }],
  };
}

/** Filtro por empresa: carga las empresas del catálogo y filtra por `idEmpresa`. */
export function filtroEmpresa(campo = 'idEmpresa'): FiltroBarraServidor {
  return {
    id: 'empresa',
    label: 'Filtrar por empresa',
    placeholder: 'Empresa',
    className: 'w-[200px]',
    cargarOpciones: cargarOpcionesCatalogo<{ idEmpresa: number; nombre: string }>(
      '/catalogos/Empresas',
      'Todas las empresas',
      (empresa) => ({ value: String(empresa.idEmpresa), label: empresa.nombre })
    ),
    aFiltros: (valor) => [{ campo, op: 'eq', valor: Number(valor) }],
  };
}

/** Cargador de opciones a partir de un catálogo `GET` que responde `ApiResponse<T[]>`. */
export function cargarOpcionesCatalogo<T>(
  endpoint: string,
  etiquetaTodos: string,
  aOpcion: (item: T) => DataTableComboBoxOption
) {
  return async (signal: AbortSignal): Promise<readonly DataTableComboBoxOption[]> => {
    const respuesta = await API.get<ApiResponse<T[]>>(endpoint, { signal });
    return [{ value: SIN_FILTRO, label: etiquetaTodos }, ...(respuesta.data.data ?? []).map(aOpcion)];
  };
}

/** Lee una fila del motor de consultas con la forma que espera la página. */
export function filaComo<T>(fila: FilaConsulta): T {
  return fila as unknown as T;
}
