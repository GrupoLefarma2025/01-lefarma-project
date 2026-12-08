import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PaginationState } from '@tanstack/react-table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { Modal } from '@/components/ui/modal';
import { InlineLoader } from '@/components/ui/inline-loader';
import { SignatureAlert } from '@/components/common/SignatureAlert';
import { ResponsiveFilters } from '@/components/common/ResponsiveFilters';
import { CatalogoToolbar } from '@/apps/educacion-medica/components/CatalogoToolbar';
import { ResumenCompacto } from '@/apps/educacion-medica/components/ResumenCompacto';
import { useAuthStore } from '@/shared/auth/authStore';
import { SolicitudesTable } from '../components/SolicitudesTable';
import { SolicitudAccionesModal } from '../components/SolicitudAccionesModal';
import { LimitesSolicitudCard } from '../components/LimitesSolicitudCard';
import { SolicitudHeaderCard } from '../components/SolicitudHeaderCard';
import { SolicitudDetalleTab } from '../components/SolicitudDetalleTab';
import { SolicitudArchivosTab } from '../components/SolicitudArchivosTab';
import { WorkflowHistorialModal } from '@/components/workflows/WorkflowHistorialModal';
import { SolicitudPersonalPDF } from '../components/PDF/SolicitudPersonalPDF';
import { waitForPrintImages } from '@/utils/waitForPrintImages';
import { CrearSolicitud } from '../components/CrearSolicitud';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useSolicitudesAutorizaciones } from '@/hooks/useSolicitudes';
import { fetchWorkflowEstados } from '@/hooks/useWorkflowEstados';
import type { WorkflowEstado } from '@/types/workflow.types';
import {
  CATEGORIAS_SOLICITUD,
  type SolicitudPersonalResponse,
  type SolicitudPersonalFilterParams,
  type SolicitudPersonalBandejaResponse,
  type SolicitudesPersonalConteosResponse,
  type TipoSolicitudResponse,
} from '@/types/solicitudPersonal.types';
import { tipoSolicitudApi } from '../services/rh.api';
import { toast } from 'sonner';
import {
  calcularRangoPeriodo,
  PERIODOS,
  PERIODO_ULTIMOS_TRES_MESES,
} from '@/utils/date';
import {
  Plus,
  FileText,
  Paperclip,
  Search,
  X,
  Loader2,
  Clock,
  CheckCircle2,
  FileSignature,
  CalendarClock,
  XCircle,
} from 'lucide-react';

type TabSolicitudes = 'pendientes' | 'mias';

const ALL_VALUE = 'all';
const PAGE_SIZE = 10;
const ESTADOS_TERMINALES = ['CERRADA', 'CANCELADA', 'RECHAZADA'];
const ESTADOS_TERMINALES_CODIGOS = ESTADOS_TERMINALES.join(',');
const PERIODOS_SOLICITUDES = [
  { value: ALL_VALUE, label: 'Todos los períodos' },
  ...PERIODOS.filter(
    (periodo) =>
      periodo.value !== 'mes-anterior' && periodo.value !== 'personalizado'
  ),
  { value: PERIODO_ULTIMOS_TRES_MESES, label: 'Últimos 3 meses' },
  { value: 'personalizado', label: 'Personalizado' },
];

interface BaseFilters {
  periodo: string;
  fechaInicio: string;
  fechaFin: string;
}

interface Filters extends BaseFilters {
  estado: string;
  categoria: string;
  idTipoSolicitud: string;
  soloCreadasPorMi: boolean;
}

interface ResumenTramite {
  total: number;
  pendientesFirma: number;
  sinAvanzar7: number;
}

interface ResumenTerminadas {
  total: number;
  cerradas: number;
  canceladas: number;
  rechazadas: number;
}

const initialFilters: Filters = {
  periodo: ALL_VALUE,
  fechaInicio: '',
  fechaFin: '',
  estado: ALL_VALUE,
  categoria: ALL_VALUE,
  idTipoSolicitud: ALL_VALUE,
  soloCreadasPorMi: false,
};

const paginacionInicial: PaginationState = {
  pageIndex: 0,
  pageSize: PAGE_SIZE,
};

const esEstadoTerminal = (estado: WorkflowEstado) =>
  Boolean(estado.codigo && ESTADOS_TERMINALES.includes(estado.codigo.toUpperCase()));

export default function SolicitudesPersonal() {
  usePageTitle(
    'Solicitudes de Personal',
    'Solicitudes de personal para autorización y seguimiento'
  );
  const { hasFirma, firmaEnComprobacion, fetchProfileSignature } = useAuthStore();
  const miId = useAuthStore((state) => state.user?.id);

  const {
    selectedSolicitud,
    selectSolicitud,
    loadingDetalle,
    fetchDetalleCompleto,
    loadingAcciones,
    fetchAcciones,
    acciones,
    loadingHistorial,
    fetchHistorial,
    historial,
    pasosWorkflow,
    responsablesPorPaso,
    getEstadoInfo,
    firmar,
    enviarDirector,
    isSubmittingFirma,
  } = useSolicitudesAutorizaciones();

  const [tab, setTab] = useState<TabSolicitudes>('pendientes');
  const [filtrosPorTab, setFiltrosPorTab] = useState<Record<TabSolicitudes, Filters>>({
    pendientes: initialFilters,
    mias: initialFilters,
  });
  const [busquedaInputPorTab, setBusquedaInputPorTab] = useState<
    Record<TabSolicitudes, string>
  >({
    pendientes: '',
    mias: '',
  });
  const [busquedaAplicadaPorTab, setBusquedaAplicadaPorTab] = useState<
    Record<TabSolicitudes, string>
  >({
    pendientes: '',
    mias: '',
  });
  const [paginacionPorTab, setPaginacionPorTab] = useState<
    Record<TabSolicitudes, PaginationState>
  >({
    pendientes: { ...paginacionInicial },
    mias: { ...paginacionInicial },
  });
  const [dataPorTab, setDataPorTab] = useState<
    Record<TabSolicitudes, SolicitudPersonalResponse[]>
  >({
    pendientes: [],
    mias: [],
  });
  const [totalPorTab, setTotalPorTab] = useState<Record<TabSolicitudes, number>>({
    pendientes: 0,
    mias: 0,
  });
  const [loadingPorTab, setLoadingPorTab] = useState<Record<TabSolicitudes, boolean>>({
    pendientes: true,
    mias: true,
  });
  const [conteos, setConteos] = useState<Record<TabSolicitudes, number>>({
    pendientes: 0,
    mias: 0,
  });
  const [loadingConteos, setLoadingConteos] = useState(true);
  const [resumenTramite, setResumenTramite] = useState<ResumenTramite>({
    total: 0,
    pendientesFirma: 0,
    sinAvanzar7: 0,
  });
  const [resumenTerminadas, setResumenTerminadas] = useState<ResumenTerminadas>({
    total: 0,
    cerradas: 0,
    canceladas: 0,
    rechazadas: 0,
  });
  const [workflowEstados, setWorkflowEstados] = useState<WorkflowEstado[]>([]);
  const [tipos, setTipos] = useState<TipoSolicitudResponse[]>([]);
  const [limitesRefreshKey, setLimitesRefreshKey] = useState(0);
  const [confirmCloseCrear, setConfirmCloseCrear] = useState(false);
  const crearDirtyRef = useRef(false);

  const requestIdsRef = useRef<Record<TabSolicitudes, number>>({
    pendientes: 0,
    mias: 0,
  });
  const conteoRequestIdRef = useRef(0);

  const filtrosActuales = filtrosPorTab[tab];
  const busquedaInputActual = busquedaInputPorTab[tab];
  const busquedaActual = busquedaAplicadaPorTab[tab];
  const paginacionActual = paginacionPorTab[tab];
  const solicitudes = dataPorTab[tab];
  const totalCount = totalPorTab[tab];
  const loading = loadingPorTab[tab];
  const periodoInvalido =
    filtrosActuales.periodo === 'personalizado' &&
    (!filtrosActuales.fechaInicio || !filtrosActuales.fechaFin);

  const [modalStates, setModalStates] = useState({
    detalle: false,
    firma: false,
    archivos: false,
    historial: false,
    crear: false,
  });
  const [solicitudEnEdicion, setSolicitudEnEdicion] = useState<number | null>(null);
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
    if (modalName !== 'crear') {
      selectSolicitud(null);
    }
    if (modalName === 'crear') {
      setSolicitudEnEdicion(null);
    }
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

  const estadosParaTab = useCallback(
    (targetTab: TabSolicitudes) => {
      const activos = workflowEstados.filter((estado) => estado.activo);
      const filtrados =
        targetTab === 'mias'
          ? activos.filter(esEstadoTerminal)
          : activos.filter((estado) => !esEstadoTerminal(estado));
      return filtrados.sort((a, b) => a.idEstado - b.idEstado);
    },
    [workflowEstados]
  );

  const estadosDisponibles = useMemo(
    () => estadosParaTab(tab),
    [estadosParaTab, tab]
  );

  const categoriasOptions = useMemo(
    () => Object.entries(CATEGORIAS_SOLICITUD).filter(([key]) => /^[1-9]\d*$/.test(key)),
    []
  );

  const tiposFiltrados = useMemo(() => {
    if (filtrosActuales.categoria === ALL_VALUE) return tipos;
    return tipos.filter((tipo) => tipo.categoria === filtrosActuales.categoria);
  }, [tipos, filtrosActuales.categoria]);

  const getEstadoInfoById = useCallback(
    (idEstado: number | null | undefined) => {
      if (idEstado == null) return { nombre: 'Desconocido', color: '#94a3b8' };
      const estado = workflowEstados.find((item) => item.idEstado === idEstado);
      return { nombre: estado?.nombre ?? 'Sin estado', color: estado?.colorHex ?? '#94a3b8' };
    },
    [workflowEstados]
  );

  const buildBaseParams = useCallback(
    (filters: BaseFilters, busqueda: string): SolicitudPersonalFilterParams => {
      const params: SolicitudPersonalFilterParams = { verTodas: false };
      const periodoApi =
        filters.periodo === PERIODO_ULTIMOS_TRES_MESES
          ? 'personalizado'
          : filters.periodo;
      if (periodoApi !== ALL_VALUE) {
        params.periodo = periodoApi;
        if (periodoApi === 'personalizado') {
          if (filters.fechaInicio) params.fechaInicio = filters.fechaInicio;
          if (filters.fechaFin) params.fechaFin = filters.fechaFin;
        }
      }
      if (busqueda) params.busqueda = busqueda;
      return params;
    },
    []
  );

  const buildTableParams = useCallback(
    (
      targetTab: TabSolicitudes,
      filters: Filters,
      busqueda: string
    ): SolicitudPersonalFilterParams => {
      const params: SolicitudPersonalFilterParams = {
        ...buildBaseParams(filters, busqueda),
        orderBy: 'FechaCreacion',
        orderDirection: 'desc',
      };

      if (targetTab === 'pendientes') {
        params.soloPendientes = true;
      } else {
        params.estados = ESTADOS_TERMINALES_CODIGOS;
      }

      if (filters.estado !== ALL_VALUE) {
        params.idEstado = Number(filters.estado);
      }
      if (filters.categoria !== ALL_VALUE) {
        params.categoria = filters.categoria;
      }
      if (filters.idTipoSolicitud !== ALL_VALUE) {
        params.idTipoSolicitud = Number(filters.idTipoSolicitud);
      }
      if (filters.soloCreadasPorMi && miId) {
        params.idUsuarioCreador = miId;
      }

      return params;
    },
    [buildBaseParams, miId]
  );

  const fetchTabData = useCallback(
    async (
      targetTab: TabSolicitudes,
      filters: Filters,
      busqueda: string,
      paginacion: PaginationState
    ) => {
      const invalido =
        filters.periodo === 'personalizado' &&
        (!filters.fechaInicio || !filters.fechaFin);
      if (invalido) {
        requestIdsRef.current[targetTab] += 1;
        setLoadingPorTab((prev) => ({ ...prev, [targetTab]: false }));
        return;
      }

      const requestId = ++requestIdsRef.current[targetTab];
      setLoadingPorTab((prev) => ({ ...prev, [targetTab]: true }));

      try {
        const params: SolicitudPersonalFilterParams = {
          ...buildTableParams(targetTab, filters, busqueda),
          page: paginacion.pageIndex + 1,
          pageSize: paginacion.pageSize,
        };
        const res = await API.get<ApiResponse<SolicitudPersonalBandejaResponse>>(
          '/solicitudes-personal/bandeja',
          { params }
        );

        if (requestId !== requestIdsRef.current[targetTab]) return;

        if (res.data?.success) {
          const paged = res.data.data;
          const items = paged?.items ?? [];
          const total = paged?.totalCount ?? 0;
          const resumen = paged?.resumen;
          const ultimaPagina = Math.max(0, Math.ceil(total / paginacion.pageSize) - 1);

          setTotalPorTab((prev) => ({ ...prev, [targetTab]: total }));

          if (targetTab === 'pendientes') {
            setResumenTramite({
              total: resumen?.total ?? 0,
              pendientesFirma: resumen?.pendientesFirma ?? 0,
              sinAvanzar7: resumen?.sinAvanzar7 ?? 0,
            });
          } else {
            setResumenTerminadas({
              total: resumen?.total ?? 0,
              cerradas: resumen?.cerradas ?? 0,
              canceladas: resumen?.canceladas ?? 0,
              rechazadas: resumen?.rechazadas ?? 0,
            });
          }

          if (items.length === 0 && total > 0 && paginacion.pageIndex > ultimaPagina) {
            setPaginacionPorTab((prev) => ({
              ...prev,
              [targetTab]: { ...prev[targetTab], pageIndex: ultimaPagina },
            }));
            return;
          }

          setDataPorTab((prev) => ({ ...prev, [targetTab]: items }));
        } else {
          toast.error(res.data?.message ?? 'Error al cargar solicitudes');
        }
      } catch {
        if (requestId === requestIdsRef.current[targetTab]) {
          toast.error('Error al cargar solicitudes');
        }
      } finally {
        if (requestId === requestIdsRef.current[targetTab]) {
          setLoadingPorTab((prev) => ({ ...prev, [targetTab]: false }));
        }
      }
    },
    [buildTableParams]
  );

  const fetchConteos = useCallback(async () => {
    const requestId = ++conteoRequestIdRef.current;
    setLoadingConteos(true);
    try {
      const res = await API.get<ApiResponse<SolicitudesPersonalConteosResponse>>(
        '/solicitudes-personal/conteos'
      );

      if (requestId !== conteoRequestIdRef.current) return;

      if (res.data?.success) {
        setConteos({
          pendientes: res.data.data?.pendientes ?? 0,
          mias: res.data.data?.terminadas ?? 0,
        });
      }
    } catch {
      if (requestId === conteoRequestIdRef.current) {
        toast.error('Error al cargar los conteos de solicitudes');
      }
    } finally {
      if (requestId === conteoRequestIdRef.current) setLoadingConteos(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchTabData(tab, filtrosActuales, busquedaActual, paginacionActual);
  }, [tab, filtrosActuales, busquedaActual, paginacionActual, fetchTabData]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchConteos();
  }, [fetchConteos]);

  useEffect(() => {
    const term = busquedaInputActual.trim();
    if (term === busquedaActual) return;

    const timer = window.setTimeout(() => {
      setBusquedaAplicadaPorTab((prev) => ({ ...prev, [tab]: term }));
      setPaginacionPorTab((prev) =>
        prev[tab].pageIndex === 0
          ? prev
          : { ...prev, [tab]: { ...prev[tab], pageIndex: 0 } }
      );
    }, 350);

    return () => window.clearTimeout(timer);
  }, [busquedaInputActual, busquedaActual, tab]);

  useEffect(() => {
    void fetchProfileSignature();
  }, [fetchProfileSignature]);

  useEffect(() => {
    let cancelled = false;
    fetchWorkflowEstados('SOLICITUD_PERSONAL')
      .then((data) => {
        if (!cancelled) setWorkflowEstados(data);
      })
      .catch(() => {
        if (!cancelled) setWorkflowEstados([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    tipoSolicitudApi
      .getActivos()
      .then((res) => {
        if (!cancelled) setTipos(res.data.success ? (res.data.data ?? []) : []);
      })
      .catch(() => {
        if (!cancelled) setTipos([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refrescarActual = useCallback(() => {
    void fetchTabData(tab, filtrosActuales, busquedaActual, paginacionActual);
    void fetchConteos();
  }, [
    tab,
    filtrosActuales,
    busquedaActual,
    paginacionActual,
    fetchTabData,
    fetchConteos,
  ]);

  const refrescarDespuesDeAccion = useCallback(() => {
    refrescarActual();
    setLimitesRefreshKey((key) => key + 1);
  }, [refrescarActual]);

  const actualizarFiltro = <K extends keyof Filters>(clave: K, valor: Filters[K]) => {
    setFiltrosPorTab((prev) => ({
      ...prev,
      [tab]: { ...prev[tab], [clave]: valor },
    }));
    setPaginacionPorTab((prev) =>
      prev[tab].pageIndex === 0
        ? prev
        : { ...prev, [tab]: { ...prev[tab], pageIndex: 0 } }
    );
  };

  const handlePeriodoChange = (valor: string) => {
    const rango =
      valor === ALL_VALUE || valor === 'personalizado'
        ? { fechaInicio: '', fechaFin: '' }
        : calcularRangoPeriodo(valor);
    setFiltrosPorTab((prev) => ({
      ...prev,
      [tab]: {
        ...prev[tab],
        periodo: valor,
        fechaInicio: rango.fechaInicio,
        fechaFin: rango.fechaFin,
      },
    }));
    setPaginacionPorTab((prev) =>
      prev[tab].pageIndex === 0
        ? prev
        : { ...prev, [tab]: { ...prev[tab], pageIndex: 0 } }
    );
  };

  const handleCategoriaChange = (valor: string) => {
    const tiposValidos =
      valor === ALL_VALUE
        ? tipos.map((tipo) => tipo.idTipoSolicitud)
        : tipos
            .filter((tipo) => tipo.categoria === valor)
            .map((tipo) => tipo.idTipoSolicitud);

    setFiltrosPorTab((prev) => ({
      ...prev,
      [tab]: {
        ...prev[tab],
        categoria: valor,
        idTipoSolicitud:
          valor === ALL_VALUE
            ? ALL_VALUE
            : prev[tab].idTipoSolicitud !== ALL_VALUE &&
                !tiposValidos.includes(Number(prev[tab].idTipoSolicitud))
              ? ALL_VALUE
              : prev[tab].idTipoSolicitud,
      },
    }));
    setPaginacionPorTab((prev) =>
      prev[tab].pageIndex === 0
        ? prev
        : { ...prev, [tab]: { ...prev[tab], pageIndex: 0 } }
    );
  };

  const handleTabChange = (nextTab: TabSolicitudes) => {    if (nextTab === tab) return;
    const estadoActual = filtrosPorTab[nextTab].estado;
    if (estadoActual !== ALL_VALUE) {
      const validos = estadosParaTab(nextTab).map((estado) => String(estado.idEstado));
      if (!validos.includes(estadoActual)) {
        setFiltrosPorTab((prev) => ({
          ...prev,
          [nextTab]: { ...prev[nextTab], estado: ALL_VALUE },
        }));
      }
    }
    setTab(nextTab);
  };

  const aplicarBusquedaInmediata = () => {
    const term = busquedaInputActual.trim();
    if (term === busquedaActual) return;
    setBusquedaAplicadaPorTab((prev) => ({ ...prev, [tab]: term }));
    setPaginacionPorTab((prev) =>
      prev[tab].pageIndex === 0
        ? prev
        : { ...prev, [tab]: { ...prev[tab], pageIndex: 0 } }
    );
  };

  const limpiarBusqueda = () => {
    setBusquedaInputPorTab((prev) => (prev[tab] === '' ? prev : { ...prev, [tab]: '' }));
    setBusquedaAplicadaPorTab((prev) => (prev[tab] === '' ? prev : { ...prev, [tab]: '' }));
    setPaginacionPorTab((prev) =>
      prev[tab].pageIndex === 0
        ? prev
        : { ...prev, [tab]: { ...prev[tab], pageIndex: 0 } }
    );
  };

  const limpiarFiltros = () => {
    setFiltrosPorTab((prev) => ({ ...prev, [tab]: initialFilters }));
    setBusquedaInputPorTab((prev) => (prev[tab] === '' ? prev : { ...prev, [tab]: '' }));
    setBusquedaAplicadaPorTab((prev) => (prev[tab] === '' ? prev : { ...prev, [tab]: '' }));
    setPaginacionPorTab((prev) =>
      prev[tab].pageIndex === 0
        ? prev
        : { ...prev, [tab]: { ...prev[tab], pageIndex: 0 } }
    );
  };

  const quitarFiltro = (id: string) => {
    switch (id) {
      case 'periodo':
        handlePeriodoChange(ALL_VALUE);
        break;
      case 'estado':
        actualizarFiltro('estado', ALL_VALUE);
        break;
      case 'categoria':
        handleCategoriaChange(ALL_VALUE);
        break;
      case 'idTipoSolicitud':
        actualizarFiltro('idTipoSolicitud', ALL_VALUE);
        break;
      case 'soloCreadasPorMi':
        actualizarFiltro('soloCreadasPorMi', false);
        break;
      case 'search':
        limpiarBusqueda();
        break;
    }
  };

  const periodoLabel = useMemo(() => {
    if (filtrosActuales.periodo === 'personalizado') {
      return filtrosActuales.fechaInicio && filtrosActuales.fechaFin
        ? `${filtrosActuales.fechaInicio} → ${filtrosActuales.fechaFin}`
        : 'Personalizado';
    }
    return (
      PERIODOS_SOLICITUDES.find(
        (periodo) => periodo.value === filtrosActuales.periodo
      )?.label ?? filtrosActuales.periodo
    );
  }, [
    filtrosActuales.periodo,
    filtrosActuales.fechaInicio,
    filtrosActuales.fechaFin,
  ]);

  const extraFilters = useMemo(() => {
    const chips: Array<{ id: string; label: string }> = [];
    const periodoCambio =
      filtrosActuales.periodo !== ALL_VALUE ||
      filtrosActuales.fechaInicio !== '' ||
      filtrosActuales.fechaFin !== '';

    if (periodoCambio) {
      chips.push({ id: 'periodo', label: `Período: ${periodoLabel}` });
    }

    if (filtrosActuales.estado !== ALL_VALUE) {
      chips.push({
        id: 'estado',
        label: `Estado: ${getEstadoInfoById(Number(filtrosActuales.estado)).nombre}`,
      });
    }

    if (filtrosActuales.categoria !== ALL_VALUE) {
      chips.push({
        id: 'categoria',
        label: `Categoría: ${
          CATEGORIAS_SOLICITUD[filtrosActuales.categoria] ?? filtrosActuales.categoria
        }`,
      });
    }

    if (filtrosActuales.idTipoSolicitud !== ALL_VALUE) {
      const tipo = tipos.find(
        (item) => item.idTipoSolicitud === Number(filtrosActuales.idTipoSolicitud)
      );
      chips.push({
        id: 'idTipoSolicitud',
        label: `Tipo: ${tipo?.nombre ?? `#${filtrosActuales.idTipoSolicitud}`}`,
      });
    }

    if (filtrosActuales.soloCreadasPorMi) {
      chips.push({ id: 'soloCreadasPorMi', label: 'Solo creadas por mí' });
    }

    if (busquedaActual) {
      chips.push({ id: 'search', label: `Búsqueda: "${busquedaActual}"` });
    }

    return chips;
  }, [
    filtrosActuales.periodo,
    filtrosActuales.fechaInicio,
    filtrosActuales.fechaFin,
    filtrosActuales.estado,
    filtrosActuales.categoria,
    filtrosActuales.idTipoSolicitud,
    filtrosActuales.soloCreadasPorMi,
    busquedaActual,
    periodoLabel,
    getEstadoInfoById,
    tipos,
  ]);

  const filtrosActivos = useMemo(
    () => extraFilters.filter((filtro) => filtro.id !== 'search').length,
    [extraFilters]
  );

  const resumenItems = useMemo(() => {
    const icono = 'h-3.5 w-3.5 text-slate-400';
    if (tab === 'pendientes') {
      return [
        {
          label: 'en trámite',
          value: resumenTramite.total.toLocaleString('es-MX'),
          icon: <Clock className={icono} />,
        },
        {
          label: 'pendientes de mi firma',
          value: resumenTramite.pendientesFirma.toLocaleString('es-MX'),
          icon: <FileSignature className={icono} />,
        },
        {
          label: 'más de 7 días',
          value: resumenTramite.sinAvanzar7.toLocaleString('es-MX'),
          icon: <CalendarClock className={icono} />,
        },
      ];
    }

    return [
      {
        label: 'terminadas',
        value: resumenTerminadas.total.toLocaleString('es-MX'),
        icon: <CheckCircle2 className={icono} />,
      },
      {
        label: 'cerradas',
        value: resumenTerminadas.cerradas.toLocaleString('es-MX'),
        icon: <CheckCircle2 className={icono} />,
      },
      {
        label: 'canceladas',
        value: resumenTerminadas.canceladas.toLocaleString('es-MX'),
        icon: <XCircle className={icono} />,
      },
      {
        label: 'rechazadas',
        value: resumenTerminadas.rechazadas.toLocaleString('es-MX'),
        icon: <XCircle className={icono} />,
      },
    ];
  }, [tab, resumenTramite, resumenTerminadas]);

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
          <Button
            variant="outline"
            size="sm"
            className="h-8 rounded-lg"
            onClick={limpiarFiltros}
          >
            Limpiar filtros
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="h-8 rounded-lg"
            onClick={refrescarActual}
          >
            Actualizar
          </Button>
        )
      }
    />
  );

  const handleOpenCrear = () => {
    if (hasFirma === false) {
      toast.warning('No has cargado tu firma digital', {
        description:
          'Ve a Configuración > Perfil para subir tu firma y poder crear solicitudes.',
        duration: 6000,
      });
      return;
    }
    setSolicitudEnEdicion(null);
    crearDirtyRef.current = false;
    toggleModal('crear', true);
  };

  const handleOpenEditar = (s: SolicitudPersonalResponse) => {
    if (hasFirma === false) {
      toast.warning('No has cargado tu firma digital', {
        description:
          'Ve a Configuración > Perfil para subir tu firma y poder editar solicitudes.',
        duration: 6000,
      });
      return;
    }
    setSolicitudEnEdicion(s.idSolicitud);
    crearDirtyRef.current = false;
    toggleModal('crear', true);
  };

  const handleOpenDetalle = (s: SolicitudPersonalResponse) => {
    selectSolicitud(s.idSolicitud);
    fetchDetalleCompleto(s.idSolicitud);
    toggleModal('detalle', true);
  };

  const handleOpenFirma = async (s: SolicitudPersonalResponse) => {
    if (hasFirma === false) {
      toast.warning('No has cargado tu firma digital', {
        description:
          'Ve a Configuración > Perfil para subir tu firma y poder firmar solicitudes.',
        duration: 6000,
      });
      return;
    }
    selectSolicitud(s.idSolicitud, s);
    toggleModal('firma', true);
    fetchAcciones(s.idSolicitud);
    await fetchDetalleCompleto(s.idSolicitud);
    await fetchHistorial(s.idSolicitud);
  };

  const handleOpenArchivos = async (s: SolicitudPersonalResponse) => {
    selectSolicitud(s.idSolicitud);
    await fetchDetalleCompleto(s.idSolicitud);
    toggleModal('archivos', true);
  };

  const handleOpenHistorial = async (s: SolicitudPersonalResponse) => {
    selectSolicitud(s.idSolicitud, s);
    await fetchDetalleCompleto(s.idSolicitud);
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

  const accionesBoton = {
    onDetalle: handleOpenDetalle,
    onFirma: handleOpenFirma,
    onArchivos: handleOpenArchivos,
    onHistorial: handleOpenHistorial,
    onImprimir: handleImprimir,
    onEditar: handleOpenEditar,
  };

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

      {hasFirma === false && <SignatureAlert />}

      <LimitesSolicitudCard
        titulo="Mis límites y saldo de vacaciones"
        refreshKey={limitesRefreshKey}
        defaultCollapsed
      />

      <CatalogoToolbar
        left={
          <Tabs value={tab} onValueChange={(value) => handleTabChange(value as TabSolicitudes)}>
            <TabsList className="grid h-10 w-auto grid-cols-2 gap-1 rounded-lg bg-muted/60 p-1">
              <TabsTrigger
                value="pendientes"
                className="group gap-1.5 rounded-lg border-0 px-3 text-sm font-semibold text-muted-foreground transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
              >
                En trámite
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-bold text-foreground group-data-[state=active]:bg-primary-foreground group-data-[state=active]:text-primary">
                  {loadingConteos ? '…' : conteos.pendientes.toLocaleString('es-MX')}
                </span>
              </TabsTrigger>
              <TabsTrigger
                value="mias"
                className="group gap-1.5 rounded-lg border-0 px-3 text-sm font-semibold text-muted-foreground transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
              >
                Terminadas
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-bold text-foreground group-data-[state=active]:bg-primary-foreground group-data-[state=active]:text-primary">
                  {loadingConteos ? '…' : conteos.mias.toLocaleString('es-MX')}
                </span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        }
        right={
          <>
            <Button
              size="sm"
              className="h-9 gap-1.5 rounded-lg px-3"
              onClick={handleOpenCrear}
            >
              <Plus className="h-3.5 w-3.5" />
              Crear solicitud
            </Button>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                className="h-9 rounded-lg border-slate-200 bg-slate-50/60 pl-8 pr-8 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                placeholder="Buscar folio o solicitante..."
                title="Consulta directa en la base de datos por folio o solicitante."
                aria-label="Buscar solicitudes por folio o solicitante"
                value={busquedaInputActual}
                onChange={(event) =>
                  setBusquedaInputPorTab((prev) => ({
                    ...prev,
                    [tab]: event.target.value,
                  }))
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    aplicarBusquedaInmediata();
                  }
                }}
              />
              {busquedaInputActual && (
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
              description="Acota tus solicitudes por período, categoría, tipo, estado y creador."
              align="end"
              desktopWidthClassName="w-[420px]"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="filtro-periodo"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Período
                  </label>
                  <Select value={filtrosActuales.periodo} onValueChange={handlePeriodoChange}>
                    <SelectTrigger
                      id="filtro-periodo"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Selecciona un período" />
                    </SelectTrigger>
                    <SelectContent>
                      {PERIODOS_SOLICITUDES.map((periodo) => (
                        <SelectItem key={periodo.value} value={periodo.value}>
                          {periodo.label}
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
                    value={filtrosActuales.estado}
                    onValueChange={(value) => actualizarFiltro('estado', value)}
                    disabled={workflowEstados.length === 0}
                  >
                    <SelectTrigger
                      id="filtro-estado"
                      className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <SelectValue placeholder="Todos los estados" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_VALUE}>Todos los estados</SelectItem>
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
                    htmlFor="filtro-categoria"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Categoría
                  </label>
                  <Select
                    value={filtrosActuales.categoria}
                    onValueChange={handleCategoriaChange}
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
                    Tipo de solicitud
                  </label>
                  <Select
                    value={filtrosActuales.idTipoSolicitud}
                    onValueChange={(value) => actualizarFiltro('idTipoSolicitud', value)}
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

                

                {filtrosActuales.periodo === 'personalizado' && (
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
                        value={filtrosActuales.fechaInicio}
                        onChange={(event) =>
                          actualizarFiltro('fechaInicio', event.target.value)
                        }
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
                        value={filtrosActuales.fechaFin}
                        onChange={(event) =>
                          actualizarFiltro('fechaFin', event.target.value)
                        }
                      />
                    </div>
                    {periodoInvalido && (
                      <p className="text-[11px] text-amber-600 sm:col-span-2">
                        Selecciona la fecha de inicio y la fecha de fin para consultar.
                      </p>
                    )}
                  </>
                )}

                <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/70 bg-slate-50/60 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/40 sm:col-span-2">
                  <div>
                    <p className="text-xs font-medium">Solo creadas por mí</p>
                    <p className="text-[10px] text-muted-foreground">
                      Muestra solo las solicitudes que registraste tú.
                    </p>
                  </div>
                  <Switch
                    checked={filtrosActuales.soloCreadasPorMi}
                    onCheckedChange={(checked) =>
                      actualizarFiltro('soloCreadasPorMi', checked)
                    }
                  />
                </div>
              </div>
            </ResponsiveFilters>
          </>
        }
        onRefresh={refrescarActual}
        refreshing={loading}
        refreshLabel="Actualizar solicitudes"
        refreshVariant="primary"
      />

      <ResumenCompacto
        items={resumenItems}
        loading={loading}
        title="Resumen"
        dividers
      />

      <SolicitudesTable
        data={solicitudes}
        loading={loading}
        title={tab === 'pendientes' ? 'Solicitudes en trámite' : 'Solicitudes terminadas'}
        subtitle={
          tab === 'pendientes'
            ? 'Solicitudes que aún no se cierran, cancelan o rechazan'
            : 'Cerradas, canceladas o rechazadas'
        }
        getEstadoInfo={getEstadoInfo}
        {...accionesBoton}
        showFirma={tab === 'pendientes'}
        showEditar={tab === 'pendientes'}
        showImprimir={tab === 'mias'}
        globalFilter={false}
        manualPagination
        totalCount={totalCount}
        pageSize={paginacionActual.pageSize}
        paginationState={paginacionActual}
        onPaginationChange={(state) =>
          setPaginacionPorTab((prev) => ({ ...prev, [tab]: state }))
        }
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
        id="modal-solicitud-detalle"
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
        {loadingDetalle && <InlineLoader message="Cargando detalle de la solicitud..." />}
        {!loadingDetalle && !selectedSolicitud && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-muted-foreground">
            <FileText className="h-10 w-10 opacity-30" />
            <p className="text-sm font-medium">Selecciona una solicitud para ver su detalle</p>
          </div>
        )}
        {!loadingDetalle && selectedSolicitud && (
          <SolicitudDetalleTab solicitud={selectedSolicitud} />
        )}
      </Modal>

      <SolicitudAccionesModal
        open={modalStates.firma}
        onClose={() => closeModal('firma')}
        loading={loadingAcciones || loadingDetalle || loadingHistorial}
        solicitud={selectedSolicitud}
        acciones={acciones}
        historial={historial}
        pasosWorkflow={pasosWorkflow}
        getEstadoInfo={getEstadoInfo}
        onFirmar={async (req) => {
          const ok = await firmar(
            req,
            false,
            buildTableParams(tab, filtrosActuales, busquedaActual)
          );
          if (ok) refrescarDespuesDeAccion();
          return ok;
        }}
        onEnviarDirector={async (req, pdfBlob, archivoSoporte) => {
          const ok = await enviarDirector(req, pdfBlob, archivoSoporte);
          if (ok) refrescarDespuesDeAccion();
          return ok;
        }}
        isSubmittingFirma={isSubmittingFirma}
        hasFirma={hasFirma ?? true}
        firmaEnComprobacion={firmaEnComprobacion ?? false}
      />

      <Modal
        id="modal-solicitud-archivos"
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
        {!selectedSolicitud && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-muted-foreground">
            <Paperclip className="h-10 w-10 opacity-30" />
            <p className="text-sm font-medium">Selecciona una solicitud para ver sus archivos</p>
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

      <Modal
        id="modal-crear-solicitud"
        open={modalStates.crear}
        setOpen={(o) => {
          if (!o) closeModal('crear');
        }}
        beforeClose={() => {
          if (!crearDirtyRef.current) return true;
          setConfirmCloseCrear(true);
          return false;
        }}
        title={
          <div className="flex items-center gap-2">
            <Plus className="h-5 w-5" />
            <span>{solicitudEnEdicion ? 'Editar solicitud' : 'Crear solicitud'}</span>
          </div>
        }
        size="full"
      >
        <CrearSolicitud
          key={solicitudEnEdicion ?? 'new'}
          idSolicitud={solicitudEnEdicion ?? undefined}
          onDirtyChange={(dirty) => {
            crearDirtyRef.current = dirty;
          }}
          onClose={() => closeModal('crear')}
          onSaved={() => {
            refrescarDespuesDeAccion();
          }}
        />
      </Modal>

      <AlertDialog open={confirmCloseCrear} onOpenChange={setConfirmCloseCrear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cerrar sin guardar?</AlertDialogTitle>
            <AlertDialogDescription>
              Tienes datos capturados en la solicitud. Si cierras ahora, se perderán.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                crearDirtyRef.current = false;
                setConfirmCloseCrear(false);
                closeModal('crear');
              }}
            >
              Cerrar sin guardar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
