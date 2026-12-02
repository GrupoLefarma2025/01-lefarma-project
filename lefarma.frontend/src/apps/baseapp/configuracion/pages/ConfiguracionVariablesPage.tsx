import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Boxes,
  Braces,
  ChevronDown,
  Code2,
  Copy,
  Database,
  Eye,
  KeyRound,
  Plus,
  RefreshCw,
  Server,
  Settings2,
  SlidersHorizontal,
  SquareTerminal,
} from 'lucide-react';
import { toast } from 'sonner';
import { usePageTitle } from '@/hooks/usePageTitle';
import { usePermissionVersion } from '@/utils/permissions';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DataTable, type ColumnDef, type GrupoCabeceroDataTable } from '@/components/ui/data-table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/ui/EmptyState';
import type { FilaConsulta, FiltroConsulta } from '@/components/ui/data-table-source/types';
import type { ColumnFilter } from '@/types/table.types';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  desactivarVariable,
  listarModulos,
  listarNamespaces,
  reactivarVariable,
} from '../services/configuracionAdminApi';
import {
  DESTINOS,
  PERMISOS_CONFIGURACION,
  TIPOS_DATO,
  type ModuloConfig,
  type VariableConfiguracion,
} from '../types';
import {
  claveOperacionEstado,
  esCancelado,
  esConflicto,
  esErrorReintentable,
  formatearFecha,
  mensajeError,
  namespaceDeClave,
  nuevoIdOperacion,
  tienePermiso,
  tipoDatoBackend,
} from '../utils';
import { colorDeModulo, colorTextoContraste } from '../colores';
import { variableDesdeFila } from '../variablesDesdeFila';
import { VariableEditorDialog } from '../components/VariableEditorDialog';
import { HistoryDialog } from '../components/HistoryDialog';
import { IntegracionesPanel } from '../components/IntegracionesPanel';
import { ModulosPanel } from '../components/ModulosPanel';
import { TipoVariable } from '../components/TipoVariable';
import { ValorVariable } from '../components/ValorVariable';
import { DestinosVariable } from '../components/DestinosVariable';
import { ConfiguracionTablaDialog } from '@/components/table/ConfiguracionTablaDialog';
import { filtrarCabeceros } from '@/components/table/configuracionTabla';
import {
  CAMPOS_ORDEN_COLUMNAS,
  COLUMNAS_CONFIGURABLES,
  COLUMNAS_TECNICAS,
  DEFINICION_TABLA_VARIABLES,
  TIPOS_FILTRO_COLUMNAS,
  cargarConfiguracionTabla,
  filtrosDeColumnas,
  guardarConfiguracionTabla,
  limitarAlturaTabla,
  type ConfiguracionTablaServidor,
} from '../configuracionTabla';
import {
  copiarAlPortapapeles,
  etiquetaLenguajeApi,
  generarSnippet,
  lenguajeApiPredeterminado,
  opcionesLenguajeApi,
  opcionesSnippet,
  type LenguajeApi,
  type SnippetCodigo,
} from '../snippets';

type FiltroActivo = 'todos' | 'activas' | 'inactivas';
type FiltroActualizado = 'todos' | 'hoy' | '7d' | '30d';

const CABECEROS_SUPERIORES: GrupoCabeceroDataTable[] = [
  {
    id: 'definicion',
    titulo: 'Definición',
    columnas: ['nombre', 'clave', 'descripcion', 'modulo', 'namespace', 'tipoDato'],
    tono: 'indigo',
  },
  {
    id: 'operacion',
    titulo: 'Operación',
    columnas: ['valor', 'activo', 'destinos'],
    tono: 'ambar',
  },
];

const CABECEROS_MEDIOS: GrupoCabeceroDataTable[] = [
  {
    id: 'identificacion',
    titulo: 'Identificación',
    columnas: ['nombre', 'clave', 'descripcion'],
    tono: 'indigo',
  },
  {
    id: 'clasificacion',
    titulo: 'Clasificación',
    columnas: ['modulo', 'namespace', 'tipoDato'],
    tono: 'cian',
  },
  {
    id: 'estado',
    titulo: 'Estado',
    columnas: ['valor', 'activo'],
    tono: 'ambar',
  },
  {
    id: 'disponibilidad',
    titulo: 'Disponibilidad',
    columnas: ['destinos'],
    tono: 'esmeralda',
  },
];

const ICONO_SNIPPET: Record<SnippetCodigo, typeof Code2> = {
  frontend: Code2,
  console: SquareTerminal,
  backend: Server,
  sql: Database,
  api: Braces,
};

const NOMBRE_SNIPPET: Record<SnippetCodigo, string> = {
  frontend: 'frontend',
  console: 'consola',
  backend: 'backend',
  sql: 'SQL',
  api: 'API externa',
};

interface SnippetVisible {
  variable: VariableConfiguracion;
  tipo: SnippetCodigo;
  codigo: string;
  lenguaje?: LenguajeApi;
}

export function ConfiguracionVariablesPage() {
  usePageTitle('Configuración');
  usePermissionVersion();

  const puedeCrear = tienePermiso(PERMISOS_CONFIGURACION.crear);
  const puedeActualizar = tienePermiso(PERMISOS_CONFIGURACION.actualizar);
  const puedeHistorial = tienePermiso(PERMISOS_CONFIGURACION.historial);
  const puedeRestaurar = tienePermiso(PERMISOS_CONFIGURACION.restaurar);
  const puedeApiKeys = tienePermiso(PERMISOS_CONFIGURACION.apiKeys);

  const [buscar, setBuscar] = useState('');
  const [buscarDebounced, setBuscarDebounced] = useState('');
  const [namespaceFiltro, setNamespaceFiltro] = useState('todos');
  const [moduloFiltro, setModuloFiltro] = useState('todos');
  const [tipo, setTipo] = useState('todos');
  const [destino, setDestino] = useState('todos');
  const [activo, setActivo] = useState<FiltroActivo>('todos');
  const [actualizadoFiltro, setActualizadoFiltro] = useState<FiltroActualizado>('todos');
  const [refreshKey, setRefreshKey] = useState(0);
  const [tabActiva, setTabActiva] = useState('variables');
  const [configuracionTabla, setConfiguracionTabla] = useState<ConfiguracionTablaServidor>(() =>
    cargarConfiguracionTabla()
  );
  const [configuracionAbierta, setConfiguracionAbierta] = useState(false);
  const [filtrosColumna, setFiltrosColumna] = useState<ColumnFilter[]>([]);

  const [totalVariables, setTotalVariables] = useState(0);

  const [modulos, setModulos] = useState<ModuloConfig[]>([]);
  const [cargandoModulos, setCargandoModulos] = useState(true);

  const [editor, setEditor] = useState<{ variable: VariableConfiguracion | null } | null>(null);
  const [historialVariable, setHistorialVariable] = useState<VariableConfiguracion | null>(null);
  const [snippetVisible, setSnippetVisible] = useState<SnippetVisible | null>(null);

  const [estadoPendiente, setEstadoPendiente] = useState<VariableConfiguracion | null>(null);
  const [procesandoEstado, setProcesandoEstado] = useState<number | null>(null);
  const operacionesRef = useRef<Record<string, string>>({});

  useEffect(() => {
    const temporizador = setTimeout(() => setBuscarDebounced(buscar.trim()), 350);
    return () => clearTimeout(temporizador);
  }, [buscar]);

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      setCargandoModulos(true);
      try {
        const datos = await listarModulos(undefined, controller.signal);
        setModulos(datos);
      } catch (err) {
        if (esCancelado(err)) return;
        toast.error(mensajeError(err, 'No se pudieron cargar los módulos.'));
      } finally {
        if (!controller.signal.aborted) setCargandoModulos(false);
      }
    })();

    return () => controller.abort();
  }, [refreshKey]);

  const recargar = useCallback(() => {
    setRefreshKey((actual) => actual + 1);
  }, []);

  const cargarOpcionesNamespace = useCallback(async (signal: AbortSignal) => {
    const valores = await listarNamespaces(signal);
    return [
      { value: 'todos', label: 'Todos los namespaces' },
      ...valores.map((valor) => ({ value: valor, label: valor })),
    ];
  }, []);

  const hayFiltros =
    buscar.trim() !== '' ||
    namespaceFiltro !== 'todos' ||
    moduloFiltro !== 'todos' ||
    tipo !== 'todos' ||
    destino !== 'todos' ||
    activo !== 'todos' ||
    actualizadoFiltro !== 'todos';

  const moduloGlobal = modulos.find((modulo) => modulo.clave === 'global') ?? null;
  const modulosPorId = new Map(modulos.map((modulo) => [modulo.idModulo, modulo]));

  const moduloDeVariable = (variable: VariableConfiguracion): ModuloConfig | null =>
    variable.idModulo != null ? (modulosPorId.get(variable.idModulo) ?? null) : moduloGlobal;

  const desdeActualizado = useMemo(() => {
    if (actualizadoFiltro === 'todos') return null;
    const limite = new Date();
    if (actualizadoFiltro === 'hoy') {
      limite.setHours(0, 0, 0, 0);
    } else {
      limite.setDate(limite.getDate() - (actualizadoFiltro === '7d' ? 7 : 30));
    }
    return limite.toISOString();
  }, [actualizadoFiltro]);

  const limpiarFiltros = () => {
    setBuscar('');
    setNamespaceFiltro('todos');
    setModuloFiltro('todos');
    setTipo('todos');
    setDestino('todos');
    setActivo('todos');
    setActualizadoFiltro('todos');
  };

  const columnasVisiblesConfig = useMemo(
    () => new Set(configuracionTabla.columnasVisibles),
    [configuracionTabla.columnasVisibles]
  );

  const visibilidadTabla = useMemo(() => {
    const visibilidad: Record<string, boolean> = {};
    for (const columna of COLUMNAS_CONFIGURABLES) {
      visibilidad[columna.id] = columnasVisiblesConfig.has(columna.id);
    }
    for (const columna of COLUMNAS_TECNICAS) {
      visibilidad[columna] = false;
    }
    return visibilidad;
  }, [columnasVisiblesConfig]);

  const columnasFiltrables = useMemo(
    () => configuracionTabla.columnasFiltrables.filter((id) => columnasVisiblesConfig.has(id)),
    [columnasVisiblesConfig, configuracionTabla.columnasFiltrables]
  );

  const columnasNoOrdenables = useMemo(
    () =>
      COLUMNAS_CONFIGURABLES.filter(
        (columna) => !configuracionTabla.columnasOrdenables.includes(columna.id)
      ).map((columna) => columna.id),
    [configuracionTabla.columnasOrdenables]
  );

  const filtrosColumnasServidor = useMemo(() => {
    const permitidas = new Set(columnasFiltrables);
    return filtrosDeColumnas(
      filtrosColumna.filter((filtro) => permitidas.has(filtro.columnId))
    );
  }, [columnasFiltrables, filtrosColumna]);

  const filtrosVariables: FiltroConsulta[] = [];
  if (tipo !== 'todos') {
    filtrosVariables.push({ campo: 'tipoDato', op: 'eq', valor: tipoDatoBackend(tipo) });
  }
  if (destino !== 'todos') {
    const destinoSeleccionado = DESTINOS.find((opcion) => opcion.clave === destino);
    if (destinoSeleccionado) {
      filtrosVariables.push({ campo: destinoSeleccionado.campo, op: 'eq', valor: true });
    }
  }
  if (activo !== 'todos') {
    filtrosVariables.push({ campo: 'activo', op: 'eq', valor: activo === 'activas' });
  }
  if (namespaceFiltro !== 'todos') {
    filtrosVariables.push({ campo: 'namespace', op: 'eq', valor: namespaceFiltro });
  }
  if (moduloFiltro !== 'todos') {
    const idModulo = Number(moduloFiltro);
    if (Number.isFinite(idModulo)) {
      filtrosVariables.push({ campo: 'idModulo', op: 'eq', valor: idModulo });
    }
  }
  if (desdeActualizado) {
    filtrosVariables.push({
      campo: 'fechaModificacion',
      op: 'gte',
      valor: desdeActualizado,
    });
  }
  filtrosVariables.push(...filtrosColumnasServidor);

  const cabecerasSuperioresVisibles = useMemo(
    () =>
      configuracionTabla.mostrarCabeceras
        ? filtrarCabeceros(CABECEROS_SUPERIORES, columnasVisiblesConfig)
        : undefined,
    [configuracionTabla.mostrarCabeceras, columnasVisiblesConfig]
  );

  const cabecerasMediasVisibles = useMemo(
    () =>
      configuracionTabla.mostrarCabeceras
        ? filtrarCabeceros(CABECEROS_MEDIOS, columnasVisiblesConfig)
        : undefined,
    [configuracionTabla.mostrarCabeceras, columnasVisiblesConfig]
  );

  const aplicarConfiguracionTabla = (nueva: ConfiguracionTablaServidor) => {
    setConfiguracionTabla(nueva);
    guardarConfiguracionTabla(nueva);
    if (!nueva.filtrosVisibles.includes('namespace')) setNamespaceFiltro('todos');
    if (!nueva.filtrosVisibles.includes('modulo')) setModuloFiltro('todos');
    if (!nueva.filtrosVisibles.includes('tipo')) setTipo('todos');
    if (!nueva.filtrosVisibles.includes('destino')) setDestino('todos');
    if (!nueva.filtrosVisibles.includes('estado')) setActivo('todos');
    if (!nueva.filtrosVisibles.includes('actualizado')) setActualizadoFiltro('todos');
    setConfiguracionAbierta(false);
  };

  // Lo que la persona ajusta directo en la tabla (altura, filas por página) se guarda al instante.
  const guardarAjusteTabla = (cambio: Partial<ConfiguracionTablaServidor>) => {
    const nueva = { ...configuracionTabla, ...cambio };
    setConfiguracionTabla(nueva);
    guardarConfiguracionTabla(nueva);
  };

  const abrirCrear = () => {
    if (!puedeCrear) return;
    setEditor({ variable: null });
  };

  const abrirEditar = (variable: VariableConfiguracion) => {
    if (!puedeActualizar) return;
    setEditor({ variable });
  };

  const abrirHistorial = (variable: VariableConfiguracion) => {
    if (!puedeHistorial) return;
    setHistorialVariable(variable);
  };

  const cambiarLenguajeSnippet = (lenguaje: LenguajeApi) => {
    setSnippetVisible((actual) => {
      if (!actual || actual.tipo !== 'api') return actual;
      return {
        ...actual,
        lenguaje,
        codigo: generarSnippet(actual.variable, 'api', lenguaje),
      };
    });
  };

  const copiarSnippetVisible = async () => {
    if (!snippetVisible) return;
    const copiado = await copiarAlPortapapeles(snippetVisible.codigo);
    if (copiado) {
      toast.success('Código copiado al portapapeles.');
    } else {
      toast.error('El navegador bloqueó el portapapeles.', {
        description: 'Selecciona el texto del cuadro y cópialo manualmente.',
      });
    }
  };

  const abrirSnippet = useCallback((variable: VariableConfiguracion, tipo: SnippetCodigo) => {
    const lenguaje = tipo === 'api' ? lenguajeApiPredeterminado(variable) : undefined;
    setSnippetVisible({
      variable,
      tipo,
      codigo: generarSnippet(variable, tipo, lenguaje),
      lenguaje,
    });
  }, []);

  const copiarCodigo = useCallback(
    async (variable: VariableConfiguracion, tipo: SnippetCodigo) => {
      const lenguaje = tipo === 'api' ? lenguajeApiPredeterminado(variable) : undefined;
      const codigo = generarSnippet(variable, tipo, lenguaje);
      const copiado = await copiarAlPortapapeles(codigo);

      if (copiado) {
        toast.success(`Código ${NOMBRE_SNIPPET[tipo]} copiado al portapapeles.`);
        return;
      }

      toast.error('El navegador bloqueó el portapapeles.', {
        description: 'Puedes abrir el código y copiarlo manualmente.',
        action: {
          label: 'Ver código',
          onClick: () => abrirSnippet(variable, tipo),
        },
      });
    },
    [abrirSnippet]
  );

  const cerrarPorConflicto = () => {
    setEditor(null);
    setHistorialVariable(null);
    recargar();
  };

  const cambiarEstado = async (variable: VariableConfiguracion) => {
    if (procesandoEstado !== null) return;

    const accion = variable.activo ? 'desactivar' : 'reactivar';
    const claveOperacion = claveOperacionEstado(accion, variable.idVariable);
    const idOperacion = operacionesRef.current[claveOperacion] ?? nuevoIdOperacion();
    operacionesRef.current[claveOperacion] = idOperacion;

    setProcesandoEstado(variable.idVariable);

    try {
      const payload = { versionEsperada: variable.version, idOperacion };
      if (variable.activo) {
        await desactivarVariable(variable.idVariable, payload);
      } else {
        await reactivarVariable(variable.idVariable, payload);
      }

      delete operacionesRef.current[claveOperacion];
      setEstadoPendiente(null);
      toast.success(variable.activo ? 'Variable desactivada.' : 'Variable reactivada.', {
        description: variable.activo
          ? 'Los consumidores dejarán de recibirla.'
          : 'Volverá a entregarse a sus destinos.',
      });
      recargar();
    } catch (err) {
      if (esCancelado(err)) return;

      if (esConflicto(err)) {
        delete operacionesRef.current[claveOperacion];
        setEstadoPendiente(null);
        toast.error('Otra persona modificó esta variable.', {
          description: 'Se recargaron los datos con la versión más reciente.',
        });
        recargar();
        return;
      }

      const mensaje = mensajeError(err, 'No se pudo cambiar el estado de la variable.');
      if (esErrorReintentable(err)) {
        toast.error(mensaje, {
          description:
            'Pudo ser un timeout. Reintenta: se reutilizará el mismo identificador de operación.',
        });
      } else {
        delete operacionesRef.current[claveOperacion];
        toast.error(mensaje);
      }
    } finally {
      setProcesandoEstado(null);
    }
  };

  const renderersVariables = {
    nombre: (fila: FilaConsulta) => {
      const variable = variableDesdeFila(fila);
      return (
        <div className="flex min-w-[220px] flex-col gap-0.5">
          <span className="text-sm font-medium">{variable.nombre}</span>
          <code className="w-fit rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {variable.clave}
          </code>
          {variable.descripcion && (
            <span className="line-clamp-1 max-w-[320px] text-[11px] text-muted-foreground">
              {variable.descripcion}
            </span>
          )}
        </div>
      );
    },
    modulo: (fila: FilaConsulta) => {
      const modulo = moduloDeVariable(variableDesdeFila(fila));
      if (!modulo) {
        return <span className="text-xs text-muted-foreground">—</span>;
      }
      const color = colorDeModulo(modulo.color, modulo.clave);
      return (
        <Badge
          variant="outline"
          className="whitespace-nowrap border-transparent font-mono text-[10px]"
          style={{ backgroundColor: color, color: colorTextoContraste(color) }}
          title={modulo.nombre}
        >
          {modulo.clave}
        </Badge>
      );
    },
    namespace: (fila: FilaConsulta) => (
      <Badge variant="outline" className="whitespace-nowrap font-mono text-[10px]">
        {namespaceDeClave(variableDesdeFila(fila).clave)}
      </Badge>
    ),
    valor: (fila: FilaConsulta) => <ValorVariable variable={variableDesdeFila(fila)} />,
    version: (fila: FilaConsulta) => (
      <span className="font-mono text-[11px] text-muted-foreground">
        v{variableDesdeFila(fila).version}
      </span>
    ),
  };

  const accionesVariables = {
    editar: (fila: FilaConsulta) => abrirEditar(variableDesdeFila(fila)),
    historial: (fila: FilaConsulta) => abrirHistorial(variableDesdeFila(fila)),
    desactivar: (fila: FilaConsulta) => {
      if (!puedeActualizar) return;
      setEstadoPendiente(variableDesdeFila(fila));
    },
    reactivar: (fila: FilaConsulta) => {
      if (!puedeActualizar) return;
      setEstadoPendiente(variableDesdeFila(fila));
    },
  };

  const columnasExtraVariables = useMemo<ColumnDef<FilaConsulta, unknown>[]>(() => {
    const columnas: ColumnDef<FilaConsulta, unknown>[] = [
      {
        id: 'tipoDato',
        header: 'Tipo',
        enableSorting: true,
        meta: { despuesDe: 'namespace' },
        cell: ({ row }) => {
          const variable = variableDesdeFila(row.original);
          return <TipoVariable tipo={variable.tipoDato} esquema={variable.esquema} />;
        },
      },
      {
        id: 'destinos',
        header: 'Destinos',
        // Se ordena por las banderas de destino; «Configurar tabla» decide si se permite.
        enableSorting: true,
        meta: { despuesDe: 'activo' },
        cell: ({ row }) => <DestinosVariable variable={variableDesdeFila(row.original)} />,
      },
      {
        id: 'activo',
        header: 'Estado',
        enableSorting: true,
        meta: { despuesDe: 'valor' },
        cell: ({ row }) => {
          const activo = variableDesdeFila(row.original).activo;
          return (
            <Badge
              variant="outline"
              className={
                activo
                  ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                  : 'border-border text-muted-foreground'
              }
            >
              {activo ? 'Activa' : 'Inactiva'}
            </Badge>
          );
        },
      },
      {
        id: 'fechaModificacion',
        header: 'Actualizado',
        enableSorting: true,
        meta: { despuesDe: 'version' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {formatearFecha(variableDesdeFila(row.original).fechaModificacion, true)}
          </span>
        ),
      },
      {
        id: 'copiar',
        header: '',
        enableSorting: false,
        enableHiding: false,
        size: 48,
        cell: ({ row }) => {
          const variable = variableDesdeFila(row.original);

          return (
            <div className="flex items-center justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label={`Copiar código de uso de ${variable.nombre}`}
                    title="Copiar código de uso"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel className="space-y-0.5">
                    <span className="block text-xs font-medium">Copiar código de uso</span>
                    <span className="block truncate font-mono text-[10px] font-normal text-muted-foreground">
                      {variable.clave}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {opcionesSnippet(variable).map((opcion) => {
                    const Icono = ICONO_SNIPPET[opcion.tipo];
                    return (
                      <DropdownMenuItem
                        key={opcion.tipo}
                        disabled={!opcion.disponible}
                        onSelect={() => {
                          if (opcion.disponible) {
                            void copiarCodigo(variable, opcion.tipo);
                          }
                        }}
                        title={
                          opcion.disponible
                            ? `Copiar ejemplo para ${opcion.etiqueta}`
                            : `La variable no tiene activo el destino ${opcion.etiqueta}`
                        }
                      >
                        <Icono className="mr-2 h-4 w-4 shrink-0" />
                        <span className="flex min-w-0 flex-col">
                          <span className="text-xs font-medium">{opcion.etiqueta}</span>
                          <span className="truncate font-mono text-[10px] font-normal text-muted-foreground">
                            {opcion.disponible ? opcion.descripcion : 'Destino no habilitado'}
                          </span>
                        </span>
                      </DropdownMenuItem>
                    );
                  })}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      const primero = opcionesSnippet(variable).find((opcion) => opcion.disponible);
                      if (primero) abrirSnippet(variable, primero.tipo);
                    }}
                  >
                    <Eye className="mr-2 h-4 w-4 shrink-0" />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-xs font-medium">Ver código completo</span>
                      <span className="text-[10px] font-normal text-muted-foreground">
                        Abrir la ventana con el código
                      </span>
                    </span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ];
    return columnas.filter(
      (columna) => columna.id === 'copiar' || columnasVisiblesConfig.has(String(columna.id))
    );
  }, [abrirSnippet, copiarCodigo, columnasVisiblesConfig]);

  const contenidoVariables = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="border-emerald-600/40 bg-emerald-600 text-white hover:bg-emerald-700 hover:text-white"
          onClick={() => setTabActiva('modulos')}
          title="Crear, editar y desactivar módulos"
        >
          <Boxes className="h-4 w-4" />
          Administrar módulos
        </Button>
        <Button
          type="button"
          onClick={abrirCrear}
          disabled={!puedeCrear}
          title={puedeCrear ? undefined : 'No tienes permiso para crear variables'}
        >
          <Plus className="h-4 w-4" />
          Crear variable
        </Button>
      </div>

      <details className="group overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-muted [&::-webkit-details-marker]:hidden">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-background text-primary">
            <Code2 className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium leading-tight">
              ¿Cómo usar una variable?
            </span>
            <span className="block truncate text-[11px] text-muted-foreground">
              Ejemplos para Frontend, Backend, SQL Server y otros sistemas.
            </span>
          </span>
          <span className="bg-muted/60 hidden shrink-0 items-center rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline-flex">
            Guía rápida
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
        </summary>
        <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border border-sky-200 bg-sky-50/40 p-3">
            <p className="text-xs font-semibold text-sky-800">Frontend</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Consume el valor con el hook y se actualiza por SSE.
            </p>
            <code className="mt-2 block break-words rounded bg-white/70 p-2 font-mono text-[10px] text-sky-900">
              useConfig&lt;T&gt;('modulo.clave')
            </code>
            <code className="mt-1 block break-words rounded bg-white/70 p-2 font-mono text-[10px] text-sky-900">
              window.lefarmaConfig.get('modulo.clave')
            </code>
          </div>
          <div className="rounded-lg border border-violet-200 bg-violet-50/40 p-3">
            <p className="text-xs font-semibold text-violet-800">Backend</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Inyecta el servicio y obtén el valor tipado.
            </p>
            <code className="mt-2 block break-words rounded bg-white/70 p-2 font-mono text-[10px] text-violet-900">
              GetAsync&lt;T&gt;("modulo.clave", ct)
            </code>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
            <p className="text-xs font-semibold text-emerald-800">SQL Server</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Léela desde procedimientos, jobs o vistas.
            </p>
            <code className="mt-2 block break-words rounded bg-white/70 p-2 font-mono text-[10px] text-emerald-900">
              config.fn_obtener_variable(N'modulo.clave')
            </code>
          </div>
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3">
            <p className="text-xs font-semibold text-indigo-800">Otro sistema</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Usa una API Key y el endpoint de integraciones.
            </p>
            <code className="mt-2 block break-words rounded bg-white/70 p-2 font-mono text-[10px] text-indigo-900">
              GET /api/configuracion/integraciones/…
            </code>
          </div>
        </div>
        <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          El botón <Copy className="inline h-3 w-3" /> de cada fila copia el ejemplo exacto con la
          clave y el tipo de esa variable.
        </p>
      </details>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <DataTable
          toolbar={{
            search: {
              value: buscar,
              onValueChange: setBuscar,
              placeholder: 'Buscar por namespace, nombre o clave…',
              ariaLabel: 'Buscar variables',
            },
            comboboxes: [
              {
                id: 'namespace',
                label: 'Filtrar por namespace',
                value: namespaceFiltro,
                onValueChange: setNamespaceFiltro,
                loadOptions: cargarOpcionesNamespace,
                refreshKey,
                placeholder: 'Namespace',
                className: 'w-[160px]',
              },
              {
                id: 'modulo',
                label: 'Filtrar por módulo',
                value: moduloFiltro,
                onValueChange: setModuloFiltro,
                options: [
                  { value: 'todos', label: 'Todos los módulos' },
                  ...modulos.map((modulo) => ({
                    value: String(modulo.idModulo),
                    label: modulo.nombre,
                  })),
                ],
                placeholder: 'Módulo',
                className: 'w-[160px]',
              },
              {
                id: 'tipo',
                label: 'Filtrar por tipo',
                value: tipo,
                onValueChange: setTipo,
                options: [
                  { value: 'todos', label: 'Todos los tipos' },
                  ...TIPOS_DATO.map((opcion) => ({
                    value: opcion.valor,
                    label: opcion.etiqueta,
                  })),
                ],
                placeholder: 'Tipo',
                className: 'w-[150px]',
              },
              {
                id: 'destino',
                label: 'Filtrar por destino',
                value: destino,
                onValueChange: setDestino,
                options: [
                  { value: 'todos', label: 'Todos los destinos' },
                  ...DESTINOS.map((opcion) => ({
                    value: opcion.clave,
                    label: opcion.etiqueta,
                  })),
                ],
                placeholder: 'Destino',
                className: 'w-[150px]',
              },
              {
                id: 'estado',
                label: 'Filtrar por estado',
                value: activo,
                onValueChange: (valor: string) => setActivo(valor as FiltroActivo),
                options: [
                  { value: 'todos', label: 'Todas' },
                  { value: 'activas', label: 'Activas' },
                  { value: 'inactivas', label: 'Inactivas' },
                ],
                placeholder: 'Estado',
                className: 'w-[120px]',
              },
              {
                id: 'actualizado',
                label: 'Filtrar por fecha de actualización',
                value: actualizadoFiltro,
                onValueChange: (valor: string) => setActualizadoFiltro(valor as FiltroActualizado),
                options: [
                  { value: 'todos', label: 'Cualquier fecha' },
                  { value: 'hoy', label: 'Actualizadas hoy' },
                  { value: '7d', label: 'Últimos 7 días' },
                  { value: '30d', label: 'Últimos 30 días' },
                ],
                placeholder: 'Actualizado',
                className: 'w-[140px]',
              },
            ].filter((combobox) => configuracionTabla.filtrosVisibles.includes(combobox.id)),
            showClear: hayFiltros,
            onClear: limpiarFiltros,
          }}
          source={{
            fuente: 'configuracion.variables',
            buscar: buscarDebounced,
            filtros: filtrosVariables,
            orden: [configuracionTabla.ordenInicial],
            columnasNoOrdenables,
            camposOrden: CAMPOS_ORDEN_COLUMNAS,
            tamano: configuracionTabla.tamanoPagina,
            renderers: renderersVariables,
            acciones: accionesVariables,
            columnasExtra: columnasExtraVariables,
            refreshKey,
          }}
          extraExtracabeceros={cabecerasSuperioresVisibles}
          extraCabeceros={cabecerasMediasVisibles}
          columnVisibilityState={visibilidadTabla}
          filterableColumns={columnasFiltrables}
          columnFilterTypes={TIPOS_FILTRO_COLUMNAS}
          height={configuracionTabla.alturaTabla ?? undefined}
          onHeightChange={(altura) => guardarAjusteTabla({ alturaTabla: limitarAlturaTabla(altura) })}
          onPageSizeChange={(tamanoPagina) => guardarAjusteTabla({ tamanoPagina })}
          columnWidths={configuracionTabla.anchosColumnas}
          onColumnWidthsChange={(anchosColumnas) => guardarAjusteTabla({ anchosColumnas })}
          filterTableId="configuracion.variables.columnas"
          onColumnFiltersChange={setFiltrosColumna}
          showRowCount
          showRefreshButton
          onConfigureTable={() => setConfiguracionAbierta(true)}
          configureTableLabel="Configurar tabla"
          onRefresh={recargar}
          onTotalChange={setTotalVariables}
          collapsible={false}
          emptyState={
            <EmptyState
              icon={<Settings2 className="h-10 w-10" />}
              title={hayFiltros ? 'Sin resultados' : 'Aún no hay variables'}
              description={
                hayFiltros
                  ? 'Ajusta o limpia los filtros para ver más resultados.'
                  : puedeCrear
                    ? 'Crea la primera variable para que las aplicaciones la consuman.'
                    : 'Aún no hay variables configuradas.'
              }
            />
          }
          className="rounded-none border-0 shadow-none"
        />
      </div>

      {configuracionAbierta && (
        <ConfiguracionTablaDialog
          definicion={DEFINICION_TABLA_VARIABLES}
          initial={configuracionTabla}
          onAplicar={aplicarConfiguracionTabla}
          onCerrar={() => setConfiguracionAbierta(false)}
        />
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <Tabs value={tabActiva} onValueChange={setTabActiva} className="space-y-4">
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <TabsList className="h-auto w-max justify-start gap-1 rounded-xl border border-border bg-card p-1 shadow-sm">
            <TabsTrigger
              value="variables"
              className="h-9 gap-2 rounded-lg px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-sm"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Variables
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                  tabActiva === 'variables'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
                )}
              >
                {totalVariables}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="modulos"
              className="h-9 gap-2 rounded-lg px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-sm"
            >
              <Boxes className="h-4 w-4" />
              Módulos
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                  tabActiva === 'modulos'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
                )}
              >
                {modulos.length}
              </span>
            </TabsTrigger>
            {puedeApiKeys && (
              <TabsTrigger
                value="integraciones"
                className="h-9 gap-2 rounded-lg px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-sm"
              >
                <KeyRound className="h-4 w-4" />
                Integraciones
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        <TabsContent value="variables" className="mt-0">
          {contenidoVariables}
        </TabsContent>

        <TabsContent value="modulos" className="mt-0">
          <ModulosPanel
            modulos={modulos}
            cargando={cargandoModulos}
            puedeGestionar={puedeCrear || puedeActualizar}
            onCambio={recargar}
          />
        </TabsContent>

        {puedeApiKeys && (
          <TabsContent value="integraciones" className="mt-0">
            <IntegracionesPanel puedeGestionar={puedeApiKeys} modulos={modulos} />
          </TabsContent>
        )}
      </Tabs>

      {editor && (
        <VariableEditorDialog
          key={`${editor.variable?.idVariable ?? 'nueva'}-${editor.variable?.version ?? 0}`}
          variable={editor.variable}
          modulos={modulos}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            recargar();
          }}
          onConflicto={cerrarPorConflicto}
        />
      )}

      {historialVariable && (
        <HistoryDialog
          key={`${historialVariable.idVariable}-${historialVariable.version}`}
          variable={historialVariable}
          puedeRestaurar={puedeRestaurar}
          onClose={() => setHistorialVariable(null)}
          onRestored={() => {
            setHistorialVariable(null);
            recargar();
          }}
          onConflicto={cerrarPorConflicto}
        />
      )}

      <AlertDialog
        open={estadoPendiente !== null}
        onOpenChange={(abierto) => {
          if (!abierto && procesandoEstado === null) setEstadoPendiente(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {estadoPendiente?.activo ? '¿Desactivar' : '¿Reactivar'} la variable «
              {estadoPendiente?.nombre}»?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {estadoPendiente?.activo
                ? 'Dejará de entregarse a todos sus destinos. El historial y la configuración se conservan, y puedes reactivarla después.'
                : 'Volverá a entregarse a los destinos configurados con su valor actual.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={procesandoEstado !== null}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={procesandoEstado !== null}
              onClick={(event) => {
                event.preventDefault();
                if (estadoPendiente) void cambiarEstado(estadoPendiente);
              }}
              className={
                estadoPendiente?.activo
                  ? 'hover:bg-destructive/90 bg-destructive text-destructive-foreground'
                  : undefined
              }
            >
              {procesandoEstado !== null && <RefreshCw className="mr-1 h-4 w-4 animate-spin" />}
              {procesandoEstado !== null
                ? 'Aplicando…'
                : estadoPendiente?.activo
                  ? 'Desactivar'
                  : 'Reactivar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Modal
        id="modal-codigo-configuracion"
        open={snippetVisible !== null}
        setOpen={(abierto) => {
          if (!abierto) setSnippetVisible(null);
        }}
        title="Código de uso"
        subtitle={
          snippetVisible
            ? `${NOMBRE_SNIPPET[snippetVisible.tipo]}${
                snippetVisible.lenguaje ? ` · ${etiquetaLenguajeApi(snippetVisible.lenguaje)}` : ''
              } · ${snippetVisible.variable.clave}`
            : undefined
        }
        size="wide"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">
              El código queda seleccionado al entrar al cuadro.
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setSnippetVisible(null)}>
                Cerrar
              </Button>
              <Button type="button" onClick={() => void copiarSnippetVisible()}>
                <Copy className="h-4 w-4" />
                Copiar código
              </Button>
            </div>
          </div>
        }
      >
        {snippetVisible && (
          <div className="space-y-3">
            {snippetVisible.tipo === 'api' && (
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <label htmlFor="snippet-lenguaje" className="text-xs font-medium text-foreground">
                    Lenguaje
                  </label>
                  <Select
                    value={snippetVisible.lenguaje ?? 'curl'}
                    onValueChange={(valor) => cambiarLenguajeSnippet(valor as LenguajeApi)}
                  >
                    <SelectTrigger
                      id="snippet-lenguaje"
                      className="w-[280px]"
                      aria-label="Lenguaje del ejemplo de consumo"
                    >
                      <SelectValue placeholder="Selecciona un lenguaje" />
                    </SelectTrigger>
                    <SelectContent>
                      {opcionesLenguajeApi(snippetVisible.variable)
                        .filter((opcion) => opcion.disponible)
                        .map((opcion) => (
                          <SelectItem key={opcion.valor} value={opcion.valor}>
                            {opcion.etiqueta}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="pb-2 text-[11px] text-muted-foreground">
                  T-SQL usa la función local; los demás lenguajes consumen la API con API Key.
                </p>
              </div>
            )}
            <Textarea
              readOnly
              autoFocus
              value={snippetVisible.codigo}
              rows={12}
              spellCheck={false}
              aria-label="Código de uso de la variable"
              className="min-h-[260px] resize-y bg-slate-950 font-mono text-xs leading-relaxed text-slate-100"
              onFocus={(event) => event.currentTarget.select()}
            />
            <p className="text-[11px] text-muted-foreground">
              Si el navegador bloquea el portapapeles, el texto ya está seleccionado: usa Ctrl+C.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
