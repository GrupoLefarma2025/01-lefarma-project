import { useMemo, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { DataTable, type ColumnDef, type GrupoCabeceroDataTable } from '@/components/ui/data-table';
import { ConfiguracionTablaDialog } from '@/components/table/ConfiguracionTablaDialog';
import {
  filtrarCabeceros,
  limitarAlturaTabla,
  useConfiguracionTabla,
  type ColumnaConfigurable,
  type DefinicionTabla,
  type FiltroConfigurable,
  type OrdenTabla,
} from '@/components/table/configuracionTabla';
import { ModoTransporteBadge } from '../../components/ModoTransporteBadge';
import { contarPuntos } from '../../services/resumenViaje';
import { ESTADOS_SOLICITUD, estadoTexto } from '../../types/aprobaciones.types';
import {
  TIPOS_VIAJE,
  clasificarRelacion,
  colorEstado,
  costoViaje,
  fechaLarga,
  mxn,
  modoTransporte,
  nombreCreadorDe,
  personasInvolucradas,
  type FilaViaje,
} from './viajes.helpers';

/** Columnas que se pueden mostrar, ordenar y filtrar desde «Configurar tabla». */
const COLUMNAS: ColumnaConfigurable[] = [
  { id: 'viaje', etiqueta: 'Folio', ordenable: true, filtrable: true },
  { id: 'fecha', etiqueta: 'Creada', ordenable: true, filtrable: false },
  { id: 'actualizada', etiqueta: 'Última actualización', ordenable: true, filtrable: false, extra: true },
  { id: 'estado', etiqueta: 'Estado', ordenable: true, filtrable: true },
  { id: 'solicitante', etiqueta: 'Solicitante', ordenable: true, filtrable: true },
  { id: 'creadaPor', etiqueta: 'Creada por', ordenable: true, filtrable: true, extra: true },
  { id: 'personas', etiqueta: 'Personas', ordenable: true, filtrable: true },
  { id: 'destino', etiqueta: 'Destino', ordenable: true, filtrable: true },
  { id: 'tipo', etiqueta: 'Tipo de viaje', ordenable: true, filtrable: true, extra: true },
  { id: 'lugares', etiqueta: 'Lugares a visitar', ordenable: true, filtrable: true },
  { id: 'transporte', etiqueta: 'Transporte', ordenable: true, filtrable: true },
  { id: 'costo', etiqueta: 'Costo del viaje', ordenable: true, filtrable: false },
];

const FILTROS: FiltroConfigurable[] = [
  { id: 'transporte', etiqueta: 'Transporte' },
  { id: 'estado', etiqueta: 'Estado' },
];

const COLUMNAS_VISIBLES = [
  'viaje',
  'fecha',
  'estado',
  'solicitante',
  'personas',
  'destino',
  'lugares',
  'transporte',
  'costo',
];

const CABECEROS_SUPERIORES: GrupoCabeceroDataTable[] = [
  {
    id: 'solicitud',
    titulo: 'Solicitud',
    columnas: ['viaje', 'fecha', 'actualizada', 'estado', 'solicitante', 'creadaPor', 'personas'],
    tono: 'indigo',
  },
  {
    id: 'viaje',
    titulo: 'Viaje',
    columnas: ['destino', 'tipo', 'lugares', 'transporte', 'costo'],
    tono: 'cian',
  },
];

const CABECEROS_MEDIOS: GrupoCabeceroDataTable[] = [
  { id: 'registro', titulo: 'Registro', columnas: ['viaje', 'fecha', 'actualizada', 'estado'], tono: 'indigo' },
  { id: 'participantes', titulo: 'Participantes', columnas: ['solicitante', 'creadaPor', 'personas'], tono: 'violeta' },
  { id: 'itinerario', titulo: 'Itinerario', columnas: ['destino', 'tipo', 'lugares', 'transporte'], tono: 'cian' },
  { id: 'importe', titulo: 'Importe', columnas: ['costo'], tono: 'ambar' },
];

/** Anchos iniciales (px): fijos para que las columnas no salten mientras carga. */
const ANCHOS_COLUMNAS: Record<string, number> = {
  viaje: 120,
  fecha: 170,
  actualizada: 190,
  estado: 150,
  solicitante: 200,
  creadaPor: 180,
  personas: 120,
  destino: 220,
  tipo: 150,
  lugares: 170,
  transporte: 190,
  costo: 160,
  acciones: 120,
};

const ETIQUETA_TIPO = new Map(TIPOS_VIAJE.map((tipo) => [tipo.id, tipo.etiqueta]));

function folioDe(fila: FilaViaje): string {
  return fila.solicitud.folio ?? `#${fila.solicitud.id_solicitud}`;
}

function etiquetaTransporte(fila: FilaViaje): string {
  return modoTransporte(fila.solicitud) === 'propio' ? 'Carro propio' : 'Solicitud de transporte';
}

export interface FiltrosTablaViajes {
  buscar: string;
  transporte: string;
  estado: string;
}

export interface PaginacionServidor {
  total: number;
  pagina: { pageIndex: number; pageSize: number };
  onPagina: (pagina: { pageIndex: number; pageSize: number }) => void;
  filtros: FiltrosTablaViajes;
  onFiltros: (filtros: FiltrosTablaViajes) => void;
}

const SIN_FILTROS: FiltrosTablaViajes = { buscar: '', transporte: 'todos', estado: 'todos' };

export interface SolicitudesViajeTableProps {
  filas: FilaViaje[];
  cargando: boolean;
  titulo: string;
  subtitulo?: string;
  /** Identifica la tabla: con él se guarda la configuración de cada persona. */
  tableId: string;
  miId?: number;
  miNombre?: string;
  onVerDetalle: (idSolicitud: number) => void;
  onRefresh: () => void;
  acciones: (fila: FilaViaje) => ReactNode;
  /** Columnas visibles de inicio; por defecto las principales. */
  columnasIniciales?: string[];
  /** Orden de inicio; por defecto, las más recientes primero. */
  ordenInicial?: OrdenTabla;
  servidor?: PaginacionServidor;
}

export function SolicitudesViajeTable({
  filas,
  cargando,
  titulo,
  subtitulo,
  tableId,
  miId,
  miNombre,
  onVerDetalle,
  onRefresh,
  acciones,
  columnasIniciales = COLUMNAS_VISIBLES,
  ordenInicial,
  servidor,
}: SolicitudesViajeTableProps) {
  const definicion = useMemo<DefinicionTabla>(
    () => ({
      tableId,
      titulo,
      columnas: COLUMNAS,
      filtros: FILTROS,
      columnasVisibles: columnasIniciales,
      ordenInicial: ordenInicial ?? { campo: 'fecha', desc: true },
      alturaTabla: 460,
      tamanoPagina: 10,
      anchosColumnas: ANCHOS_COLUMNAS,
    }),
    // La definición solo depende de la tabla; las listas iniciales son constantes por página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tableId, titulo]
  );
  const { configuracion, aplicar, ajustar } = useConfiguracionTabla(definicion);
  const [configurando, setConfigurando] = useState(false);
  const [filtrosLocales, setFiltrosLocales] = useState(SIN_FILTROS);
  const enServidor = servidor !== undefined;
  const filtros = servidor?.filtros ?? filtrosLocales;
  const { buscar, transporte, estado } = filtros;
  const cambiarFiltros = (cambio: Partial<FiltrosTablaViajes>) =>
    (servidor?.onFiltros ?? setFiltrosLocales)({ ...filtros, ...cambio });

  const visibles = useMemo(
    () => new Set(configuracion.columnasVisibles),
    [configuracion.columnasVisibles]
  );
  const ordenables = useMemo(
    () => new Set(configuracion.columnasOrdenables),
    [configuracion.columnasOrdenables]
  );

  const filasFiltradas = useMemo(() => {
    if (enServidor) return filas;
    const termino = buscar.trim().toLocaleLowerCase('es');
    return filas.filter((fila) => {
      if (transporte !== 'todos' && modoTransporte(fila.solicitud) !== transporte) return false;
      if (estado !== 'todos' && fila.solicitud.estado !== estado) return false;
      if (!termino) return true;
      return [
        folioDe(fila),
        fila.resumen.destino,
        fila.solicitud.persona_solicitante,
        fila.solicitud.persona_viajera,
        nombreCreadorDe(fila.solicitud, miId, miNombre),
      ].some((texto) => texto?.toLocaleLowerCase('es').includes(termino));
    });
  }, [enServidor, filas, buscar, transporte, estado, miId, miNombre]);

  const opcionesEstado = useMemo(
    () => [
      { value: 'todos', label: 'Todos los estados' },
      ...(enServidor ? ESTADOS_SOLICITUD : [...new Set(filas.map((fila) => fila.solicitud.estado))]).map((valor) => ({
        value: valor,
        label: estadoTexto(valor),
      })),
    ],
    [enServidor, filas]
  );

  const columnas = useMemo<ColumnDef<FilaViaje>[]>(() => {
    const definidas: ColumnDef<FilaViaje>[] = [
      {
        id: 'viaje',
        header: 'Folio',
        accessorFn: folioDe,
        cell: ({ row }) => <span className="font-medium">{folioDe(row.original)}</span>,
      },
      {
        id: 'fecha',
        header: 'Creada',
        accessorFn: (fila) => fila.solicitud.fecha_creacion,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {fechaLarga(row.original.solicitud.fecha_creacion)}
          </span>
        ),
      },
      {
        id: 'actualizada',
        header: 'Última actualización',
        accessorFn: (fila) => fila.solicitud.fecha_modificacion || fila.solicitud.fecha_creacion,
        cell: ({ getValue }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {fechaLarga(getValue<string>())}
          </span>
        ),
      },
      {
        id: 'estado',
        header: 'Estado',
        accessorFn: (fila) => estadoTexto(fila.solicitud.estado),
        cell: ({ row }) => {
          const valor = row.original.solicitud.estado;
          const color = colorEstado(valor);
          return (
            <span
              className="inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold"
              style={{ borderColor: color, color, backgroundColor: `${color}15` }}
            >
              {estadoTexto(valor)}
            </span>
          );
        },
      },
      {
        id: 'solicitante',
        header: 'Solicitante',
        accessorFn: (fila) =>
          fila.solicitud.persona_solicitante?.trim() || nombreCreadorDe(fila.solicitud, miId, miNombre),
        cell: ({ row, getValue }) => {
          const solicitante = getValue<string>();
          const viajero = row.original.solicitud.persona_viajera?.trim() || solicitante;
          if (solicitante === viajero) {
            return <span className="text-xs">{solicitante}</span>;
          }
          return (
            <div className="flex flex-col gap-0.5 text-xs">
              <span>
                <span className="text-muted-foreground">Creador: </span>
                <span className="font-medium">{solicitante}</span>
              </span>
              <span>
                <span className="text-muted-foreground">Viajero: </span>
                <span className="font-medium">{viajero}</span>
              </span>
            </div>
          );
        },
      },
      {
        id: 'creadaPor',
        header: 'Creada por',
        accessorFn: (fila) => nombreCreadorDe(fila.solicitud, miId, miNombre),
        cell: ({ getValue }) => <span className="text-xs">{getValue<string>()}</span>,
      },
      {
        id: 'personas',
        header: () => <div className="text-center">Personas</div>,
        accessorFn: (fila) => personasInvolucradas(fila.solicitud),
        cell: ({ getValue }) => (
          <div className="text-center text-sm font-medium tabular-nums">{getValue<number>()}</div>
        ),
      },
      {
        id: 'destino',
        header: 'Destino',
        accessorFn: (fila) => fila.resumen.destino ?? '',
        cell: ({ row }) => {
          const distintivos = clasificarRelacion(row.original.solicitud, row.original.resumen, miId, miNombre);
          return (
            <div className="flex flex-col gap-1">
              <span className="font-medium">{row.original.resumen.destino ?? 'Destino por confirmar'}</span>
              {distintivos.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {distintivos.map((d) => (
                    <Badge key={d.clave} variant="outline" className="text-[10px]">{d.texto}</Badge>
                  ))}
                </div>
              ) : null}
            </div>
          );
        },
      },
      {
        id: 'tipo',
        header: 'Tipo de viaje',
        accessorFn: (fila) => ETIQUETA_TIPO.get(fila.resumen.tipoViaje) ?? fila.resumen.tipoViaje,
        cell: ({ getValue }) => <span className="text-xs">{getValue<string>()}</span>,
      },
      {
        id: 'lugares',
        header: () => <div className="text-center">Lugares a visitar</div>,
        accessorFn: (fila) => fila.solicitud.num_puntos ?? contarPuntos(fila.solicitud.datos),
        cell: ({ getValue }) => (
          <div className="text-center text-sm font-medium tabular-nums">{getValue<number>()}</div>
        ),
      },
      {
        id: 'transporte',
        header: 'Transporte',
        accessorFn: etiquetaTransporte,
        cell: ({ row }) => <ModoTransporteBadge modo={modoTransporte(row.original.solicitud)} />,
      },
      {
        id: 'costo',
        header: () => <div className="text-right">Costo del viaje</div>,
        accessorFn: (fila) => costoViaje(fila.solicitud) ?? 0,
        cell: ({ row }) => {
          const costo = costoViaje(row.original.solicitud);
          return (
            <div className="text-right text-sm font-medium tabular-nums">
              {costo !== null ? mxn(costo) : '—'}
            </div>
          );
        },
      },
    ];

    return [
      ...definidas.map((columna) => ({
        ...columna,
        enableSorting: !enServidor && ordenables.has(String(columna.id)),
      })),
      {
        id: 'acciones',
        header: () => <div className="text-right">Acción</div>,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1" onClick={(evento) => evento.stopPropagation()}>
            {acciones(row.original)}
          </div>
        ),
      },
    ];
  }, [miId, miNombre, acciones, ordenables, enServidor]);

  const visibilidad = useMemo(
    () => Object.fromEntries([...COLUMNAS.map((c) => [c.id, visibles.has(c.id)]), ['acciones', true]]),
    [visibles]
  );

  const columnasFiltrables = useMemo(
    () => configuracion.columnasFiltrables.filter((id) => visibles.has(id)),
    [configuracion.columnasFiltrables, visibles]
  );

  const ordenTabla = useMemo(
    () => [{ id: configuracion.ordenInicial.campo, desc: configuracion.ordenInicial.desc }],
    [configuracion.ordenInicial.campo, configuracion.ordenInicial.desc]
  );

  const hayFiltros = buscar.trim() !== '' || transporte !== 'todos' || estado !== 'todos';

  const aplicarConfiguracion = (nueva: typeof configuracion) => {
    aplicar(nueva);
    cambiarFiltros({
      ...(nueva.filtrosVisibles.includes('transporte') ? {} : { transporte: 'todos' }),
      ...(nueva.filtrosVisibles.includes('estado') ? {} : { estado: 'todos' }),
    });
    setConfigurando(false);
  };

  return (
    <>
      <DataTable
        columns={columnas}
        data={filasFiltradas}
        title={titulo}
        subtitle={subtitulo ?? `Total: ${servidor?.total ?? filas.length}`}
        toolbar={{
          search: {
            value: buscar,
            onValueChange: (valor) => cambiarFiltros({ buscar: valor }),
            placeholder: 'Buscar por folio, destino o persona…',
            ariaLabel: `Buscar en ${titulo.toLocaleLowerCase('es')}`,
          },
          comboboxes: [
            {
              id: 'transporte',
              label: 'Filtrar por transporte',
              value: transporte,
              onValueChange: (valor: string) => cambiarFiltros({ transporte: valor }),
              options: [
                { value: 'todos', label: 'Todo transporte' },
                { value: 'propio', label: 'Carro propio' },
                { value: 'solicitado', label: 'Solicitud de transporte' },
              ],
              placeholder: 'Transporte',
              className: 'w-[180px]',
            },
            {
              id: 'estado',
              label: 'Filtrar por estado',
              value: estado,
              onValueChange: (valor: string) => cambiarFiltros({ estado: valor }),
              options: opcionesEstado,
              placeholder: 'Estado',
              className: 'w-[170px]',
            },
          ].filter((combobox) => configuracion.filtrosVisibles.includes(combobox.id)),
          showClear: hayFiltros,
          onClear: () => cambiarFiltros(SIN_FILTROS),
        }}
        extraExtracabeceros={
          configuracion.mostrarCabeceras ? filtrarCabeceros(CABECEROS_SUPERIORES, visibles) : undefined
        }
        extraCabeceros={
          configuracion.mostrarCabeceras ? filtrarCabeceros(CABECEROS_MEDIOS, visibles) : undefined
        }
        columnVisibilityState={visibilidad}
        filterableColumns={enServidor ? undefined : columnasFiltrables}
        filterTableId={`${tableId}.columnas`}
        initialSorting={enServidor ? undefined : ordenTabla}
        pagination
        pageSize={servidor?.pagina.pageSize ?? configuracion.tamanoPagina}
        {...(servidor
          ? {
              manualPagination: true,
              manualSorting: true,
              manualFiltering: true,
              totalCount: servidor.total,
              paginationState: servidor.pagina,
              onPaginationChange: servidor.onPagina,
            }
          : {})}
        onPageSizeChange={(tamanoPagina) => ajustar({ tamanoPagina })}
        height={configuracion.alturaTabla ?? undefined}
        onHeightChange={(altura) => ajustar({ alturaTabla: limitarAlturaTabla(altura) })}
        columnWidths={configuracion.anchosColumnas}
        fitColumnsToWidth={!configuracion.anchosAjustados}
        onColumnWidthsChange={(anchosColumnas) => ajustar({ anchosColumnas })}
        loading={cargando}
        showRefreshButton
        onRefresh={onRefresh}
        onConfigureTable={() => setConfigurando(true)}
        configureTableLabel="Configurar tabla"
        collapsible={false}
        rowTestId={(fila) => `viaje-${fila.solicitud.id_solicitud}`}
        onRowClick={(fila) => onVerDetalle(fila.solicitud.id_solicitud)}
      />

      {configurando && (
        <ConfiguracionTablaDialog
          definicion={definicion}
          initial={configuracion}
          onAplicar={aplicarConfiguracion}
          onCerrar={() => setConfigurando(false)}
        />
      )}
    </>
  );
}
