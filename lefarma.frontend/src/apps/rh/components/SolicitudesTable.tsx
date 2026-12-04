import { useMemo, type ReactNode } from 'react';
import type { PaginationState } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import type { ColumnDef } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { SolicitudPersonalResponse } from '@/types/solicitudPersonal.types';
import {
  Eye,
  FileSignature,
  Paperclip,
  History,
  Pencil,
  Printer,
  MoreHorizontal,
} from 'lucide-react';
import { getCategoriaNombre } from '@/types/solicitudPersonal.types';

interface SolicitudesTableProps {
  data: SolicitudPersonalResponse[];
  loading?: boolean;
  loader?: boolean;
  title?: string;
  subtitle?: string;
  getEstadoInfo: (
    solicitud:
      | Pick<SolicitudPersonalResponse, 'estadoNombre' | 'estadoColor' | 'idEstado'>
      | null
      | undefined
  ) => { nombre: string; color: string };
  onDetalle: (s: SolicitudPersonalResponse) => void;
  onFirma: (s: SolicitudPersonalResponse) => void;
  onArchivos: (s: SolicitudPersonalResponse) => void;
  onHistorial: (s: SolicitudPersonalResponse) => void;
  onImprimir?: (s: SolicitudPersonalResponse) => void;
  showImprimir?: boolean;
  onEditar?: (s: SolicitudPersonalResponse) => void;
  onRefresh?: () => void;
  showFirma?: boolean;
  showEditar?: boolean;
  pageSize?: number;
  globalFilter?: boolean;
  manualPagination?: boolean;
  totalCount?: number;
  paginationState?: PaginationState;
  onPaginationChange?: (state: PaginationState) => void;
  extraFilters?: Array<{ id: string; label: string }>;
  onRemoveExtraFilter?: (id: string) => void;
  onClearExtraFilters?: () => void;
  enableColumnFilters?: boolean;
  showDensityToggle?: boolean;
  showColumnToggle?: boolean;
  striped?: boolean;
  onRowClick?: (s: SolicitudPersonalResponse) => void;
  emptyState?: ReactNode;
  height?: number;
}

const COLUMNAS_FILTRABLES = ['folio', 'tipoSolicitudNombre', 'solicitanteCreador', 'estado'];

const TEXTO_VACIO = '—';

const textoNormalizado = (valor?: string | null) => {
  const texto = valor?.trim();
  return texto ? texto : TEXTO_VACIO;
};

const fmtFecha = (dateStr?: string | null) => {
  if (!dateStr) return TEXTO_VACIO;
  try {
    return new Date(dateStr).toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

const esDelMesActual = (fechaStr?: string | null) => {
  if (!fechaStr) return false;
  const fecha = new Date(fechaStr);
  if (Number.isNaN(fecha.getTime())) return false;
  const hoy = new Date();
  return fecha.getFullYear() === hoy.getFullYear() && fecha.getMonth() === hoy.getMonth();
};

function ActionMenuItem({
  label,
  icon: Icon,
  onClick,
}: {
  label: string;
  icon: React.ElementType;
  onClick: () => void;
}) {
  return (
    <DropdownMenuItem
      className="gap-2 text-sm"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <Icon className="h-4 w-4" />
      {label}
    </DropdownMenuItem>
  );
}

export function SolicitudesTable({
  data,
  loading = false,
  loader,
  title,
  subtitle,
  getEstadoInfo,
  onDetalle,
  onFirma,
  onArchivos,
  onHistorial,
  onImprimir,
  showImprimir = true,
  onEditar,
  onRefresh,
  showFirma = true,
  showEditar = true,
  pageSize = 10,
  globalFilter = false,
  manualPagination,
  totalCount,
  paginationState,
  onPaginationChange,
  extraFilters = [],
  onRemoveExtraFilter,
  onClearExtraFilters,
  enableColumnFilters = true,
  showDensityToggle = false,
  showColumnToggle = false,
  striped = false,
  onRowClick,
  emptyState,
  height,
}: SolicitudesTableProps) {
  const isLoading = loader ?? loading;

  const columns: ColumnDef<SolicitudPersonalResponse>[] = useMemo(
    () => [
      {
        accessorKey: 'folio',
        header: 'Folio',
        cell: ({ row }) => {
          const folio = textoNormalizado(row.original.folio);
          const categoria = getCategoriaNombre(row.original.categoria);
          const categoriaTexto = categoria === '-' ? TEXTO_VACIO : categoria;
          return (
            <div className="flex max-w-[180px] flex-col">
              <span className="truncate font-medium" title={folio}>
                {folio}
              </span>
              <span className="truncate text-xs text-muted-foreground" title={categoriaTexto}>
                {categoriaTexto}
              </span>
            </div>
          );
        },
      },
      {
        id: 'tipoSolicitudNombre',
        header: 'Justificación de incidencias',
        accessorFn: (s) => s.tipoSolicitudNombre ?? '',
        cell: ({ row }) => {
          const tipo = row.original.tipoSolicitudNombre?.trim();
          return (
            <p
              className="line-clamp-2 min-h-[2rem] max-w-[220px] text-xs leading-4"
              title={tipo || undefined}
            >
              {tipo || TEXTO_VACIO}
            </p>
          );
        },
      },
      {
        id: 'fechaCreacion',
        header: 'Fecha creación',
        accessorFn: (s) => s.fechaCreacion ?? '',
        cell: ({ row }) => <span className="text-xs">{fmtFecha(row.original.fechaCreacion)}</span>,
      },
      {
        id: 'fechas',
        header: 'Fechas',
        accessorFn: (s) => s.fechaInicio ?? '',
        cell: ({ row }) => {
          const s = row.original;
          const inicio = fmtFecha(s.fechaInicio);
          const fin = s.fechaFin ? fmtFecha(s.fechaFin) : null;
          const dias =
            s.diasSolicitados != null
              ? `${s.diasSolicitados} ${s.diasSolicitados === 1 ? 'día' : 'días'}`
              : null;
          const titulo = [
            s.fechaInicio ? `Inicio: ${inicio}` : null,
            fin ? `Fin: ${fin}` : null,
            dias,
          ]
            .filter(Boolean)
            .join(' · ');

          if (!s.fechaInicio && !fin && !dias) {
            return <span className="text-xs">{TEXTO_VACIO}</span>;
          }

          return (
            <div className="text-xs" title={titulo}>
              <p>
                <span className="text-muted-foreground">Inicio:</span>{' '}
                <span className="whitespace-nowrap font-semibold tabular-nums">{inicio}</span>
              </p>
              {fin && (
                <p>
                  <span className="text-muted-foreground">Fin:</span>{' '}
                  <span className="whitespace-nowrap font-semibold tabular-nums">{fin}</span>
                </p>
              )}
              {dias && <p className="text-muted-foreground">{dias}</p>}
            </div>
          );
        },
      },
      {
        id: 'solicitanteCreador',
        header: 'Solicitante',
        accessorFn: (s) => s.solicitanteNombre ?? s.creadorNombre ?? '',
        cell: ({ row }) => {
          const s = row.original;
          const idSolicitante = s.idUsuarioSolicitante ?? s.idUsuarioCreador;
          const esMismo = idSolicitante === s.idUsuarioCreador;
          const solicitante =
            s.solicitanteNombre?.trim() ||
            s.creadorNombre?.trim() ||
            `#${idSolicitante}`;
          const creador = s.creadorNombre?.trim() || `#${s.idUsuarioCreador}`;
          return (
            <div className="max-w-[220px] text-xs">
              <p className="line-clamp-2" title={solicitante}>
                {solicitante}
              </p>
              {!esMismo && (
                <p
                  className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground"
                  title={`Creado por: ${creador}`}
                >
                  Creado por: {creador}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: 'estado',
        header: 'Estado',
        accessorFn: (s) => s.estadoNombre ?? getEstadoInfo(s).nombre,
        sortingFn: (a, b) =>
          (a.original.idEstado ?? Number.MAX_SAFE_INTEGER) -
          (b.original.idEstado ?? Number.MAX_SAFE_INTEGER),
        cell: ({ row }) => {
          const info = getEstadoInfo(row.original);
          return (
            <span
              className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold"
              style={{
                borderColor: info.color,
                color: info.color,
                backgroundColor: info.color + '15',
              }}
            >
              {info.nombre}
            </span>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => {
          const s = row.original;
          const puedeEditarFila =
            showEditar && s.estadoNombre === 'CREADA'; 
          return (
            <div className="flex items-center gap-1">
              <Button
                size="icon"
                variant="outline"
                className="h-9 w-9"
                title="Ver detalle"
                aria-label="Ver detalle"
                onClick={(event) => {
                  event.stopPropagation();
                  onDetalle(s);
                }}
              >
                <Eye className="h-4 w-4" />
              </Button>
              {showFirma && (
                <Button
                  size="sm"
                  onClick={(event) => {
                    event.stopPropagation();
                    onFirma(s);
                  }}
                >
                  <FileSignature className="mr-1.5 h-4 w-4" />
                  Acciones
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-9 w-9"
                    aria-label="Más acciones"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {puedeEditarFila && (
                    <ActionMenuItem label="Editar" icon={Pencil} onClick={() => onEditar?.(s)} />
                  )}
                  <ActionMenuItem
                    label="Archivos"
                    icon={Paperclip}
                    onClick={() => onArchivos(s)}
                  />
                  <ActionMenuItem
                    label="Historial"
                    icon={History}
                    onClick={() => onHistorial(s)}
                  />
                  {onImprimir && showImprimir && (
                    <ActionMenuItem
                      label="Imprimir"
                      icon={Printer}
                      onClick={() => onImprimir(s)}
                    />
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [
      getEstadoInfo,
      onDetalle,
      onFirma,
      onArchivos,
      onHistorial,
      onImprimir,
      showImprimir,
      onEditar,
      showFirma,
      showEditar,
    ]
  );

  return (
    <div className="w-full">
      <DataTable
        columns={columns}
        data={data}
        loading={isLoading}
        title={title}
        subtitle={subtitle}
        pagination
        pageSize={pageSize}
        manualPagination={manualPagination}
        totalCount={totalCount}
        paginationState={paginationState}
        onPaginationChange={onPaginationChange}
        globalFilter={globalFilter}
        showRefreshButton={Boolean(onRefresh)}
        onRefresh={onRefresh}
        extraFilters={extraFilters}
        onRemoveExtraFilter={onRemoveExtraFilter}
        onClearExtraFilters={onClearExtraFilters}
        showDensityToggle={showDensityToggle}
        showColumnToggle={showColumnToggle}
        striped={striped}
        onRowClick={onRowClick}
        emptyState={emptyState}
        height={height}
        filterConfig={
          enableColumnFilters
            ? {
                tableId: 'rh-solicitudes-personal-v2',
                searchableColumns: COLUMNAS_FILTRABLES,
                defaultSearchColumns: COLUMNAS_FILTRABLES,
              }
            : undefined
        }
      />
    </div>
  );
}
