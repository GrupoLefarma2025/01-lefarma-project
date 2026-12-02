import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { DataTable, type GrupoCabeceroDataTable } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/EmptyState';
import { filtrosColumnaAConsulta } from '@/components/ui/data-table-source/filtrosColumna';
import type { DataTableSource, FiltroConsulta } from '@/components/ui/data-table-source/types';
import type { ColumnFilter, ColumnFilterConfig } from '@/types/table.types';
import { ConfiguracionTablaDialog } from './ConfiguracionTablaDialog';
import {
  filtrarCabeceros,
  limitarAlturaTabla,
  useConfiguracionTabla,
  type ConfiguracionTabla,
  type DefinicionTabla,
} from './configuracionTabla';
import { SIN_FILTRO, type FiltroBarraServidor } from './filtrosTablaServidor';

export interface TablaServidorProps {
  /** Columnas, filtros, orden y medidas iniciales; con su `tableId` se guarda lo que ajuste cada persona. */
  definicion: DefinicionTabla;
  /** Fuente del motor de consultas (`POST /api/consultas/{fuente}`). */
  fuente: string;
  busqueda: { placeholder: string; ariaLabel: string };
  filtrosBarra?: FiltroBarraServidor[];
  cabecerosSuperiores?: GrupoCabeceroDataTable[];
  cabecerosMedios?: GrupoCabeceroDataTable[];
  /** Tipo de filtro del encabezado para columnas que no son texto libre. */
  tiposFiltro?: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>>;
  /** Columnas del servidor que nunca se muestran (ids, colores…). */
  columnasTecnicas?: string[];
  renderers?: DataTableSource['renderers'];
  acciones?: DataTableSource['acciones'];
  accionesExtra?: DataTableSource['accionesExtra'];
  columnasExtra?: DataTableSource['columnasExtra'];
  /** Cambiarlo vuelve a pedir los datos (después de guardar o eliminar). */
  refreshKey?: unknown;
  vacio: { icono: ReactNode; titulo: string; descripcion: string };
  onTotalChange?: (total: number) => void;
}

/**
 * DataTable que pide todo al servidor con la configuración por persona: buscador, filtros de la
 * barra y de los encabezados, cabeceras agrupadas, columnas visibles, orden, altura, anchos,
 * paginado y «Configurar tabla» con restablecer.
 */
export function TablaServidor({
  definicion,
  fuente,
  busqueda,
  filtrosBarra = [],
  cabecerosSuperiores,
  cabecerosMedios,
  tiposFiltro,
  columnasTecnicas = [],
  renderers,
  acciones,
  accionesExtra,
  columnasExtra,
  refreshKey,
  vacio,
  onTotalChange,
}: TablaServidorProps) {
  const { configuracion, aplicar, ajustar } = useConfiguracionTabla(definicion);
  const [configurando, setConfigurando] = useState(false);
  const [buscar, setBuscar] = useState('');
  const [buscarDebounced, setBuscarDebounced] = useState('');
  const [valoresBarra, setValoresBarra] = useState<Record<string, string>>({});
  const [filtrosColumna, setFiltrosColumna] = useState<ColumnFilter[]>([]);
  const [recargas, setRecargas] = useState(0);
  // Texto estable: cambia solo cuando la página recarga o se pulsa «Actualizar».
  const claveRecarga = `${String(refreshKey ?? '')}|${recargas}`;

  useEffect(() => {
    const temporizador = setTimeout(() => setBuscarDebounced(buscar.trim()), 350);
    return () => clearTimeout(temporizador);
  }, [buscar]);

  const visibles = useMemo(
    () => new Set(configuracion.columnasVisibles),
    [configuracion.columnasVisibles]
  );

  const visibilidad = useMemo(
    () =>
      Object.fromEntries([
        ...definicion.columnas.map((columna) => [columna.id, visibles.has(columna.id)]),
        ...columnasTecnicas.map((id) => [id, false]),
      ]),
    [definicion.columnas, columnasTecnicas, visibles]
  );

  const columnasFiltrables = useMemo(
    () => configuracion.columnasFiltrables.filter((id) => visibles.has(id)),
    [configuracion.columnasFiltrables, visibles]
  );

  const columnasNoOrdenables = useMemo(
    () =>
      definicion.columnas
        .filter((columna) => !configuracion.columnasOrdenables.includes(columna.id))
        .map((columna) => columna.id),
    [definicion.columnas, configuracion.columnasOrdenables]
  );

  const barraVisible = filtrosBarra.filter((filtro) =>
    configuracion.filtrosVisibles.includes(filtro.id)
  );
  const valorBarra = (id: string) => valoresBarra[id] ?? SIN_FILTRO;

  const filtros = useMemo(() => {
    const lista: FiltroConsulta[] = [];
    for (const filtro of filtrosBarra) {
      const valor = valoresBarra[filtro.id] ?? SIN_FILTRO;
      if (valor !== SIN_FILTRO) lista.push(...filtro.aFiltros(valor));
    }
    const permitidas = new Set(columnasFiltrables);
    lista.push(
      ...filtrosColumnaAConsulta(filtrosColumna.filter((filtro) => permitidas.has(filtro.columnId)))
    );
    return lista;
  }, [filtrosBarra, valoresBarra, filtrosColumna, columnasFiltrables]);

  const hayFiltros =
    buscar.trim() !== '' || Object.values(valoresBarra).some((valor) => valor !== SIN_FILTRO);

  const aplicarConfiguracion = (nueva: ConfiguracionTabla) => {
    aplicar(nueva);
    // Un filtro que se oculta deja de filtrar.
    setValoresBarra((actuales) =>
      Object.fromEntries(
        Object.entries(actuales).filter(([id]) => nueva.filtrosVisibles.includes(id))
      )
    );
    setConfigurando(false);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <DataTable
        toolbar={{
          search: {
            value: buscar,
            onValueChange: setBuscar,
            placeholder: busqueda.placeholder,
            ariaLabel: busqueda.ariaLabel,
          },
          comboboxes: barraVisible.map((filtro) => {
            const comun = {
              id: filtro.id,
              label: filtro.label,
              value: valorBarra(filtro.id),
              onValueChange: (valor: string) =>
                setValoresBarra((actuales) => ({ ...actuales, [filtro.id]: valor })),
              placeholder: filtro.placeholder,
              className: filtro.className,
            };
            return filtro.cargarOpciones
              ? { ...comun, loadOptions: filtro.cargarOpciones, refreshKey: claveRecarga }
              : { ...comun, options: filtro.opciones ?? [] };
          }),
          showClear: hayFiltros,
          onClear: () => {
            setBuscar('');
            setValoresBarra({});
          },
        }}
        source={{
          fuente,
          buscar: buscarDebounced,
          filtros,
          orden: [configuracion.ordenInicial],
          columnasNoOrdenables,
          tamano: configuracion.tamanoPagina,
          refreshKey: claveRecarga,
          renderers,
          acciones,
          accionesExtra,
          columnasExtra,
        }}
        onTotalChange={onTotalChange}
        extraExtracabeceros={
          configuracion.mostrarCabeceras && cabecerosSuperiores
            ? filtrarCabeceros(cabecerosSuperiores, visibles)
            : undefined
        }
        extraCabeceros={
          configuracion.mostrarCabeceras && cabecerosMedios
            ? filtrarCabeceros(cabecerosMedios, visibles)
            : undefined
        }
        columnVisibilityState={visibilidad}
        filterableColumns={columnasFiltrables}
        columnFilterTypes={tiposFiltro}
        filterTableId={`${definicion.tableId}.columnas`}
        onColumnFiltersChange={setFiltrosColumna}
        height={configuracion.alturaTabla ?? undefined}
        onHeightChange={(altura) => ajustar({ alturaTabla: limitarAlturaTabla(altura) })}
        onPageSizeChange={(tamanoPagina) => ajustar({ tamanoPagina })}
        columnWidths={configuracion.anchosColumnas}
        fitColumnsToWidth={!configuracion.anchosAjustados}
        onColumnWidthsChange={(anchosColumnas) => ajustar({ anchosColumnas })}
        showRowCount
        showRefreshButton
        onRefresh={() => setRecargas((actual) => actual + 1)}
        onConfigureTable={() => setConfigurando(true)}
        configureTableLabel="Configurar tabla"
        collapsible={false}
        emptyState={
          <EmptyState
            icon={vacio.icono}
            title={hayFiltros ? 'Sin resultados' : vacio.titulo}
            description={
              hayFiltros ? 'Ajusta o limpia los filtros para ver más resultados.' : vacio.descripcion
            }
          />
        }
        className="rounded-none border-0 shadow-none"
      />

      {configurando && (
        <ConfiguracionTablaDialog
          definicion={definicion}
          initial={configuracion}
          onAplicar={aplicarConfiguracion}
          onCerrar={() => setConfigurando(false)}
        />
      )}
    </div>
  );
}

/** Insignia Activo/Inactivo con los colores de los catálogos. */
export function BadgeEstado({ activo, femenino = false }: { activo: boolean; femenino?: boolean }) {
  const texto = activo ? (femenino ? 'Activa' : 'Activo') : femenino ? 'Inactiva' : 'Inactivo';
  return (
    <Badge
      variant="outline"
      className={
        activo
          ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
          : 'border-border text-muted-foreground'
      }
    >
      {texto}
    </Badge>
  );
}

/** Sí/No para columnas booleanas que no son el estado del registro. */
export function BadgeSiNo({ valor }: { valor: boolean }) {
  return (
    <Badge
      variant="outline"
      className={
        valor
          ? 'border-sky-500/40 text-sky-600 dark:text-sky-400'
          : 'border-border text-muted-foreground'
      }
    >
      {valor ? 'Sí' : 'No'}
    </Badge>
  );
}
