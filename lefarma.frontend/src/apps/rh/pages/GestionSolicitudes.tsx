import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PaginationState } from '@tanstack/react-table';
import { usePageTitle } from '@/hooks/usePageTitle';
import { usePermission } from '@/hooks/usePermission';
import { useSolicitudesAutorizaciones } from '@/hooks/useSolicitudes';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { InlineLoader } from '@/components/ui/inline-loader';
import { ResponsiveFilters } from '@/components/common/ResponsiveFilters';
import { CatalogoToolbar } from '@/apps/educacion-medica/components/CatalogoToolbar';
import { ResumenCompacto } from '@/apps/educacion-medica/components/ResumenCompacto';
import { SolicitudesTable } from '../components/SolicitudesTable';
import { SolicitudHeaderCard } from '../components/SolicitudHeaderCard';
import { SolicitudDetalleTab } from '../components/SolicitudDetalleTab';
import { SolicitudArchivosTab } from '../components/SolicitudArchivosTab';
import { WorkflowHistorialModal } from '@/components/workflows/WorkflowHistorialModal';
import { SolicitudPersonalPDF } from '../components/PDF/SolicitudPersonalPDF';
import { waitForPrintImages } from '@/utils/waitForPrintImages';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import { solicitudesPersonalApi } from '../services/rh.api';
import { tipoSolicitudApi } from '../services/rh.api';
import { usuariosCatalogoApi, type UsuarioCatalogo } from '../services/rh.api';
import {
  CATEGORIAS_SOLICITUD,
  type SolicitudPersonalResponse,
  type SolicitudPersonalFilterParams,
  type TipoSolicitudResponse,
} from '@/types/solicitudPersonal.types';
import { fetchWorkflowEstados } from '@/hooks/useWorkflowEstados';
import type { WorkflowEstado } from '@/types/workflow.types';
import type { Empresa, Sucursal } from '@/types/catalogo.types';
import { toast } from 'sonner';
import { toApiError } from '@/utils/errors';
import {
  calcularRangoPeriodo,
  PERIODOS,
  PERIODO_ULTIMOS_TRES_MESES,
} from '@/utils/date';
import {
  FileText,
  Paperclip,
  Search,
  X,
  Loader2,
  Clock,
  CheckCircle2,
  ListChecks,
} from 'lucide-react';

const ALL_VALUE = 'all';
const ESTADOS_TERMINALES = ['CERRADA', 'CANCELADA', 'RECHAZADA'];
const PERIODOS_GESTION = [
  { value: ALL_VALUE, label: 'Todos los períodos' },
  ...PERIODOS.filter(
    (periodo) =>
      periodo.value !== 'mes-anterior' && periodo.value !== 'personalizado'
  ),
  { value: PERIODO_ULTIMOS_TRES_MESES, label: 'Últimos 3 meses' },
  { value: 'personalizado', label: 'Personalizado' },
];

type FiltroSelect = number | typeof ALL_VALUE;
type Situacion = 'all' | 'en-tramite' | 'terminadas';

const SITUACION_OPTIONS: Array<{ value: Situacion; label: string }> = [
  { value: 'all', label: 'Todas' },
  { value: 'en-tramite', label: 'En trámite' },
  { value: 'terminadas', label: 'Terminadas' },
];

const esEstadoTerminal = (estado: WorkflowEstado) =>
  Boolean(estado.codigo && ESTADOS_TERMINALES.includes(estado.codigo.toUpperCase()));

interface Filters {
  idEmpresa: FiltroSelect;
  idSucursal: FiltroSelect;
  idTipoSolicitud: FiltroSelect;
  categoria: string;
  idUsuarioCreador: FiltroSelect;
  idUsuarioSolicitante: FiltroSelect;
  situacion: Situacion;
  idEstado: FiltroSelect;
  periodo: string;
  fechaInicio: string;
  fechaFin: string;
}

const initialFilters: Filters = {
  idEmpresa: ALL_VALUE,
  idSucursal: ALL_VALUE,
  idTipoSolicitud: ALL_VALUE,
  categoria: ALL_VALUE,
  idUsuarioCreador: ALL_VALUE,
  idUsuarioSolicitante: ALL_VALUE,
  situacion: 'all',
  idEstado: ALL_VALUE,
  periodo: ALL_VALUE,
  fechaInicio: '',
  fechaFin: '',
};

export default function GestionSolicitudes() {
  usePageTitle('Gestión de Solicitudes', 'Gestión y filtrado avanzado de solicitudes de personal');
  const puedeVerTodas = usePermission({ require: 'solicitud_personal.puede_ver_todas' });

  const {
    fetchDetalleCompleto,
    fetchHistorial,
    getEstadoInfo,
    selectedSolicitud,
    selectSolicitud,
    loadingDetalle,
    loadingHistorial,
    historial,
    pasosWorkflow,
    responsablesPorPaso,
  } = useSolicitudesAutorizaciones();

  const [items, setItems] = useState<SolicitudPersonalResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [searchInput, setSearchInput] = useState('');
  const [searchAplicada, setSearchAplicada] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [totalCount, setTotalCount] = useState(0);
  const [resumen, setResumen] = useState({ total: 0, terminadas: 0 });
  const [loadingResumen, setLoadingResumen] = useState(true);

  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [tipos, setTipos] = useState<TipoSolicitudResponse[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioCatalogo[]>([]);
  const [workflowEstados, setWorkflowEstados] = useState<WorkflowEstado[]>([]);
  const [loadingCatalogs, setLoadingCatalogs] = useState(true);

  const requestIdRef = useRef(0);
  const resumenRequestIdRef = useRef(0);

  const [modalStates, setModalStates] = useState({
    detalle: false,
    archivos: false,
    historial: false,
  });
  const [imprimirSolicitud, setImprimirSolicitud] = useState(false);
  const [preparandoImpresion, setPreparandoImpresion] = useState(false);

  const toggleModal = (modalName: keyof typeof modalStates, state?: boolean) => {
    setModalStates((prev) => ({
      ...prev,
      [modalName]: state ?? !prev[modalName],
    }));
  };

  const closeModal = (modalName: keyof typeof modalStates) => {
    toggleModal(modalName, false);
    selectSolicitud(null);
  };

  useLayoutEffect(() => {
    if (!imprimirSolicitud || !selectedSolicitud || loadingDetalle || loadingHistorial) return;

    const handleBeforePrint = () => {
      document.body.classList.add('print-solicitud');
    };
    const handleAfterPrint = () => {
      document.body.classList.remove('print-solicitud');
      setImprimirSolicitud(false);
      setPreparandoImpresion(false);
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);

    let cancelled = false;
    (async () => {
      await waitForPrintImages('#solicitud-personal-pdf-print');
      if (!cancelled) window.print();
      setPreparandoImpresion(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [imprimirSolicitud, selectedSolicitud, loadingDetalle, loadingHistorial]);

  const periodoInvalido =
    filters.periodo === 'personalizado' && (!filters.fechaInicio || !filters.fechaFin);

  useEffect(() => {
    const loadCatalogs = async () => {
      setLoadingCatalogs(true);
      try {
        const [empRes, sucRes, tipoRes, estadosData, usuariosData] = await Promise.all([
          API.get<ApiResponse<Empresa[]>>('/catalogos/Empresas'),
          API.get<ApiResponse<Sucursal[]>>('/catalogos/Sucursales'),
          tipoSolicitudApi.getActivos(),
          fetchWorkflowEstados('SOLICITUD_PERSONAL'),
          usuariosCatalogoApi.getAll(),
        ]);

        if (empRes.data.success) setEmpresas(empRes.data.data ?? []);
        if (sucRes.data.success) setSucursales(sucRes.data.data ?? []);
        if (tipoRes.data.success) setTipos(tipoRes.data.data ?? []);
        setWorkflowEstados(estadosData);
        setUsuarios(usuariosData);
      } catch {
        toast.error('No se pudieron cargar todos los catálogos');
      } finally {
        setLoadingCatalogs(false);
      }
    };
    void loadCatalogs();
  }, []);

  useEffect(() => {
    const term = searchInput.trim();
    const timer = window.setTimeout(() => {
      setSearchAplicada((prev) => (prev === term ? prev : term));
      setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const sucursalesFiltradas = useMemo(() => {
    if (filters.idEmpresa === ALL_VALUE) return sucursales;
    return sucursales.filter((s) => Number(s.idEmpresa) === filters.idEmpresa);
  }, [sucursales, filters.idEmpresa]);

  const tiposFiltrados = useMemo(() => {
    if (filters.categoria === ALL_VALUE) return tipos;
    return tipos.filter((tipo) => tipo.categoria === filters.categoria);
  }, [tipos, filters.categoria]);

  const estadosSituacion = useMemo(() => {
    if (filters.situacion === 'terminadas') return ESTADOS_TERMINALES.join(',');
    if (filters.situacion === 'en-tramite') {
      return workflowEstados
        .filter((estado) => estado.codigo && !esEstadoTerminal(estado))
        .map((estado) => estado.codigo as string)
        .join(',');
    }
    return '';
  }, [filters.situacion, workflowEstados]);

  const estadosParaSituacion = useCallback(
    (situacion: Situacion) => {
      const activos = workflowEstados.filter((estado) => estado.activo);
      if (situacion === 'terminadas') return activos.filter(esEstadoTerminal);
      if (situacion === 'en-tramite') return activos.filter((estado) => !esEstadoTerminal(estado));
      return activos;
    },
    [workflowEstados]
  );

  const estadosDisponibles = useMemo(
    () => [...estadosParaSituacion(filters.situacion)].sort((a, b) => a.idEstado - b.idEstado),
    [estadosParaSituacion, filters.situacion]
  );

  const buildCommonParams = useCallback((): SolicitudPersonalFilterParams => {
    const params: SolicitudPersonalFilterParams = { verTodas: true };
    if (filters.idEmpresa !== ALL_VALUE) params.idEmpresa = filters.idEmpresa;
    if (filters.idSucursal !== ALL_VALUE) params.idSucursal = filters.idSucursal;
    if (filters.idTipoSolicitud !== ALL_VALUE) params.idTipoSolicitud = filters.idTipoSolicitud;
    if (filters.categoria !== ALL_VALUE) params.categoria = filters.categoria;
    if (filters.idUsuarioCreador !== ALL_VALUE) params.idUsuarioCreador = filters.idUsuarioCreador;
    if (filters.idUsuarioSolicitante !== ALL_VALUE) {
      params.idUsuarioSolicitante = filters.idUsuarioSolicitante;
    }
    const periodoApi =
      filters.periodo === PERIODO_ULTIMOS_TRES_MESES
        ? 'personalizado'
        : filters.periodo;
    if (periodoApi && periodoApi !== ALL_VALUE) params.periodo = periodoApi;
    if (filters.fechaInicio) params.fechaInicio = filters.fechaInicio;
    if (filters.fechaFin) params.fechaFin = filters.fechaFin;
    if (searchAplicada) params.busqueda = searchAplicada;
    return params;
  }, [
    filters.idEmpresa,
    filters.idSucursal,
    filters.idTipoSolicitud,
    filters.categoria,
    filters.idUsuarioCreador,
    filters.idUsuarioSolicitante,
    filters.periodo,
    filters.fechaInicio,
    filters.fechaFin,
    searchAplicada,
  ]);

  const buildTableParams = useCallback((): SolicitudPersonalFilterParams => {
    const params: SolicitudPersonalFilterParams = {
      ...buildCommonParams(),
      orderBy: 'FechaCreacion',
      orderDirection: 'desc',
    };

    if (filters.idEstado !== ALL_VALUE) params.idEstado = filters.idEstado;
    if (estadosSituacion) params.estados = estadosSituacion;

    return params;
  }, [buildCommonParams, filters.idEstado, estadosSituacion]);

  const buscar = useCallback(async () => {
    if (!puedeVerTodas) {
      toast.error('No tienes permiso para ver todas las solicitudes');
      return;
    }
    if (periodoInvalido) {
      requestIdRef.current += 1;
      setLoading(false);
      return;
    }

    const requestId = ++requestIdRef.current;
    setLoading(true);
    try {
      const params: SolicitudPersonalFilterParams = {
        ...buildTableParams(),
        page: pagination.pageIndex + 1,
        pageSize: pagination.pageSize,
      };

      const response = await solicitudesPersonalApi.getAll(params);
      if (requestId !== requestIdRef.current) return;

      if (response.data.success) {
        const paged = response.data.data;
        setItems(paged?.items ?? []);
        setTotalCount(paged?.totalCount ?? 0);
      } else {
        setItems([]);
        setTotalCount(0);
        toast.error(response.data.message ?? 'Error al cargar solicitudes');
      }
    } catch (error: unknown) {
      if (requestId !== requestIdRef.current) return;
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al cargar solicitudes');
      setItems([]);
      setTotalCount(0);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [buildTableParams, pagination, puedeVerTodas, periodoInvalido]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void buscar();
  }, [buscar]);

  const cargarResumen = useCallback(async () => {
    if (!puedeVerTodas || periodoInvalido) {
      resumenRequestIdRef.current += 1;
      setLoadingResumen(false);
      return;
    }

    const requestId = ++resumenRequestIdRef.current;
    setLoadingResumen(true);
    try {
      const base = buildCommonParams();
      const terminadasParams: SolicitudPersonalFilterParams = {
        ...base,
        estados: ESTADOS_TERMINALES.join(','),
      };

      const [totalRes, terminadasRes] = await Promise.all([
        API.get<ApiResponse<number>>('/solicitudes-personal/conteo', { params: base }),
        API.get<ApiResponse<number>>('/solicitudes-personal/conteo', {
          params: terminadasParams,
        }),
      ]);

      if (requestId !== resumenRequestIdRef.current) return;

      const total = totalRes.data.success ? (totalRes.data.data ?? 0) : 0;
      const terminadas = terminadasRes.data.success ? (terminadasRes.data.data ?? 0) : 0;
      setResumen({ total, terminadas });
    } catch {
      if (requestId === resumenRequestIdRef.current) {
        setResumen({ total: 0, terminadas: 0 });
      }
    } finally {
      if (requestId === resumenRequestIdRef.current) setLoadingResumen(false);
    }
  }, [buildCommonParams, puedeVerTodas, periodoInvalido]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargarResumen();
  }, [cargarResumen]);

  const actualizarFiltro = <K extends keyof Filters>(clave: K, valor: Filters[K]) => {
    setFilters((prev) => ({ ...prev, [clave]: valor }));
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
  };

  const handleEmpresaChange = (val: string) => {
    const idEmpresa = val === ALL_VALUE ? ALL_VALUE : Number(val);
    setFilters((prev) => ({
      ...prev,
      idEmpresa,
      idSucursal: ALL_VALUE,
    }));
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
  };

  const handlePeriodoChange = (val: string) => {
    const rango =
      val === ALL_VALUE || val === 'personalizado'
        ? { fechaInicio: '', fechaFin: '' }
        : calcularRangoPeriodo(val);
    setFilters((prev) => ({
      ...prev,
      periodo: val,
      fechaInicio: rango.fechaInicio,
      fechaFin: rango.fechaFin,
    }));
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
  };

  const handleCategoriaChange = (value: string) => {
    const tiposValidos =
      value === ALL_VALUE
        ? tipos.map((tipo) => tipo.idTipoSolicitud)
        : tipos
            .filter((tipo) => tipo.categoria === value)
            .map((tipo) => tipo.idTipoSolicitud);
    setFilters((prev) => ({
      ...prev,
      categoria: value,
      idTipoSolicitud:
        value === ALL_VALUE
          ? ALL_VALUE
          : prev.idTipoSolicitud !== ALL_VALUE &&
              !tiposValidos.includes(prev.idTipoSolicitud)
            ? ALL_VALUE
            : prev.idTipoSolicitud,
    }));
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
  };

  const handleSituacionChange = (situacion: Situacion) => {
    const estadosValidos = estadosParaSituacion(situacion).map((estado) => estado.idEstado);
    setFilters((prev) => ({
      ...prev,
      situacion,
      idEstado:
        prev.idEstado !== ALL_VALUE && !estadosValidos.includes(prev.idEstado)
          ? ALL_VALUE
          : prev.idEstado,
    }));
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
  };

  const limpiarFiltros = () => {
    setFilters(initialFilters);
    setSearchInput('');
    setSearchAplicada('');
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
  };

  const aplicarBusquedaInmediata = () => {
    setSearchAplicada(searchInput.trim());
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
  };

  const limpiarBusqueda = () => {
    setSearchInput('');
    setSearchAplicada('');
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
  };

  const quitarFiltro = (id: string) => {
    switch (id) {
      case 'situacion':
        handleSituacionChange('all');
        break;
      case 'idEstado':
        actualizarFiltro('idEstado', ALL_VALUE);
        break;
      case 'idEmpresa':
        handleEmpresaChange(ALL_VALUE);
        break;
      case 'idSucursal':
        actualizarFiltro('idSucursal', ALL_VALUE);
        break;
      case 'idTipoSolicitud':
        actualizarFiltro('idTipoSolicitud', ALL_VALUE);
        break;
      case 'categoria':
        handleCategoriaChange(ALL_VALUE);
        break;
      case 'idUsuarioSolicitante':
        actualizarFiltro('idUsuarioSolicitante', ALL_VALUE);
        break;
      case 'idUsuarioCreador':
        actualizarFiltro('idUsuarioCreador', ALL_VALUE);
        break;
      case 'periodo':
        handlePeriodoChange(initialFilters.periodo);
        break;
      case 'search':
        setSearchInput('');
        setSearchAplicada('');
        setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }));
        break;
    }
  };

  const handleOpenDetalle = (s: SolicitudPersonalResponse) => {
    selectSolicitud(s.idSolicitud);
    fetchDetalleCompleto(s.idSolicitud);
    toggleModal('detalle', true);
  };

  const handleOpenArchivos = (s: SolicitudPersonalResponse) => {
    selectSolicitud(s.idSolicitud);
    fetchDetalleCompleto(s.idSolicitud);
    toggleModal('archivos', true);
  };

  const handleOpenHistorial = (s: SolicitudPersonalResponse) => {
    selectSolicitud(s.idSolicitud, s);
    fetchDetalleCompleto(s.idSolicitud);
    fetchHistorial(s.idSolicitud);
    toggleModal('historial', true);
  };

  const handleImprimir = async (s: SolicitudPersonalResponse) => {
    setPreparandoImpresion(true);
    selectSolicitud(s.idSolicitud);
    await fetchDetalleCompleto(s.idSolicitud);
    await fetchHistorial(s.idSolicitud);
    setImprimirSolicitud(true);
  };

  const categoriasOptions = useMemo(
    () => Object.entries(CATEGORIAS_SOLICITUD).filter(([key]) => /^[1-9]\d*$/.test(key)),
    []
  );

  const periodoLabel = useMemo(() => {
    if (filters.periodo === 'personalizado') {
      return filters.fechaInicio && filters.fechaFin
        ? `${filters.fechaInicio} → ${filters.fechaFin}`
        : 'Personalizado';
    }
    return (
      PERIODOS_GESTION.find((periodo) => periodo.value === filters.periodo)?.label ??
      filters.periodo
    );
  }, [filters.periodo, filters.fechaInicio, filters.fechaFin]);

  const extraFilters = useMemo(() => {
    const chips: Array<{ id: string; label: string }> = [];

    if (filters.situacion !== 'all') {
      const label =
        SITUACION_OPTIONS.find((option) => option.value === filters.situacion)?.label ??
        filters.situacion;
      chips.push({ id: 'situacion', label: `Situación: ${label}` });
    }

    if (filters.idEstado !== ALL_VALUE) {
      const estado = workflowEstados.find((item) => item.idEstado === filters.idEstado);
      chips.push({
        id: 'idEstado',
        label: `Estado: ${estado?.nombre ?? `#${filters.idEstado}`}`,
      });
    }

    if (filters.idEmpresa !== ALL_VALUE) {
      const empresa = empresas.find((item) => Number(item.idEmpresa) === filters.idEmpresa);
      chips.push({
        id: 'idEmpresa',
        label: `Empresa: ${empresa?.nombre ?? `#${filters.idEmpresa}`}`,
      });
    }

    if (filters.idSucursal !== ALL_VALUE) {
      const sucursal = sucursales.find((item) => item.idSucursal === filters.idSucursal);
      chips.push({
        id: 'idSucursal',
        label: `Sucursal: ${sucursal?.nombre ?? `#${filters.idSucursal}`}`,
      });
    }

    if (filters.idTipoSolicitud !== ALL_VALUE) {
      const tipo = tipos.find((item) => item.idTipoSolicitud === filters.idTipoSolicitud);
      chips.push({
        id: 'idTipoSolicitud',
        label: `Justificación: ${tipo?.nombre ?? `#${filters.idTipoSolicitud}`}`,
      });
    }

    if (filters.categoria !== ALL_VALUE) {
      chips.push({
        id: 'categoria',
        label: `Categoría: ${CATEGORIAS_SOLICITUD[filters.categoria] ?? filters.categoria}`,
      });
    }

    if (filters.idUsuarioSolicitante !== ALL_VALUE) {
      const usuario = usuarios.find((item) => item.idUsuario === filters.idUsuarioSolicitante);
      chips.push({
        id: 'idUsuarioSolicitante',
        label: `Solicitante: ${
          usuario?.nombreCompleto || usuario?.samAccountName || `#${filters.idUsuarioSolicitante}`
        }`,
      });
    }

    if (filters.idUsuarioCreador !== ALL_VALUE) {
      const usuario = usuarios.find((item) => item.idUsuario === filters.idUsuarioCreador);
      chips.push({
        id: 'idUsuarioCreador',
        label: `Creador: ${
          usuario?.nombreCompleto || usuario?.samAccountName || `#${filters.idUsuarioCreador}`
        }`,
      });
    }

    const periodoCambio =
      filters.periodo !== initialFilters.periodo ||
      filters.fechaInicio !== initialFilters.fechaInicio ||
      filters.fechaFin !== initialFilters.fechaFin;

    if (periodoCambio) {
      chips.push({ id: 'periodo', label: `Período: ${periodoLabel}` });
    }

    if (searchAplicada) {
      chips.push({ id: 'search', label: `Búsqueda: "${searchAplicada}"` });
    }

    return chips;
  }, [
    filters,
    workflowEstados,
    empresas,
    sucursales,
    tipos,
    usuarios,
    searchAplicada,
    periodoLabel,
  ]);

  const filtrosActivos = useMemo(
    () => extraFilters.filter((filtro) => filtro.id !== 'search').length,
    [extraFilters]
  );

  const enTramite = Math.max(0, resumen.total - resumen.terminadas);

  const resumenItems = useMemo(() => {
    const icono = 'h-3.5 w-3.5 text-slate-400';
    return [
      {
        label: 'solicitudes',
        value: resumen.total.toLocaleString('es-MX'),
        icon: <ListChecks className={icono} />,
      },
      {
        label: 'en trámite',
        value: enTramite.toLocaleString('es-MX'),
        icon: <Clock className={icono} />,
      },
      {
        label: 'terminadas',
        value: resumen.terminadas.toLocaleString('es-MX'),
        icon: <CheckCircle2 className={icono} />,
      },
    ];
  }, [resumen, enTramite]);

  const emptyState = (
    <EmptyState
      icon={<Search className="h-8 w-8" />}
      title="Sin solicitudes"
      description={
        extraFilters.length > 0
          ? 'Ajusta o limpia los filtros para ver más resultados.'
          : 'No hay solicitudes para mostrar.'
      }
      action={
        extraFilters.length > 0 ? (
          <Button variant="outline" size="sm" className="h-8 rounded-lg" onClick={limpiarFiltros}>
            Limpiar filtros
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="h-8 rounded-lg"
            onClick={() => void buscar()}
          >
            Actualizar
          </Button>
        )
      }
    />
  );

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-4 pb-8">
      {preparandoImpresion && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40">
          <div className="flex items-center gap-3 rounded-lg bg-background px-5 py-4 shadow-lg">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span className="text-sm font-medium">Preparando documento…</span>
          </div>
        </div>
      )}

      <CatalogoToolbar
        right={
          <>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                className="h-9 rounded-lg border-slate-200 bg-slate-50/60 pl-8 pr-8 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                placeholder="Buscar folio o solicitante..."
                title="Consulta directa en la base de datos por folio o solicitante."
                aria-label="Buscar solicitudes por folio o solicitante"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    aplicarBusquedaInmediata();
                  }
                }}
              />
              {searchInput && (
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
                  onClick={limpiarBusqueda}
                  aria-label="Limpiar búsqueda"
                  title="Limpiar búsqueda"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <ResponsiveFilters
              activeCount={filtrosActivos}
              onClear={limpiarFiltros}
              title="Filtros de solicitudes"
              description="Acota las solicitudes por situación, estado, empresa, período y personas."
              desktopWidthClassName="w-[480px]"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="filtro-situacion"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Situación
                  </label>
                  <Select
                    value={filters.situacion}
                    onValueChange={(value) => handleSituacionChange(value as Situacion)}
                    disabled={loadingCatalogs}
                  >
                    <SelectTrigger
                      id="filtro-situacion"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      {SITUACION_OPTIONS.map((option) => (
                        <SelectItem
                          key={option.value}
                          value={option.value}
                          disabled={option.value === 'en-tramite' && workflowEstados.length === 0}
                        >
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="filtro-estado"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Estado
                  </label>
                  <Select
                    value={String(filters.idEstado)}
                    onValueChange={(value) =>
                      actualizarFiltro(
                        'idEstado',
                        value === ALL_VALUE ? ALL_VALUE : Number(value)
                      )
                    }
                    disabled={loadingCatalogs || estadosDisponibles.length === 0}
                  >
                    <SelectTrigger
                      id="filtro-estado"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Todos</SelectItem>
                      {estadosDisponibles.map((estado) => (
                        <SelectItem key={estado.idEstado} value={String(estado.idEstado)}>
                          {estado.nombre ?? `Estado ${estado.idEstado}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="filtro-empresa"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Empresa
                  </label>
                  <Select
                    value={String(filters.idEmpresa)}
                    onValueChange={handleEmpresaChange}
                    disabled={loadingCatalogs}
                  >
                    <SelectTrigger
                      id="filtro-empresa"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Todas</SelectItem>
                      {empresas.map((empresa) => (
                        <SelectItem key={empresa.idEmpresa} value={String(empresa.idEmpresa)}>
                          {empresa.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="filtro-sucursal"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Sucursal
                  </label>
                  <Select
                    value={String(filters.idSucursal)}
                    onValueChange={(value) =>
                      actualizarFiltro(
                        'idSucursal',
                        value === ALL_VALUE ? ALL_VALUE : Number(value)
                      )
                    }
                    disabled={loadingCatalogs || filters.idEmpresa === ALL_VALUE}
                  >
                    <SelectTrigger
                      id="filtro-sucursal"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Todas</SelectItem>
                      {sucursalesFiltradas.map((sucursal) => (
                        <SelectItem key={sucursal.idSucursal} value={String(sucursal.idSucursal)}>
                          {sucursal.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="filtro-periodo"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Período
                  </label>
                  <Select
                    value={filters.periodo}
                    onValueChange={handlePeriodoChange}
                    disabled={loadingCatalogs}
                  >
                    <SelectTrigger
                      id="filtro-periodo"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Selecciona un período" />
                    </SelectTrigger>
                    <SelectContent>
                      {PERIODOS_GESTION.map((periodo) => (
                        <SelectItem key={periodo.value} value={periodo.value}>
                          {periodo.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {filters.periodo === 'personalizado' && (
                  <>
                    <div className="space-y-1">
                      <label
                        htmlFor="filtro-fecha-inicio"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Fecha inicio
                      </label>
                      <Input
                        id="filtro-fecha-inicio"
                        type="date"
                        className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                        value={filters.fechaInicio}
                        onChange={(e) => actualizarFiltro('fechaInicio', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="filtro-fecha-fin"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Fecha fin
                      </label>
                      <Input
                        id="filtro-fecha-fin"
                        type="date"
                        className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                        value={filters.fechaFin}
                        onChange={(e) => actualizarFiltro('fechaFin', e.target.value)}
                      />
                    </div>
                    {periodoInvalido && (
                      <p className="text-[11px] text-amber-600 sm:col-span-2">
                        Selecciona la fecha de inicio y la fecha de fin para consultar.
                      </p>
                    )}
                  </>
                )}

                <div className="space-y-1">
                  <label
                    htmlFor="filtro-categoria"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Categoría
                  </label>
                  <Select
                    value={filters.categoria}
                    onValueChange={handleCategoriaChange}
                    disabled={loadingCatalogs}
                  >
                    <SelectTrigger
                      id="filtro-categoria"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Todas</SelectItem>
                      {categoriasOptions.map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="filtro-tipo"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Justificación de incidencias
                  </label>
                  <Select
                    value={String(filters.idTipoSolicitud)}
                    onValueChange={(value) =>
                      actualizarFiltro(
                        'idTipoSolicitud',
                        value === ALL_VALUE ? ALL_VALUE : Number(value)
                      )
                    }
                    disabled={loadingCatalogs}
                  >
                    <SelectTrigger
                      id="filtro-tipo"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Todos</SelectItem>
                      {tiposFiltrados.map((tipo) => (
                        <SelectItem key={tipo.idTipoSolicitud} value={String(tipo.idTipoSolicitud)}>
                          {tipo.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="filtro-solicitante"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Solicitante
                  </label>
                  <Select
                    value={String(filters.idUsuarioSolicitante)}
                    onValueChange={(value) =>
                      actualizarFiltro(
                        'idUsuarioSolicitante',
                        value === ALL_VALUE ? ALL_VALUE : Number(value)
                      )
                    }
                    disabled={loadingCatalogs}
                  >
                    <SelectTrigger
                      id="filtro-solicitante"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Todos</SelectItem>
                      {usuarios.map((usuario) => (
                        <SelectItem key={usuario.idUsuario} value={String(usuario.idUsuario)}>
                          {usuario.nombreCompleto || usuario.samAccountName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="filtro-creador"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Creador
                  </label>
                  <Select
                    value={String(filters.idUsuarioCreador)}
                    onValueChange={(value) =>
                      actualizarFiltro(
                        'idUsuarioCreador',
                        value === ALL_VALUE ? ALL_VALUE : Number(value)
                      )
                    }
                    disabled={loadingCatalogs}
                  >
                    <SelectTrigger
                      id="filtro-creador"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Todos</SelectItem>
                      {usuarios.map((usuario) => (
                        <SelectItem key={usuario.idUsuario} value={String(usuario.idUsuario)}>
                          {usuario.nombreCompleto || usuario.samAccountName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </ResponsiveFilters>
          </>
        }
        onRefresh={() => {
          void buscar();
          void cargarResumen();
        }}
        refreshing={loading}
        refreshLabel="Actualizar solicitudes"
        refreshVariant="primary"
      />

      <ResumenCompacto items={resumenItems} loading={loadingResumen} title="Resumen" dividers />

      <SolicitudesTable
        data={items}
        loading={loading}
        title="Solicitudes"
        subtitle="Bandeja de todas las solicitudes de personal"
        getEstadoInfo={getEstadoInfo}
        onDetalle={handleOpenDetalle}
        onFirma={() => {}}
        onArchivos={handleOpenArchivos}
        onHistorial={handleOpenHistorial}
        onImprimir={handleImprimir}
        showFirma={false}
        showEditar={false}
        globalFilter={false}
        manualPagination
        totalCount={totalCount}
        pageSize={pagination.pageSize}
        paginationState={pagination}
        onPaginationChange={setPagination}
        extraFilters={extraFilters}
        onRemoveExtraFilter={quitarFiltro}
        onClearExtraFilters={limpiarFiltros}
        enableColumnFilters={false}
        showDensityToggle
        showColumnToggle
        striped
        onRowClick={handleOpenDetalle}
        emptyState={emptyState}
        height={480}
      />

      <Modal
        id="modal-admin-solicitud-detalle"
        open={modalStates.detalle}
        setOpen={(o) => {
          if (!o) closeModal('detalle');
        }}
        title={
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            <span>Detalle de solicitud</span>
          </div>
        }
        size="full"
      >
        {selectedSolicitud && (
          <div className="mb-4">
            <SolicitudHeaderCard solicitud={selectedSolicitud} getEstadoInfo={getEstadoInfo} />
          </div>
        )}
        {loadingDetalle && <InlineLoader message="Cargando detalle..." />}
        {!loadingDetalle && selectedSolicitud && (
          <SolicitudDetalleTab solicitud={selectedSolicitud} />
        )}
      </Modal>

      <Modal
        id="modal-admin-solicitud-archivos"
        open={modalStates.archivos}
        setOpen={(o) => {
          if (!o) closeModal('archivos');
        }}
        title={
          <div className="flex items-center gap-2">
            <Paperclip className="h-5 w-5" />
            <span>Archivos de solicitud</span>
          </div>
        }
        size="full"
      >
        {selectedSolicitud && (
          <div className="mb-4">
            <SolicitudHeaderCard solicitud={selectedSolicitud} getEstadoInfo={getEstadoInfo} />
          </div>
        )}
        {selectedSolicitud && <SolicitudArchivosTab idSolicitud={selectedSolicitud.idSolicitud} />}
      </Modal>

      <WorkflowHistorialModal
        open={modalStates.historial}
        onClose={() => closeModal('historial')}
        titulo="Historial de solicitud"
        encabezado={
          selectedSolicitud ? (
            <SolicitudHeaderCard
              solicitud={selectedSolicitud}
              getEstadoInfo={getEstadoInfo}
              compact
            />
          ) : undefined
        }
        cargando={loadingHistorial}
        idPasoActual={selectedSolicitud?.idPasoActual ?? null}
        estadoNombre={selectedSolicitud?.estadoNombre}
        pasos={pasosWorkflow}
        historial={historial}
        responsablesPorPaso={responsablesPorPaso}
      />

      {selectedSolicitud &&
        createPortal(
          <SolicitudPersonalPDF
            solicitud={selectedSolicitud}
            historial={historial}
            pasosWorkflow={pasosWorkflow}
          />,
          document.body
        )}
    </div>
  );
}
