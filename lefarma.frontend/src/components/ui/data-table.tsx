import {
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type VisibilityState,
  type PaginationState,
  type RowSelectionState,
  type Updater,
  type FilterFn,
  type Header,
  flexRender,
  filterFns,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  useState,
  useMemo,
  useEffect,
  useCallback,
  useRef,
  type CSSProperties,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  ArrowUpIcon,
  ArrowDownIcon,
  ChevronsUpDownIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DownloadIcon,
  RefreshCwIcon,
  Settings,
  Settings2Icon,
  SearchIcon,
  Rows3Icon,
  CheckIcon,
  FunnelXIcon,
} from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useTableFilters } from '@/hooks/useTableFilters';
import { FilterConfig } from '@/components/table/FilterConfig';
import { ActiveFiltersBar } from '@/components/table/ActiveFiltersBar';
import { ColumnFilterPopover } from '@/components/table/ColumnFilterPopover';
import {
  ANCHO_COLUMNA_MINIMO,
  TAMANOS_PAGINA_DATATABLE,
  limitarAnchoColumna,
  type ColumnFilter,
  type ColumnFilterConfig,
  type FilterConfig as FilterConfigType,
} from '@/types/table.types';
import { useConfigStore } from '@/store/configStore';

/** Columnas que no se estiran al llenar el ancho: la selección y la de acciones. */
const COLUMNAS_ANCHO_FIJO = new Set(['select', 'acciones', 'actions']);
import { Skeleton } from '@/components/ui/skeleton';
import { useServerSource } from '@/components/ui/data-table-source/useServerSource';
import type { DataTableSource, FilaConsulta } from '@/components/ui/data-table-source/types';
import {
  DataTableComboBox,
  type DataTableComboBoxProps,
} from '@/components/ui/data-table-combobox';

export type { ColumnDef } from '@tanstack/react-table';

export type TonoCabeceroDataTable = 'indigo' | 'cian' | 'ambar' | 'esmeralda' | 'violeta' | 'rosa';

export interface GrupoCabeceroDataTable {
  id?: string;
  titulo: ReactNode;
  columnas: string[];
  tono?: TonoCabeceroDataTable;
  className?: string;
}

/**
 * Acento de cada grupo de cabecera: una raya inferior en un tono apagado, sin rellenos pastel,
 * para que la jerarquía se lea sin competir con los datos. El nivel medio usa el mismo tono
 * más tenue.
 */
interface EstiloTonoCabecero {
  acento: string;
  acentoSuave: string;
}

const TONOS_CABECERO: Record<TonoCabeceroDataTable, EstiloTonoCabecero> = {
  indigo: {
    acento: 'border-[#56679a] dark:border-[#8e9dcc]',
    acentoSuave: 'border-[#56679a]/45 dark:border-[#8e9dcc]/45',
  },
  cian: {
    acento: 'border-[#4a8584] dark:border-[#80b6b4]',
    acentoSuave: 'border-[#4a8584]/45 dark:border-[#80b6b4]/45',
  },
  ambar: {
    acento: 'border-[#a8823a] dark:border-[#d3b06b]',
    acentoSuave: 'border-[#a8823a]/45 dark:border-[#d3b06b]/45',
  },
  esmeralda: {
    acento: 'border-[#5b855f] dark:border-[#8fbb93]',
    acentoSuave: 'border-[#5b855f]/45 dark:border-[#8fbb93]/45',
  },
  violeta: {
    acento: 'border-[#78668f] dark:border-[#a998c0]',
    acentoSuave: 'border-[#78668f]/45 dark:border-[#a998c0]/45',
  },
  rosa: {
    acento: 'border-[#a35f66] dark:border-[#cf959b]',
    acentoSuave: 'border-[#a35f66]/45 dark:border-[#cf959b]/45',
  },
};

const ORDEN_TONOS_CABECERO: TonoCabeceroDataTable[] = [
  'indigo',
  'cian',
  'ambar',
  'esmeralda',
  'violeta',
  'rosa',
];

export interface DataTableToolbarSearch {
  value: string;
  onValueChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
}

export interface DataTableToolbar {
  search?: DataTableToolbarSearch;
  comboboxes?: DataTableComboBoxProps[];
  showClear?: boolean;
  onClear?: () => void;
}

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  extraCabeceros?: GrupoCabeceroDataTable[];
  extraExtracabeceros?: GrupoCabeceroDataTable[];

  title?: ReactNode;
  subtitle?: ReactNode;
  toolbar?: DataTableToolbar;
  footer?: ReactNode;
  className?: string;
  height?: number;
  /** Si se indica, aparece una línea en el borde inferior para arrastrar y cambiar la altura. */
  onHeightChange?: (height: number) => void;
  /**
   * Ancho fijo de cada columna (px). Con él la tabla usa `table-layout: fixed`: las columnas no
   * cambian de tamaño al cargar ni al paginar; las que falten usan su `size`.
   */
  columnWidths?: Record<string, number>;
  /** Si se indica, cada encabezado tiene un asa en su borde derecho para cambiar su ancho. */
  onColumnWidthsChange?: (widths: Record<string, number>) => void;
  /**
   * Con `columnWidths`: las columnas se estiran o se encogen en proporción hasta llenar el ancho
   * disponible sin scroll horizontal (la de acciones conserva el suyo). Al cambiar un ancho a mano
   * se emiten los anchos que se ven.
   */
  fitColumnsToWidth?: boolean;

  collapsible?: boolean;
  defaultCollapsed?: boolean;
  globalFilter?: boolean;
  pagination?: boolean;
  pageSize?: number;
  showRowCount?: boolean;

  showExportButton?: boolean;
  showRefreshButton?: boolean;
  showColumnToggle?: boolean;
  columnToggleLabel?: string;
  onConfigureTable?: () => void;
  configureTableLabel?: string;
  initialColumnVisibility?: VisibilityState;
  columnVisibilityState?: VisibilityState;
  showDensityToggle?: boolean;
  exportLabel?: string;

  onExport?: () => void;
  onRefresh?: () => void;
  onRowClick?: (row: TData) => void;
  rowTestId?: (row: TData) => string;
  isRowSelected?: (row: TData) => boolean;

  enableRowSelection?: boolean;
  onSelectionChange?: (rows: TData[]) => void;
  getRowId?: (row: TData, index: number) => string;

  manualPagination?: boolean;
  manualSorting?: boolean;
  manualFiltering?: boolean;
  totalCount?: number;
  paginationState?: PaginationState;
  onPaginationChange?: (state: PaginationState) => void;
  sortingState?: SortingState;
  onSortingChange?: (state: SortingState) => void;

  initialSorting?: SortingState;

  filterConfig?: FilterConfigType;
  filterableColumns?: string[];
  /** Tipo de filtro del encabezado por columna; si falta, se deduce del id. */
  columnFilterTypes?: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>>;
  filterTableId?: string;
  onColumnFiltersChange?: (filters: ColumnFilter[]) => void;
  extraFilters?: Array<{ id: string; label: string }>;
  onRemoveExtraFilter?: (id: string) => void;
  onClearExtraFilters?: () => void;
  emptyState?: ReactNode;

  loading?: boolean;
  loader?: boolean;
  density?: 'compact' | 'standard' | 'comfortable';
  striped?: boolean;
  pageSizeOverride?: number;
  /** Se llama cuando la persona elige otro tamaño de página en el pie de la tabla. */
  onPageSizeChange?: (pageSize: number) => void;
}

interface GrupoCabeceroResuelto {
  clave: string;
  etiqueta: string;
  titulo: ReactNode;
  inicio: number;
  fin: number;
  tono: TonoCabeceroDataTable;
  className?: string;
  fila: number;
  rowSpan: number;
}

interface CeldaGrupoCabecero {
  tipo: 'grupo';
  clave: string;
  inicio: number;
  fila: number;
  rowSpan: number;
  colSpan: number;
  titulo: ReactNode;
  tono: TonoCabeceroDataTable;
  className?: string;
}

interface CeldaColumnaCabecero<TData> {
  tipo: 'columna';
  clave: string;
  inicio: number;
  fila: number;
  rowSpan: number;
  header: Header<TData, unknown>;
  primerSinGrupo?: boolean;
}

type CeldaCabeceroAgrupada<TData> = CeldaGrupoCabecero | CeldaColumnaCabecero<TData>;

const SKELETON_BAR_WIDTHS = [72, 48, 86, 58, 66, 42, 90, 54];

interface TableSkeletonRowsProps {
  rowCount: number;
  columnIds: string[];
  withSelectColumn: boolean;
  /** Celda vacía final que ocupa el espacio sobrante cuando hay anchos fijos. */
  withFiller?: boolean;
}

function TableSkeletonRows({
  rowCount,
  columnIds,
  withSelectColumn,
  withFiller = false,
}: TableSkeletonRowsProps) {
  const primaryColumnIndex = withSelectColumn ? 1 : 0;

  return (
    <>
      {Array.from({ length: rowCount }).map((_, rowIndex) => {
        const rowDelay: CSSProperties = { animationDelay: `${rowIndex * 70}ms` };

        return (
          <TableRow key={`skeleton-${rowIndex}`} className="h-10 hover:bg-transparent">
            {columnIds.map((columnId, columnIndex) => {
              if (columnId === 'select') {
                return (
                  <TableCell key={columnId}>
                    <Skeleton className="h-4 w-4 bg-border" style={rowDelay} />
                  </TableCell>
                );
              }
              if (columnIndex === primaryColumnIndex) {
                return (
                  <TableCell key={columnId}>
                    <div className="flex flex-col gap-1">
                      <Skeleton className="h-3 w-[60%] min-w-[48px] bg-border" style={rowDelay} />
                      <Skeleton className="h-2 w-[85%] min-w-[64px] bg-border" style={rowDelay} />
                    </div>
                  </TableCell>
                );
              }
              const widthPercent =
                SKELETON_BAR_WIDTHS[(columnIndex + rowIndex) % SKELETON_BAR_WIDTHS.length];
              return (
                <TableCell key={columnId}>
                  <Skeleton
                    className="h-3 bg-border"
                    style={{ ...rowDelay, width: `${widthPercent}%` }}
                  />
                </TableCell>
              );
            })}
            {withFiller && <TableCell aria-hidden className="p-0" />}
          </TableRow>
        );
      })}
    </>
  );
}

function SortIcon({ direction }: { direction: 'asc' | 'desc' | false }) {
  if (direction === 'asc') return <ArrowUpIcon className="ml-1.5 h-3.5 w-3.5" />;
  if (direction === 'desc') return <ArrowDownIcon className="ml-1.5 h-3.5 w-3.5" />;
  return <ChevronsUpDownIcon className="ml-1.5 h-3.5 w-3.5 opacity-40" />;
}

function getFilterTypeForColumn(
  columnId: string
): 'text' | 'number' | 'boolean' | 'select' | 'date' {
  if (!columnId) return 'text';
  if (columnId.includes('activo') || columnId.includes('Activo')) return 'boolean';
  if (
    columnId.includes('fecha') ||
    columnId.includes('Fecha') ||
    columnId.includes('date') ||
    columnId.includes('Date')
  )
    return 'date';
  if (
    columnId.includes('Id') ||
    columnId.includes('numero') ||
    columnId.includes('empleados') ||
    columnId.includes('version') ||
    columnId.includes('Version')
  )
    return 'number';
  return 'text';
}

function textoDeCelda(value: unknown): string {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map(textoDeCelda).join(' ').trim();
  return String(value).trim();
}

const ordenNatural = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

const ALTURA_MINIMA_REDIMENSION = 240;

function idDeColumna<TData>(column: ColumnDef<TData, unknown>): string {
  if (column.id) return column.id;
  return 'accessorKey' in column && column.accessorKey != null ? String(column.accessorKey) : '';
}

function valoresUnicosDeColumna<TData>(column: ColumnDef<TData, unknown>, data: TData[]): string[] {
  const accessor = (column as { accessorFn?: (row: TData, index: number) => unknown }).accessorFn;
  const accessorKey = 'accessorKey' in column ? column.accessorKey : undefined;
  if (!accessor && accessorKey == null) return [];

  const vistos = new Set<string>();
  data.forEach((fila, indice) => {
    const bruto = accessor
      ? accessor(fila, indice)
      : (fila as Record<string, unknown>)[String(accessorKey)];
    const texto = textoDeCelda(bruto);
    if (texto) vistos.add(texto);
  });

  return [...vistos].sort(ordenNatural.compare);
}

function crearFiltroDeColumna<TData>(
  original: ColumnDef<TData, unknown>['filterFn']
): FilterFn<TData> {
  return (row, columnId, filterValue, addMeta) => {
    if (
      Array.isArray(filterValue) &&
      filterValue.length > 0 &&
      filterValue.every((item) => typeof item === 'string')
    ) {
      const celda = textoDeCelda(row.getValue(columnId)).toLocaleLowerCase('es');
      return (filterValue as string[]).some(
        (item) => textoDeCelda(item).toLocaleLowerCase('es') === celda
      );
    }

    const heredado =
      typeof original === 'function'
        ? original
        : original != null && original in filterFns
          ? filterFns[original as keyof typeof filterFns]
          : undefined;
    if (heredado) return heredado(row, columnId, filterValue, addMeta);

    const celda = row.getValue(columnId);
    if (typeof celda === 'string') {
      return celda
        .toLocaleLowerCase('es')
        .includes(textoDeCelda(filterValue).toLocaleLowerCase('es'));
    }
    if (Array.isArray(celda)) {
      return celda.some(
        (item) =>
          textoDeCelda(item).toLocaleLowerCase('es') ===
          textoDeCelda(filterValue).toLocaleLowerCase('es')
      );
    }
    return textoDeCelda(celda) === textoDeCelda(filterValue);
  };
}

function DataTableBase<TData>({
  columns,
  data,
  extraCabeceros,
  extraExtracabeceros,
  title,
  subtitle,
  toolbar,
  footer,
  className,
  height,
  onHeightChange,
  columnWidths,
  onColumnWidthsChange,
  fitColumnsToWidth = false,
  collapsible = true,
  defaultCollapsed = false,
  globalFilter = false,
  pagination = false,
  pageSize = 20,
  showRowCount = true,
  showExportButton = false,
  showRefreshButton = false,
  showColumnToggle = false,
  columnToggleLabel,
  onConfigureTable,
  configureTableLabel = 'Configurar tabla',
  initialColumnVisibility,
  columnVisibilityState,
  showDensityToggle = false,
  exportLabel = 'Exportar',
  onExport,
  onRefresh,
  onRowClick,
  rowTestId,
  isRowSelected,
  filterConfig,
  filterableColumns,
  columnFilterTypes,
  filterTableId,
  onColumnFiltersChange,
  extraFilters = [],
  onRemoveExtraFilter,
  onClearExtraFilters,
  emptyState,
  enableRowSelection = false,
  onSelectionChange,
  getRowId,
  loading = false,
  loader,
  density,
  striped = false,
  pageSizeOverride,
  onPageSizeChange,
  manualPagination,
  manualSorting,
  manualFiltering,
  totalCount,
  paginationState: paginationStateProp,
  onPaginationChange,
  sortingState: sortingStateProp,
  onSortingChange,
  initialSorting,
}: DataTableProps<TData>) {
  const { ui, updateComponentPreferences } = useConfigStore();

  const tableDensity = density || ui.componentes.tables.density;
  const tablePageSize = pageSizeOverride || pageSize || ui.componentes.tables.defaultPageSize;
  const skeletonRowCount = Math.min(tablePageSize, 10);
  const isLoading = loader ?? loading;

  const selectionColumn = useMemo<ColumnDef<TData>>(
    () => ({
      id: 'select',
      header: ({ table }) => (
        <Checkbox
          checked={
            table.getIsAllRowsSelected() || (table.getIsSomeRowsSelected() && 'indeterminate')
          }
          onCheckedChange={(value) => table.toggleAllRowsSelected(!!value)}
          aria-label="Seleccionar todos"
        />
      ),
      cell: ({ row }) => (
        <div onClick={(e) => e.stopPropagation()}>
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label="Seleccionar fila"
          />
        </div>
      ),
      enableSorting: false,
      enableHiding: false,
    }),
    []
  );

  const displayColumns = useMemo<ColumnDef<TData, unknown>[]>(() => {
    const columnsWithFilters = columns.map<ColumnDef<TData, unknown>>((column) => ({
      ...column,
      filterFn: crearFiltroDeColumna(column.filterFn),
    }));
    return enableRowSelection ? [selectionColumn, ...columnsWithFilters] : columnsWithFilters;
  }, [enableRowSelection, selectionColumn, columns]);

  const columnasFiltrablesProp = filterConfig?.searchableColumns;
  const columnasFiltrables = useMemo(
    () => columnasFiltrablesProp ?? filterableColumns ?? [],
    [columnasFiltrablesProp, filterableColumns]
  );
  const columnasFiltrablesKey = columnasFiltrables.join('|');
  const valoresPorColumna = useMemo(() => {
    const resultado: Record<string, string[]> = {};
    for (const columnId of columnasFiltrablesKey.split('|').filter(Boolean)) {
      const column = columns.find((item) => idDeColumna(item) === columnId);
      if (column) resultado[columnId] = valoresUnicosDeColumna(column, data);
    }
    return resultado;
  }, [columnasFiltrablesKey, columns, data]);

  const [sorting, setSorting] = useState<SortingState>(initialSorting ?? []);
  // Si la página cambia el orden inicial (p. ej. desde «Configurar tabla»), se vuelve a aplicar.
  const claveOrdenInicial = JSON.stringify(initialSorting ?? []);
  const [ordenInicialPrevio, setOrdenInicialPrevio] = useState(claveOrdenInicial);
  if (ordenInicialPrevio !== claveOrdenInicial) {
    setOrdenInicialPrevio(claveOrdenInicial);
    setSorting(initialSorting ?? []);
  }
  const effectiveSorting = sortingStateProp ?? sorting;
  const isControlledSorting = Boolean(sortingStateProp && onSortingChange);
  const handleSortingChange = useCallback(
    (updater: Updater<SortingState>) => {
      const next =
        typeof updater === 'function'
          ? (updater as (state: SortingState) => SortingState)(effectiveSorting)
          : updater;
      if (isControlledSorting && onSortingChange) {
        onSortingChange(next);
      } else {
        setSorting(next);
      }
    },
    [effectiveSorting, isControlledSorting, onSortingChange]
  );
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    initialColumnVisibility ?? {}
  );
  const effectiveColumnVisibility = columnVisibilityState ?? columnVisibility;
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [globalFilterValue, setGlobalFilterValue] = useState('');
  const [internalPagination, setInternalPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: tablePageSize,
  });
  // Igual con las filas por página que manda la página.
  const [tamanoPaginaPrevio, setTamanoPaginaPrevio] = useState(tablePageSize);
  if (tamanoPaginaPrevio !== tablePageSize) {
    setTamanoPaginaPrevio(tablePageSize);
    setInternalPagination({ pageIndex: 0, pageSize: tablePageSize });
  }
  const effectivePagination = paginationStateProp ?? internalPagination;
  const isControlledPagination = Boolean(paginationStateProp && onPaginationChange);

  const handlePaginationChange = useCallback(
    (updater: Updater<PaginationState>) => {
      const next =
        typeof updater === 'function'
          ? (updater as (state: PaginationState) => PaginationState)(effectivePagination)
          : updater;
      if (isControlledPagination && onPaginationChange) {
        onPaginationChange(next);
      } else {
        setInternalPagination(next);
      }
    },
    [effectivePagination, isControlledPagination, onPaginationChange]
  );

  const pageCount = useMemo(() => {
    if (!manualPagination || totalCount == null) return undefined;
    return Math.max(1, Math.ceil(totalCount / effectivePagination.pageSize));
  }, [manualPagination, totalCount, effectivePagination.pageSize]);

  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [showColMenu, setShowColMenu] = useState(false);
  const [showDensityMenu, setShowDensityMenu] = useState(false);
  const densityMenuRef = useRef<HTMLDivElement>(null);
  const colMenuRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [alturaArrastre, setAlturaArrastre] = useState<number | null>(null);
  const alturaVisible = alturaArrastre ?? height;

  const alturaActual = () =>
    Math.round(scrollRef.current?.getBoundingClientRect().height || height || 0);

  const iniciarRedimension = (evento: ReactPointerEvent<HTMLDivElement>) => {
    if (!onHeightChange || evento.button !== 0) return;
    evento.preventDefault();
    const asa = evento.currentTarget;
    const inicioY = evento.clientY;
    const inicioAltura = alturaActual();
    let ultima = inicioAltura;
    asa.setPointerCapture(evento.pointerId);

    const mover = (e: PointerEvent) => {
      ultima = Math.max(ALTURA_MINIMA_REDIMENSION, Math.round(inicioAltura + e.clientY - inicioY));
      setAlturaArrastre(ultima);
    };
    const soltar = () => {
      asa.removeEventListener('pointermove', mover);
      asa.removeEventListener('pointerup', soltar);
      asa.removeEventListener('pointercancel', soltar);
      setAlturaArrastre(null);
      if (ultima !== inicioAltura) onHeightChange(ultima);
    };
    asa.addEventListener('pointermove', mover);
    asa.addEventListener('pointerup', soltar);
    asa.addEventListener('pointercancel', soltar);
  };

  const redimensionarConTeclado = (evento: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!onHeightChange) return;
    const paso = evento.key === 'ArrowDown' ? 20 : evento.key === 'ArrowUp' ? -20 : 0;
    if (paso === 0) return;
    evento.preventDefault();
    onHeightChange(Math.max(ALTURA_MINIMA_REDIMENSION, alturaActual() + paso));
  };

  const anchosFijos = columnWidths !== undefined;
  const [anchoArrastre, setAnchoArrastre] = useState<{ id: string; ancho: number } | null>(null);

  // Ancho visible del área con scroll, para estirar las columnas hasta llenarla.
  const [anchoDisponible, setAnchoDisponible] = useState(0);
  const ajustarAlAncho = anchosFijos && fitColumnsToWidth;
  // Ref de callback: el área con scroll puede montarse después (tabla colapsada o sin datos).
  const [contenedorScroll, setContenedorScroll] = useState<HTMLDivElement | null>(null);
  const refScroll = useCallback((nodo: HTMLDivElement | null) => {
    scrollRef.current = nodo;
    setContenedorScroll(nodo);
  }, []);
  useEffect(() => {
    const contenedor = contenedorScroll;
    if (!ajustarAlAncho || !contenedor || typeof ResizeObserver === 'undefined') return;
    // El observador avisa una vez al empezar a observar y luego en cada cambio de tamaño.
    const observador = new ResizeObserver(() => setAnchoDisponible(contenedor.clientWidth));
    observador.observe(contenedor);
    return () => observador.disconnect();
  }, [ajustarAlAncho, contenedorScroll]);

  const anchoBase = (columna: { id: string; getSize: () => number }) =>
    columnWidths?.[columna.id] ?? columna.getSize();

  const anchoColumna = (columna: { id: string; getSize: () => number }) =>
    anchoArrastre?.id === columna.id
      ? anchoArrastre.ancho
      : (anchosAlAncho?.[columna.id] ?? anchoBase(columna));

  const cambiarAnchoColumna = (id: string, ancho: number) => {
    // Si las columnas estaban estiradas, se guardan los anchos que se ven para que no salten.
    onColumnWidthsChange?.({
      ...columnWidths,
      ...anchosAlAncho,
      [id]: limitarAnchoColumna(ancho),
    });
  };

  const iniciarAnchoColumna = (
    evento: ReactPointerEvent<HTMLDivElement>,
    id: string,
    inicio: number
  ) => {
    if (!onColumnWidthsChange || evento.button !== 0) return;
    evento.preventDefault();
    evento.stopPropagation();
    const asa = evento.currentTarget;
    const inicioX = evento.clientX;
    let ultimo = inicio;
    asa.setPointerCapture?.(evento.pointerId);

    const mover = (e: PointerEvent) => {
      ultimo = limitarAnchoColumna(inicio + e.clientX - inicioX);
      setAnchoArrastre({ id, ancho: ultimo });
    };
    const soltar = () => {
      asa.removeEventListener('pointermove', mover);
      asa.removeEventListener('pointerup', soltar);
      asa.removeEventListener('pointercancel', soltar);
      setAnchoArrastre(null);
      if (ultimo !== inicio) cambiarAnchoColumna(id, ultimo);
    };
    asa.addEventListener('pointermove', mover);
    asa.addEventListener('pointerup', soltar);
    asa.addEventListener('pointercancel', soltar);
  };

  /** Doble clic: la columna se queda con el espacio libre a la derecha, si todo cabe sin scroll. */
  const ocuparEspacioLibre = (id: string, actual: number) => {
    const disponible = scrollRef.current?.clientWidth ?? 0;
    const ocupado = table
      .getVisibleLeafColumns()
      .reduce((suma, columna) => suma + anchoColumna(columna), 0);
    const libre = Math.floor(disponible - ocupado);
    if (libre > 0) cambiarAnchoColumna(id, actual + libre);
  };

  const anchoColumnaConTeclado = (
    evento: ReactKeyboardEvent<HTMLDivElement>,
    id: string,
    actual: number
  ) => {
    const paso = evento.key === 'ArrowRight' ? 16 : evento.key === 'ArrowLeft' ? -16 : 0;
    if (paso === 0) return;
    evento.preventDefault();
    evento.stopPropagation();
    cambiarAnchoColumna(id, actual + paso);
  };

  /** Asa del borde derecho del encabezado para cambiar el ancho de la columna. */
  const asaAnchoColumna = (header: Header<TData, unknown>) => {
    if (!anchosFijos || !onColumnWidthsChange) return null;
    const { id, columnDef } = header.column;
    const actual = anchoColumna(header.column);
    const nombre =
      typeof columnDef.header === 'string' && columnDef.header ? columnDef.header : id;
    return (
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={`Cambiar el ancho de la columna ${nombre}`}
        aria-valuenow={actual}
        tabIndex={0}
        onPointerDown={(evento) => iniciarAnchoColumna(evento, id, actual)}
        onKeyDown={(evento) => anchoColumnaConTeclado(evento, id, actual)}
        onClick={(evento) => evento.stopPropagation()}
        onDoubleClick={(evento) => {
          evento.stopPropagation();
          ocuparEspacioLibre(id, actual);
        }}
        title="Arrastra para cambiar el ancho; doble clic para ocupar el espacio libre"
        className={cn(
          'absolute inset-y-0 right-0 z-20 w-2 cursor-col-resize touch-none select-none outline-none',
          'after:absolute after:inset-y-2 after:right-0 after:w-0.5 after:rounded-full after:transition-colors',
          'group-hover/cabecero:after:bg-border hover:after:bg-primary/60 focus-visible:after:bg-primary',
          anchoArrastre?.id === id && 'after:bg-primary'
        )}
      />
    );
  };

  useEffect(() => {
    if (!showDensityMenu && !showColMenu) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (showDensityMenu && densityMenuRef.current && !densityMenuRef.current.contains(target)) {
        setShowDensityMenu(false);
      }
      if (showColMenu && colMenuRef.current && !colMenuRef.current.contains(target)) {
        setShowColMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowDensityMenu(false);
        setShowColMenu(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showDensityMenu, showColMenu]);

  const filterEnabled = !!filterConfig || columnasFiltrables.length > 0;
  const {
    activeFilters,
    searchColumnIds,
    visibleColumnIds,
    addFilter,
    removeFilter,
    clearAllFilters,
    setSearchColumns,
    setVisibleColumns,
    resetToDefaults,
    columnFilterConfigs,
    setColumnFilterConfig,
    saveConfig,
  } = useTableFilters({
    tableId: filterConfig?.tableId || filterTableId || '',
    allColumns: columns,
    defaultSearchColumns: filterConfig?.defaultSearchColumns,
    defaultVisibleColumns: filterConfig?.defaultVisibleColumns,
    requiredColumns: filterConfig?.requiredColumns,
    columnFilterConfigs: filterConfig?.columnFilterConfigs,
  });

  const columnFiltersCallbackRef = useRef(onColumnFiltersChange);
  useEffect(() => {
    columnFiltersCallbackRef.current = onColumnFiltersChange;
  }, [onColumnFiltersChange]);
  useEffect(() => {
    columnFiltersCallbackRef.current?.(activeFilters);
  }, [activeFilters]);
  useEffect(() => {
    const permitidas = new Set(columnasFiltrables);
    activeFilters
      .filter((filtro) => !permitidas.has(filtro.columnId))
      .forEach((filtro) => removeFilter(filtro.columnId));
  }, [columnasFiltrables, activeFilters, removeFilter]);

  const extraFilterPrefix = 'extra:';
  const allActiveFilterChips = [
    ...activeFilters.map((filter) => ({
      id: filter.columnId,
      label: filter.displayLabel,
    })),
    ...extraFilters.map((filter) => ({
      id: `${extraFilterPrefix}${filter.id}`,
      label: filter.label,
    })),
  ];
  const handleRemoveFilter = (id: string) => {
    if (id.startsWith(extraFilterPrefix)) {
      onRemoveExtraFilter?.(id.slice(extraFilterPrefix.length));
    } else {
      removeFilter(id);
    }
  };
  const handleClearAllFilters = () => {
    if (filterEnabled) {
      clearAllFilters();
    }
    onClearExtraFilters?.();
  };

  const handleSave = useCallback(
    (currentSearchColumns: string[], currentVisibleColumns: string[]) => {
      saveConfig({
        searchColumns: currentSearchColumns,
        visibleColumns: currentVisibleColumns,
      });
      setSearchColumns(currentSearchColumns);
      setVisibleColumns(currentVisibleColumns);
    },
    [saveConfig, setSearchColumns, setVisibleColumns]
  );

  useEffect(() => {
    if (filterEnabled && visibleColumnIds.length > 0) {
      const allColumnIds = columns
        .map(
          (col) =>
            col.id ||
            ('accessorKey' in col && typeof col.accessorKey === 'string' ? col.accessorKey : '')
        )
        .filter(Boolean);
      const newVisibility: Record<string, boolean> = {};
      allColumnIds.forEach((id) => {
        newVisibility[id] = visibleColumnIds.includes(id);
      });
      setColumnVisibility(newVisibility);
    }
  }, [filterEnabled, visibleColumnIds, columns]);

  const syncColumnVisibility = useCallback(() => {
    if (filterEnabled && visibleColumnIds.length > 0) {
      const allColumnIds = columns
        .map(
          (col) =>
            col.id ||
            ('accessorKey' in col && typeof col.accessorKey === 'string' ? col.accessorKey : '')
        )
        .filter(Boolean);
      const newVisibility: Record<string, boolean> = {};
      allColumnIds.forEach((id) => {
        newVisibility[id] = visibleColumnIds.includes(id);
      });
      setColumnVisibility(newVisibility);
    }
  }, [filterEnabled, visibleColumnIds, columns]);

  const computedColumnFilters = useMemo(() => {
    return activeFilters.map((filter) => ({
      id: filter.columnId,
      value: filter.value,
    }));
  }, [activeFilters]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns: displayColumns,
    state: {
      sorting: effectiveSorting,
      columnFilters: filterEnabled ? computedColumnFilters : columnFilters,
      columnVisibility: effectiveColumnVisibility,
      rowSelection,
      globalFilter: globalFilterValue,
      pagination: effectivePagination,
    },
    onSortingChange: handleSortingChange,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onGlobalFilterChange: setGlobalFilterValue,
    onPaginationChange: handlePaginationChange,
    getCoreRowModel: getCoreRowModel(),
    ...(!manualSorting ? { getSortedRowModel: getSortedRowModel() } : {}),
    ...(!manualFiltering ? { getFilteredRowModel: getFilteredRowModel() } : {}),
    autoResetPageIndex: false,
    enableRowSelection,
    getRowId: getRowId ? (row, index) => getRowId(row, index) : undefined,
    ...(pagination && !manualPagination ? { getPaginationRowModel: getPaginationRowModel() } : {}),
    ...(manualPagination ? { manualPagination: true as const, pageCount } : {}),
    ...(manualSorting ? { manualSorting: true as const } : {}),
    ...(manualFiltering ? { manualFiltering: true as const } : {}),
  });

  /** Anchos ajustados en proporción al ancho disponible; `null` si no hace falta. */
  const anchosAlAncho = (() => {
    if (!ajustarAlAncho || anchoDisponible <= 0) return null;
    const columnas = table.getVisibleLeafColumns();
    const total = columnas.reduce((suma, columna) => suma + anchoBase(columna), 0);
    const elasticas = columnas.filter((columna) => !COLUMNAS_ANCHO_FIJO.has(columna.id));
    const totalElasticas = elasticas.reduce((suma, columna) => suma + anchoBase(columna), 0);
    const libre = Math.floor(anchoDisponible - total);
    if (totalElasticas <= 0 || libre === 0) return null;
    if (libre > 0) {
      const anchos: Record<string, number> = {};
      let repartido = 0;
      for (const columna of columnas) {
        const base = anchoBase(columna);
        const extra = COLUMNAS_ANCHO_FIJO.has(columna.id)
          ? 0
          : Math.floor((libre * base) / totalElasticas);
        anchos[columna.id] = base + extra;
        repartido += extra;
      }
      // Lo que se pierde al redondear va a la última columna elástica.
      const ultima = elasticas[elasticas.length - 1];
      anchos[ultima.id] += libre - repartido;
      return anchos;
    }
    const fijas = total - totalElasticas;
    const presupuesto = anchoDisponible - fijas;
    if (presupuesto < ANCHO_COLUMNA_MINIMO * elasticas.length) return null;
    const anchos: Record<string, number> = {};
    for (const columna of columnas) {
      if (COLUMNAS_ANCHO_FIJO.has(columna.id)) anchos[columna.id] = anchoBase(columna);
    }
    let restante = presupuesto;
    let pendientes = elasticas.map((columna) => ({ id: columna.id, base: anchoBase(columna) }));
    while (pendientes.length > 0) {
      const suma = pendientes.reduce((acumulado, columna) => acumulado + columna.base, 0);
      const escala = suma > 0 ? restante / suma : 0;
      const alMinimo = pendientes.filter(
        (columna) => columna.base * escala < ANCHO_COLUMNA_MINIMO
      );
      if (alMinimo.length === 0) {
        let asignado = 0;
        for (const columna of pendientes) {
          const ancho = Math.floor(columna.base * escala);
          anchos[columna.id] = ancho;
          asignado += ancho;
        }
        const sobra = restante - asignado;
        for (let i = 0; i < sobra; i += 1) {
          const columna = pendientes[i % pendientes.length];
          anchos[columna.id] += 1;
        }
        break;
      }
      for (const columna of alMinimo) {
        anchos[columna.id] = ANCHO_COLUMNA_MINIMO;
        restante -= ANCHO_COLUMNA_MINIMO;
      }
      const idsAlMinimo = new Set(alMinimo.map((columna) => columna.id));
      pendientes = pendientes.filter((columna) => !idsAlMinimo.has(columna.id));
    }
    return anchos;
  })();

  const analisisCabeceros = (() => {
    const advertencias: string[] = [];
    const gruposMedios = extraCabeceros ?? [];
    const gruposSuperiores = extraExtracabeceros ?? [];

    if (gruposMedios.length === 0) {
      if (gruposSuperiores.length > 0) {
        advertencias.push(
          '[DataTable] extraExtracabeceros se ignoró porque no se proporcionó extraCabeceros.'
        );
      }
      return {
        filas: [] as CeldaCabeceroAgrupada<TData>[][],
        advertencias,
        activo: false,
      };
    }

    const columnasVisibles = table.getVisibleLeafColumns();
    const idsConocidos = new Set(table.getAllLeafColumns().map((columna) => columna.id));
    if (idsConocidos.size === 0) {
      return {
        filas: [] as CeldaCabeceroAgrupada<TData>[][],
        advertencias,
        activo: false,
      };
    }
    const posiciones = new Map(columnasVisibles.map((columna, posicion) => [columna.id, posicion]));
    const gruposDeEncabezado = table.getHeaderGroups();
    const encabezados = new Map(
      (gruposDeEncabezado[gruposDeEncabezado.length - 1]?.headers ?? [])
        .filter((header) => !header.isPlaceholder)
        .map((header) => [header.column.id, header])
    );

    const resolverNivel = (
      grupos: GrupoCabeceroDataTable[],
      nivel: number,
      desplazamiento = 0
    ): GrupoCabeceroResuelto[] => {
      const ocupadas = new Set<number>();
      const resueltos: GrupoCabeceroResuelto[] = [];

      grupos.forEach((grupo, indice) => {
        const etiqueta = grupo.id ?? `${nivel}-${indice}`;
        if (grupo.columnas.length === 0) {
          advertencias.push(
            `[DataTable] El grupo "${etiqueta}" se ignoró porque no indica columnas.`
          );
          return;
        }

        const repetidas = grupo.columnas.filter(
          (columnaId, posicion) => grupo.columnas.indexOf(columnaId) !== posicion
        );
        if (repetidas.length > 0) {
          advertencias.push(
            `[DataTable] El grupo "${etiqueta}" se ignoró porque repite la columna "${repetidas[0]}".`
          );
          return;
        }

        const visibles: number[] = [];
        let invalido = false;
        for (const columnaId of grupo.columnas) {
          if (columnaId === 'select' && enableRowSelection) {
            advertencias.push(
              `[DataTable] El grupo "${etiqueta}" se ignoró porque no puede incluir la columna de selección.`
            );
            invalido = true;
            break;
          }
          if (!idsConocidos.has(columnaId)) {
            advertencias.push(
              `[DataTable] El grupo "${etiqueta}" se ignoró porque la columna "${columnaId}" no existe.`
            );
            invalido = true;
            break;
          }
          const posicion = posiciones.get(columnaId);
          if (posicion !== undefined) visibles.push(posicion);
        }
        if (invalido || visibles.length === 0) return;

        visibles.sort((a, b) => a - b);
        const contiguo = visibles.every(
          (posicion, posicionVisible) => posicion === visibles[0] + posicionVisible
        );
        if (!contiguo) {
          advertencias.push(
            `[DataTable] El grupo "${etiqueta}" se ignoró porque sus columnas visibles no forman un bloque contiguo.`
          );
          return;
        }
        if (visibles.some((posicion) => ocupadas.has(posicion))) {
          advertencias.push(
            `[DataTable] El grupo "${etiqueta}" se ignoró porque sus columnas se solapan con otro grupo.`
          );
          return;
        }

        visibles.forEach((posicion) => ocupadas.add(posicion));
        resueltos.push({
          clave: `${nivel}-${indice}-${grupo.id ?? 'grupo'}`,
          etiqueta,
          titulo: grupo.titulo,
          inicio: visibles[0],
          fin: visibles[visibles.length - 1],
          tono:
            grupo.tono ??
            ORDEN_TONOS_CABECERO[(desplazamiento + indice) % ORDEN_TONOS_CABECERO.length],
          className: grupo.className,
          fila: nivel,
          rowSpan: 1,
        });
      });

      return resueltos;
    };

    const superiores = resolverNivel(gruposSuperiores, 0);
    const medios = resolverNivel(
      gruposMedios,
      gruposSuperiores.length > 0 ? 1 : 0,
      gruposSuperiores.length
    );
    const mediosValidos =
      superiores.length > 0
        ? medios.filter((medio) => {
            const contenedores = superiores.filter(
              (superior) => medio.inicio <= superior.fin && medio.fin >= superior.inicio
            );
            if (contenedores.length === 0) return true;
            const contenido =
              contenedores.length === 1 &&
              medio.inicio >= contenedores[0].inicio &&
              medio.fin <= contenedores[0].fin;
            if (!contenido) {
              advertencias.push(
                `[DataTable] El grupo "${medio.etiqueta}" se ignoró porque no está contenido en un grupo de extraExtracabeceros.`
              );
            }
            return contenido;
          })
        : medios;

    let niveles: GrupoCabeceroResuelto[][];
    if (superiores.length > 0 && mediosValidos.length > 0) {
      niveles = [superiores, mediosValidos];
    } else if (mediosValidos.length > 0) {
      niveles = [mediosValidos];
    } else if (superiores.length > 0) {
      niveles = [superiores];
    } else {
      return {
        filas: [] as CeldaCabeceroAgrupada<TData>[][],
        advertencias,
        activo: false,
      };
    }

    const filaHoja = niveles.length;
    niveles[0].forEach((grupo) => {
      grupo.fila = 0;
      grupo.rowSpan = 1;
    });
    if (niveles.length === 2) {
      mediosValidos.forEach((grupo) => {
        const superior = superiores.find(
          (candidato) => grupo.inicio >= candidato.inicio && grupo.fin <= candidato.fin
        );
        grupo.fila = superior ? 1 : 0;
        grupo.rowSpan = filaHoja - grupo.fila;
      });
    }

    const filas = Array.from({ length: filaHoja + 1 }, () => [] as CeldaCabeceroAgrupada<TData>[]);
    const gruposResueltos = niveles.flat();
    gruposResueltos.forEach((grupo) => {
      filas[grupo.fila].push({
        tipo: 'grupo',
        clave: grupo.clave,
        inicio: grupo.inicio,
        fila: grupo.fila,
        rowSpan: grupo.rowSpan,
        colSpan: grupo.fin - grupo.inicio + 1,
        titulo: grupo.titulo,
        tono: grupo.tono,
        className: grupo.className,
      });
    });

    columnasVisibles.forEach((columna, posicion) => {
      const contenedores = gruposResueltos.filter(
        (grupo) => posicion >= grupo.inicio && posicion <= grupo.fin
      );
      const ultimaFila = contenedores.reduce(
        (maximo, grupo) => Math.max(maximo, grupo.fila + grupo.rowSpan - 1),
        -1
      );
      const fila = ultimaFila + 1;
      const header = encabezados.get(columna.id);
      if (!header) return;
      const columnaAnteriorAgrupada =
        posicion > 0 &&
        gruposResueltos.some((grupo) => posicion - 1 >= grupo.inicio && posicion - 1 <= grupo.fin);
      filas[fila].push({
        tipo: 'columna',
        clave: columna.id,
        inicio: posicion,
        fila,
        rowSpan: filaHoja - fila + 1,
        header,
        primerSinGrupo: contenedores.length === 0 && columnaAnteriorAgrupada,
      });
    });

    filas.forEach((fila) => fila.sort((a, b) => a.inicio - b.inicio));

    return {
      filas,
      advertencias,
      activo: gruposResueltos.length > 0,
    };
  })();

  const advertenciasCabeceros = analisisCabeceros.advertencias.join('\n');

  useEffect(() => {
    if (!advertenciasCabeceros) return;
    advertenciasCabeceros.split('\n').forEach((advertencia) => console.warn(advertencia));
  }, [advertenciasCabeceros]);

  const selectedRows = useMemo(() => {
    const selectedIds = new Set(Object.keys(rowSelection).filter((id) => rowSelection[id]));
    if (selectedIds.size === 0) return [];
    return data.filter((row, index) =>
      selectedIds.has(getRowId ? getRowId(row, index) : String(index))
    );
  }, [rowSelection, data, getRowId]);

  const prevSelectedRowsRef = useRef<TData[]>([]);
  useEffect(() => {
    const prev = prevSelectedRowsRef.current;
    const changed =
      selectedRows.length !== prev.length || selectedRows.some((row, index) => row !== prev[index]);
    if (changed) {
      onSelectionChange?.(selectedRows);
      prevSelectedRowsRef.current = selectedRows;
    }
  }, [selectedRows, onSelectionChange]);

  const columnasOcultables = table.getAllColumns().filter((c) => c.getCanHide());
  const columnasOcultablesVisibles = columnasOcultables.filter((c) => c.getIsVisible()).length;
  const columnasVisiblesTotales = table.getVisibleLeafColumns().length;

  return (
    <div
      className={cn(
        'w-full rounded-xl border bg-card shadow-md backdrop-blur-sm',
        tableDensity === 'compact' && 'data-table-compact',
        tableDensity === 'comfortable' && 'data-table-comfortable',
        className
      )}
    >
      {}
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        {(collapsible || title || subtitle) && (
          <div className="flex items-center gap-2">
            {collapsible && (
              <button
                onClick={() => setCollapsed((p) => !p)}
                className="rounded-md p-1 text-foreground transition-colors hover:bg-muted"
              >
                {collapsed ? (
                  <ChevronDownIcon className="h-4 w-4" />
                ) : (
                  <ChevronUpIcon className="h-4 w-4" />
                )}
              </button>
            )}
            <div>
              {title && <div className="text-base font-semibold text-foreground">{title}</div>}
              {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
            </div>
          </div>
        )}

        {toolbar && !collapsed && (
          <>
            {toolbar.search && (
              <div
                className={cn(
                  'relative w-full min-w-[220px] max-w-[340px] flex-1',
                  toolbar.search.className
                )}
              >
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={toolbar.search.value}
                  onChange={(event) => toolbar.search?.onValueChange(event.target.value)}
                  placeholder={toolbar.search.placeholder}
                  className="h-8 rounded-full border-border/60 bg-muted/40 pl-9 pr-3 text-sm shadow-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/30"
                  aria-label={toolbar.search.ariaLabel}
                />
              </div>
            )}
            {toolbar.comboboxes?.map((combobox) => (
              <DataTableComboBox key={combobox.id} {...combobox} />
            ))}
            {toolbar.showClear && toolbar.onClear && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 rounded-full border-rose-200 bg-rose-50 px-3 text-xs font-medium text-rose-700 shadow-none hover:border-rose-300 hover:bg-rose-100 hover:text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70 dark:hover:text-rose-200"
                onClick={toolbar.onClear}
              >
                <FunnelXIcon className="h-3.5 w-3.5" />
                Limpiar filtros
              </Button>
            )}
          </>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {showDensityToggle && !collapsed && (
            <div className="relative" ref={densityMenuRef}>
              <Button
                size="icon"
                variant="outline"
                className="h-8 w-8"
                onClick={() => {
                  setShowColMenu(false);
                  setShowDensityMenu((p) => !p);
                }}
                title="Densidad de la tabla"
                aria-label="Densidad de la tabla"
              >
                <Rows3Icon className="h-3.5 w-3.5" />
              </Button>
              {showDensityMenu && (
                <div className="absolute right-0 top-9 z-50 w-40 rounded-lg border bg-card p-1 shadow-lg">
                  {[
                    { value: 'compact' as const, label: 'Compacta' },
                    { value: 'standard' as const, label: 'Estándar' },
                    { value: 'comfortable' as const, label: 'Cómoda' },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-muted"
                      onClick={() => {
                        updateComponentPreferences({
                          tables: {
                            density: option.value,
                            defaultPageSize: ui.componentes.tables.defaultPageSize,
                          },
                        });
                        setShowDensityMenu(false);
                      }}
                    >
                      {option.label}
                      {tableDensity === option.value && <CheckIcon className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {}
          {showColumnToggle && !collapsed && (
            <div className="relative" ref={colMenuRef}>
              <Button
                size={columnToggleLabel ? 'sm' : 'icon'}
                variant="outline"
                className={cn('h-8', columnToggleLabel ? 'gap-1.5 text-xs' : 'w-8')}
                onClick={() => {
                  setShowDensityMenu(false);
                  setShowColMenu((p) => !p);
                }}
                title={columnToggleLabel ?? 'Configurar columnas'}
                aria-label={columnToggleLabel ?? 'Configurar columnas'}
              >
                {columnToggleLabel ? (
                  <Settings className="h-3.5 w-3.5" />
                ) : (
                  <Settings2Icon className="h-3.5 w-3.5" />
                )}
                {columnToggleLabel && <span>{columnToggleLabel}</span>}
              </Button>
              {showColMenu && (
                <div className="absolute right-0 top-9 z-50 w-60 rounded-lg border bg-card p-2 shadow-lg">
                  <div className="flex items-center justify-between px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    <span>Columnas</span>
                    <span className="normal-case tracking-normal">
                      {columnasOcultablesVisibles} de {columnasOcultables.length}
                    </span>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {columnasOcultables.map((col) => {
                      const visible = col.getIsVisible();
                      const esUltimaVisible = visible && columnasVisiblesTotales <= 1;
                      return (
                        <label
                          key={col.id}
                          className={cn(
                            'flex items-center gap-2 rounded px-2 py-1 text-sm',
                            esUltimaVisible
                              ? 'cursor-not-allowed opacity-60'
                              : 'cursor-pointer hover:bg-muted'
                          )}
                          title={
                            esUltimaVisible ? 'Debe quedar al menos una columna visible' : undefined
                          }
                        >
                          <input
                            type="checkbox"
                            checked={visible}
                            disabled={esUltimaVisible}
                            onChange={col.getToggleVisibilityHandler()}
                            className="h-3.5 w-3.5 accent-blue-600"
                          />
                          <span className="truncate">
                            {typeof col.columnDef.header === 'string' &&
                            col.columnDef.header.trim().length > 0
                              ? col.columnDef.header
                              : col.id.charAt(0).toUpperCase() + col.id.slice(1)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {onConfigureTable && !collapsed && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-xs"
              onClick={onConfigureTable}
              aria-label={configureTableLabel}
            >
              <Settings className="h-3.5 w-3.5" />
              {configureTableLabel}
            </Button>
          )}

          {filterConfig && (
            <FilterConfig
              tableId={filterConfig.tableId}
              allColumns={columns.map((col) => ({
                id:
                  col.id ||
                  ('accessorKey' in col && typeof col.accessorKey === 'string'
                    ? col.accessorKey
                    : '') ||
                  '',
                header: String(
                  col.header ||
                    col.id ||
                    ('accessorKey' in col && typeof col.accessorKey === 'string'
                      ? col.accessorKey
                      : '')
                ),
              }))}
              searchableColumns={searchColumnIds}
              visibleColumns={visibleColumnIds}
              onSearchColumnsChange={setSearchColumns}
              onVisibleColumnsChange={setVisibleColumns}
              onReset={resetToDefaults}
              columnFilterConfigs={columnFilterConfigs}
              onColumnFilterChange={setColumnFilterConfig}
              onSave={handleSave}
              onApplyChanges={syncColumnVisibility}
            />
          )}

          {showRefreshButton && (
            <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={onRefresh}>
              <RefreshCwIcon className="h-3.5 w-3.5" />
              Actualizar
            </Button>
          )}

          {showExportButton && (
            <Button
              size="icon"
              className="h-8 w-8"
              onClick={onExport}
              title={exportLabel}
              aria-label={exportLabel}
            >
              <DownloadIcon className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {}
      {!collapsed && (
        <>
          {(filterEnabled || extraFilters.length > 0) && (
            <ActiveFiltersBar
              filters={allActiveFilterChips}
              onRemoveFilter={handleRemoveFilter}
              onClearAll={handleClearAllFilters}
            />
          )}
          {globalFilter && !collapsed && (
            <div className="flex items-center gap-2 border-b border-muted px-4 py-2">
              <div className="relative w-full sm:w-72">
                <SearchIcon className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-8 w-full pl-8 text-sm"
                  placeholder="Buscar en resultados..."
                  value={globalFilterValue}
                  onChange={(e) => setGlobalFilterValue(e.target.value)}
                />
              </div>
            </div>
          )}
          <div
            ref={refScroll}
            className="overflow-auto"
            style={alturaVisible ? { height: alturaVisible } : undefined}
          >
            <div className="relative">
              <Table
                containerClassName="overflow-visible"
                className={anchosFijos ? 'table-fixed' : undefined}
                style={
                  anchosFijos
                    ? {
                        width: `max(100%, ${table
                          .getVisibleLeafColumns()
                          .reduce((suma, columna) => suma + anchoColumna(columna), 0)}px)`,
                      }
                    : undefined
                }
              >
                {/* Con anchos fijos cada columna mide lo suyo; la última <col> sin ancho se queda
                    con el sobrante para que estirar una columna no encoja las demás. */}
                {anchosFijos && (
                  <colgroup>
                    {table.getVisibleLeafColumns().map((columna) => (
                      <col key={columna.id} style={{ width: anchoColumna(columna) }} />
                    ))}
                    <col />
                  </colgroup>
                )}
                {/* Cada celda lleva fondo opaco y el borde inferior es sombra: con border-collapse
                    los bordes no acompañan al encabezado fijo y el contenido se transparentaba. */}
                <TableHeader className="group/cabecero sticky top-0 z-10 bg-muted shadow-[0_1px_0_0_var(--border)] [&_th]:bg-muted [&_tr]:border-0">
                  {analisisCabeceros.activo
                    ? analisisCabeceros.filas.map((fila, indiceFila) => (
                        <TableRow
                          key={`cabecero-${indiceFila}`}
                          className="bg-muted/60 hover:bg-muted/60"
                        >
                          {fila.map((celda) => {
                            if (celda.tipo === 'grupo') {
                              const estilo = TONOS_CABECERO[celda.tono];
                              const esNivelSuperior = celda.fila === 0;
                              return (
                                <TableHead
                                  key={celda.clave}
                                  scope="colgroup"
                                  colSpan={celda.colSpan}
                                  rowSpan={celda.rowSpan > 1 ? celda.rowSpan : undefined}
                                  className={cn(
                                    'whitespace-nowrap px-1.5 pb-0 pt-1.5 text-left align-bottom',
                                    esNivelSuperior ? 'h-8' : 'h-7',
                                    anchosFijos && 'overflow-hidden',
                                    celda.className
                                  )}
                                >
                                  <span
                                    data-tono={celda.tono}
                                    className={cn(
                                      'flex w-full items-end px-1.5 pb-1 leading-none',
                                      esNivelSuperior
                                        ? 'border-b-2 text-xs font-semibold text-foreground'
                                        : 'border-b text-[11px] font-medium text-muted-foreground',
                                      esNivelSuperior ? estilo.acento : estilo.acentoSuave
                                    )}
                                  >
                                    {celda.titulo}
                                  </span>
                                </TableHead>
                              );
                            }
                            const header = celda.header;
                            return (
                              <TableHead
                                key={celda.clave}
                                scope="col"
                                rowSpan={celda.rowSpan > 1 ? celda.rowSpan : undefined}
                                className={cn(
                                  'whitespace-nowrap text-xs font-semibold text-foreground',
                                  celda.fila === 0 && celda.rowSpan > 1 && 'pb-3 align-bottom',
                                  // Separador como sombra interior: un border-l en una tabla con
                                  // border-collapse no se queda fijo y deja ver el contenido.
                                  celda.primerSinGrupo && 'shadow-[inset_1px_0_0_var(--border)]',
                                  anchosFijos && 'relative overflow-hidden',
                                  header.column.getCanSort() && 'cursor-pointer select-none'
                                )}
                                onClick={
                                  header.column.getCanSort()
                                    ? header.column.getToggleSortingHandler()
                                    : undefined
                                }
                              >
                                <div className="flex items-center">
                                  {flexRender(header.column.columnDef.header, header.getContext())}
                                  {header.column.getCanSort() && (
                                    <SortIcon direction={header.column.getIsSorted()} />
                                  )}
                                  {columnasFiltrables.includes(header.id) && (
                                      <ColumnFilterPopover
                                        columnId={header.id}
                                        columnName={String(header.column.columnDef.header)}
                                        filterType={
                                          columnFilterTypes?.[header.id]?.type ??
                                          getFilterTypeForColumn(header.id)
                                        }
                                        selectOptions={columnFilterTypes?.[header.id]?.options}
                                        hasActiveFilter={activeFilters.some(
                                          (f) => f.columnId === header.id
                                        )}
                                        activeFilter={activeFilters.find(
                                          (f) => f.columnId === header.id
                                        )}
                                        valueOptions={valoresPorColumna[header.id]}
                                        onApplyFilter={addFilter}
                                        onClearFilter={() => removeFilter(header.id)}
                                      />
                                    )}
                                </div>
                                {asaAnchoColumna(header)}
                              </TableHead>
                            );
                          })}
                          {anchosFijos && indiceFila === 0 && (
                            <TableHead
                              aria-hidden
                              rowSpan={analisisCabeceros.filas.length}
                              className="p-0"
                            />
                          )}
                        </TableRow>
                      ))
                    : table.getHeaderGroups().map((headerGroup, indiceGrupo, grupos) => (
                        <TableRow key={headerGroup.id} className="bg-muted/60 hover:bg-muted/60">
                          {headerGroup.headers.map((header) => (
                            <TableHead
                              key={header.id}
                              className={cn(
                                'whitespace-nowrap text-xs font-semibold text-foreground',
                                anchosFijos && 'relative overflow-hidden',
                                header.column.getCanSort() && 'cursor-pointer select-none'
                              )}
                              onClick={
                                header.column.getCanSort()
                                  ? header.column.getToggleSortingHandler()
                                  : undefined
                              }
                            >
                              {header.isPlaceholder ? null : (
                                <div className="flex items-center">
                                  {flexRender(header.column.columnDef.header, header.getContext())}
                                  {header.column.getCanSort() && (
                                    <SortIcon direction={header.column.getIsSorted()} />
                                  )}
                                  {columnasFiltrables.includes(header.id) && (
                                      <ColumnFilterPopover
                                        columnId={header.id}
                                        columnName={String(header.column.columnDef.header)}
                                        filterType={
                                          columnFilterTypes?.[header.id]?.type ??
                                          getFilterTypeForColumn(header.id)
                                        }
                                        selectOptions={columnFilterTypes?.[header.id]?.options}
                                        hasActiveFilter={activeFilters.some(
                                          (f) => f.columnId === header.id
                                        )}
                                        activeFilter={activeFilters.find(
                                          (f) => f.columnId === header.id
                                        )}
                                        valueOptions={valoresPorColumna[header.id]}
                                        onApplyFilter={addFilter}
                                        onClearFilter={() => removeFilter(header.id)}
                                      />
                                    )}
                                </div>
                              )}
                              {!header.isPlaceholder && header.subHeaders.length === 0 &&
                                asaAnchoColumna(header)}
                            </TableHead>
                          ))}
                          {anchosFijos && indiceGrupo === 0 && (
                            <TableHead aria-hidden rowSpan={grupos.length} className="p-0" />
                          )}
                        </TableRow>
                      ))}
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableSkeletonRows
                      rowCount={skeletonRowCount}
                      columnIds={table.getVisibleLeafColumns().map((column) => column.id)}
                      withSelectColumn={enableRowSelection}
                      withFiller={anchosFijos}
                    />
                  ) : table.getRowModel().rows.length ? (
                    table.getRowModel().rows.map((row) => {
                      const selected = isRowSelected?.(row.original) ?? false;
                      return (
                        <TableRow
                          key={row.id}
                          data-testid={rowTestId ? rowTestId(row.original) : undefined}
                          data-state={row.getIsSelected() ? 'selected' : undefined}
                          className={cn(
                            'text-sm',
                            onRowClick && 'hover:bg-muted/50',
                            selected && 'border-l-2 border-l-primary',
                            row.getIsSelected() && 'bg-muted/30',
                            striped && !selected && (row.index % 2 === 1
                              ? 'bg-slate-50/70 dark:bg-slate-900/40'
                              : 'bg-white dark:bg-slate-950')
                          )}
                          style={
                            selected
                              ? {
                                  backgroundColor:
                                    'color-mix(in srgb, var(--primary) 12%, transparent)',
                                }
                              : undefined
                          }
                          onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                        >
                          {row.getVisibleCells().map((cell) => (
                            <TableCell
                              key={cell.id}
                              className={anchosFijos ? 'overflow-hidden' : undefined}
                            >
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </TableCell>
                          ))}
                          {anchosFijos && <TableCell aria-hidden className="p-0" />}
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={displayColumns.length + (anchosFijos ? 1 : 0)}
                        className="h-24 text-center text-sm text-muted-foreground"
                      >
                        {emptyState ?? 'Sin resultados.'}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {}
          {pagination && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-muted px-4 py-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-3">
                <span>
                  {isLoading ? (
                    'Cargando…'
                  ) : (
                    <>
                      Página {table.getState().pagination.pageIndex + 1} de {table.getPageCount()}
                    </>
                  )}
                </span>
                {manualPagination && totalCount !== undefined && (
                  <span>
                    Total: <strong className="text-foreground">{totalCount}</strong>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Mostrar</span>
                  <Select
                    value={String(effectivePagination.pageSize)}
                    onValueChange={(value) => {
                      const size = Number(value);
                      handlePaginationChange({ pageIndex: 0, pageSize: size });
                      onPageSizeChange?.(size);
                    }}
                  >
                    <SelectTrigger className="h-7 w-16 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TAMANOS_PAGINA_DATATABLE.map((size) => (
                        <SelectItem key={size} value={String(size)} className="text-xs">
                          {size}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span className="text-xs text-muted-foreground">por página</span>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => table.setPageIndex(0)}
                    disabled={!table.getCanPreviousPage()}
                  >
                    «
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => table.previousPage()}
                    disabled={!table.getCanPreviousPage()}
                  >
                    ‹
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => table.nextPage()}
                    disabled={!table.getCanNextPage()}
                  >
                    ›
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                    disabled={!table.getCanNextPage()}
                  >
                    »
                  </Button>
                </div>
              </div>
            </div>
          )}

          {}
          {(showRowCount || footer) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-muted px-4 py-2">
              {showRowCount && (
                <span className="text-xs text-muted-foreground">
                  {isLoading ? (
                    'Cargando…'
                  ) : manualPagination && totalCount !== undefined ? (
                    <>
                      Mostrando{' '}
                      <strong className="text-foreground">
                        {data.length} de {totalCount}
                      </strong>{' '}
                      registros
                    </>
                  ) : (
                    <>
                      Registros totales: <strong className="text-foreground">{data.length}</strong>
                      {!manualFiltering &&
                        table.getFilteredRowModel().rows.length !== data.length && (
                          <>
                            {' '}
                            (filtrados:{' '}
                            <strong className="text-foreground">
                              {table.getFilteredRowModel().rows.length}
                            </strong>
                            )
                          </>
                        )}
                    </>
                  )}
                </span>
              )}
              {footer && <div className="text-xs">{footer}</div>}
            </div>
          )}

          {onHeightChange && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Cambiar la altura de la tabla"
              aria-valuenow={alturaVisible}
              title="Arrastra para cambiar la altura de la tabla"
              tabIndex={0}
              onPointerDown={iniciarRedimension}
              onKeyDown={redimensionarConTeclado}
              className={cn(
                'group relative flex h-3 cursor-row-resize touch-none select-none items-center justify-center rounded-b-xl border-t transition-colors focus-visible:outline-none',
                alturaArrastre !== null
                  ? 'border-primary bg-primary/10'
                  : 'border-muted hover:border-primary/60 hover:bg-primary/5 focus-visible:border-primary'
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'h-1 w-12 rounded-full transition-colors',
                  alturaArrastre !== null
                    ? 'bg-primary'
                    : 'bg-muted-foreground/30 group-hover:bg-primary/70 group-focus-visible:bg-primary'
                )}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export type DataTableConFuenteProps = Omit<
  DataTableProps<FilaConsulta>,
  | 'columns'
  | 'data'
  | 'manualPagination'
  | 'manualSorting'
  | 'manualFiltering'
  | 'totalCount'
  | 'paginationState'
  | 'onPaginationChange'
  | 'sortingState'
  | 'onSortingChange'
  | 'initialSorting'
  | 'globalFilter'
> & {
  /** Fuente del motor de consultas: el backend entrega columnas, filas, totales y acciones. */
  source: DataTableSource;
  columns?: never;
  data?: never;
  onTotalChange?: (total: number) => void;
};

function DataTableConFuente({
  source,
  pagination = true,
  getRowId,
  onTotalChange,
  ...rest
}: DataTableConFuenteProps) {
  const estado = useServerSource(source);
  const rowKey = estado.esquema?.rowKey;
  const totalRef = useRef(onTotalChange);

  useEffect(() => {
    totalRef.current = onTotalChange;
  }, [onTotalChange]);

  useEffect(() => {
    totalRef.current?.(estado.totalCount);
  }, [estado.totalCount]);

  return (
    <DataTableBase<FilaConsulta>
      {...rest}
      columns={estado.columnas}
      data={estado.filas}
      pagination={pagination}
      pageSizeOverride={estado.pagination.pageSize}
      manualPagination
      manualSorting
      manualFiltering
      totalCount={estado.totalCount}
      paginationState={estado.pagination}
      onPaginationChange={estado.setPagination}
      sortingState={estado.sorting}
      onSortingChange={estado.setSorting}
      initialColumnVisibility={estado.visibilidadInicial}
      loading={rest.loading || estado.loading}
      getRowId={getRowId ?? (rowKey ? (fila) => String(fila[rowKey]) : undefined)}
      emptyState={
        estado.error ? (
          <span className="text-sm text-destructive">{estado.error}</span>
        ) : (
          rest.emptyState
        )
      }
    />
  );
}

/**
 * Tabla de datos. Con `source` pide todo al motor de consultas (`POST /api/consultas/{fuente}`);
 * sin `source` funciona exactamente como antes, con `columns` y `data` locales o paginación manual.
 */
export function DataTable<TData>(props: DataTableProps<TData>): JSX.Element;
export function DataTable(props: DataTableConFuenteProps): JSX.Element;
export function DataTable<TData>(
  props: DataTableProps<TData> | DataTableConFuenteProps
): JSX.Element {
  if ('source' in props && props.source) {
    return <DataTableConFuente {...props} />;
  }
  return <DataTableBase<TData> {...(props as DataTableProps<TData>)} />;
}
