import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CellContext,
  ColumnDef,
  HeaderContext,
  PaginationState,
  SortingState,
  Updater,
} from '@tanstack/react-table';
import { consultar, invalidarEsquema, obtenerEsquema } from './consultasApi';
import { columnasDesdeEsquema } from './columnasDesdeEsquema';
import type {
  ColumnaEsquema,
  ConsultaEsquema,
  ConsultaRequest,
  DataTableSource,
  FilaConsulta,
  OrdenConsulta,
} from './types';

const TAMANO_PREDETERMINADO = 20;
const SIN_ACCIONES: Record<string, string[]> = {};

interface EsquemaCargado {
  fuente: string;
  esquema: ConsultaEsquema | null;
  error: string | null;
}

interface ResultadoCargado<TFila> {
  clave: string;
  filas: TFila[];
  totalCount: number;
  accionesPorFila: Record<string, string[]>;
  error: string | null;
}

export interface EstadoServidorTabla<TFila> {
  esquema: ConsultaEsquema | null;
  filas: TFila[];
  totalCount: number;
  loading: boolean;
  error: string | null;
  pagination: PaginationState;
  setPagination: (updater: Updater<PaginationState>) => void;
  sorting: SortingState;
  setSorting: (updater: Updater<SortingState>) => void;
  columnas: ColumnDef<TFila, unknown>[];
  visibilidadInicial: Record<string, boolean>;
}

function serializar(valor: unknown): string {
  try {
    return JSON.stringify(valor) ?? '';
  } catch {
    return String(valor);
  }
}

function aSorting(orden: OrdenConsulta[] | undefined): SortingState {
  return (orden ?? []).map((item) => ({ id: item.campo, desc: item.desc }));
}

function aOrden(sorting: SortingState, camposOrden?: Record<string, string[]>): OrdenConsulta[] {
  return sorting.flatMap((item) =>
    (camposOrden?.[item.id] ?? [item.id]).map((campo) => ({ campo, desc: item.desc }))
  );
}

function mensajeDeError(error: unknown): string {
  if (!error) return 'No se pudo cargar la consulta.';
  if (typeof error === 'string') return error;
  const apiError = error as { message?: string };
  if (typeof apiError.message === 'string' && apiError.message) return apiError.message;
  if (error instanceof Error && error.message) return error.message;
  return 'No se pudo cargar la consulta.';
}

export function useServerSource<TFila = FilaConsulta>(
  source: DataTableSource<TFila>
): EstadoServidorTabla<TFila> {
  const [esquemaCargado, setEsquemaCargado] = useState<EsquemaCargado | null>(null);
  const [resultado, setResultado] = useState<ResultadoCargado<TFila> | null>(null);
  const [pagination, setPaginationState] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: source.tamano ?? TAMANO_PREDETERMINADO,
  });
  const [sorting, setSortingState] = useState<SortingState>([]);

  const sourceRef = useRef(source);
  // eslint-disable-next-line react-hooks/refs
  sourceRef.current = source;

  const claveColumnas = (source.columnas ?? []).join(',');
  const claveColumnasOcultas = (source.columnasOcultas ?? []).join(',');
  const claveFiltros = serializar(source.filtros ?? []);
  const claveBuscar = source.buscar ?? '';
  const claveRefresh = serializar(source.refreshKey ?? '');

  // Si cambian los criterios (columnas, filtros o búsqueda) se regresa a la primera página.
  const claveCriterios = `${claveColumnas}§${claveFiltros}§${claveBuscar}`;
  const [criteriosPrevios, setCriteriosPrevios] = useState(claveCriterios);
  if (criteriosPrevios !== claveCriterios) {
    setCriteriosPrevios(claveCriterios);
    if (pagination.pageIndex !== 0) {
      setPaginationState((previo) => ({ ...previo, pageIndex: 0 }));
    }
  }

  // `source.tamano` también es reactivo: si la página lo cambia, se vuelve a la primera página.
  const [tamanoPropPrevio, setTamanoPropPrevio] = useState(source.tamano);
  if (tamanoPropPrevio !== source.tamano) {
    setTamanoPropPrevio(source.tamano);
    if (source.tamano && source.tamano !== pagination.pageSize) {
      setPaginationState({ pageIndex: 0, pageSize: source.tamano });
    }
  }

  // `source.orden` es reactivo: si la página lo cambia, reemplaza el orden actual.
  const claveOrdenProp = serializar(source.orden ?? null);
  const [ordenPropPrevio, setOrdenPropPrevio] = useState(claveOrdenProp);
  if (ordenPropPrevio !== claveOrdenProp) {
    setOrdenPropPrevio(claveOrdenProp);
    if (source.orden) {
      setSortingState(aSorting(source.orden));
      setPaginationState((previo) => ({ ...previo, pageIndex: 0 }));
    }
  }
  const claveConsulta = serializar({
    fuente: source.fuente,
    columnas: claveColumnas,
    ocultas: claveColumnasOcultas,
    filtros: claveFiltros,
    buscar: claveBuscar,
    orden: sorting,
    pagina: pagination.pageIndex,
    tamano: pagination.pageSize,
    refresh: claveRefresh,
  });

  useEffect(() => {
    const fuente = source.fuente;
    const controller = new AbortController();

    obtenerEsquema(fuente)
      .then((esquema) => {
        if (controller.signal.aborted) return;
        const actual = sourceRef.current;
        setEsquemaCargado({ fuente, esquema, error: null });
        setPaginationState({
          pageIndex: 0,
          pageSize: actual.tamano ?? esquema.tamanoDefault ?? TAMANO_PREDETERMINADO,
        });
        setSortingState(aSorting(actual.orden ?? esquema.ordenDefault));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setEsquemaCargado({ fuente, esquema: null, error: mensajeDeError(error) });
      });

    return () => controller.abort();
  }, [source.fuente]);

  const esquema = esquemaCargado?.fuente === source.fuente ? esquemaCargado.esquema : null;
  const errorEsquema = esquemaCargado?.fuente === source.fuente ? esquemaCargado.error : null;

  useEffect(() => {
    if (!esquema) return;

    const controller = new AbortController();
    const actual = sourceRef.current;
    const clave = claveConsulta;
    const columnasSolicitadas = actual.columnas?.length
      ? [...new Set([...actual.columnas, ...(actual.columnasOcultas ?? [])])]
      : undefined;
    const request: ConsultaRequest = {
      columnas: columnasSolicitadas,
      buscar: actual.buscar,
      filtros: actual.filtros,
      orden: aOrden(sorting, actual.camposOrden),
      pagina: pagination.pageIndex + 1,
      tamano: pagination.pageSize,
    };

    consultar(esquema.fuente, request, controller.signal)
      .then((respuesta) => {
        if (controller.signal.aborted) return;
        setResultado({
          clave,
          filas: respuesta.filas as TFila[],
          totalCount: respuesta.totalCount,
          accionesPorFila: respuesta.accionesPorFila ?? {},
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        invalidarEsquema(actual.fuente);
        setResultado({
          clave,
          filas: [],
          totalCount: 0,
          accionesPorFila: SIN_ACCIONES,
          error: mensajeDeError(error),
        });
      });

    return () => controller.abort();
  }, [esquema, claveConsulta, sorting, pagination.pageIndex, pagination.pageSize]);

  const setPagination = useCallback((updater: Updater<PaginationState>) => {
    setPaginationState((previo) => {
      const siguiente = typeof updater === 'function' ? updater(previo) : updater;
      if (siguiente.pageSize === previo.pageSize) return siguiente;
      return { ...siguiente, pageIndex: 0 };
    });
  }, []);

  const setSorting = useCallback((updater: Updater<SortingState>) => {
    setSortingState((previo) => (typeof updater === 'function' ? updater(previo) : updater));
  }, []);

  const idsRenderers = Object.keys(source.renderers ?? {})
    .sort()
    .join('|');
  const idsAcciones = Object.keys(source.acciones ?? {})
    .sort()
    .join('|');

  const renderizar = useMemo(() => {
    if (!idsRenderers) return undefined;
    return (idColumna: string, fila: TFila) => sourceRef.current.renderers?.[idColumna]?.(fila);
  }, [idsRenderers]);

  const tieneAccionesExtra = Boolean(source.accionesExtra);
  const accionesExtra = useMemo(() => {
    if (!tieneAccionesExtra) return undefined;
    return (fila: TFila) => sourceRef.current.accionesExtra?.(fila);
  }, [tieneAccionesExtra]);

  const ejecutarAccion = useMemo(() => {
    if (!idsAcciones) return undefined;
    return (idAccion: string, fila: TFila) => {
      sourceRef.current.acciones?.[idAccion]?.(fila);
    };
  }, [idsAcciones]);

  const columnasExtra = useMemo(() => {
    const actuales = source.columnasExtra ?? [];
    if (actuales.length === 0) return undefined;

    return actuales.map((definicion) => {
      const id = String(definicion.id ?? '');
      const vigente = () =>
        sourceRef.current.columnasExtra?.find((item) => String(item.id ?? '') === id) ?? definicion;

      return {
        ...definicion,
        id,
        header:
          typeof definicion.header === 'function'
            ? (contexto: HeaderContext<FilaConsulta, unknown>) => {
                const actual = vigente();
                return typeof actual.header === 'function'
                  ? actual.header(contexto)
                  : actual.header;
              }
            : definicion.header,
        cell:
          typeof definicion.cell === 'function'
            ? (contexto: CellContext<FilaConsulta, unknown>) => {
                const actual = vigente();
                return typeof actual.cell === 'function' ? actual.cell(contexto) : null;
              }
            : definicion.cell,
      } as ColumnDef<FilaConsulta, unknown>;
    });
  }, [source.columnasExtra]);

  const idsColumnasExtra = useMemo(
    () => new Set((source.columnasExtra ?? []).map((columna) => String(columna.id ?? ''))),
    [source.columnasExtra]
  );

  const ocultasEfectivas = useMemo(
    () => (source.columnasOcultas ?? []).filter((id) => !idsColumnasExtra.has(id)),
    [source.columnasOcultas, idsColumnasExtra]
  );

  const visibilidadInicial = useMemo(
    () => Object.fromEntries(ocultasEfectivas.map((id) => [id, false])),
    [ocultasEfectivas]
  );

  const columnasTabla = useMemo<ColumnaEsquema[]>(() => {
    if (!esquema) return [];
    const porId = new Map(esquema.columnas.map((columna) => [columna.id, columna]));
    const ocultas = new Set(ocultasEfectivas);
    const pedidas = source.columnas ?? [];

    if (pedidas.length === 0) {
      return esquema.columnas.filter((columna) => !idsColumnasExtra.has(columna.id));
    }

    const solicitadas = new Set(pedidas);
    const declaradas = pedidas.flatMap((id) => {
      if (ocultas.has(id) || idsColumnasExtra.has(id)) return [];
      const columna = porId.get(id);
      return columna ? [columna] : [];
    });
    const adicionales = ocultasEfectivas.flatMap((id) => {
      if (solicitadas.has(id)) return [];
      const columna = porId.get(id);
      return columna ? [columna] : [];
    });
    return [...declaradas, ...adicionales];
  }, [esquema, source.columnas, ocultasEfectivas, idsColumnasExtra]);

  const pendiente = resultado?.clave !== claveConsulta;
  const loading = errorEsquema === null && (esquema === null || pendiente);
  const error = errorEsquema ?? (pendiente ? null : (resultado?.error ?? null));
  const accionesPorFila = resultado?.accionesPorFila ?? SIN_ACCIONES;

  const columnas = useMemo(() => {
    if (!esquema) return [];
    // eslint-disable-next-line react-hooks/refs
    const generadas = columnasDesdeEsquema<TFila>(columnasTabla, {
      rowKey: esquema.rowKey,
      accionesEsquema: esquema.acciones,
      accionesPorFila,
      columnasExtra,
      renderizar,
      ejecutarAccion,
      accionesExtra,
    });
    const noOrdenables = new Set(source.columnasNoOrdenables ?? []);
    if (noOrdenables.size === 0) return generadas;
    return generadas.map((columna) =>
      noOrdenables.has(String(columna.id))
        ? ({ ...columna, enableSorting: false } as ColumnDef<TFila, unknown>)
        : columna
    );
  }, [
    esquema,
    columnasTabla,
    accionesPorFila,
    columnasExtra,
    renderizar,
    ejecutarAccion,
    accionesExtra,
    source.columnasNoOrdenables,
  ]);

  return {
    esquema,
    filas: resultado?.filas ?? [],
    totalCount: resultado?.totalCount ?? 0,
    loading,
    error,
    pagination,
    setPagination,
    sorting,
    setSorting,
    columnas,
    visibilidadInicial,
  };
}
