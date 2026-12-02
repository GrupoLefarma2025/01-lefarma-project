import { useCallback, useState } from 'react';
import { TAMANOS_PAGINA_DATATABLE, limitarAnchoColumna } from '@/types/table.types';

/**
 * Configuración de un DataTable que decide la persona desde «Configurar tabla»: columnas,
 * orden, filtros, cabeceras, altura y paginado. Vive en el navegador (localStorage) por tabla;
 * la definición en código solo fija los valores iniciales y lo que se puede configurar.
 */

export interface ColumnaConfigurable {
  id: string;
  etiqueta: string;
  /** Valor por defecto; se puede cambiar desde «Configurar tabla». */
  ordenable: boolean;
  /** Valor por defecto; se puede cambiar desde «Configurar tabla». */
  filtrable: boolean;
  extra?: boolean;
  /** Si se indica, la columna nunca se ordena ni filtra; el texto explica por qué. */
  sinOrdenNiFiltro?: string;
}

export interface FiltroConfigurable {
  id: string;
  etiqueta: string;
}

export interface OrdenTabla {
  campo: string;
  desc: boolean;
}

export interface ConfiguracionTabla {
  version: 2;
  columnasVisibles: string[];
  columnasOrdenables: string[];
  columnasFiltrables: string[];
  filtrosVisibles: string[];
  ordenInicial: OrdenTabla;
  mostrarCabeceras: boolean;
  /** Altura del área de datos en píxeles; `null` = crece con las filas, sin scroll interno. */
  alturaTabla: number | null;
  /** Filas por página. */
  tamanoPagina: number;
  /** Ancho de cada columna en píxeles; fijo para que no cambie al cargar. */
  anchosColumnas: Record<string, number>;
  /**
   * La persona ya cambió algún ancho a mano. Mientras sea `false` las columnas se estiran para
   * llenar el ancho de la tabla; después se respetan tal cual los anchos guardados.
   */
  anchosAjustados: boolean;
}

export interface DefinicionTabla {
  /** Clave con la que se guarda la configuración de esta tabla. */
  tableId: string;
  /** Nombre que aparece en el título de «Configurar tabla». */
  titulo: string;
  columnas: ColumnaConfigurable[];
  filtros: FiltroConfigurable[];
  columnasVisibles: string[];
  ordenInicial: OrdenTabla;
  alturaTabla?: number | null;
  tamanoPagina?: number;
  /** Ancho inicial de cada columna (px); las que falten usan el ancho por defecto de la tabla. */
  anchosColumnas?: Record<string, number>;
}

export const TAMANOS_PAGINA = TAMANOS_PAGINA_DATATABLE;
export const TAMANO_PAGINA_PREDETERMINADO = 20;

export const ALTURA_TABLA_PREDETERMINADA = 600;
export const ALTURA_TABLA_MINIMA = 240;
export const ALTURA_TABLA_MAXIMA = 2000;

// Se conserva la clave original para no perder lo que ya guardó cada persona.
const STORAGE_KEY = 'configuracion-tabla-servidor-v1';

export function limitarAlturaTabla(altura: number): number {
  return Math.min(ALTURA_TABLA_MAXIMA, Math.max(ALTURA_TABLA_MINIMA, Math.round(altura)));
}

function idsValidos(ids: unknown, permitidos: Set<string>): string[] {
  if (!Array.isArray(ids)) return [];
  return [
    ...new Set(ids.filter((id): id is string => typeof id === 'string' && permitidos.has(id))),
  ];
}

function configurables(definicion: DefinicionTabla): ColumnaConfigurable[] {
  return definicion.columnas.filter((columna) => !columna.sinOrdenNiFiltro);
}

export function crearConfiguracionInicial(definicion: DefinicionTabla): ConfiguracionTabla {
  return {
    version: 2,
    columnasVisibles: [...definicion.columnasVisibles],
    columnasOrdenables: configurables(definicion)
      .filter((columna) => columna.ordenable)
      .map((columna) => columna.id),
    columnasFiltrables: configurables(definicion)
      .filter((columna) => columna.filtrable)
      .map((columna) => columna.id),
    filtrosVisibles: definicion.filtros.map((filtro) => filtro.id),
    ordenInicial: { ...definicion.ordenInicial },
    mostrarCabeceras: true,
    alturaTabla:
      definicion.alturaTabla === undefined ? ALTURA_TABLA_PREDETERMINADA : definicion.alturaTabla,
    tamanoPagina: definicion.tamanoPagina ?? TAMANO_PAGINA_PREDETERMINADO,
    anchosColumnas: { ...definicion.anchosColumnas },
    anchosAjustados: false,
  };
}

/** Anchos guardados válidos encima de los iniciales, para que las columnas nuevas tengan el suyo. */
function anchosValidos(guardados: unknown, iniciales: Record<string, number>): Record<string, number> {
  const anchos = { ...iniciales };
  if (!guardados || typeof guardados !== 'object' || Array.isArray(guardados)) return anchos;
  for (const [id, ancho] of Object.entries(guardados)) {
    if (typeof ancho === 'number' && Number.isFinite(ancho)) anchos[id] = limitarAnchoColumna(ancho);
  }
  return anchos;
}

/** Columnas con orden/filtro activo: lo guardado o, si viene de la v1, los defaults menos los desactivados. */
function idsEfectivos(
  definicion: DefinicionTabla,
  guardados: unknown,
  desactivadosV1: unknown,
  porDefecto: (columna: ColumnaConfigurable) => boolean
): string[] {
  const permitidos = new Set(configurables(definicion).map((columna) => columna.id));
  if (Array.isArray(guardados)) return idsValidos(guardados, permitidos);
  const desactivados = new Set(idsValidos(desactivadosV1, permitidos));
  return configurables(definicion)
    .filter((columna) => porDefecto(columna) && !desactivados.has(columna.id))
    .map((columna) => columna.id);
}

function normalizarConfiguracion(
  definicion: DefinicionTabla,
  valor: unknown
): ConfiguracionTabla | null {
  if (!valor || typeof valor !== 'object') return null;
  const inicial = crearConfiguracionInicial(definicion);
  const bruto = valor as Partial<ConfiguracionTabla> & {
    columnasNoOrdenables?: unknown;
    columnasNoFiltrables?: unknown;
  };
  const columnasPermitidas = new Set(definicion.columnas.map((columna) => columna.id));
  const filtrosPermitidos = new Set(definicion.filtros.map((filtro) => filtro.id));
  const columnasVisibles = idsValidos(bruto.columnasVisibles, columnasPermitidas);
  if (columnasVisibles.length === 0) return null;

  const columnasOrdenables = idsEfectivos(
    definicion,
    bruto.columnasOrdenables,
    bruto.columnasNoOrdenables,
    (columna) => columna.ordenable
  );
  const columnasFiltrables = idsEfectivos(
    definicion,
    bruto.columnasFiltrables,
    bruto.columnasNoFiltrables,
    (columna) => columna.filtrable
  );

  const ordenBruto = bruto.ordenInicial;
  let columnaOrden =
    ordenBruto && typeof ordenBruto.campo === 'string' && columnasPermitidas.has(ordenBruto.campo)
      ? ordenBruto.campo
      : inicial.ordenInicial.campo;
  if (!columnasOrdenables.includes(columnaOrden)) {
    columnaOrden =
      definicion.columnas.find((columna) => columnasOrdenables.includes(columna.id))?.id ??
      columnaOrden;
  }

  const alturaBruta = bruto.alturaTabla;
  const alturaTabla =
    alturaBruta === null
      ? null
      : typeof alturaBruta === 'number' && Number.isFinite(alturaBruta)
        ? limitarAlturaTabla(alturaBruta)
        : inicial.alturaTabla;

  return {
    version: 2,
    columnasVisibles,
    columnasOrdenables,
    columnasFiltrables,
    filtrosVisibles: idsValidos(bruto.filtrosVisibles, filtrosPermitidos),
    ordenInicial: { campo: columnaOrden, desc: ordenBruto?.desc !== false },
    mostrarCabeceras: bruto.mostrarCabeceras !== false,
    alturaTabla,
    tamanoPagina: TAMANOS_PAGINA.includes(Number(bruto.tamanoPagina))
      ? Number(bruto.tamanoPagina)
      : inicial.tamanoPagina,
    anchosColumnas: anchosValidos(bruto.anchosColumnas, inicial.anchosColumnas),
    anchosAjustados: bruto.anchosAjustados === true,
  };
}

function leerGuardadas(): unknown[] {
  const guardadas = localStorage.getItem(STORAGE_KEY);
  const lista: unknown = guardadas ? JSON.parse(guardadas) : [];
  return Array.isArray(lista) ? lista : [];
}

function esDeTabla(item: unknown, tableId: string): boolean {
  return Boolean(
    item && typeof item === 'object' && (item as { tableId?: unknown }).tableId === tableId
  );
}

export function cargarConfiguracion(definicion: DefinicionTabla): ConfiguracionTabla {
  try {
    const encontrada = leerGuardadas().find((item) => esDeTabla(item, definicion.tableId));
    return normalizarConfiguracion(definicion, encontrada) ?? crearConfiguracionInicial(definicion);
  } catch {
    return crearConfiguracionInicial(definicion);
  }
}

export function guardarConfiguracion(
  definicion: DefinicionTabla,
  configuracion: ConfiguracionTabla
): void {
  try {
    const restantes = leerGuardadas().filter((item) => !esDeTabla(item, definicion.tableId));
    restantes.push({ ...configuracion, tableId: definicion.tableId });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(restantes));
  } catch {
    return;
  }
}

/** Estado de la configuración de una tabla, ya guardado en el navegador al cambiar. */
export function useConfiguracionTabla(definicion: DefinicionTabla) {
  const [configuracion, setConfiguracion] = useState(() => cargarConfiguracion(definicion));

  const aplicar = useCallback(
    (nueva: ConfiguracionTabla) => {
      setConfiguracion(nueva);
      guardarConfiguracion(definicion, nueva);
    },
    [definicion]
  );

  /** Para lo que se ajusta directo en la tabla: altura, anchos de columna, filas por página. */
  const ajustar = useCallback(
    (cambio: Partial<ConfiguracionTabla>) => {
      setConfiguracion((actual) => {
        const nueva = {
          ...actual,
          ...cambio,
          // Cambiar un ancho a mano apaga el ajuste automático al ancho de la tabla.
          ...(cambio.anchosColumnas ? { anchosAjustados: true } : {}),
        };
        guardarConfiguracion(definicion, nueva);
        return nueva;
      });
    },
    [definicion]
  );

  return { configuracion, aplicar, ajustar };
}

/** Quita de los grupos de cabecera las columnas ocultas y los grupos que quedan vacíos. */
export function filtrarCabeceros<T extends { columnas: string[] }>(
  grupos: T[],
  columnasVisibles: Set<string>
): T[] {
  return grupos
    .map((grupo) => ({
      ...grupo,
      columnas: grupo.columnas.filter((columna) => columnasVisibles.has(columna)),
    }))
    .filter((grupo) => grupo.columnas.length > 0);
}
