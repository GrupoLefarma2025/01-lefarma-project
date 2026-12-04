import { Fragment, useEffect, useMemo, useCallback, useRef, useState } from 'react';

import { createPortal } from 'react-dom';
import {useNavigate, useSearchParams } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { usePermission } from '@/hooks/usePermission';
import { API } from '@/shared/api/apiClient';
import type { ApiResponse } from '@/types/api.types';
import { DataTable } from '@/components/ui/data-table';
import type { ColumnDef } from '@/components/ui/data-table';
import { TiempoAtencion } from '@/components/ordenes/TiempoAtencion';
import { ProveedorDocumentosModal } from '@/components/proveedores/ProveedorDocumentosModal';
import { ResponsiveFilters } from '@/components/common/ResponsiveFilters';
import { ResumenCompacto } from '@/apps/educacion-medica/components/ResumenCompacto';
import { CatalogoToolbar } from '@/apps/educacion-medica/components/CatalogoToolbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@/components/kibo-ui/combobox';
import {
  Loader2,
  FileText,
  Search,
  RefreshCcw,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  X,
  Paperclip,
  Eye,
  Download,
  Clock,
  AlertCircle,
  XCircle,
  AlertTriangle,
  CircleDollarSign,
  CalendarClock,
  UserRound,
  Printer,
  MoveRight,
  Send,
  RotateCcw,
  Receipt,
  Banknote,
  Upload,
  Pencil,
  Trash2,
  History,
  ShieldCheck,
  Layers,
} from 'lucide-react';
import type { Archivo, ArchivoListItem } from '@/types/archivo.types';
import type { FormaPago, ProveedorCuentaBancaria, TipoGasto } from '@/types/catalogo.types';
import { FileUploader } from '@/components/archivos/FileUploader';
import { FileViewer } from '@/components/archivos/FileViewer';
import { archivoService } from '@/services/archivoService';
import { toast } from 'sonner';
import type { OrdenCompraResponse } from '@/types/ordenCompra.types';
import type { WorkflowEstado } from '@/types/workflow.types';
import { fetchWorkflowEstados } from '@/hooks/useWorkflowEstados';
import type {
  ComprobanteResponse,
  PartidaPendienteResponse,
  HistorialComprobante,
  PartidaFacturacionResponse,
  ComprobanteAsignacionResponse,
} from '@/types/comprobante.types';
import type { Usuario } from '@/types/usuario.types';
import { comprobanteService } from '@/services/comprobanteService';
import { fetchFirmaObjectUrl, firmasEndpoints } from '@/services/firmas.service';
import { waitForPrintImages } from '@/utils/waitForPrintImages';
import { SubirComprobanteModal } from '@/components/facturas/SubirComprobanteModal';
import { SubirComprobantePagoModal } from '@/components/facturas/SubirComprobantePagoModal';
import { FlujoOrdenPDF } from '@/components/ordenes/FlujoOrdenPDF';
import type { ProgresoPasoPDF, HistorialPDFItem, PasoPDFConfig } from '@/components/ordenes/FlujoOrdenPDF';
import { OrdenCompraPDF } from '@/components/ordenes/OrdenCompraPDF';
import { toApiError } from '@/utils/errors';
import { etiquetaResponsables, nombresResponsablesPaso, tituloPasoResponsable } from '@/utils/responsablesPaso';
import { useAuthStore } from '@/shared/auth/authStore';
import { authService } from '@/shared/auth/authService';
import { SignatureAlert } from '@/components/common/SignatureAlert';
import type { PaginationState } from '@tanstack/react-table';
import type { Empresa } from '@/types/auth.types';

interface AccionDisponibleResponse {
  idAccion: number;
  idTipoAccion: number;
  tipoAccionCodigo?: string;
  tipoAccionNombre?: string;
  tipoAccionCambiaEstado?: boolean;
  enviaConcentrado?: boolean;

  requiereComentario: boolean;
  requiereAdjunto: boolean;
  permiteAdjunto: boolean;

  handlers: AccionHandlerResponse[];
  camposWorkflow: WorkflowCampoResponse[];
  camposRequeridos: string[];
}

interface AccionHandlerResponse {
  idHandler: number;
  handlerKey: string;
  requerido: boolean;
  configuracionJson?: string | null;
  ordenEjecucion: number;
  campo?: WorkflowCampoResponse | null;
  validacionExito?: boolean | null;
  validacionMensaje?: string | null;
}

interface WorkflowCampoResponse {
  idWorkflowCampo: number;
  nombreTecnico: string;
  etiquetaUsuario: string;
  tipoControl: string;
  sourceCatalog?: string | null;
}

interface HistorialWorkflowItemResponse {
  idEvento: number;
  idOrden: number;
  idPaso: number;
  nombrePaso?: string | null;
  idAccion: number;
  nombreAccion?: string | null;
  idUsuario: number;
  nombreUsuario?: string | null;
  comentario?: string | null;
  datosSnapshot?: string | null;
  fechaEvento: string;
  firmaDocumento?: boolean;
}

interface WorkflowListItem {
  idWorkflow: number;
  codigoProceso: string;
  nombre: string;
}

interface WorkflowHandlerConfig {
  idHandler: number;
  handlerKey: string;
  requerido: boolean;
  configuracionJson?: string | null;
  ordenEjecucion: number;
  activo: boolean;
  idWorkflowCampo?: number | null;
  campo?: WorkflowCampoConfig | null;
}

interface WorkflowAccionConfig {
  idAccion: number;
  nombreAccion: string;
  idTipoAccion: number;
  tipoAccionCodigo?: string;
  tipoAccionNombre?: string;
  tipoAccionCambiaEstado?: boolean;
  handlers: WorkflowHandlerConfig[];
}

interface WorkflowCampoConfig {
  idWorkflowCampo: number;
  nombreTecnico: string;
  etiquetaUsuario: string;
  tipoControl: string; 
  sourceCatalog?: string | null;
  propiedadEntidad?: string | null;
  validarFiscal?: boolean;
  activo: boolean;
}

interface Proveedor {
  idProveedor: number;
  razonSocial: string;
  rfc?: string;
  codigoPostal?: string;
  regimenFiscalId?: number;
  regimenFiscalDescripcion?: string;
  usoCfdi?: string;
  sinDatosFiscales?: boolean;
  estatus?: number;
  detalle?: {
    personaContactoNombre?: string;
    contactoTelefono?: string;
    contactoEmail?: string;
  };
  cuentasFormaPago?: ProveedorCuentaBancaria[];
}

const PROV_ESTATUS = { NUEVO: 1, APROBADO: 2, RECHAZADO: 3, EDITADO_PENDIENTE: 4 } as const;

interface StagingDiff {
  campo: string;
  valorActual: string | null;
  valorNuevo: string | null;
}

interface StagingData {
  idStaging: number;
  idProveedor: number;
  razonSocial: string;
  rfc: string | null;
  regimenFiscalDescripcion?: string;
  fechaStaging: string;
  diferencias: StagingDiff[];
}

interface WorkflowPasoConfig {
  idPaso: number;
  orden: number;
  nombrePaso: string;
  descripcionAyuda?: string | null;
  esInicio: boolean;
  esFinal: boolean;
  requiereComentario: boolean;
  requiereAdjunto: boolean;
  permiteAdjunto: boolean;
  acciones: WorkflowAccionConfig[];
}

interface WorkflowConfigResponse {
  idWorkflow: number;
  codigoProceso: string;
  pasos: WorkflowPasoConfig[];
  campos: WorkflowCampoConfig[];
}

interface WorkflowFlowResponse {
  idWorkflow: number;
  nombre: string;
  codigoProceso: string;
  version: number;
  activo: boolean;
  pasos: WorkflowPasoFlowResponse[];
}

interface WorkflowPasoFlowResponse {
  idPaso: number;
  orden: number;
  nombrePaso: string;
  idEstado?: number;
  descripcionAyuda?: string | null;
  esInicio: boolean;
  esFinal: boolean;
  activo: boolean;
  requiereFirma: boolean;
  requiereComentario: boolean;
  requiereAdjunto: boolean;
  permiteAdjunto: boolean;
  participantes?: WorkflowPasoParticipanteFlowResponse[];
}

interface WorkflowPasoParticipanteFlowResponse {
  idUsuario?: number | null;
  idRol?: number | null;
  nombreUsuario?: string | null;
  nombreRol?: string | null;
  puestoUsuario?: string | null;
  requiereJefeInmediato: boolean;
  nivelJefe?: number | null;
}

type CampoFormItem = { campo: WorkflowCampoConfig; requerido: boolean; inputKey: string; handlerKey: string; validacionExito?: boolean | null; validacionMensaje?: string | null };

function parseMetadataTipo(metadata: unknown): string | null {
  if (!metadata) return null;
  try {
    const parsed = typeof metadata === 'string' ? JSON.parse(metadata) : metadata;
    if (parsed && typeof parsed === 'object' && 'tipo' in parsed) {
      return String((parsed as Record<string, unknown>).tipo);
    }
  } catch {
    return null;
  }
  return null;
}

function getCamposParaAccion(accion: AccionDisponibleResponse | null): CampoFormItem[] {
  if (!accion) return [];
  const result: CampoFormItem[] = [];
  const seen = new Set<string>();

  const handlers = [...(accion.handlers || [])]
    .sort((a, b) => a.ordenEjecucion - b.ordenEjecucion);

  for (const handler of handlers) {
    try {
      if (handler.handlerKey === 'Field' && handler.campo) {
        const inputKey = handler.campo.nombreTecnico;
        if (!seen.has(inputKey)) {
          seen.add(inputKey);
          result.push({ 
            campo: {
              idWorkflowCampo: handler.campo.idWorkflowCampo,
              nombreTecnico: handler.campo.nombreTecnico,
              etiquetaUsuario: handler.campo.etiquetaUsuario,
              tipoControl: handler.campo.tipoControl,
              sourceCatalog: handler.campo.sourceCatalog,
              activo: true
            }, 
            requerido: handler.requerido, 
            inputKey,
            handlerKey: handler.handlerKey
          });
        }
      }

      if ((handler.handlerKey === 'Document' || handler.handlerKey === 'Archivo') && handler.campo) {
        const inputKey = handler.campo.nombreTecnico;
        if (!seen.has(inputKey)) {
          seen.add(inputKey);
          result.push({ 
            campo: {
              idWorkflowCampo: handler.campo.idWorkflowCampo,
              nombreTecnico: handler.campo.nombreTecnico,
              etiquetaUsuario: handler.campo.etiquetaUsuario,
              tipoControl: handler.campo.tipoControl,
              sourceCatalog: handler.campo.sourceCatalog,
              activo: true
            }, 
            requerido: handler.requerido, 
            inputKey,
            handlerKey: handler.handlerKey
          });
        }
      }

      if (handler.campo?.tipoControl === 'Alerta') {
        const inputKey = handler.campo.nombreTecnico;
        if (!seen.has(inputKey)) {
          seen.add(inputKey);
          result.push({
            campo: {
              idWorkflowCampo: handler.campo.idWorkflowCampo,
              nombreTecnico: handler.campo.nombreTecnico,
              etiquetaUsuario: handler.campo.etiquetaUsuario,
              tipoControl: 'Alerta',
              sourceCatalog: null,
              activo: true
            },
            requerido: false,
            inputKey,
            handlerKey: handler.handlerKey,
            validacionExito: handler.validacionExito,
            validacionMensaje: handler.validacionMensaje
          });
        }
      }
    } catch {
    }
  }
  return result;
}

const fmtFecha = (dateStr: string | null | undefined) => {
  if (!dateStr) return '-';
  try {
    return new Date(dateStr).toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

const fmtFechaHora = (dateStr: string | null | undefined) => {
  if (!dateStr) return '-';
  const fecha = new Date(dateStr);
  if (Number.isNaN(fecha.getTime())) return dateStr;
  return fecha.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const parseFechaArchivo = (dateStr: string) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return new Date(`${dateStr}T00:00:00`);
  return new Date(/([zZ]|[+-]\d{2}:\d{2})$/.test(dateStr) ? dateStr : `${dateStr}Z`);
};

const fmtFechaHoraArchivo = (dateStr: string | null | undefined) => {
  if (!dateStr) return '-';
  const fecha = parseFechaArchivo(dateStr);
  if (Number.isNaN(fecha.getTime())) return dateStr;
  return fecha.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

function FirmaEventoRow({
  idEvento,
  nombreUsuario,
}: {
  idEvento: number;
  nombreUsuario?: string | null;
}) {
  const [url, setUrl] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelado = false;
    let objectUrl: string | null = null;

    fetchFirmaObjectUrl(firmasEndpoints.firmaEvento(idEvento)).then((u) => {
      if (cancelado) {
        if (u) URL.revokeObjectURL(u);
        return;
      }
      objectUrl = u;
      setUrl(u);
    });

    return () => {
      cancelado = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [idEvento]);

  if (url === undefined) {
    return <span data-firma-loading="" className="inline-block h-6 w-20" />;
  }
  if (!url) return null;

  return (
    <div className="flex items-center gap-2">
      <span className="w-20 flex-shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        Firma
      </span>
      <img
        src={url}
        alt={`Firma de ${nombreUsuario || 'usuario'}`}
        className="h-12 max-w-[14rem] object-contain"
      />
    </div>
  );
}

interface MetaArchivoAdjunto {
  modulo?: string; origen?: string; tipo?: string; observaciones?: string;
  paso?: string; nombrePaso?: string; nombreAccion?: string;
  monto?: number; idComprobante?: number; subtipo?: string; archivo?: string;
}

const parseMetaArchivo = (meta: unknown): MetaArchivoAdjunto => {
  if (!meta) return {};
  if (typeof meta === 'string') {
    try { return JSON.parse(meta); } catch { return { observaciones: meta }; }
  }
  if (typeof meta === 'object') return meta as MetaArchivoAdjunto;
  return {};
};

const EXT_BADGE: Record<string, string> = {
  pdf:  'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
  xlsx: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  xls:  'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  docx: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  doc:  'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  png:  'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
  jpg:  'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
  jpeg: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
  webp: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
  gif:  'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
};

type TabBandeja = 'pendientes' | 'terminadas' | 'todos';

interface OrdenCompraConteo {
  pendientes: number;
  terminadas: number;
}

interface OrdenCompraBandejaResumen {
  total: number;
  montoTotal: number;
  vencidas: number;
  porVencerSieteDias: number;
  pagadas: number;
  cerradas: number;
  rechazadas: number;
  canceladas: number;
}

interface OrdenCompraBandejaResponse {
  items: OrdenCompraResponse[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  resumen: OrdenCompraBandejaResumen;
}

interface OrdenCompraCreador {
  idUsuario: number;
  nombre: string;
}

interface OrdenCompraFlujo {
  idWorkflow: number;
  nombre: string;
}

interface FiltrosBandeja {
  search: string;
  creador: number | 'all';
  empresa: number | 'all';
  flujo: number | 'all';
  estado: string;
  anio: string;
  tipoGasto: number | 'all';
  montoMin: string;
  montoMax: string;
  soloVencidas: boolean;
}

const FILTROS_INICIALES: FiltrosBandeja = {
  search: '',
  creador: 'all',
  empresa: 'all',
  flujo: 'all',
  estado: 'all',
  anio: 'all',
  tipoGasto: 'all',
  montoMin: '',
  montoMax: '',
  soloVencidas: false,
};

const CODIGOS_TERMINADOS = ['PAGADA', 'CERRADA', 'RECHAZADA', 'CANCELADA'];

const RESUMEN_VACIO: OrdenCompraBandejaResumen = {
  total: 0,
  montoTotal: 0,
  vencidas: 0,
  porVencerSieteDias: 0,
  pagadas: 0,
  cerradas: 0,
  rechazadas: 0,
  canceladas: 0,
};

export default function AutorizacionesOC() {
  usePageTitle('Autorizaciones OC', 'Bandeja de firmas y detalle de autorización');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const idOrdenParam = searchParams.get('idOrden') ? Number(searchParams.get('idOrden')) : null;
  const { hasFirma, hasFirmaLegacy, fetchProfileSignature } = useAuthStore();
  const sinFirma = hasFirma === false && hasFirmaLegacy === false;

  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingBandeja, setLoadingBandeja] = useState<Record<TabBandeja, boolean>>({
    pendientes: true,
    terminadas: true,
    todos: false,
  });
  const [ordenesPorTab, setOrdenesPorTab] = useState<Record<TabBandeja, OrdenCompraResponse[]>>({
    pendientes: [],
    terminadas: [],
    todos: [],
  });
  const [tab, setTab] = useState<TabBandeja>('pendientes');
  const tabAnteriorRef = useRef<TabBandeja>('pendientes');
  const [todosConsultado, setTodosConsultado] = useState(false);
  const [conteo, setConteo] = useState<OrdenCompraConteo>({ pendientes: 0, terminadas: 0 });
  const [paginacion, setPaginacion] = useState<Record<TabBandeja, PaginationState>>({
    pendientes: { pageIndex: 0, pageSize: 10 },
    terminadas: { pageIndex: 0, pageSize: 10 },
    todos: { pageIndex: 0, pageSize: 10 },
  });
  const [totales, setTotales] = useState<Record<TabBandeja, number>>({
    pendientes: 0,
    terminadas: 0,
    todos: 0,
  });
  const [resumenes, setResumenes] = useState<Record<TabBandeja, OrdenCompraBandejaResumen>>({
    pendientes: RESUMEN_VACIO,
    terminadas: RESUMEN_VACIO,
    todos: RESUMEN_VACIO,
  });
  const [busquedaDebounced, setBusquedaDebounced] = useState<Record<TabBandeja, string>>({
    pendientes: '',
    terminadas: '',
    todos: '',
  });
  const [creadores, setCreadores] = useState<OrdenCompraCreador[]>([]);
  const [flujosFiltro, setFlujosFiltro] = useState<OrdenCompraFlujo[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [tiposGasto, setTiposGasto] = useState<TipoGasto[]>([]);
  const [filtrosPorTab, setFiltrosPorTab] = useState<Record<TabBandeja, FiltrosBandeja>>({
    pendientes: FILTROS_INICIALES,
    terminadas: FILTROS_INICIALES,
    todos: FILTROS_INICIALES,
  });
  const [selectedId, setSelectedId] = useState<number | null>(idOrdenParam);
  const [selectedOrden, setSelectedOrden] = useState<OrdenCompraResponse | null>(null);
  const [documentosProveedorId, setDocumentosProveedorId] = useState<number | null>(null);
  const [acciones, setAcciones] = useState<AccionDisponibleResponse[]>([]);
  const [historial, setHistorial] = useState<HistorialWorkflowItemResponse[]>([]);
  const [workflowsMap, setWorkflowsMap] = useState<Map<number, WorkflowFlowResponse>>(new Map());
  const [pasosWorkflow, setPasosWorkflow] = useState<WorkflowPasoFlowResponse[]>([]);
  const [expandedPasoId, setExpandedPasoId] = useState<number | null>(null);
  const [expandedPartidaId, setExpandedPartidaId] = useState<number | null>(null);
  const pasosContainerRef = useRef<HTMLDivElement | null>(null);

  const [isFirmarModalOpen, setIsFirmarModalOpen] = useState(false);
  const [isSubmittingFirma, setIsSubmittingFirma] = useState(false);
  const [accionSeleccionada, setAccionSeleccionada] = useState<AccionDisponibleResponse | null>(
    null
  );
  const [comentarioFirma, setComentarioFirma] = useState('');
  const [isHistorialModalOpen, setIsHistorialModalOpen] = useState(false);
  const [camposValues, setCamposValues] = useState<Record<string, unknown>>({});
  const [catalogos, setCatalogos] = useState<Record<string, { value: string; label: string }[]>>(
    {}
  );
  const [loadingCatalogos, setLoadingCatalogos] = useState(false);
  const [archivoSubidos, setArchivoSubidos] = useState<Record<string, Archivo[]>>({});
  const [adjuntosLibres, setAdjuntosLibres] = useState<Archivo[]>([]);
  const [archivosOrden, setArchivosOrden] = useState<ArchivoListItem[]>([]);
  const [loadingArchivos, setLoadingArchivos] = useState(false);
  const [isHistorialArchivosOpen, setIsHistorialArchivosOpen] = useState(false);
  const [archivosHistorial, setArchivosHistorial] = useState<ArchivoListItem[]>([]);
  const [loadingHistorialArchivos, setLoadingHistorialArchivos] = useState(false);
  const [viewerArchivoId, setViewerArchivoId] = useState<number | null>(null);

  const [partidasPendientes, setPartidasPendientes] = useState<PartidaPendienteResponse[]>([]);
  const [partidasPendientesPago, setPartidasPendientesPago] = useState<PartidaPendienteResponse[]>([]);
  const [loadingFacturacion, setLoadingFacturacion] = useState(false);
  const [isSubirComprobanteOpen, setIsSubirComprobanteOpen] = useState(false);
  const [isSubirComprobantePagoOpen, setIsSubirComprobantePagoOpen] = useState<string | null>(null);
  const [isSubirAdjuntoOpen, setIsSubirAdjuntoOpen] = useState(false);
  const [observacionesAdjunto, setObservacionesAdjunto] = useState('');
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);

  const [comprobantesWorkflow, setComprobantesWorkflow] = useState<Record<string, import('@/types/comprobante.types').ComprobanteResponse[]>>({});
  const [proveedoresMap, setProveedoresMap] = useState<Map<number, Proveedor>>(new Map());
  const [allProveedoresMap, setAllProveedoresMap] = useState<Map<number, Proveedor>>(new Map());
  const [loadingProveedores, setLoadingProveedores] = useState(false);
  const [stagingMap, setStagingMap] = useState<Map<number, StagingData>>(new Map());
  const [proveedorTab, setProveedorTab] = useState<'actual' | 'cambios'>('actual');
  const [firmasMap, setFirmasMap] = useState<Map<number, string>>(new Map());
  const [workflowEstados, setWorkflowEstados] = useState<WorkflowEstado[]>([]);
  const [formasPagoMap, setFormasPagoMap] = useState<Map<number, FormaPago>>(new Map());

  const [historialComprobantes, setHistorialComprobantes] = useState<HistorialComprobante[]>([]);
  const [isHistorialComprobantesOpen, setIsHistorialComprobantesOpen] = useState(false);
  const [historialCategoria, setHistorialCategoria] = useState<'pago' | 'gasto'>('pago');
  const [eliminandoComprobanteId, setEliminandoComprobanteId] = useState<number | null>(null);
  const [partidaComprobaciones, setPartidaComprobaciones] = useState<PartidaPendienteResponse | null>(null);
  const [facturacionPartida, setFacturacionPartida] = useState<PartidaFacturacionResponse | null>(null);
  const [loadingFacturacionPartida, setLoadingFacturacionPartida] = useState(false);
  const [eliminandoAsignacionId, setEliminandoAsignacionId] = useState<number | null>(null);

  const puedeVerTodas = usePermission({ require: 'orden_compra.puede_ver_todas_las_ordenes' });
  const puedeVerPorEmpresa = usePermission({ require: 'orden_compra.puede_ver_por_empresa' });
  const puedeVerPorFlujo = usePermission({ require: 'orden_compra.puede_ver_por_flujo' });
  const puedeSubirArchivos = usePermission({
    requireAny: ['documentos.subir', 'ordenes.subir_adjuntos'],
  });
  const puedeEliminarArchivos = usePermission({ require: 'documentos.eliminar' });
  const mostrarFiltroFlujo = puedeVerTodas || puedeVerPorFlujo;
  const mostrarFiltroCreador = puedeVerTodas || puedeVerPorEmpresa || puedeVerPorFlujo;

  const ordenes = ordenesPorTab[tab];
  const loadingOrdenes = loadingBandeja[tab];
  const filtros = filtrosPorTab[tab];
  const conteoTodos = todosConsultado ? totales.todos : conteo.pendientes + conteo.terminadas;

  const entrarATodos = (texto: string, origen: TabBandeja) => {
    tabAnteriorRef.current = origen;
    setFiltrosPorTab((prev) => ({
      ...prev,
      [origen]: { ...prev[origen], search: '' },
      todos: { ...prev[origen], search: texto },
    }));
    setBusquedaDebounced((prev) => ({ ...prev, [origen]: '', todos: texto }));
    setPaginacion((prev) =>
      prev.todos.pageIndex === 0 ? prev : { ...prev, todos: { ...prev.todos, pageIndex: 0 } }
    );
    setLoadingBandeja((prev) => (prev.todos ? prev : { ...prev, todos: true }));
    setTab('todos');
  };

  const limpiarVistaTodos = () => {
    setFiltrosPorTab((prev) => ({ ...prev, todos: FILTROS_INICIALES }));
    setBusquedaDebounced((prev) => ({ ...prev, todos: '' }));
    setPaginacion((prev) => ({ ...prev, todos: { ...prev.todos, pageIndex: 0 } }));
    setTotales((prev) => ({ ...prev, todos: 0 }));
    setResumenes((prev) => ({ ...prev, todos: RESUMEN_VACIO }));
    setTodosConsultado(false);
  };

  const salirDeTodos = () => {
    limpiarVistaTodos();
    setTab(tabAnteriorRef.current);
  };

  const cambiarTab = (destino: TabBandeja) => {
    if (destino === tab) return;
    if (destino === 'todos') {
      entrarATodos(filtros.search, tab);
      return;
    }
    if (tab === 'todos') limpiarVistaTodos();
    setTab(destino);
  };

  const actualizarFiltro = <K extends keyof FiltrosBandeja>(clave: K, valor: FiltrosBandeja[K]) => {
    if (clave === 'search' && typeof valor === 'string') {
      if (tab !== 'todos' && valor.trim()) {
        entrarATodos(valor, tab);
        return;
      }
      if (tab === 'todos' && !valor.trim()) {
        salirDeTodos();
        return;
      }
    }
    setFiltrosPorTab((prev) => ({ ...prev, [tab]: { ...prev[tab], [clave]: valor } }));
    if (clave !== 'search') {
      setPaginacion((prev) =>
        prev[tab].pageIndex === 0 ? prev : { ...prev, [tab]: { ...prev[tab], pageIndex: 0 } }
      );
    }
  };
  const limpiarFiltros = () => {
    if (tab === 'todos') {
      salirDeTodos();
      return;
    }
    setFiltrosPorTab((prev) => ({ ...prev, [tab]: FILTROS_INICIALES }));
    setBusquedaDebounced((prev) => (prev[tab] === '' ? prev : { ...prev, [tab]: '' }));
    setPaginacion((prev) =>
      prev[tab].pageIndex === 0 ? prev : { ...prev, [tab]: { ...prev[tab], pageIndex: 0 } }
    );
  };

  const estadosDisponibles = useMemo(() => {
    const activos = workflowEstados.filter((e) => e.activo);
    const esTerminado = (e: WorkflowEstado) =>
      Boolean(e.codigo && CODIGOS_TERMINADOS.includes(e.codigo.toUpperCase()));
    const visibles =
      tab === 'todos'
        ? activos
        : tab === 'pendientes'
          ? activos.filter((e) => !esTerminado(e))
          : activos.filter(esTerminado);
    return visibles.sort((a, b) => a.idEstado - b.idEstado);
  }, [workflowEstados, tab]);

  const aniosDisponibles = useMemo(() => {
    const actual = new Date().getFullYear();
    const inicio = 2026;
    return Array.from({ length: actual - inicio + 1 }, (_, i) => actual - i);
  }, []);

  const getEstadoInfo = (idEstado: number | null | undefined) => {
    if (idEstado == null) return { nombre: 'Desconocido', color: '#94a3b8' };
    const e = workflowEstados.find((est) => est.idEstado === idEstado);
    return { nombre: e?.nombre ?? `Estado ${idEstado}`, color: e?.colorHex ?? '#94a3b8' };
  };
  const formatCurrency = (value: number) =>
    value.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

  const fetchOrdenes = useCallback(async (
    destino: TabBandeja,
    pagina: PaginationState,
    filtrosDestino: FiltrosBandeja,
    termino: string
  ) => {
    const setLoading = (activo: boolean) =>
      setLoadingBandeja((prev) =>
        prev[destino] === activo ? prev : { ...prev, [destino]: activo }
      );
    setLoading(true);
    try {
      const params = new URLSearchParams({
        grupoEstados: destino,
        page: String(pagina.pageIndex + 1),
        pageSize: String(pagina.pageSize),
        orderBy: 'fechaCreacion',
        orderDirection: 'desc',
      });
      if (filtrosDestino.creador !== 'all') params.set('idUsuarioCreador', String(filtrosDestino.creador));
      if (filtrosDestino.empresa !== 'all') params.set('idEmpresa', String(filtrosDestino.empresa));
      if (filtrosDestino.flujo !== 'all') params.set('idWorkflow', String(filtrosDestino.flujo));
      if (filtrosDestino.estado !== 'all') params.set('idEstado', filtrosDestino.estado);
      if (filtrosDestino.anio !== 'all') params.set('anioCreacion', filtrosDestino.anio);
      if (filtrosDestino.tipoGasto !== 'all') params.set('idTipoGasto', String(filtrosDestino.tipoGasto));
      if (filtrosDestino.montoMin.trim()) params.set('montoMin', filtrosDestino.montoMin.trim());
      if (filtrosDestino.montoMax.trim()) params.set('montoMax', filtrosDestino.montoMax.trim());
      if (filtrosDestino.soloVencidas) params.set('soloVencidas', 'true');
      if (termino.trim()) params.set('buscar', termino.trim());

      const res = await API.get<ApiResponse<OrdenCompraBandejaResponse>>(
        `/ordenes/bandeja?${params.toString()}`
      );
      const data = res.data.data;
      const filas = data?.items ?? [];
      setOrdenesPorTab((prev) => ({ ...prev, [destino]: filas }));
      setTotales((prev) => ({ ...prev, [destino]: data?.totalCount ?? 0 }));
      setResumenes((prev) => ({ ...prev, [destino]: data?.resumen ?? RESUMEN_VACIO }));
      if (destino === 'todos') setTodosConsultado(true);
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al cargar bandeja de órdenes');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchConteo = useCallback(async () => {
    try {
      const res = await API.get<ApiResponse<OrdenCompraConteo>>('/ordenes/conteo');
      if (res.data.success && res.data.data) {
        setConteo(res.data.data);
      }
    } catch {
    }
  }, []);

  const fetchCreadores = useCallback(async () => {
    try {
      const res = await API.get<ApiResponse<OrdenCompraCreador[]>>('/ordenes/creadores');
      if (res.data.success && res.data.data) {
        setCreadores(res.data.data);
      }
    } catch {
    }
  }, []);

  const fetchFlujos = useCallback(async () => {
    try {
      const res = await API.get<ApiResponse<OrdenCompraFlujo[]>>('/ordenes/flujos');
      if (res.data.success && res.data.data) {
        setFlujosFiltro(res.data.data);
      }
    } catch {
    }
  }, []);

  const fetchCatalogosFiltros = useCallback(async () => {
    try {
      const res = await API.get<ApiResponse<TipoGasto[]>>('/catalogos/TiposGasto');
      if (res.data.success && res.data.data) {
        setTiposGasto(res.data.data);
      }
    } catch {
    }
  }, []);

  const obtenerProveedorPorId = async (id: number): Promise<Proveedor | null> => {
    try {
      const response = await API.get<ApiResponse<Proveedor>>(`/catalogos/Proveedores/${id}`);
      if (response.data.success && response.data.data) {
        return response.data.data;
      }
      return null;
    } catch (err) {
      console.warn(`Error al obtener proveedor ${id}:`, err);
      return null;
    }
  };

  const cargarProveedoresOrden = async (orden: OrdenCompraResponse) => {
    setLoadingProveedores(true);
    const nuevosProveedores = new Map<number, Proveedor>();
    const nuevosStaging = new Map<number, StagingData>();

    try {
      const idsProveedores: number[] = [];

      if (orden.idProveedor && orden.idProveedor > 0) {
        idsProveedores.push(orden.idProveedor);
      }

      orden.partidas.forEach((p) => {
        if (p.idProveedor && p.idProveedor > 0 && !idsProveedores.includes(p.idProveedor)) {
          idsProveedores.push(p.idProveedor);
        }
      });

      await Promise.all(
        idsProveedores.map(async (id) => {
          const proveedor = await obtenerProveedorPorId(id);
          if (proveedor) {
            nuevosProveedores.set(id, proveedor);
            if (proveedor.estatus === PROV_ESTATUS.EDITADO_PENDIENTE) {
              try {
                const stgRes = await API.get<ApiResponse<StagingData>>(`/catalogos/Proveedores/${id}/staging`);
                if (stgRes.data.success && stgRes.data.data) {
                  nuevosStaging.set(id, stgRes.data.data);
                }
              } catch { }
            }
          }
        })
      );
    } finally {
      setProveedoresMap(nuevosProveedores);
      setStagingMap(nuevosStaging);
      setProveedorTab('actual');
      setLoadingProveedores(false);
    }
  };

  const fetchFirmasUsuarios = async (historialData: HistorialWorkflowItemResponse[]) => {
    try {
      const ultimoEventoPorUsuario = new Map<number, number>();
      const firmaDocumentoByUser = new Map<number, boolean>();
      for (const h of historialData) {
        if (h.idUsuario <= 0) continue;
        if (!firmaDocumentoByUser.has(h.idUsuario)) {
          firmaDocumentoByUser.set(h.idUsuario, h.firmaDocumento !== false);
        }
        if (h.idEvento > (ultimoEventoPorUsuario.get(h.idUsuario) ?? 0)) {
          ultimoEventoPorUsuario.set(h.idUsuario, h.idEvento);
        }
      }

      const results = await Promise.all(
        [...ultimoEventoPorUsuario.entries()]
          .filter(([userId]) => firmaDocumentoByUser.get(userId) !== false)
          .map(async ([userId, idEvento]) =>
            [userId, await fetchFirmaObjectUrl(firmasEndpoints.firmaEvento(idEvento))] as const,
          ),
      );

      const newFirmasMap = new Map<number, string>();
      for (const [userId, url] of results) {
        if (url) newFirmasMap.set(userId, url);
      }

      setFirmasMap((prev) => {
        prev.forEach((u) => URL.revokeObjectURL(u));
        return newFirmasMap;
      });
    } catch {
      setFirmasMap(new Map());
    }
  };

  const padronProveedoresCargado = useRef(false);
  const cargarPadronProveedores = async () => {
    if (padronProveedoresCargado.current) return;
    padronProveedoresCargado.current = true;
    await fetchAllProveedores();
  };

  const fetchDetalle = async (idOrden: number) => {
    try {
      setLoadingDetail(true);
      void cargarPadronProveedores();
      const [ordenRes, accionesRes, historialRes] = await Promise.all([
        API.get<ApiResponse<OrdenCompraResponse>>(`/ordenes/${idOrden}`),
        API.get<ApiResponse<AccionDisponibleResponse[]>>(`/ordenes/${idOrden}/acciones`).catch(
          (err) => {
            return { data: { data: [] } } as { data: { data: AccionDisponibleResponse[] } };
          }
        ),
        API.get<ApiResponse<HistorialWorkflowItemResponse[]>>(
          `/ordenes/${idOrden}/historial-workflow`
        ).catch((): { data: { data: [] } } => ({ data: { data: [] } })),
      ]);

      const orden = ordenRes.data.data || null;
      setSelectedOrden(orden);
      setAcciones(accionesRes.data?.data || []);
      setHistorial(historialRes.data?.data || []);

      const historialData = historialRes.data?.data || [];

      await Promise.all([
        orden ? cargarProveedoresOrden(orden) : Promise.resolve(),
        fetchFirmasUsuarios(historialData),
        fetchArchivosOrden(idOrden),
        fetchPartidasPendientes(idOrden),
      ]);
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al cargar detalle de orden');
    } finally {
      setLoadingDetail(false);
    }
  };

  const fetchArchivosOrden = async (idOrden: number) => {
    try {
      setLoadingArchivos(true);
      const archivos = await archivoService.getAll({
        entidadTipo: 'OrdenCompra',
        entidadId: idOrden,
        soloActivos: true,
      });
      setArchivosOrden(archivos);
    } catch {
      setArchivosOrden([]);
    } finally {
      setLoadingArchivos(false);
    }
  };

  const fetchArchivosHistorial = async (idOrden: number) => {
    try {
      setLoadingHistorialArchivos(true);
      const archivos = await archivoService.getAll({
        entidadTipo: 'OrdenCompra',
        entidadId: idOrden,
        soloActivos: false,
      });
      setArchivosHistorial(archivos.filter((a) => !a.activo));
    } catch {
      setArchivosHistorial([]);
    } finally {
      setLoadingHistorialArchivos(false);
    }
  };

  const abrirHistorialArchivos = () => {
    if (!selectedOrden) return;
    setIsHistorialArchivosOpen(true);
    void fetchArchivosHistorial(selectedOrden.idOrden);
  };

  const handleEliminarArchivo = async (idArchivo: number) => {
    if (!window.confirm('¿Deseas borrar este archivo?')) return;
    try {
      await archivoService.delete(idArchivo);
      toast.success('Archivo borrado correctamente');
      if (selectedOrden) {
        fetchArchivosOrden(selectedOrden.idOrden);
      }
    } catch {
      toast.error('Error al borrar el archivo');
    }
  };

  const handleBorrarTodosComprobantes = async (categoria: 'gasto' | 'pago') => {
    const label = categoria === 'gasto' ? 'gasto' : 'pago';
    if (!window.confirm(`¿Deseas cancelar TODOS los comprobantes de ${label} para esta orden? Se revertirán todas las asignaciones a las partidas. Esta acción no se puede deshacer.`)) return;
    try {
      await comprobanteService.eliminarPorOrden(selectedOrden!.idOrden, categoria);
      toast.success(`Comprobantes de ${label} borrados correctamente`);
      setComprobantesWorkflow((prev) => {
        const next = { ...prev };
        delete next[categoria];
        delete next[categoria === 'gasto' ? 'comprobante_gasto' : 'comprobante_pago'];
        return next;
      });
      fetchDetalle(selectedOrden!.idOrden);
    } catch {
      toast.error(`Error al borrar los comprobantes de ${label}`);
    }
  };

  const fetchPartidasPendientes = async (idOrden: number) => {
    try {
      setLoadingFacturacion(true);
      const [gasto, pago] = await Promise.all([
        comprobanteService.getPartidasPendientes(idOrden, 'gasto'),
        comprobanteService.getPartidasPendientes(idOrden, 'pago'),
      ]);
      setPartidasPendientes(gasto);
      setPartidasPendientesPago(pago);
    } catch {
      setPartidasPendientes([]);
      setPartidasPendientesPago([]);
    } finally {
      setLoadingFacturacion(false);
    }
  };

  const fetchAllWorkflowsFlow = async () => {
    try {
      const res = await API.get<ApiResponse<WorkflowFlowResponse[]>>('/config/workflows/flow');
      if (res.data?.success && res.data.data) {
        const map = new Map<number, WorkflowFlowResponse>();
        for (const w of res.data.data) {
          map.set(w.idWorkflow, w);
        }
        setWorkflowsMap(map);
      }
    } catch {
      setWorkflowsMap(new Map());
    }
  };

  const applyWorkflowToState = (idWorkflow?: number | null) => {
    if (!idWorkflow) {
      setPasosWorkflow([]);
      return;
    }
    const workflow = workflowsMap.get(idWorkflow);
    if (workflow) {
      const pasos = (workflow.pasos || []).filter(p => p.activo).sort((a, b) => a.orden - b.orden);
      setPasosWorkflow(pasos);
    } else {
      setPasosWorkflow([]);
    }
  };

  const fetchEstados = async () => {
    try {
      setWorkflowEstados(await fetchWorkflowEstados());
    } catch {
    }
  };

  const getFormaPagoId = (fp: Record<string, unknown>): number => {
    return (fp.idFormaPago ?? fp.IdFormaPago) as number;
  };

  const getFormaPagoNombre = (fp: Record<string, unknown>): string => {
    return (fp.nombre ?? fp.Nombre ?? 'Sin nombre') as string;
  };

  const fetchFormasPago = async () => {
    try {
      const res = await API.get<ApiResponse<FormaPago[]>>('/catalogos/FormasPago');
      if (res.data?.success && res.data.data) {
        const map = new Map<number, FormaPago>();
        for (const fp of res.data.data) {
          const fpRecord = fp as unknown as Record<string, unknown>;
          const transformed: FormaPago = {
            idFormaPago: getFormaPagoId(fpRecord),
            nombre: getFormaPagoNombre(fpRecord),
          } as FormaPago;
          map.set(transformed.idFormaPago, transformed);
        }
        setFormasPagoMap(map);
      }
    } catch {
    }
  };

  const fetchAllProveedores = async () => {
    try {
      const res = await API.get<ApiResponse<Proveedor[]>>('/catalogos/Proveedores');
      if (res.data?.success && res.data.data) {
        const map = new Map<number, Proveedor>();
        for (const p of res.data.data) {
          map.set(p.idProveedor, p);
        }
        setAllProveedoresMap(map);
      }
    } catch {
    }
  };

  useEffect(() => {
    fetchProfileSignature();
    void Promise.all([fetchEstados(), fetchAllWorkflowsFlow(), fetchFormasPago()]);
    void fetchConteo();
    void fetchCreadores();
    void fetchFlujos();
    void fetchCatalogosFiltros();
    authService
      .getEmpresas()
      .then(setEmpresas)
      .catch(() => setEmpresas([]));
  }, [fetchConteo, fetchCreadores, fetchFlujos, fetchCatalogosFiltros]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setBusquedaDebounced((prev) =>
        prev[tab] === filtros.search ? prev : { ...prev, [tab]: filtros.search }
      );
      setPaginacion((prev) =>
        prev[tab].pageIndex === 0 ? prev : { ...prev, [tab]: { ...prev[tab], pageIndex: 0 } }
      );
    }, 350);
    return () => window.clearTimeout(timer);
  }, [filtros.search, tab]);

  const paginaIndex = paginacion[tab].pageIndex;
  const paginaSize = paginacion[tab].pageSize;
  const filtroCreador = filtrosPorTab[tab].creador;
  const filtroEmpresa = filtrosPorTab[tab].empresa;
  const filtroFlujo = filtrosPorTab[tab].flujo;
  const filtroEstado = filtrosPorTab[tab].estado;
  const filtroAnio = filtrosPorTab[tab].anio;
  const filtroTipoGasto = filtrosPorTab[tab].tipoGasto;
  const filtroMontoMin = filtrosPorTab[tab].montoMin;
  const filtroMontoMax = filtrosPorTab[tab].montoMax;
  const filtroSoloVencidas = filtrosPorTab[tab].soloVencidas;
  const terminoBusqueda = busquedaDebounced[tab];

  const paginaActual = useMemo(
    () => ({ pageIndex: paginaIndex, pageSize: paginaSize }),
    [paginaIndex, paginaSize]
  );

  const filtrosParaFetch = useMemo<FiltrosBandeja>(
    () => ({
      search: terminoBusqueda,
      creador: filtroCreador,
      empresa: filtroEmpresa,
      flujo: filtroFlujo,
      estado: filtroEstado,
      anio: filtroAnio,
      tipoGasto: filtroTipoGasto,
      montoMin: filtroMontoMin,
      montoMax: filtroMontoMax,
      soloVencidas: filtroSoloVencidas,
    }),
    [
      terminoBusqueda,
      filtroCreador,
      filtroEmpresa,
      filtroFlujo,
      filtroEstado,
      filtroAnio,
      filtroTipoGasto,
      filtroMontoMin,
      filtroMontoMax,
      filtroSoloVencidas,
    ]
  );

  useEffect(() => {
    void fetchOrdenes(tab, paginaActual, filtrosParaFetch, terminoBusqueda);
  }, [tab, paginaActual, filtrosParaFetch, terminoBusqueda, fetchOrdenes]);

  useEffect(() => {
    if (selectedId != null) fetchDetalle(selectedId);
  }, [selectedId]);

  useEffect(() => {
    if (selectedId != null) {
      setIsDetailDrawerOpen(true);
    } else {
      setIsDetailDrawerOpen(false);
    }
  }, [selectedId]);

  useEffect(() => {
    if (!selectedOrden) {
      setPasosWorkflow([]);
      return;
    }
    setExpandedPasoId(selectedOrden.idPasoActual ?? null);
    setExpandedPartidaId(null);
    if (selectedOrden.idWorkflow) {
      applyWorkflowToState(selectedOrden.idWorkflow);
    }
  }, [selectedOrden, workflowsMap]);

  const resolverCuentaProveedor = (idCuenta: number) => {
    for (const map of [proveedoresMap, allProveedoresMap]) {
      for (const [, proveedor] of map) {
        const c = proveedor.cuentasFormaPago?.find((x) => x.idCuenta === idCuenta);
        if (c) {
          return {
            idFormaPago: c.idFormaPago ?? null,
            formaPago: c.formaPagoNombre ?? null,
            idBanco: c.idBanco ?? null,
            banco: c.bancoNombre ?? null,
            numeroCuenta: c.numeroCuenta ?? null,
            clabe: c.clabe ?? null,
          };
        }
      }
    }
    return null;
  };

  const cuentaPagoInicial = (() => {
    if (!selectedOrden) return null;
    if (selectedOrden.cuentaPagoTesorero) {
      const t = selectedOrden.cuentaPagoTesorero;
      return {
        idFormaPago: t.idFormaPago ?? null,
        formaPago: t.formaPago ?? null,
        idBanco: t.idBanco ?? null,
        banco: t.banco ?? null,
        numeroCuenta: t.numeroCuenta ?? null,
        clabe: t.clabe ?? null,
      };
    }
    const idCb = selectedOrden.idsCuentasBancarias?.[0];
    return idCb != null ? resolverCuentaProveedor(idCb) : null;
  })();

  const cuentaProveedorOriginal = selectedOrden?.idsCuentasBancarias?.[0] != null
    ? resolverCuentaProveedor(selectedOrden.idsCuentasBancarias[0])
    : null;

  const abrirModalFirma = async (accion: AccionDisponibleResponse) => {
    if (sinFirma) {
      toast.warning('No has cargado tu firma digital', {
        description: 'Ve a Configuración {'>'} Perfil para subir tu firma y poder firmar órdenes.',
        duration: 6000,
      });
      return;
    }

    setAccionSeleccionada(accion);
    setComentarioFirma('');

    const campos = getCamposParaAccion(accion);
    const initialValues: Record<string, unknown> = {};
    if (selectedOrden) {
      const ordenAny = selectedOrden as unknown as Record<string, unknown>;
      const snakeToCamel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
      for (const { campo, inputKey } of campos) {
        const existing =
          ordenAny[campo.nombreTecnico] ?? ordenAny[snakeToCamel(campo.nombreTecnico)];
        if (existing !== undefined && existing !== null) {
          initialValues[inputKey] = existing;
        } else if (campo.tipoControl === 'Booleano' || campo.tipoControl === 'Checkbox') {
          initialValues[inputKey] = false;
        }
      }
    }
    setCamposValues(initialValues);
    setArchivoSubidos({});
    setAdjuntosLibres([]);

    const selectorCampos = campos.filter(
      (c) => c.campo.tipoControl === 'Selector' && c.campo.sourceCatalog
    );
    if (selectorCampos.length > 0) {
      setLoadingCatalogos(true);
      const fetches = selectorCampos
        .filter((c) => !catalogos[c.campo.sourceCatalog!])
        .map(async ({ campo }) => {
          try {
            const res = await API.get<ApiResponse<Record<string, unknown>[]>>(campo.sourceCatalog!);
            const items = res.data.data || [];
            const LABEL_KEYS = ['nombre', 'name', 'etiqueta', 'label', 'titulo'];
            const normalized = items
              .map((item) => {
                const idKey = Object.keys(item).find(
                  (k) => /^id/i.test(k) && typeof item[k] === 'number'
                );
                const labelValue =
                  'cuenta' in item
                    ? `${item['cuenta']}${'descripcion' in item ? ` — ${item['descripcion']}` : ''}`
                    : (() => {
                        const labelKey =
                          Object.keys(item).find((k) => LABEL_KEYS.includes(k.toLowerCase())) ??
                          Object.keys(item).find((k) => k.toLowerCase() === 'descripcion');
                        return labelKey ? String(item[labelKey]) : '';
                      })();
                return {
                  value: idKey ? String(item[idKey]) : '',
                  label: labelValue,
                };
              })
              .filter((i) => i.value && i.label);
            setCatalogos((prev) => ({ ...prev, [campo.sourceCatalog!]: normalized }));
          } catch {
          }
        });
      Promise.all(fetches).finally(() => setLoadingCatalogos(false));
    }

    const archivoCampos = campos.filter(c => c.campo.tipoControl === 'Archivo');
    if (archivoCampos.length > 0 && selectedOrden) {
      try {
        const [resGasto, resPago] = await Promise.all([
          API.get<ApiResponse<PartidaPendienteResponse[]>>(`/facturas/partidas-pendientes?idOrden=${selectedOrden.idOrden}&categoria=gasto`),
          API.get<ApiResponse<PartidaPendienteResponse[]>>(`/facturas/partidas-pendientes?idOrden=${selectedOrden.idOrden}&categoria=pago`),
        ]);
        const tieneGasto = (resGasto.data?.data ?? []).some(p => p.importeFacturado > 0);
        const tienePago = (resPago.data?.data ?? []).some(p => p.importeFacturado > 0);
        if (tieneGasto) {
          setComprobantesWorkflow(prev => ({
            ...prev,
            comprobante_gasto: [{ idComprobante: 0 } as ComprobanteResponse],
          }));
        }
        if (tienePago) {
          setComprobantesWorkflow(prev => ({
            ...prev,
            comprobante_pago: [{ idComprobante: 0 } as ComprobanteResponse],
          }));
        }
      } catch { }
    }

    setIsFirmarModalOpen(true);
  };

  const cerrarModalFirma = () => {
    const archivosParaEliminar = Object.values(archivoSubidos).flat();
    if (archivosParaEliminar.length > 0) {
      archivosParaEliminar.forEach((a) => {
        archivoService.delete(a.id).catch(() => {
        });
      });
    }
    setIsFirmarModalOpen(false);
    setAccionSeleccionada(null);
    setComentarioFirma('');
    setArchivoSubidos({});
    setAdjuntosLibres([]);
    setComprobantesWorkflow({});
  };

  const esRechazo = accionSeleccionada?.tipoAccionCodigo === 'RECHAZAR' || accionSeleccionada?.tipoAccionCodigo === 'CANCELAR' ;
  const esRetorno = accionSeleccionada?.tipoAccionCodigo === 'DEVOLVER';
  const colorAccion = esRechazo
    ? 'text-red-600'
    : esRetorno
      ? 'text-amber-600'
      : 'text-emerald-600';
  const bgAccion = esRechazo
    ? 'bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-800'
    : esRetorno
      ? 'bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-800'
      : 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800';

  const camposParaAccion = useMemo(
    () => getCamposParaAccion(accionSeleccionada),
    [accionSeleccionada]
  );

  const cargarHistorialComprobantes = async (idOrden: number, categoria: 'pago' | 'gasto') => {
    try {
        const res = await API.get(`/facturas/historial-comprobantes?idOrden=${idOrden}&categoria=${categoria}`);
        setHistorialComprobantes(res.data?.data ?? []);
        setHistorialCategoria(categoria);
        setIsHistorialComprobantesOpen(true);
    } catch (error) {
        console.error('[Historial] Error al cargar:', error);
        toast.error('No se pudo cargar el historial de comprobantes');
    }
};

  const handleBorrarComprobante = async (comprobante: HistorialComprobante) => {
    if (!selectedOrden || eliminandoComprobanteId !== null) return;
    const categoria = historialCategoria;
    const label = categoria === 'gasto' ? 'gasto' : 'pago';
    if (!window.confirm(`¿Deseas eliminar este comprobante de ${label}? Solo se revertirán sus asignaciones; los demás comprobantes se conservarán. Esta acción no se puede deshacer.`)) return;

    setEliminandoComprobanteId(comprobante.idComprobante);
    try {
      await comprobanteService.eliminar(comprobante.idComprobante);
      toast.success(`Comprobante de ${label} eliminado correctamente`);

      const quedanComprobantes = historialComprobantes.some(
        (c) => c.activo && c.idComprobante !== comprobante.idComprobante
      );
      setHistorialComprobantes((prev) => prev.map((c) =>
        c.idComprobante === comprobante.idComprobante ? { ...c, activo: false, estado: 3 } : c
      ));
      setComprobantesWorkflow((prev) => {
        const next = { ...prev };
        const claves = [categoria, `comprobante_${categoria}`];
        for (const clave of claves) {
          const lista = next[clave];
          if (!lista?.length) continue;
          if (!quedanComprobantes) {
            delete next[clave];
          } else {
            next[clave] = lista.filter((c) => c.idComprobante !== comprobante.idComprobante);
          }
        }
        return next;
      });

      await fetchDetalle(selectedOrden.idOrden);
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.errors?.[0]?.description ?? err.message ?? `Error al eliminar el comprobante de ${label}`);
    } finally {
      setEliminandoComprobanteId(null);
    }
  };

  const abrirComprobacionesPartida = async (partida: PartidaPendienteResponse) => {
    setPartidaComprobaciones(partida);
    setFacturacionPartida(null);
    setLoadingFacturacionPartida(true);
    try {
      const facturacion = await comprobanteService.getFacturacionPartida(partida.idPartida);
      setFacturacionPartida(facturacion);
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.errors?.[0]?.description ?? err.message ?? 'No se pudieron cargar las comprobaciones de la partida');
    } finally {
      setLoadingFacturacionPartida(false);
    }
  };

  const cerrarComprobacionesPartida = () => {
    if (eliminandoAsignacionId !== null) return;
    setPartidaComprobaciones(null);
    setFacturacionPartida(null);
  };

  const handleEliminarAsignacionParcial = async (asignacion: ComprobanteAsignacionResponse) => {
    if (!selectedOrden || !partidaComprobaciones || eliminandoAsignacionId !== null) return;
    const monto = formatCurrency(asignacion.importeAsignado);
    if (!window.confirm(`¿Deseas eliminar esta comprobación parcial de ${monto}? Se revertirá solo esta asignación de la partida #${partidaComprobaciones.numeroPartida}; las demás comprobaciones se conservarán.`)) return;

    setEliminandoAsignacionId(asignacion.idAsignacion);
    try {
      const facturacionActualizada = await comprobanteService.eliminarAsignacion(asignacion.idAsignacion);
      setFacturacionPartida(facturacionActualizada);
      toast.success('Comprobación parcial eliminada correctamente');

      const otrasPartidasConGasto = partidasPendientes.some(
        (p) => p.idPartida !== partidaComprobaciones.idPartida && p.importeFacturado > 0
      );
      if (!otrasPartidasConGasto && facturacionActualizada.importeFacturado <= 0) {
        setComprobantesWorkflow((prev) => {
          const next = { ...prev };
          delete next.comprobante_gasto;
          return next;
        });
      }

      await Promise.all([
        fetchPartidasPendientes(selectedOrden.idOrden),
        fetchArchivosOrden(selectedOrden.idOrden),
      ]);
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.errors?.[0]?.description ?? err.message ?? 'Error al eliminar la comprobación parcial');
    } finally {
      setEliminandoAsignacionId(null);
    }
  };

  const historialOrdenOrdenado = useMemo(
    () =>
      [...(selectedOrden?.historial ?? [])]
        .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()),
    [selectedOrden?.historial]
  );

  const cuentaPagadaDisplay = useMemo(() => {
    const t = selectedOrden?.cuentaPagoTesorero;
    if (t && (t.numeroCuenta || t.clabe || t.banco)) {
      return { cuenta: t.numeroCuenta ?? null, clabe: t.clabe ?? null, banco: t.banco ?? null };
    }
    const ultimo = historialOrdenOrdenado[0];
    if (ultimo && (ultimo.cuenta || ultimo.clabe || ultimo.banco)) {
      return { cuenta: ultimo.cuenta ?? null, clabe: ultimo.clabe ?? null, banco: ultimo.banco ?? null };
    }
    return null;
  }, [selectedOrden?.cuentaPagoTesorero, historialOrdenOrdenado]);

  const enviarFirma = async () => {
    if (!selectedOrden || !accionSeleccionada) return;
    if (sinFirma) {
      toast.warning('No has cargado tu firma digital', {
        description: 'Ve a Configuración {'>'} Perfil para subir tu firma y poder firmar órdenes.',
        duration: 6000,
      });
      return;
    }
    setIsSubmittingFirma(true);
    try {
      const datosAdicionales: Record<string, unknown> = {};

      for (const { campo, requerido, inputKey, handlerKey } of camposParaAccion) {
        if (campo.tipoControl === 'Archivo') {
          if (requerido) {
            const tieneArchivo = !!archivoSubidos[inputKey]?.length;
            const tieneComprobante = (comprobantesWorkflow[inputKey]?.length ?? 0) > 0;
            const tieneExistente =
              handlerKey === 'Archivo' &&
              archivosOrden.some((a) => parseMetadataTipo(a.metadata) === inputKey);
            if (!tieneArchivo && !tieneComprobante && !tieneExistente) {
              toast.error(`Debes adjuntar: ${campo.etiquetaUsuario}`);
              setIsSubmittingFirma(false);
              return;
            }
          }
          continue;
        }

        if (campo.tipoControl === 'Archivo') {
          const comprobantes = comprobantesWorkflow[inputKey] ?? [];
          for (const comp of comprobantes) {
            const tieneAsignaciones = comp.conceptos?.some(
              (c: { cantidadAsignada?: number; importeAsignado?: number }) =>
                (c.cantidadAsignada ?? 0) > 0 || (c.importeAsignado ?? 0) > 0
            );
            if (!tieneAsignaciones) {
              toast.error(`El comprobante ${comp.nombreEmisor ?? comp.tipoComprobante?.toUpperCase() ?? 'sin nombre'} no tiene asignaciones. Debes asignarlo antes de firmar.`);
              setIsSubmittingFirma(false);
              return;
            }
          }
        }
        const val = camposValues[inputKey];
        const isEmpty = val === undefined || val === null || val === '';
        if (requerido && isEmpty) {
          toast.error(`${campo.etiquetaUsuario} es obligatorio`);
          setIsSubmittingFirma(false);
          return;
        }
        if (!isEmpty) datosAdicionales[inputKey] = val;
      }

      const archivosList = Object.values(archivoSubidos).flat();
      if (archivosList.length > 0) {
        datosAdicionales['archivoContentType'] = archivosList[0].tipoMime;
      }

      const requiereComentario = esRechazo || esRetorno || accionSeleccionada?.requiereComentario;
      if (requiereComentario && !comentarioFirma.trim()) {
        toast.error((esRechazo || esRetorno)
          ? 'Para rechazo o devolución el comentario es obligatorio'
          : 'El comentario es obligatorio para esta acción');
        setIsSubmittingFirma(false);
        return;
      }

      if (
        accionSeleccionada?.requiereAdjunto &&
        adjuntosLibres.length === 0 &&
        archivosOrden.length === 0
      ) {
        toast.error('Debes adjuntar al menos un documento para esta acción');
        setIsSubmittingFirma(false);
        return;
      }

      await API.post(`/ordenes/${selectedOrden.idOrden}/firmar`, {
        idAccion: accionSeleccionada.idAccion,
        comentario: comentarioFirma || null,
        datosAdicionales: Object.keys(datosAdicionales).length > 0 ? datosAdicionales : null,
      });

      toast.success(`Acción "${accionSeleccionada.tipoAccionNombre}" ejecutada correctamente`);
      cerrarModalFirma();
      await Promise.all([
        fetchOrdenes(tab, paginacion[tab], filtrosPorTab[tab], busquedaDebounced[tab]),
        fetchDetalle(selectedOrden.idOrden),
      ]);
      void fetchConteo();
    } catch (error: unknown) {
      const err = toApiError(error);
      const errorMessage =
        err.errors?.[0]?.description ?? err.message ?? 'No fue posible procesar la firma';
      toast.error(errorMessage);
    } finally {
      setIsSubmittingFirma(false);
    }
  };

  const textoBotonConfirmar = accionSeleccionada
    ? `Confirmar ${accionSeleccionada.tipoAccionNombre?.toLowerCase()}`
    : 'Confirmar';

  const pasosMap = useMemo(
    () => new Map(pasosWorkflow.map((paso) => [paso.idPaso, paso])),
    [pasosWorkflow]
  );

  const currentPasoOrden = useMemo(() => {
    if (!selectedOrden?.idPasoActual) return null;
    return pasosMap.get(selectedOrden.idPasoActual)?.orden ?? null;
  }, [selectedOrden?.idPasoActual, pasosMap]);

  const currentPaso = useMemo(
    () => (selectedOrden?.idPasoActual != null ? (pasosMap.get(selectedOrden.idPasoActual) ?? null) : null),
    [selectedOrden?.idPasoActual, pasosMap]
  );

  const getTipoEvento = (item: HistorialWorkflowItemResponse) => {
    const actionName = (item.nombreAccion || '').toLowerCase();
    if (actionName.includes('rechaz')) return 'rechazo';
    if (actionName.includes('devol') || actionName.includes('retorn')) return 'retorno';
    if (
      actionName.includes('autor') ||
      actionName.includes('enviar') ||
      actionName.includes('marcar')||
      actionName.includes('aprob')
    )
      return 'autorizacion';
    return 'otro';
  };

  const progresoPasos = useMemo(() => {
    if (!pasosWorkflow.length) return [];
    const pasoActualConfig = selectedOrden?.idPasoActual
      ? pasosMap.get(selectedOrden.idPasoActual)
      : null;
    const flujoFinalizado = Boolean(pasoActualConfig?.esFinal);
    const eventosPorPasoLocal = new Map<number, HistorialWorkflowItemResponse[]>();
    const pasosCompletados = new Set<number>();
    for (const item of historial) {
      const arr = eventosPorPasoLocal.get(item.idPaso) ?? [];
      arr.push(item);
      eventosPorPasoLocal.set(item.idPaso, arr);

      if (item.datosSnapshot) {
        try {
          const snapshot = JSON.parse(item.datosSnapshot);
          if (snapshot.idPasoAnterior) {
            pasosCompletados.add(snapshot.idPasoAnterior);
          }
        } catch {
        }
      }
    }

    return pasosWorkflow.map((paso) => {
      const eventosPaso = eventosPorPasoLocal.get(paso.idPaso) || [];
      const ultimoEvento = eventosPaso[eventosPaso.length - 1];
      const tipoUltimoEvento = ultimoEvento ? getTipoEvento(ultimoEvento) : null;
      const isActual = selectedOrden?.idPasoActual === paso.idPaso;
      const isRechazado = !isActual && tipoUltimoEvento === 'rechazo';
      const isDevuelto = !isActual && tipoUltimoEvento === 'retorno';
      const isCompletado = !isActual && (
        tipoUltimoEvento === 'autorizacion' || pasosCompletados.has(paso.idPaso)
      );
      const esAnteriorADevuelto = isCompletado && currentPasoOrden !== null && paso.orden > currentPasoOrden;
      const isOmitido =
        !isActual &&
        !isCompletado &&
        !isRechazado &&
        !isDevuelto &&
        ((flujoFinalizado && paso.idPaso !== pasoActualConfig?.idPaso) ||
          (currentPasoOrden !== null && paso.orden < currentPasoOrden));
      return {
        ...paso,
        estadoVisual: isActual
          ? 'actual'
          : isRechazado
            ? 'rechazado'
            : isDevuelto  || esAnteriorADevuelto
              ? 'devuelto'
              : isCompletado
                ? 'completado'
                : isOmitido
                  ? 'omitido'
                  : ('pendiente' as
                      | 'actual'
                      | 'completado'
                      | 'pendiente'
                      | 'omitido'
                      | 'rechazado'
                      | 'devuelto'),
      };
    });
  }, [pasosWorkflow, historial, selectedOrden?.idPasoActual, currentPasoOrden, pasosMap]);

  const historialOrdenado = useMemo(
    () =>
      [...historial].sort(
        (a, b) => new Date(a.fechaEvento).getTime() - new Date(b.fechaEvento).getTime()
      ),
    [historial]
  );

  const eventosPorPaso = useMemo(() => {
    const map = new Map<number, HistorialWorkflowItemResponse[]>();
    for (const item of historialOrdenado) {
      let idPasoEvento = item.idPaso;
      if (getTipoEvento(item) === 'autorizacion' && item.datosSnapshot) {
        try {
          const snapshot = JSON.parse(item.datosSnapshot) as {
            idPasoAnterior?: number | null;
          };
          if (snapshot.idPasoAnterior) idPasoEvento = snapshot.idPasoAnterior;
        } catch {
        }
      }
      const arr = map.get(idPasoEvento) ?? [];
      arr.push(item);
      map.set(idPasoEvento, arr);
    }
    return map;
  }, [historialOrdenado]);

  useEffect(() => {
    if (!selectedOrden?.idPasoActual) return;
    const container = pasosContainerRef.current;
    if (!container) return;
    const target = container.querySelector(
      `[data-paso-id="${selectedOrden.idPasoActual}"]`
    ) as HTMLElement | null;
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [selectedOrden?.idPasoActual, progresoPasos.length]);

  const renderNombreAccion = (item: HistorialWorkflowItemResponse) => {
    return item.nombreAccion || `Acción ${item.idAccion}`;
  };

  const getEventoIcon = (nombreAccion: string | null | undefined) => {
    const n = (nombreAccion || '').toLowerCase();
    if (n.includes('aprob') || n.includes('autoriza'))
      return { Icon: CheckCircle2, color: 'text-emerald-500' };
    if (n.includes('rechaz'))
      return { Icon: XCircle, color: 'text-red-500' };
    if (n.includes('devuelv') || n.includes('retorn'))
      return { Icon: RotateCcw, color: 'text-amber-500' };
    if (n.includes('envi') || n.includes('firma'))
      return { Icon: Send, color: 'text-blue-500' };
    return { Icon: ChevronRight, color: 'text-muted-foreground' };
  };

  const renderMovimientoEvento = (item: HistorialWorkflowItemResponse) => {
    if (!item.datosSnapshot) return null;
    try {
      const snapshot = JSON.parse(item.datosSnapshot) as {
        idPasoAnterior?: number | null;
        idPasoNuevo?: number | null;
      };
      const from = snapshot.idPasoAnterior
        ? pasosMap.get(snapshot.idPasoAnterior)?.nombrePaso
        : null;
      const to = snapshot.idPasoNuevo ? pasosMap.get(snapshot.idPasoNuevo)?.nombrePaso : null;
      if (!from && !to) return null;
      if (from && to && from !== to) return `De ${from} a ${to}`;
      return to ? `Permanece en ${to}` : null;
    } catch {
      return null;
    }
  };

  const alcanceAplicado = puedeVerTodas
    ? 'todas'
    : [
        puedeVerPorEmpresa ? 'por empresa' : null,
        puedeVerPorFlujo ? 'por flujo' : null,
      ]
        .filter(Boolean)
        .join(' y ') || 'propias y pasos';

  const resumen = useMemo(() => {
    const r = resumenes[tab];
    const icono = 'h-3.5 w-3.5 text-slate-400';
    const totalTodos = conteo.pendientes + conteo.terminadas;

    const items = tab === 'pendientes'
      ? [
          { label: 'pendientes', value: r.total, icon: <Clock className={icono} /> },
          { label: 'todos', value: totalTodos, icon: <Layers className={icono} /> },
          { label: 'monto pendiente', value: formatCurrency(r.montoTotal), icon: <CircleDollarSign className={icono} /> },
          { label: 'pago vencido', value: r.vencidas, icon: <AlertTriangle className={icono} /> },
          { label: 'pago en 7 días', value: r.porVencerSieteDias, icon: <CalendarClock className={icono} /> },
        ]
      : tab === 'terminadas'
        ? [
          { label: 'terminadas', value: r.total, icon: <History className={icono} /> },
          { label: 'todos', value: totalTodos, icon: <Layers className={icono} /> },
          { label: 'monto total', value: formatCurrency(r.montoTotal), icon: <CircleDollarSign className={icono} /> },
          { label: 'cerradas', value: r.cerradas, icon: <CheckCircle2 className={icono} /> },
          {
            label: 'rechazadas o canceladas',
            value: r.rechazadas + r.canceladas,
            icon: <XCircle className={icono} />,
          },
          { label: 'pagadas', value: r.pagadas, icon: <Banknote className={icono} /> },
        ]
        : [
          { label: 'resultados', value: r.total, icon: <Search className={icono} /> },
          { label: 'monto total', value: formatCurrency(r.montoTotal), icon: <CircleDollarSign className={icono} /> },
          {
            label: 'pendientes',
            value: r.total - r.pagadas - r.cerradas - r.rechazadas - r.canceladas,
            icon: <Clock className={icono} />,
          },
          { label: 'pagadas', value: r.pagadas, icon: <Banknote className={icono} /> },
          { label: 'cerradas', value: r.cerradas, icon: <CheckCircle2 className={icono} /> },
        ];

    items.push({
      label: alcanceAplicado,
      value: 'Alcance:',
      icon: <ShieldCheck className={icono} />,
    });

    return items;
  }, [resumenes, tab, alcanceAplicado, conteo]);

  const filtrosActivos = useMemo(() => {
    let n = 0;
    if (filtros.creador !== 'all') n++;
    if (filtros.empresa !== 'all') n++;
    if (filtros.flujo !== 'all') n++;
    if (filtros.estado !== 'all') n++;
    if (filtros.anio !== 'all') n++;
    if (filtros.tipoGasto !== 'all') n++;
    if (filtros.montoMin.trim()) n++;
    if (filtros.montoMax.trim()) n++;
    if (filtros.soloVencidas) n++;
    return n;
  }, [filtros]);

  const extraFilters = useMemo(() => {
    const items: Array<{ id: string; label: string }> = [];

    if (filtros.creador !== 'all') {
      const nombre = creadores.find((c) => c.idUsuario === filtros.creador)?.nombre ?? `#${filtros.creador}`;
      items.push({ id: 'creador', label: `Creador: ${nombre}` });
    }
    if (filtros.empresa !== 'all') {
      const nombre = empresas.find((e) => Number(e.idEmpresa) === filtros.empresa)?.nombre ?? `#${filtros.empresa}`;
      items.push({ id: 'empresa', label: `Empresa: ${nombre}` });
    }
    if (filtros.flujo !== 'all') {
      const nombre = flujosFiltro.find((f) => f.idWorkflow === filtros.flujo)?.nombre ?? `#${filtros.flujo}`;
      items.push({ id: 'flujo', label: `Flujo: ${nombre}` });
    }
    if (filtros.estado !== 'all') {
      items.push({ id: 'estado', label: `Estado: ${getEstadoInfo(Number(filtros.estado)).nombre}` });
    }
    if (filtros.anio !== 'all') {
      items.push({ id: 'anio', label: `Año: ${filtros.anio}` });
    }
    if (filtros.tipoGasto !== 'all') {
      const nombre = tiposGasto.find((t) => t.idTipoGasto === filtros.tipoGasto)?.nombre ?? `#${filtros.tipoGasto}`;
      items.push({ id: 'tipoGasto', label: `Tipo de gasto: ${nombre}` });
    }
    if (filtros.montoMin.trim()) {
      items.push({ id: 'montoMin', label: `Monto ≥ ${formatCurrency(Number(filtros.montoMin))}` });
    }
    if (filtros.montoMax.trim()) {
      items.push({ id: 'montoMax', label: `Monto ≤ ${formatCurrency(Number(filtros.montoMax))}` });
    }
    if (filtros.soloVencidas) {
      items.push({ id: 'soloVencidas', label: 'Solo vencidas' });
    }
    if (busquedaDebounced[tab]) {
      items.push({ id: 'search', label: `Búsqueda: "${busquedaDebounced[tab]}"` });
    }

    return items;
  }, [filtros, creadores, empresas, flujosFiltro, tiposGasto, busquedaDebounced, tab, getEstadoInfo, formatCurrency]);

  const quitarFiltro = (id: string) => {
    switch (id) {
      case 'creador': actualizarFiltro('creador', 'all'); break;
      case 'empresa': actualizarFiltro('empresa', 'all'); break;
      case 'flujo': actualizarFiltro('flujo', 'all'); break;
      case 'estado': actualizarFiltro('estado', 'all'); break;
      case 'anio': actualizarFiltro('anio', 'all'); break;
      case 'tipoGasto': actualizarFiltro('tipoGasto', 'all'); break;
      case 'montoMin': actualizarFiltro('montoMin', ''); break;
      case 'montoMax': actualizarFiltro('montoMax', ''); break;
      case 'soloVencidas': actualizarFiltro('soloVencidas', false); break;
      case 'search':
        if (tab === 'todos') {
          salirDeTodos();
          break;
        }
        setFiltrosPorTab((prev) => ({ ...prev, [tab]: { ...prev[tab], search: '' } }));
        setBusquedaDebounced((prev) => ({ ...prev, [tab]: '' }));
        break;
    }
  };

  const subtitleBandeja = useMemo(() => {
    if (loadingOrdenes) return 'Cargando órdenes…';

    if (tab === 'pendientes') {
      return 'Órdenes que requieren atención en autorización, pago o comprobación.';
    }

    if (tab === 'terminadas') {
      return 'Historial de órdenes que ya concluyeron su ciclo.';
    }

    return busquedaDebounced.todos
      ? 'Resultados de la búsqueda en órdenes pendientes y terminadas.'
      : 'Pendientes y terminadas en una sola lista.';
  }, [loadingOrdenes, tab, busquedaDebounced.todos]);

  const tituloBandeja = useMemo(() => {
    if (tab === 'pendientes') return 'Órdenes pendientes';
    if (tab === 'terminadas') return 'Órdenes terminadas';
    return 'Todas las órdenes';
  }, [tab]);

  const columns: ColumnDef<OrdenCompraResponse>[] = useMemo(() => [
    {
      accessorKey: 'folio',
      header: 'Folio',
      cell: ({ row }) => {
        const razonSocial = row.original.razonSocialProveedor;
        return (
          <div className="flex flex-col">
            <span className="font-medium">{row.original.folio}</span>
            <span className="text-xs text-muted-foreground">
              {razonSocial ? `Proveedor ${razonSocial}` : `Proveedor #${row.original.idProveedor || 'N/A'}`}
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: 'empresaNombre',
      header: 'Empresa',
      cell: ({ row }) => (
        <span className="text-xs">
          {row.original.empresaNombre ?? '-'}
        </span>
      ),
      size: 140,
    },
    {
      accessorKey: 'total',
      header: 'Monto',
      cell: ({ row }) => (
        <span className="font-medium">
          {row.original.total.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
        </span>
      ),
    },
    {
      id: 'descripcionPartidas',
      header: 'Descripcion',
      cell: ({ row }) => {
        const descripcion = row.original.partidas?.map((p) => p.descripcion).filter(Boolean).join(', ') || '-';
        return (
          <span
            title={descripcion}
            className="text-xs text-muted-foreground line-clamp-2 max-w-[200px]"
          >
            {descripcion}
          </span>
        );
      },
      size: 200,
    },
    {
      accessorKey: 'fechaLimitePago',
      header: 'Limite de pago',
      cell: ({ row }) => (
        <span className="text-sm">
          {fmtFecha(row.original.fechaLimitePago)}
        </span>
      ),
    },
    {
      accessorKey: 'fechaSolicitud',
      header: 'Fecha solicitud',
      cell: ({ row }) => (
        <span className="text-sm">
          {fmtFecha(row.original.fechaSolicitud || row.original.fechaCreacion)}
        </span>
      ),
    },
    {
      accessorKey: 'idEstado',
      header: 'Estado',
      cell: ({ row }) => {
        const info = getEstadoInfo(row.original.idEstado);
        return (
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors"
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
      accessorKey: 'solicitanteNombre',
      header: 'Solicitante',
      cell: ({ row }) => (
        <span className="text-xs">
          {row.original.solicitanteNombre ?? '-'}
        </span>
      ),
      size: 150,
    },
    {
      id: 'acciones',
      header: '',
      cell: ({ row }) => (
        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={(e) => { e.stopPropagation(); setSelectedId(row.original.idOrden); setIsDetailDrawerOpen(true); }}
          >
            <Eye className="h-3.5 w-3.5" />
            Revisar
          </Button>
          {row.original.idEstado === 1 && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={(e) => { e.stopPropagation(); navigate(`/cxp/ordenes/editar/${row.original.idOrden}`); }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </Button>
          )}
        </div>
      ),
    },
  ], [workflowEstados, navigate]);

  return (
    <div className="space-y-6">
      {sinFirma && <SignatureAlert />}

      <CatalogoToolbar
        left={
          <>
            <Tabs value={tab} onValueChange={(v) => cambiarTab(v as TabBandeja)}>
              <TabsList className="grid h-10 w-auto grid-cols-3 gap-1 rounded-lg bg-muted/60 p-1">
                <TabsTrigger
                  value="pendientes"
                  className="group gap-1.5 rounded-lg border-0 px-3 text-sm font-semibold text-muted-foreground transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
                >
                  Pendientes
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-bold text-foreground group-data-[state=active]:bg-primary-foreground group-data-[state=active]:text-primary">
                    {conteo.pendientes}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="terminadas"
                  className="group gap-1.5 rounded-lg border-0 px-3 text-sm font-semibold text-muted-foreground transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
                >
                  Terminadas
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-bold text-foreground group-data-[state=active]:bg-primary-foreground group-data-[state=active]:text-primary">
                    {conteo.terminadas}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="todos"
                  className="group gap-1.5 rounded-lg border-0 px-3 text-sm font-semibold text-muted-foreground transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
                >
                  Todos
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-bold text-foreground group-data-[state=active]:bg-primary-foreground group-data-[state=active]:text-primary">
                    {conteoTodos}
                  </span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </>
        }
        right={
          <>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                className="h-9 rounded-lg border-slate-200 bg-slate-50/60 pl-8 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                placeholder="Buscar por folio, proveedor o notas"
                title="Busca en órdenes pendientes y terminadas por folio, razón social del proveedor, notas generales o nota de forma de pago."
                aria-label="Buscar órdenes"
                value={filtros.search}
                onChange={(e) => actualizarFiltro('search', e.target.value)}
              />
            </div>
            <ResponsiveFilters
              activeCount={filtrosActivos}
              onClear={limpiarFiltros}
              title="Filtros de la bandeja"
              description="Acota las órdenes por creador, empresa, flujo y estado."
              desktopWidthClassName="w-[420px]"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {mostrarFiltroCreador && (
                  <div className="space-y-1">
                    <label htmlFor="filtro-creador" className="text-xs font-medium text-muted-foreground">Creador</label>
                    <Select
                      value={String(filtros.creador)}
                      onValueChange={(v) => actualizarFiltro('creador', v === 'all' ? 'all' : Number(v))}
                    >
                      <SelectTrigger id="filtro-creador" className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40">
                        <SelectValue placeholder="Todos los creadores" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos los creadores</SelectItem>
                        {creadores.map((c) => (
                          <SelectItem key={c.idUsuario} value={String(c.idUsuario)}>
                            {c.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="filtro-empresa" className="text-xs font-medium text-muted-foreground">Empresa</label>
                  <Select
                    value={String(filtros.empresa)}
                    onValueChange={(v) => actualizarFiltro('empresa', v === 'all' ? 'all' : Number(v))}
                  >
                    <SelectTrigger id="filtro-empresa" className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40">
                      <SelectValue placeholder="Todas las empresas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas las empresas</SelectItem>
                      {empresas.map((emp) => (
                        <SelectItem key={emp.idEmpresa} value={String(emp.idEmpresa)}>
                          {emp.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {mostrarFiltroFlujo && (
                  <div className="space-y-1">
                    <label htmlFor="filtro-flujo" className="text-xs font-medium text-muted-foreground">Flujo</label>
                    <Select
                      value={String(filtros.flujo)}
                      onValueChange={(v) => actualizarFiltro('flujo', v === 'all' ? 'all' : Number(v))}
                    >
                      <SelectTrigger id="filtro-flujo" className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40">
                        <SelectValue placeholder="Todos los flujos" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos los flujos</SelectItem>
                        {flujosFiltro.map((f) => (
                          <SelectItem key={f.idWorkflow} value={String(f.idWorkflow)}>
                            {f.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="filtro-estado" className="text-xs font-medium text-muted-foreground">Estado</label>
                  <Select
                    value={filtros.estado}
                    onValueChange={(v) => actualizarFiltro('estado', v)}
                  >
                    <SelectTrigger id="filtro-estado" className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40">
                      <SelectValue placeholder="Todos los estados" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos los estados</SelectItem>
                      {estadosDisponibles.map((e) => (
                        <SelectItem key={e.idEstado} value={String(e.idEstado)}>
                          {e.nombre ?? `Estado ${e.idEstado}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="filtro-anio" className="text-xs font-medium text-muted-foreground">Año de creación</label>
                  <Select
                    value={filtros.anio}
                    onValueChange={(v) => actualizarFiltro('anio', v)}
                  >
                    <SelectTrigger id="filtro-anio" className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40">
                      <SelectValue placeholder="Todos los años" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos los años</SelectItem>
                      {aniosDisponibles.map((anio) => (
                        <SelectItem key={anio} value={String(anio)}>
                          {anio}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="filtro-tipo-gasto" className="text-xs font-medium text-muted-foreground">Tipo de gasto</label>
                  <Select
                    value={String(filtros.tipoGasto)}
                    onValueChange={(v) => actualizarFiltro('tipoGasto', v === 'all' ? 'all' : Number(v))}
                  >
                    <SelectTrigger id="filtro-tipo-gasto" className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40">
                      <SelectValue placeholder="Todos los tipos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos los tipos</SelectItem>
                      {tiposGasto.map((tipo) => (
                        <SelectItem key={tipo.idTipoGasto} value={String(tipo.idTipoGasto)}>
                          {tipo.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="filtro-monto-min" className="text-xs font-medium text-muted-foreground">Monto mínimo</label>
                  <Input
                    id="filtro-monto-min"
                    type="number"
                    min={0}
                    className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    placeholder="0"
                    value={filtros.montoMin}
                    onChange={(e) => actualizarFiltro('montoMin', e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="filtro-monto-max" className="text-xs font-medium text-muted-foreground">Monto máximo</label>
                  <Input
                    id="filtro-monto-max"
                    type="number"
                    min={0}
                    className="h-9 rounded-lg border-slate-200 bg-slate-50/60 text-xs dark:border-slate-800 dark:bg-slate-900/40"
                    placeholder="Sin límite"
                    value={filtros.montoMax}
                    onChange={(e) => actualizarFiltro('montoMax', e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="filtro-solo-vencidas" className="text-xs font-medium text-muted-foreground">Solo vencidas</label>
                  <div className="flex h-9 items-center gap-2">
                    <Switch
                      id="filtro-solo-vencidas"
                      checked={filtros.soloVencidas}
                      onCheckedChange={(v) => actualizarFiltro('soloVencidas', v)}
                    />
                    <span className="text-xs text-muted-foreground">Límite de pago anterior a hoy</span>
                  </div>
                </div>
              </div>
            </ResponsiveFilters>
          </>
        }
        onRefresh={() => {
          void fetchOrdenes(tab, paginacion[tab], filtrosPorTab[tab], busquedaDebounced[tab]);
          void fetchConteo();
        }}
        refreshing={loadingOrdenes}
        refreshLabel="Actualizar bandeja"
        refreshVariant="primary"
      />

      <ResumenCompacto items={resumen} loading={loadingOrdenes} title="Resumen" dividers />

      <DataTable
        columns={columns}
        data={ordenes}
        title={tituloBandeja}
        subtitle={subtitleBandeja}
        showRowCount
        showDensityToggle
        showColumnToggle
        striped
        pagination
        manualPagination
        totalCount={totales[tab]}
        paginationState={paginacion[tab]}
        onPaginationChange={(state) => setPaginacion((prev) => ({ ...prev, [tab]: state }))}
        pageSize={paginacion[tab].pageSize}
        loading={loadingOrdenes}
        globalFilter={false}
        extraFilters={extraFilters}
        onRemoveExtraFilter={quitarFiltro}
        onClearExtraFilters={limpiarFiltros}
        onRowClick={(row) => { setSelectedId((row as OrdenCompraResponse).idOrden); setIsDetailDrawerOpen(true); }}
        isRowSelected={(row) => (row as OrdenCompraResponse).idOrden === selectedId}
        height={460}
      />

      <Modal
        id="modal-detalle-oc"
        open={isDetailDrawerOpen}
        setOpen={(open) => {
          setIsDetailDrawerOpen(open);
          if (!open) setSelectedId(null);
        }}
        title={
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            <span>Detalle de orden de compra</span>
          </div>
        }
        size="full"
        compact
      >
        <div className="-mx-4 px-4">
          {loadingDetail && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando detalle...
            </div>
          )}

          {!loadingDetail && !selectedOrden && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-muted-foreground">
              <FileText className="h-10 w-10 opacity-30" />
              <p className="text-sm font-medium">Aquí se mostrará el detalle de la orden</p>
              <p className="text-xs opacity-70">Selecciona una orden de la lista para ver su información</p>
            </div>
          )}

          {!loadingDetail && selectedOrden && (
            <>
              <Tabs defaultValue="detalle" className="flex h-full min-h-0 flex-col">
                      <div className="bg-muted/20 rounded-lg border px-3 py-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold">{selectedOrden.folio}</p>
                          {selectedOrden.idProveedor && proveedoresMap.has(selectedOrden.idProveedor) ? (
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                              <p className="min-w-0 truncate font-medium text-foreground">
                                {proveedoresMap.get(selectedOrden.idProveedor)?.razonSocial}
                              </p>
                              <p className="text-[10px]">
                                RFC: {proveedoresMap.get(selectedOrden.idProveedor)?.rfc || 'N/A'}
                              </p>
                            </div>
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              {loadingProveedores ? 'Cargando proveedor...' : 'Sin proveedor asignado'}
                            </p>
                          )}
                        </div>
                        {(() => {
                          const info = getEstadoInfo(selectedOrden.idEstado);
                          return (
                            <span
                              className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                              style={{
                                borderColor: info.color,
                                color: info.color,
                                backgroundColor: info.color + '15',
                              }}
                            >
                              {info.nombre}
                            </span>
                          );
                        })()}
                      </div>

                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <div className="rounded-md border bg-background px-2 py-1">
                          <p className="text-[11px] text-muted-foreground">Subtotal</p>
                          <p className="text-sm font-semibold">
                            {formatCurrency(selectedOrden.subtotal)}
                          </p>
                        </div>
                        <div className="rounded-md border bg-background px-2 py-1">
                          <p className="text-[11px] text-muted-foreground">Total</p>
                          <p className="text-sm font-semibold">
                            {formatCurrency(selectedOrden.total)}
                          </p>
                        </div>
                        {selectedOrden.nombreTraslado && (
                          <div className="rounded-md border bg-background px-2 py-1">
                            <p className="text-[11px] text-muted-foreground">Folio de transporte</p>
                            <p className="text-sm font-semibold">{selectedOrden.nombreTraslado}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {}
                    {selectedOrden && acciones.filter(a => !a.enviaConcentrado).length > 0 && (
                      <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/80 p-3 shadow-sm backdrop-blur-sm dark:border-blue-800 dark:bg-blue-950/20">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Acciones disponibles
                            </span>
                            <Badge variant="outline" className="text-[10px] border-blue-200 text-blue-700 dark:border-blue-800 dark:text-blue-300">
                              Paso actual
                            </Badge>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {acciones
                              .filter(a => !a.enviaConcentrado)
                              .map((a) => (
                              <Button
                                key={a.idAccion}
                                size="sm"
                                className={(() => {
                                  const styles: Record<string, string> = {
                                    'APROBAR': 'bg-blue-600 hover:bg-blue-700 text-white',
                                    'AUTORIZAR': 'bg-blue-600 hover:bg-blue-700 text-white',
                                    'RECHAZAR': 'bg-red-600 hover:bg-red-700 text-white',
                                    'DEVOLVER': 'bg-amber-500 hover:bg-amber-600 text-white',
                                    'CANCELAR': 'bg-red-600 hover:bg-red-700 text-white',
                                    'CERRAR': 'bg-emerald-600 hover:bg-emerald-700 text-white',
                                    'ENVIAR_TESORERIA': 'bg-blue-600 hover:bg-blue-700 text-white',
                                    'MARCAR_PAGADA': 'bg-blue-600 hover:bg-blue-700 text-white',
                                    'NOTIFICACION': 'bg-amber-500 hover:bg-amber-600 text-white',
                                    'ENVIAR': 'bg-blue-600 hover:bg-blue-700 text-white',
                                  };
                                  return styles[a.tipoAccionCodigo ?? ''] ?? 'bg-blue-600 hover:bg-blue-700 text-white';
                                })()}
                                onClick={(e) => { e.stopPropagation(); abrirModalFirma(a); }}
                              >
                                {a.tipoAccionNombre}
                              </Button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    <TabsList className="bg-background sticky top-0 z-10 mt-2 grid h-9 w-full grid-cols-4 border p-1">
                      <TabsTrigger
                        value="detalle"
                        className="border border-transparent text-xs font-semibold data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
                      >
                        Detalle completo
                      </TabsTrigger>
                      <TabsTrigger
                        value="autorizar"
                        className="border border-transparent text-xs font-semibold data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
                      >
                        Firmar
                      </TabsTrigger>
                      <TabsTrigger
                        value="facturacion"
                        className="border border-transparent text-xs font-semibold data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
                        onClick={() => selectedOrden && fetchPartidasPendientes(selectedOrden.idOrden)}
                      >
                        Comprobantes
                      </TabsTrigger>
                      <TabsTrigger
                        value="archivos"
                        className="border border-transparent text-xs font-semibold data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
                      >
                        Archivos
                        {archivosOrden.length > 0 && (
                          <span className="bg-primary-foreground/20 ml-1.5 inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none data-[state=active]:bg-white/20">
                            {archivosOrden.length}
                          </span>
                        )}
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent
                      value="detalle"
                      className="mt-3 space-y-3 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:pr-1"
                    >
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        {selectedOrden.idProveedor && proveedoresMap.has(selectedOrden.idProveedor) ? (
                          (() => {
                            const prov = proveedoresMap.get(selectedOrden.idProveedor)!;
                            const estatus = prov.estatus ?? 0;
                            const isNoAutorizado = estatus !== PROV_ESTATUS.APROBADO && estatus !== PROV_ESTATUS.EDITADO_PENDIENTE;
                            const isEdicionPendiente = estatus === PROV_ESTATUS.EDITADO_PENDIENTE;
                            const staging = stagingMap.get(selectedOrden.idProveedor!);

                            if (isNoAutorizado) {
                              return (
                                <div className="col-span-2 rounded-md border-2 border-amber-400 bg-amber-50 px-2 py-2 dark:bg-amber-950/30">
                                  <div className="flex items-center justify-between">
                                    <p className="text-muted-foreground">Proveedor (Cabecero)</p>
                                    <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[9px] font-medium text-blue-600">
                                      Nivel orden
                                    </span>
                                  </div>
                                  <p className="font-medium text-red-700 dark:text-red-400">
                                    {prov.razonSocial}
                                  </p>
                                  <p className="text-[10px] text-muted-foreground">
                                    RFC: {prov.rfc || 'N/A'}
                                    {prov.regimenFiscalDescripcion && <span className="ml-2">• {prov.regimenFiscalDescripcion}</span>}
                                  </p>
                                  <button
                                    type="button"
                                    title="Carátula bancaria y/o constancia de situación fiscal"
                                    onClick={() => setDocumentosProveedorId(selectedOrden.idProveedor!)}
                                    className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 hover:underline"
                                  >
                                    <Eye className="h-3 w-3" />
                                    Ver documentos del proveedor
                                  </button>
                                  <div className="mt-1.5 rounded border border-red-300 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 dark:border-red-700 dark:bg-red-950/40 dark:text-red-300">
                                    ⚠ Proveedor no autorizado
                                  </div>
                                </div>
                              );
                            }

                            if (isEdicionPendiente && staging) {
                              return (
                                <div className="col-span-2 rounded-md border-2 border-purple-400 bg-background px-2 py-2 dark:border-purple-500">
                                  <div className="mb-1.5 rounded border border-purple-300 bg-purple-50 px-2 py-1 text-[11px] font-semibold text-purple-800 dark:border-purple-600 dark:bg-purple-950/40 dark:text-purple-200">
                                    ✎ Hay una edición pendiente por aprobar
                                  </div>
                                  <div className="mb-1.5 flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setProveedorTab('actual')}
                                      className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${proveedorTab === 'actual' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}
                                    >
                                      Actual
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setProveedorTab('cambios')}
                                      className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${proveedorTab === 'cambios' ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700 hover:bg-purple-200 dark:bg-purple-900/40 dark:text-purple-300'}`}
                                    >
                                      Cambios (staging)
                                    </button>
                                    <button
                                      type="button"
                                      title="Carátula bancaria y/o constancia de situación fiscal"
                                      onClick={() => setDocumentosProveedorId(selectedOrden.idProveedor!)}
                                      className="ml-auto rounded bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300"
                                    >
                                      Ver documentos del proveedor
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => navigate('/cxp/catalogos/proveedores')}
                                      className="rounded bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted/80"
                                    >
                                      Ir a proveedores →
                                    </button>
                                  </div>
                                  {proveedorTab === 'actual' ? (
                                    <>
                                      <div className="flex items-center justify-between">
                                        <p className="text-muted-foreground">Proveedor (Cabecero)</p>
                                        <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[9px] font-medium text-blue-600">Nivel orden</span>
                                      </div>
                                      <p className="font-medium">{prov.razonSocial}</p>
                                      <p className="text-[10px] text-muted-foreground">
                                        RFC: {prov.rfc || 'N/A'}
                                        {prov.regimenFiscalDescripcion && <span className="ml-2">• {prov.regimenFiscalDescripcion}</span>}
                                      </p>
                                    </>
                                  ) : (
                                    <div className="rounded border border-purple-200 bg-purple-50/50 px-2 py-1.5 dark:border-purple-700 dark:bg-purple-950/20">
                                      <div className="flex items-center justify-between">
                                        <p className="text-[10px] font-semibold text-purple-700 dark:text-purple-300">Staging — cambios propuestos</p>
                                        <span className="rounded-full bg-purple-100 px-1.5 py-0.5 text-[9px] font-medium text-purple-700 dark:bg-purple-900/50 dark:text-purple-300">
                                          {staging.fechaStaging ? new Date(staging.fechaStaging).toLocaleDateString('es-MX') : ''}
                                        </span>
                                      </div>
                                      <p className="font-medium text-purple-900 dark:text-purple-100">{staging.razonSocial}</p>
                                      <p className="text-[10px] text-purple-700 dark:text-purple-300">RFC: {staging.rfc || 'N/A'}</p>
                                      {staging.diferencias.length > 0 && (
                                        <div className="mt-1 space-y-0.5">
                                          {staging.diferencias.map((d, i) => (
                                            <div key={i} className="flex gap-1 text-[10px]">
                                              <span className="font-semibold text-purple-800 dark:text-purple-200">{d.campo}:</span>
                                              <span className="line-through text-muted-foreground">{d.valorActual ?? '—'}</span>
                                              <span className="text-purple-700 dark:text-purple-300">→ {d.valorNuevo ?? '—'}</span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            }

                            return (
                              <div className="col-span-2 rounded-md border bg-background px-2 py-1.5">
                                <div className="flex items-center justify-between">
                                  <p className="text-muted-foreground">Proveedor (Cabecero)</p>
                                  <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[9px] font-medium text-blue-600">
                                    Nivel orden
                                  </span>
                                </div>
                                <p className="font-medium">{prov.razonSocial}</p>
                                <p className="text-[10px] text-muted-foreground">
                                  RFC: {prov.rfc || 'N/A'}
                                  {prov.regimenFiscalDescripcion && <span className="ml-2">• {prov.regimenFiscalDescripcion}</span>}
                                </p>
                                <button
                                  type="button"
                                  title="Carátula bancaria y/o constancia de situación fiscal"
                                  onClick={() => setDocumentosProveedorId(selectedOrden.idProveedor!)}
                                  className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 hover:underline"
                                >
                                  <Eye className="h-3 w-3" />
                                  Ver documentos del proveedor
                                </button>
                              </div>
                            );
                          })()
                        ) : (
                          <div className="col-span-2 rounded-md border border-dashed border-amber-300 bg-amber-50/30 px-2 py-1.5">
                            <div className="flex items-center justify-between">
                              <p className="text-muted-foreground">Proveedor</p>
                              <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-600">
                                Por partida
                              </span>
                            </div>
                            <p className="text-[10px] text-muted-foreground">
                              Cada partida tiene su propio proveedor asignado
                            </p>
                          </div>
                        )}
                        <div className="rounded-md border bg-background px-2 py-1.5">
                          <p className="text-muted-foreground">Fiscales</p>
                          <p className="font-medium">
                            {selectedOrden.sinDatosFiscales ? 'Sin datos fiscales' : 'Con datos fiscales'}
                          </p>
                        </div>
                        <div className="rounded-md border bg-background px-2 py-1.5">
                          <p className="text-muted-foreground">Solicitud</p>
                          <p className="font-medium">
                            {fmtFecha(selectedOrden.fechaSolicitud || selectedOrden.fechaCreacion)}
                          </p>
                        </div>
                        <div className="rounded-md border bg-background px-2 py-1.5">
                          <p className="text-muted-foreground">Límite pago</p>
                          <p className="font-medium">
                            {fmtFecha(selectedOrden.fechaLimitePago)}
                          </p>
                        </div>
                        <div className="rounded-md border bg-background px-2 py-1.5">
                          <p className="text-muted-foreground">Centro costo</p>
                          <p className="font-medium">
                            {selectedOrden.centroCostoNombre ||
                              (selectedOrden.idCentroCosto
                                ? `#${selectedOrden.idCentroCosto}`
                                : 'Sin dato')}
                          </p>
                        </div>
                        <div className="rounded-md border bg-background px-2 py-1.5">
                          <p className="text-muted-foreground">Cuenta contable</p>
                          <p className="font-medium">
                            {selectedOrden.cuentaContableNumero
                              ? `${selectedOrden.cuentaContableNumero}${selectedOrden.cuentaContableDescripcion ? ` — ${selectedOrden.cuentaContableDescripcion}` : ''}`
                              : 'Sin dato'}
                          </p>
                        </div>
                        <div className="rounded-md border bg-background px-2 py-1.5">
                          <p className="text-muted-foreground">Comprobación pago</p>
                          <p className="font-medium">
                            {selectedOrden.requiereComprobacionPago ? 'Sí' : 'No'}
                          </p>
                        </div>
                        <div className="rounded-md border bg-background px-2 py-1.5">
                          <p className="text-muted-foreground">Comprobación gasto</p>
                          <p className="font-medium">
                            {selectedOrden.requiereComprobacionGasto ? 'Sí' : 'No'}
                          </p>
                        </div>
                      </div>

                      {}
                      {(selectedOrden.idsFormaPago?.length || selectedOrden.idsCuentasBancarias?.length || selectedOrden.numeroMensualidades) && (
                        <div className="rounded-md border bg-background px-3 py-2 text-xs">
                          <p className="mb-2 font-medium text-muted-foreground">Formas de pago</p>
                          <div className="space-y-1.5">
                            {selectedOrden.idsFormaPago?.map((idFp) => {
                              const formaPago = formasPagoMap.get(idFp);
                              return (
                                <div key={idFp} className="flex items-center gap-2">
                                  <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                                    Forma de pago
                                  </span>
                                  <span className="font-medium">
                                    {formaPago?.nombre ?? `ID ${idFp}`}
                                  </span>
                                </div>
                              );
                            })}
                            {selectedOrden.idsCuentasBancarias?.map((idCb) => {
                              let cuentaInfo: string | undefined;
                              let cuentaActiva = true;
                              for (const [, proveedor] of proveedoresMap) {
                                const cuenta = proveedor.cuentasFormaPago?.find((c) => c.idCuenta === idCb);
                                if (cuenta) {
                                  cuentaInfo = `${cuenta.bancoNombre ?? cuenta.formaPagoNombre ?? 'Banco'} — ${cuenta.numeroCuenta ?? ''}`;
                                  cuentaActiva = cuenta.activo;
                                  break;
                                }
                              }
                              if (!cuentaInfo) {
                                for (const [, proveedor] of allProveedoresMap) {
                                  const cuenta = proveedor.cuentasFormaPago?.find((c) => c.idCuenta === idCb);
                                  if (cuenta) {
                                    cuentaInfo = `${cuenta.bancoNombre ?? cuenta.formaPagoNombre ?? 'Banco'} — ${cuenta.numeroCuenta ?? ''}`;
                                    cuentaActiva = cuenta.activo;
                                    break;
                                  }
                                }
                              }
                              return (
                                <div key={idCb} className="flex items-center gap-2">
                                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                                    Cuenta bancaria
                                  </span>
                                  <span className="font-medium">
                                    {cuentaInfo ?? `ID ${idCb}`}
                                  </span>
                                  {!cuentaActiva && (
                                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                                      inactiva
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                            {selectedOrden.numeroMensualidades && (
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                                  Parcialidades
                                </span>
                                <span className="font-medium">
                                  {selectedOrden.numeroMensualidades} parcialidad(es)
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {selectedOrden.notaFormaPago && (
                        <div className="rounded-md border bg-background px-3 py-2 text-xs">
                          <p className="text-muted-foreground">Nota forma de pago</p>
                          <p className="mt-1">{selectedOrden.notaFormaPago}</p>
                        </div>
                      )}

                      {selectedOrden.notasGenerales && (
                        <div className="rounded-md border bg-background px-3 py-2 text-xs">
                          <p className="text-muted-foreground">Notas generales</p>
                          <p className="mt-1">{selectedOrden.notasGenerales}</p>
                        </div>
                      )}

                      <div className="rounded-lg border">
                        <div className="flex items-center justify-between border-b px-3 py-2">
                          <p className="text-sm font-medium">Partidas</p>
                          <p className="text-xs text-muted-foreground">
                            {selectedOrden.partidas.length} elemento(s)
                          </p>
                        </div>
                        <div className="max-h-64 overflow-auto">
                          <table className="w-full text-xs">
                            <thead className="sticky top-0 bg-background">
                              <tr className="border-b text-muted-foreground">
                                <th className="w-8 px-2 py-2 text-center font-medium"></th>
                                <th className="px-3 py-2 text-left font-medium">#</th>
                                <th className="px-3 py-2 text-left font-medium">Descripción</th>
                                <th className="px-3 py-2 text-right font-medium">Cant.</th>
                                <th className="px-3 py-2 text-right font-medium">P. Unitario</th>
                                <th className="px-3 py-2 text-right font-medium">IVA</th>
                                <th className="px-3 py-2 text-right font-medium">Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedOrden.partidas.length === 0 && (
                                <tr>
                                  <td
                                    colSpan={7}
                                    className="px-3 py-3 text-center text-muted-foreground"
                                  >
                                    Sin partidas registradas.
                                  </td>
                                </tr>
                              )}
                              {selectedOrden.partidas.map((partida) => {
                                const isExpanded = expandedPartidaId === partida.idPartida;
                                const subtotalPartida = partida.cantidad * partida.precioUnitario;
                                const totalImpuestos =
                                  subtotalPartida * (partida.porcentajeIva / 100);
                                return (
                                  <Fragment key={partida.idPartida}>
                                    <tr
                                      className="hover:bg-muted/30 cursor-pointer border-b"
                                      onClick={() =>
                                        setExpandedPartidaId((prev) =>
                                          prev === partida.idPartida ? null : partida.idPartida
                                        )
                                      }
                                    >
                                      <td className="px-2 py-2 text-center">
                                        {isExpanded ? (
                                          <ChevronDown className="inline h-3.5 w-3.5 text-muted-foreground" />
                                        ) : (
                                          <ChevronRight className="inline h-3.5 w-3.5 text-muted-foreground" />
                                        )}
                                      </td>
                                      <td className="px-3 py-2">{partida.numeroPartida}</td>
                                       <td className="px-3 py-2">
                                         <p className="font-medium">{partida.descripcion}</p>
                                         <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                           <span>Deducible: {partida.deducible ? 'Sí' : 'No'}</span>
                                            {partida.ajusteRedondeo != null && (
                                              <span>
                                                Ajuste redondeo:{' '}
                                                {formatCurrency(partida.ajusteRedondeo)}
                                              </span>
                                            )}
                                            {partida.idProveedor && !selectedOrden.idProveedor && (
                                              <span className="ml-2 rounded-full bg-blue-100 px-1.5 py-0.5 text-[9px] font-medium text-blue-600">
                                                Prov: {proveedoresMap.get(partida.idProveedor)?.razonSocial?.substring(0, 20) ?? 'N/A'}
                                                {(proveedoresMap.get(partida.idProveedor)?.razonSocial?.length ?? 0) > 20 ? '...' : ''}
                                              </span>
                                            )}
                                         </div>
                                       </td>
                                       <td className="px-3 py-2 text-right">{partida.cantidad}</td>
                                      <td className="px-3 py-2 text-right">
                                        {formatCurrency(partida.precioUnitario)}
                                      </td>
                                       <td className="px-3 py-2 text-right">
                                         {partida.porcentajeIva}%
                                       </td>
                                      <td className="px-3 py-2 text-right font-semibold">
                                        {formatCurrency(partida.total)}
                                      </td>
                                    </tr>
                                    {isExpanded && (
                                      <tr
                                        key={`${partida.idPartida}-detail`}
                                        className="bg-muted/20 border-b"
                                      >
                                        <td colSpan={7} className="px-3 py-2">
                                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                                            <div className="col-span-2 rounded border bg-background px-2 py-1.5">
                                              <p className="text-muted-foreground">Descripción</p>
                                              <p className="font-medium">{partida.descripcion}</p>
                                            </div>
                                            <div className="rounded border bg-background px-2 py-1.5">
                                              <p className="text-muted-foreground">Cantidad</p>
                                              <p className="font-medium">{partida.cantidad}</p>
                                            </div>
                                            <div className="rounded border bg-background px-2 py-1.5">
                                              <p className="text-muted-foreground">Unidad de medida</p>
                                              <p className="font-medium">
                                                {partida.unidadMedidaNombre ?? `#${partida.idUnidadMedida}`}
                                              </p>
                                            </div>
                                            <div className="rounded border bg-background px-2 py-1.5">
                                              <p className="text-muted-foreground">Precio Unitario</p>
                                              <p className="font-medium">{formatCurrency(partida.precioUnitario)}</p>
                                            </div>
                                            <div className="rounded border bg-background px-2 py-1.5">
                                              <p className="text-muted-foreground">Descuento</p>
                                              <p className="font-medium">{formatCurrency(partida.descuento)}</p>
                                            </div>
                                             <div className="rounded border bg-background px-2 py-1.5">
                                               <p className="text-muted-foreground">
                                                 Subtotal partida
                                               </p>
                                               <p className="font-medium">
                                                 {formatCurrency(subtotalPartida)}
                                               </p>
                                             </div>
                                             <div className="rounded border bg-background px-2 py-1.5">
                                              <p className="text-muted-foreground">Impuesto</p>
                                              <p className="font-medium">
                                                 {partida.porcentajeIva}% ({formatCurrency(totalImpuestos)})
                                              </p>
                                            </div>
                                            <div className="rounded border bg-background px-2 py-1.5">
                                              <p className="text-muted-foreground">Retenciones</p>
                                              <p className="font-medium">
                                                {formatCurrency(partida.totalRetenciones)}
                                              </p>
                                            </div>
                                              <div className="rounded border bg-background px-2 py-1.5">
                                                <p className="text-muted-foreground">
                                                  Otros impuestos
                                                </p>
                                                <p className="font-medium">
                                                  {formatCurrency(partida.otrosImpuestos)}
                                                </p>
                                              </div>
                                              {partida.ajusteRedondeo != null && (
                                                <div className="rounded border bg-background px-2 py-1.5">
                                                  <p className="text-muted-foreground">
                                                    Ajuste por redondeo
                                                  </p>
                                                  <p className="font-medium">
                                                    {formatCurrency(partida.ajusteRedondeo)}
                                                  </p>
                                                </div>
                                              )}
                                              <div className="rounded border bg-background px-2 py-1.5">
                                                <p className="text-muted-foreground">
                                                  Requiere Factura
                                                </p>
                                                <p className="font-medium">
                                                  {partida.requiereFactura ? 'Sí' : 'No'}
                                                </p>
                                              </div>
                                              {partida.idProveedor && proveedoresMap.has(partida.idProveedor) && (
                                               <div className="col-span-2 rounded border border-blue-200 bg-blue-50/50 px-2 py-1.5">
                                                 <div className="flex items-center justify-between">
                                                   <p className="text-muted-foreground">Proveedor de partida</p>
                                                   <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[9px] font-medium text-blue-600">
                                                     Nivel partida
                                                   </span>
                                                 </div>
                                                 <p className="font-medium">
                                                   {proveedoresMap.get(partida.idProveedor)?.razonSocial}
                                                 </p>
                                                 <p className="text-[10px] text-muted-foreground">
                                                   RFC: {proveedoresMap.get(partida.idProveedor)?.rfc || 'N/A'}
                                                 </p>
                                               </div>
                                             )}
                                           </div>
                                         </td>
                                       </tr>
                                     )}
                                  </Fragment>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </TabsContent>

                    <TabsContent
                      value="autorizar"
                      className="mt-3 space-y-4 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:pr-1"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium">Flujo de pasos (inicio → fin)</p>
                          {selectedOrden && progresoPasos.length > 0 && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1.5 text-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                const handleBeforePrint = () => {
                                  document.body.classList.add('print-flujo');
                                };
                                const handleAfterPrint = () => {
                                  document.body.classList.remove('print-flujo');
                                  window.removeEventListener('beforeprint', handleBeforePrint);
                                  window.removeEventListener('afterprint', handleAfterPrint);
                                };
                                window.addEventListener('beforeprint', handleBeforePrint);
                                window.addEventListener('afterprint', handleAfterPrint);
                                window.print();
                              }}
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Exportar flujo a PDF
                            </Button>
                          )}
                          {selectedOrden && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1.5 text-xs"
                              onClick={async (e) => {
                                e.stopPropagation();
                                const tituloOriginal = document.title;
                                const nombreArchivo = selectedOrden.folio || `OC-${selectedOrden.idOrden}`;
                                await waitForPrintImages('#orden-compra-pdf-print');
                                const handleBeforePrint = () => {
                                  document.title = nombreArchivo;
                                  document.body.classList.add('print-orden');
                                };
                                const handleAfterPrint = () => {
                                  document.title = tituloOriginal;
                                  document.body.classList.remove('print-orden');
                                  window.removeEventListener('beforeprint', handleBeforePrint);
                                  window.removeEventListener('afterprint', handleAfterPrint);
                                };
                                window.addEventListener('beforeprint', handleBeforePrint);
                                window.addEventListener('afterprint', handleAfterPrint);
                                document.title = nombreArchivo;
                                window.print();
                              }}
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Exportar orden a PDF
                            </Button>
                          )}
                        </div>

                        {}
                        {selectedOrden && cuentaPagadaDisplay && (
                          <div className="rounded-lg border bg-background/80 px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                Cuenta pagada
                              </p>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                title="Ver bitácora de pagos"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setIsHistorialModalOpen(true);
                                }}
                              >
                                <History className="h-4 w-4" />
                              </Button>
                            </div>
                            <p className="mt-1.5 text-xs font-medium text-foreground">
                              {[cuentaPagadaDisplay.cuenta, cuentaPagadaDisplay.clabe, cuentaPagadaDisplay.banco].filter(Boolean).join(' • ')}
                            </p>
                          </div>
                        )}

                        {progresoPasos.length > 0 && (() => {
                          return (
                          <div
                            ref={pasosContainerRef}
                            className="relative max-h-[32rem] overflow-y-auto pr-1"
                          >
                            {}
                            <div className="absolute left-[1.1rem] top-4 bottom-4 w-0.5 rounded-full bg-border/60" />

                            <div className="space-y-2">
                            {progresoPasos.map((paso, index) => {
                              const isActual = paso.estadoVisual === 'actual';
                              const isCompletado = paso.estadoVisual === 'completado';
                              const isOmitido = paso.estadoVisual === 'omitido';
                              const isRechazado = paso.estadoVisual === 'rechazado';
                              const isDevuelto = paso.estadoVisual === 'devuelto';
                              const isPendiente = !isActual && !isCompletado && !isOmitido && !isRechazado && !isDevuelto;
                              const isExpanded = expandedPasoId === paso.idPaso;
                              const isActualRechazada = isActual && selectedOrden?.idEstado === 8;
                              const isActualCancelada = isActual && selectedOrden?.idEstado === 9;
                              const eventosPaso = eventosPorPaso.get(paso.idPaso) || [];
                              const ultimoEvento = eventosPaso[eventosPaso.length - 1];
                              const mostrarTiempoAtencion =
                                !paso.esInicio && (isActual || isCompletado);
                              const mostrarResponsables = !paso.esInicio && !isCompletado && !isOmitido;
                              const responsablesPaso = mostrarResponsables
                                ? nombresResponsablesPaso(paso.participantes)
                                : [];
                              const textoResponsables = etiquetaResponsables(responsablesPaso);
                              const tituloPaso = tituloPasoResponsable(
                                paso.nombrePaso,
                                paso.participantes
                              );

                              const fechaEnPoderDesdePaso = (() => {
                                let fecha: string | null = null;
                                for (const ev of historial) {
                                  if (!ev.datosSnapshot) continue;
                                  try {
                                    const snap = JSON.parse(ev.datosSnapshot) as {
                                      idPasoNuevo?: number | null;
                                    };
                                    if (snap.idPasoNuevo !== paso.idPaso) continue;
                                    if (
                                      !fecha ||
                                      new Date(ev.fechaEvento).getTime() > new Date(fecha).getTime()
                                    ) {
                                      fecha = ev.fechaEvento;
                                    }
                                  } catch {
                                  }
                                }
                                if (fecha) return fecha;
                                return paso.idPaso === selectedOrden?.idPasoActual
                                  ? (selectedOrden?.fechaCreacion ?? null)
                                  : null;
                              })();

                              const { fechaAutorizacionPaso, fechaSalidaPaso } = (() => {
                                let autorizacion: string | null = null;
                                let salida: string | null = null;
                                for (const ev of historial) {
                                  if (!ev.datosSnapshot) continue;
                                  try {
                                    const snap = JSON.parse(ev.datosSnapshot) as {
                                      idPasoAnterior?: number | null;
                                    };
                                    if (snap.idPasoAnterior !== paso.idPaso) continue;

                                    if (
                                      !salida ||
                                      new Date(ev.fechaEvento).getTime() >
                                        new Date(salida).getTime()
                                    ) {
                                      salida = ev.fechaEvento;
                                    }

                                    const nombre = (ev.nombreAccion || '').trim().toLowerCase();
                                    if (
                                      !nombre.startsWith('autoriz') &&
                                      !nombre.startsWith('aprob') &&
                                      !nombre.startsWith('envio')
                                    ) {
                                      continue;
                                    }

                                    if (
                                      !autorizacion ||
                                      new Date(ev.fechaEvento).getTime() >
                                        new Date(autorizacion).getTime()
                                    ) {
                                      autorizacion = ev.fechaEvento;
                                    }
                                  } catch {
                                  }
                                }
                                return {
                                  fechaAutorizacionPaso: autorizacion,
                                  fechaSalidaPaso: salida,
                                };
                              })();

                              const dotBg = isCompletado
                                ? 'bg-emerald-500 border-emerald-500'
                                : isActual
                                  ? isActualRechazada
                                    ? 'bg-red-500 border-red-500'
                                    : isActualCancelada
                                      ? 'bg-zinc-400 border-zinc-400'
                                      : 'bg-blue-500 border-blue-500'
                                  : isRechazado
                                    ? 'bg-red-400 border-red-400'
                                    : isDevuelto
                                      ? 'bg-amber-400 border-amber-400'
                                      : 'bg-background border-border';

                              const DotIcon = isCompletado
                                ? CheckCircle2
                                : isRechazado || isActualRechazada
                                  ? XCircle
                                  : isDevuelto
                                    ? AlertTriangle
                                    : isPendiente || isOmitido
                                      ? Clock
                                      : null;

                              const cardClass = isActual
                                ? isActualRechazada
                                  ? 'border-l-red-400 bg-red-50/60 dark:bg-red-950/15'
                                  : isActualCancelada
                                    ? 'border-l-zinc-400 bg-zinc-50/60 dark:bg-zinc-900/30'
                                    : 'border-l-blue-400 bg-blue-50/60 dark:bg-blue-950/15'
                                : isCompletado
                                  ? 'border-l-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/10'
                                  : isRechazado
                                    ? 'border-l-red-300 bg-red-50/40 dark:bg-red-950/10'
                                    : isDevuelto
                                      ? 'border-l-amber-300 bg-amber-50/40 dark:bg-amber-950/10'
                                      : 'border-l-border/50 opacity-60';

                              return (
                                <div key={paso.idPaso} className="relative pl-10">
                                  {}
                                  <div className={`absolute left-3 top-3 z-10 flex h-4.5 w-4.5 items-center justify-center rounded-full border-2 ${dotBg}`}
                                    style={{ width: '1.1rem', height: '1.1rem', left: '0.55rem' }}
                                  >
                                    {isActual && !isActualRechazada && !isActualCancelada ? (
                                      <span className="relative flex h-full w-full">
                                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-50" />
                                        <span className="relative inline-flex h-full w-full rounded-full bg-blue-500" />
                                      </span>
                                    ) : DotIcon ? (
                                      <DotIcon className="h-2.5 w-2.5 text-white" strokeWidth={2.5} />
                                    ) : null}
                                  </div>

                                  {}
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    data-paso-id={paso.idPaso}
                                    onClick={() => setExpandedPasoId(prev => prev === paso.idPaso ? null : paso.idPaso)}
                                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpandedPasoId(prev => prev === paso.idPaso ? null : paso.idPaso); } }}
                                    className={`w-full cursor-default rounded-lg border border-l-4 p-3 text-left transition-all hover:shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-primary/40 ${cardClass} ${isExpanded ? 'ring-1 ring-primary/30' : ''}`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="flex-shrink-0 inline-flex h-5 w-5 items-center justify-center rounded bg-muted text-[10px] font-bold text-muted-foreground">
                                          {index + 1}
                                        </span>
                                        <span className="truncate text-sm font-medium" title={tituloPaso}>
                                          {tituloPaso}
                                        </span>
                                      </div>
                                      <div className="flex flex-shrink-0 items-center gap-1.5">
                                        {isActual ? (
                                          <Badge variant={isActualRechazada ? 'destructive' : isActualCancelada ? 'outline' : 'secondary'} className="text-[10px] px-1.5 py-0">
                                            {isActualRechazada ? 'Rechazada' : isActualCancelada ? 'Cancelada' : '● Actual'}
                                          </Badge>
                                        ) : isCompletado ? (
                                          <Badge className="text-[10px] px-1.5 py-0 bg-emerald-500 hover:bg-emerald-500">✓ Completado</Badge>
                                        ) : isRechazado ? (
                                          <Badge variant="destructive" className="text-[10px] px-1.5 py-0">Rechazado</Badge>
                                        ) : isDevuelto ? (
                                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-amber-400 text-amber-600">Devuelto</Badge>
                                        ) : isOmitido ? (
                                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 opacity-60">Omitido</Badge>
                                        ) : (
                                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground">En espera</Badge>
                                        )}
                                        {isExpanded
                                          ? <ChevronDown className="h-3 w-3 text-muted-foreground" />
                                          : <ChevronRight className="h-3 w-3 text-muted-foreground" />
                                        }
                                      </div>
                                    </div>

                                    {paso.descripcionAyuda && !isExpanded && (
                                      <p className="mt-1 ml-7 text-[11px] text-muted-foreground truncate">{paso.descripcionAyuda}</p>
                                    )}
                                    {textoResponsables && !isExpanded && (
                                      <p
                                        className="mt-1 ml-7 truncate text-[11px] text-muted-foreground"
                                        title={textoResponsables}
                                      >
                                        {textoResponsables}
                                      </p>
                                    )}
                                    {eventosPaso.length > 0 && !isExpanded && (
                                      <p className="mt-1 ml-7 text-[11px] text-muted-foreground">
                                        {eventosPaso.length} evento(s) · {renderNombreAccion(ultimoEvento)} · {fmtFechaHora(ultimoEvento.fechaEvento)}
                                      </p>
                                    )}

                                    {isExpanded && (
                                      <div className="mt-3 ml-1 space-y-3" onClick={e => e.stopPropagation()}>
                                        {paso.descripcionAyuda && (
                                          <p className="text-xs text-muted-foreground">{paso.descripcionAyuda}</p>
                                        )}
                                        {textoResponsables && (
                                          <p className="text-xs text-muted-foreground">{textoResponsables}</p>
                                        )}

                                        {}
                                        <div>
                                          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                            Historial de actividad
                                          </p>

                                          {}
                                          <div className="mb-2 grid grid-cols-1 gap-2 rounded-md border bg-background/80 px-3 py-2 sm:grid-cols-3">
                                            <div>
                                              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                                {mostrarTiempoAtencion
                                                  ? 'Tiempo de atención'
                                                  : 'Fecha de creación'}
                                              </p>
                                              {mostrarTiempoAtencion ? (
                                                <TiempoAtencion
                                                  desde={fechaEnPoderDesdePaso}
                                                  hasta={isActual ? null : fechaSalidaPaso}
                                                  enCurso={isActual}
                                                />
                                              ) : (
                                                <p className="text-[11px] font-medium">
                                                  {fmtFechaHora(selectedOrden?.fechaCreacion)}
                                                </p>
                                              )}
                                            </div>
                                            <div>
                                              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                                Fecha de autorización
                                              </p>
                                              <p className="text-[11px] font-medium">
                                                {fechaAutorizacionPaso
                                                  ? fmtFechaHora(fechaAutorizacionPaso)
                                                  : isActual
                                                    ? 'Pendiente'
                                                    : '—'}
                                              </p>
                                            </div>
                                            <div>
                                              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                                En su poder desde
                                              </p>
                                              <p className="text-[11px] font-medium">
                                                {fechaEnPoderDesdePaso
                                                  ? fmtFechaHora(fechaEnPoderDesdePaso)
                                                  : '—'}
                                              </p>
                                            </div>
                                          </div>

                                          {eventosPaso.length === 0 ? (
                                            <div className="rounded border bg-background/80 p-2 text-xs text-muted-foreground">
                                              <p>Sin actividad registrada en este paso.</p>
                                            </div>
                                          ) : (
                                            <div className="space-y-2">
                                            {eventosPaso.map((item) => {
                                              let transFrom: string | null = null;
                                              let transTo: string | null = null;
                                              if (item.datosSnapshot) {
                                                try {
                                                  const snap = JSON.parse(item.datosSnapshot) as {
                                                    idPasoAnterior?: number | null;
                                                    idPasoNuevo?: number | null;
                                                  };
                                                  const pasoAnterior = snap.idPasoAnterior
                                                    ? pasosMap.get(snap.idPasoAnterior)
                                                    : undefined;
                                                  const pasoNuevo = snap.idPasoNuevo
                                                    ? pasosMap.get(snap.idPasoNuevo)
                                                    : undefined;
                                                  transFrom = pasoAnterior
                                                    ? tituloPasoResponsable(
                                                        pasoAnterior.nombrePaso,
                                                        pasoAnterior.participantes
                                                      )
                                                    : null;
                                                  transTo = pasoNuevo
                                                    ? tituloPasoResponsable(
                                                        pasoNuevo.nombrePaso,
                                                        pasoNuevo.participantes
                                                      )
                                                    : null;
                                                } catch { }
                                              }
                                              const showTrans = (transFrom || transTo) && transFrom !== transTo;

                                              return (
                                                <div key={item.idEvento} className="overflow-hidden rounded-lg border bg-background/80 text-xs">
                                                  {}
                                                  <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-muted/30 px-3 py-2">
                                                    <span className="font-semibold truncate">
                                                      {item.nombreAccion || `Acción ${item.idAccion}`}
                                                    </span>
                                                    <span className="text-[10px] text-muted-foreground whitespace-nowrap flex-shrink-0">
                                                      {fmtFechaHora(item.fechaEvento)}
                                                    </span>
                                                  </div>
                                                  {}
                                                  <div className="space-y-1 px-3 py-2">
                                                    <div className="flex items-center gap-2">
                                                      <span className="w-20 flex-shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Realizado por</span>
                                                      <div className="flex items-center gap-1 text-foreground/80">
                                                        <UserRound className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                                                        <span>{item.nombreUsuario || `Usuario ${item.idUsuario}`}</span>
                                                      </div>
                                                    </div>
                                                    <FirmaEventoRow
                                                      idEvento={item.idEvento}
                                                      nombreUsuario={item.nombreUsuario}
                                                    />
                                                    {showTrans && (
                                                      <div className="flex items-center gap-2">
                                                        <span className="w-20 flex-shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Movimiento</span>
                                                        <div className="flex items-center gap-1 text-foreground/80">
                                                          <MoveRight className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                                                          <span>
                                                            {transFrom && (
                                                              <><span className="text-foreground/60">{transFrom}</span><span className="mx-1 text-muted-foreground">→</span></>
                                                            )}
                                                            <span className="font-medium">{transTo}</span>
                                                          </span>
                                                        </div>
                                                      </div>
                                                    )}
                                                    {item.comentario && (
                                                      <div className="mt-2 rounded-md border border-border/60 bg-muted/60 px-3 py-2.5 shadow-sm">
                                                        <p className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Comentario</p>
                                                        <p className="text-[11px] leading-relaxed text-foreground/90 italic">{item.comentario}</p>
                                                      </div>
                                                    )}
                                                  </div>
                                                </div>
                                              );
                                            })}
                                            </div>
                                          )}
                                        </div>

                                        {}
                                        {isActual && acciones.filter(a => !a.enviaConcentrado).length > 0 && (
                                          <div className="border-t border-border/50 pt-3">
                                            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                              Acciones disponibles
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                              {acciones
                                                .filter(a => !a.enviaConcentrado)
                                                .map((a) => (
                                                  <Button
                                                   key={a.idAccion}
                                                   size="sm"
                                                   className={(() => {
                                                     const styles: Record<string, string> = {
                                                       'APROBAR': 'bg-blue-600 hover:bg-blue-700 text-white',
                                                       'AUTORIZAR': 'bg-blue-600 hover:bg-blue-700 text-white',
                                                       'RECHAZAR': 'bg-red-600 hover:bg-red-700 text-white',
                                                       'DEVOLVER': 'bg-amber-500 hover:bg-amber-600 text-white',
                                                       'CANCELAR': 'bg-red-600 hover:bg-red-700 text-white',
                                                       'CERRAR': 'bg-emerald-600 hover:bg-emerald-700 text-white',
                                                       'ENVIAR_TESORERIA': 'bg-blue-600 hover:bg-blue-700 text-white',
                                                       'MARCAR_PAGADA': 'bg-blue-600 hover:bg-blue-700 text-white',
                                                       'NOTIFICACION': 'bg-amber-500 hover:bg-amber-600 text-white',
                                                       'ENVIAR': 'bg-blue-600 hover:bg-blue-700 text-white',
                                                     };
                                                     return styles[a.tipoAccionCodigo ?? ''] ?? 'bg-blue-600 hover:bg-blue-700 text-white';
                                                   })()}
                                                   onClick={(e) => { e.stopPropagation(); abrirModalFirma(a); }}
                                                  >
                                                    {a.tipoAccionNombre}
                                                  </Button>
                                                ))}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                            </div>
                          </div>
                          );
                        })()}
                      </div>
                    </TabsContent>

                    {}
                    <TabsContent
                      value="facturacion"
                      className="mt-3 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:pr-1"
                    >
                      <div className="space-y-3">
                        {}
                        <div>
                          <h3 className="text-sm font-semibold">Comprobantes de gasto y pago</h3>
                          <p className="text-muted-foreground text-xs">
                            Estado de comprobacion por partida
                          </p>
                        </div>

                        {selectedOrden && (() => {
                          const ordenCerrada = selectedOrden.idEstado === 10;
                          const gastoCompleto = partidasPendientes.length > 0 && partidasPendientes.every(p => p.estadoFacturacion === 2);
                          const pagoCompleto = partidasPendientesPago.length > 0 && partidasPendientesPago.every(p => p.importePendiente <= 0);
                          return (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {}
                              <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-sm font-semibold flex items-center gap-2">
                                    <Receipt className="h-4 w-4" />
                                    Comprobantes de Gasto
                                  </h4>
                                  <div className="flex gap-2">
                                    {}
                                    <Button size="sm"variant="outline" onClick={() => cargarHistorialComprobantes(selectedOrden.idOrden, 'gasto')} title="Ver historial de comprobantes de gasto">
                                      <History className="h-3.5 w-3.5" /> Historial
                                    </Button>
                                    <Button size="sm" variant="default" disabled={gastoCompleto || ordenCerrada} onClick={() => setIsSubirComprobanteOpen(true)}>
                                      Subir
                                    </Button>
                                    {!ordenCerrada && partidasPendientes.some(p => p.importeFacturado > 0) && (
                                      <Button size="sm" variant="outline" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => handleBorrarTodosComprobantes('gasto')}>
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                  </div>
                                </div>
                                {partidasPendientes.length === 0 ? (
                                  <div className="text-muted-foreground text-xs text-center py-4">Sin partidas de gasto</div>
                                ) : (
                                  <div className="space-y-2">
                                    {partidasPendientes.map((partida) => {
                                      const pctFacturado = partida.total > 0
                                        ? Math.min(100, (partida.importeFacturado / partida.total) * 100)
                                        : 0;
                                      const estadoConfig = {
                                        0: { label: 'Pendiente', className: 'bg-amber-100 text-amber-700 border-amber-200', barColor: 'bg-amber-400' },
                                        1: { label: 'Parcial', className: 'bg-blue-100 text-blue-700 border-blue-200', barColor: 'bg-blue-400' },
                                        2: { label: 'Completa', className: 'bg-green-100 text-green-700 border-green-200', barColor: 'bg-green-500' },
                                      }[partida.estadoFacturacion] ?? { label: 'Desconocido', className: 'bg-muted text-muted-foreground border-muted', barColor: 'bg-muted' };

                                      return (
                                        <div key={`gasto-${partida.idPartida}`} className="bg-card rounded-lg border p-3 shadow-sm">
                                          <div className="mb-2 flex items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                              <div className="flex items-center gap-2">
                                                <span className="text-muted-foreground text-xs font-mono">#{partida.numeroPartida}</span>
                                                <p className="truncate text-sm font-medium">{partida.descripcionPartida}</p>
                                              </div>
                                            </div>
                                            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${estadoConfig.className}`}>{estadoConfig.label}</span>
                                          </div>
                                          <div className="mb-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                            <div className={`h-full rounded-full transition-all ${estadoConfig.barColor}`} style={{ width: `${pctFacturado}%` }} />
                                          </div>
                                          <div className="text-muted-foreground flex items-center justify-between text-xs">
                                            {partida.cantidadFacturada > 0 && (
                                              <span>{partida.cantidadFacturada} / {partida.cantidad} unid.</span>
                                            )}
                                            <span>
                                              {partida.importeFacturado.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })} /{' '}
                                              {partida.total.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                                            </span>
                                          </div>
                                          {partida.importePendiente > 0 && (
                                            <p className="mt-1 text-[10px] text-amber-600">
                                              Pendiente: {partida.importePendiente.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                                            </p>
                                          )}
                                          {partida.importeFacturado > 0 && !ordenCerrada && (
                                            <div className="mt-2 flex justify-end">
                                              <Button
                                                size="sm"
                                                variant="ghost"
                                                className="h-6 px-2 text-[11px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                onClick={() => abrirComprobacionesPartida(partida)}
                                                title="Eliminar una comprobación parcial de esta partida"
                                              >
                                                <Trash2 className="h-3 w-3" /> Quitar comprobación
                                              </Button>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {}
                              <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-sm font-semibold flex items-center gap-2">
                                    <Banknote className="h-4 w-4" />
                                    Comprobantes de Pago
                                  </h4>
                                  <div className="flex gap-2">
                                    {}
                                    <Button size="sm" variant="outline" onClick={() => cargarHistorialComprobantes(selectedOrden.idOrden, 'pago')} title="Ver historial de comprobantes de pago">
                                      <History className="h-3.5 w-3.5" /> Historial
                                    </Button>
                                    <Button size="sm" variant="default" disabled={pagoCompleto || ordenCerrada} onClick={() => setIsSubirComprobantePagoOpen('pago')}>
                                      Subir
                                    </Button>
                                    {!ordenCerrada && partidasPendientesPago.some(p => p.importeFacturado > 0) && (
                                      <Button size="sm" variant="outline" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => handleBorrarTodosComprobantes('pago')}>
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                  </div>
                                </div>
                                {partidasPendientesPago.length === 0 ? (
                                  <div className="text-muted-foreground text-xs text-center py-4">Sin partidas de pago</div>
                                ) : (
                                  <div className="space-y-2">
                                    {partidasPendientesPago.map((partida) => {
                                      const pctPagado = partida.total > 0
                                        ? Math.min(100, (partida.importeFacturado / partida.total) * 100)
                                        : 0;
                                      const estadoPago = partida.importePendiente <= 0 ? 'Completa' : partida.importeFacturado > 0 ? 'Parcial' : 'Pendiente';
                                      const colorPago = estadoPago === 'Completa' ? 'bg-green-100 text-green-700 border-green-200' : estadoPago === 'Parcial' ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-amber-100 text-amber-700 border-amber-200';
                                      const barPago = estadoPago === 'Completa' ? 'bg-green-500' : estadoPago === 'Parcial' ? 'bg-blue-400' : 'bg-amber-400';

                                      return (
                                        <div key={`pago-${partida.idPartida}`} className="bg-card rounded-lg border p-3 shadow-sm">
                                          <div className="mb-2 flex items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                              <div className="flex items-center gap-2">
                                                <span className="text-muted-foreground text-xs font-mono">#{partida.numeroPartida}</span>
                                                <p className="truncate text-sm font-medium">{partida.descripcionPartida}</p>
                                              </div>
                                            </div>
                                            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${colorPago}`}>{estadoPago}</span>
                                          </div>
                                          <div className="mb-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                            <div className={`h-full rounded-full transition-all ${barPago}`} style={{ width: `${pctPagado}%` }} />
                                          </div>
                                          <div className="text-muted-foreground flex items-center justify-between text-xs">
                                            <span>
                                              {partida.importeFacturado.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })} /{' '}
                                              {partida.total.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                                            </span>
                                          </div>
                                          {partida.importePendiente > 0 && (
                                            <p className="mt-1 text-[10px] text-amber-600">
                                              Pendiente: {partida.importePendiente.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                                            </p>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                    </TabsContent>

                    {}
                    <TabsContent
                      value="archivos"
                      className="mt-3 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:pr-1"
                    >
                      {(() => {
                        const fmtSize = (b: number) =>
                          b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`;

                        return (
                          <div className="space-y-2">
                            {}
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Documentos adjuntos
                                {archivosOrden.length > 0 && (
                                  <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] normal-case font-medium">
                                    {archivosOrden.length}
                                  </span>
                                )}
                              </p>
                              <div className="flex items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={abrirHistorialArchivos}
                                  title="Ver archivos eliminados o reemplazados"
                                >
                                  <History className="mr-1 h-3.5 w-3.5" />
                                  Historial
                                </Button>
                                {puedeSubirArchivos && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setIsSubirAdjuntoOpen(!isSubirAdjuntoOpen)}
                                  >
                                    <Paperclip className="mr-1 h-3.5 w-3.5" />
                                    Subir
                                  </Button>
                                )}
                              </div>
                            </div>

                            {}
                            {puedeSubirArchivos && isSubirAdjuntoOpen && (
                              <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
                                <div className="space-y-1">
                                  <Label className="text-xs text-muted-foreground">Observaciones</Label>
                                  <Textarea
                                    value={observacionesAdjunto}
                                    onChange={e => setObservacionesAdjunto(e.target.value)}
                                    placeholder="Ej: Contrato firmado, cotizacion..."
                                    rows={2}
                                    className="text-xs"
                                  />
                                </div>
                                <FileUploader
                                  inline open multiple cantidadMaxima={5}
                                  permisoAlternativo="ordenes.subir_adjuntos"
                                  entidadTipo="OrdenCompra" entidadId={selectedOrden.idOrden}
                                  carpeta="ordenes-compra"
                                  metadata={{
                                    modulo: 'ordenes_compra', origen: 'workflow',
                                    tipo: 'adjunto_libre',
                                    paso: selectedOrden.idPasoActual ?? undefined,
                                    nombrePaso: selectedOrden.idPasoActual != null
                                      ? (pasosMap.get(selectedOrden.idPasoActual)?.nombrePaso ?? undefined)
                                      : undefined,
                                    observaciones: observacionesAdjunto || undefined,
                                  }}
                                  tiposPermitidos={['.pdf', '.xml', '.jpg', '.jpeg', '.png', '.doc', '.docx', '.xls', '.xlsx']}
                                  descripcion="Arrastra o selecciona documentos de soporte"
                                  onUploadComplete={(nuevos) => {
                                    if (nuevos.length > 0) fetchArchivosOrden(selectedOrden.idOrden);
                                    setIsSubirAdjuntoOpen(false);
                                    setObservacionesAdjunto('');
                                  }}
                                  onClose={() => { setIsSubirAdjuntoOpen(false); setObservacionesAdjunto(''); }}
                                />
                              </div>
                            )}

                            {}
                            {loadingArchivos ? (
                              <div className="flex items-center justify-center py-8 text-muted-foreground">
                                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                                <span className="text-sm">Cargando archivos...</span>
                              </div>
                            ) : archivosOrden.length === 0 ? (
                              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-10 text-muted-foreground">
                                <Paperclip className="mb-2 h-8 w-8 opacity-30" />
                                <p className="text-sm">Sin archivos adjuntos</p>
                                <p className="mt-1 text-xs opacity-70">
                                  Los documentos subidos en el flujo aparecerán aquí
                                </p>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                {archivosOrden.map((archivo) => {
                                  const meta = parseMetaArchivo(archivo.metadata);
                                  const ext = archivo.extension?.toLowerCase().replace('.', '') ?? '';
                                  const esComprobante = meta.tipo === 'comprobante_pago' || meta.tipo === 'comprobante_gasto';
                                  let tipoLabel: string | undefined;
                                  if (esComprobante) {
                                    const subLabel = meta.subtipo ? meta.subtipo.toUpperCase() : '';
                                    const archLabel = meta.archivo === 'xml' ? 'XML' : meta.archivo === 'pdf' ? 'PDF' : '';
                                    tipoLabel = [subLabel, archLabel].filter(Boolean).join(' · ') || (meta.tipo === 'comprobante_pago' ? 'Pago' : 'Gasto');
                                  } else {
                                    tipoLabel = meta.tipo ?? meta.observaciones;
                                  }

                                  return (
                                    <div
                                      key={archivo.id}
                                      className="group flex items-start gap-2.5 rounded-lg border bg-background px-2.5 py-2 text-xs transition-colors hover:border-primary/40 hover:bg-muted/30"
                                    >
                                      <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${EXT_BADGE[ext] ?? 'bg-muted text-muted-foreground'}`}>
                                        {ext || '?'}
                                      </span>

                                      <div className="min-w-0 flex-1 space-y-0.5">
                                        <p className="truncate font-medium leading-tight" title={archivo.nombreOriginal}>
                                          {archivo.nombreOriginal}
                                        </p>
                                        {meta.observaciones && (
                                          <p className="text-xs text-blue-800 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded px-2 py-1 leading-tight">
                                            {meta.observaciones}
                                          </p>
                                        )}
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          {tipoLabel && (
                                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300'`}>
                                              {tipoLabel}
                                            </span>
                                          )}
                                          {esComprobante && meta.monto != null && (
                                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                              {(meta.monto as number).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                                            </span>
                                          )}
                                          {archivo.usuarioSubioNombre && (
                                            <span className="text-[10px] text-muted-foreground/60">
                                              {archivo.usuarioSubioNombre}
                                            </span>
                                          )}
                                          <span className="text-[10px] text-muted-foreground/40">
                                            {fmtFechaHoraArchivo(archivo.fechaCreacion)}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex shrink-0 items-center gap-0.5">
                                        <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground" title="Ver documento"
                                          onClick={() => setViewerArchivoId(archivo.id)}>
                                          <Eye className="h-3.5 w-3.5" />
                                        </Button>
                                        <a href={archivoService.getDownloadUrl(archivo.id)} target="_blank" rel="noopener noreferrer" title="Descargar">
                                          <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground">
                                            <Download className="h-3.5 w-3.5" />
                                          </Button>
                                        </a>
                                        {!esComprobante && puedeEliminarArchivos && (
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                            title="Borrar archivo"
                                            onClick={() => handleEliminarArchivo(archivo.id)}
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </TabsContent>
                  </Tabs>
                </>
              )}
            </div>
      </Modal>

      <Modal
        id="modal-firmar-oc"
        open={isFirmarModalOpen}
        setOpen={(open) => {
          setIsFirmarModalOpen(open);
          if (!open) cerrarModalFirma();
        }}
        title={accionSeleccionada ? `${accionSeleccionada.tipoAccionNombre} orden` : 'Procesar firma'}
        size="lg"
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="outline" onClick={cerrarModalFirma} disabled={isSubmittingFirma}>
              Cancelar
            </Button>
            <Button
              onClick={enviarFirma}
              disabled={isSubmittingFirma}
              variant={esRechazo ? 'destructive' : 'default'}
            >
              {isSubmittingFirma && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {textoBotonConfirmar}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className={`rounded-md border p-3 ${bgAccion}`}>
            <p className={`text-sm font-semibold ${colorAccion}`}>{selectedOrden?.folio}</p>
            <p className="text-xs text-muted-foreground">
              Estado actual: {selectedOrden ? getEstadoInfo(selectedOrden.idEstado).nombre : '-'}{' '}
              {accionSeleccionada ? `• Acción: ${accionSeleccionada.tipoAccionNombre}` : ''}
            </p>
            {(esRechazo || esRetorno) && (
              <p className="mt-2 text-xs text-muted-foreground">
                Esta acción impacta el flujo y requiere justificación en el comentario.
              </p>
            )}
          </div>

          {}
          {camposParaAccion.length > 0 && (
            <div className="space-y-3">
              <h4 className="flex items-center gap-2 text-sm font-semibold">
                Informacion requerida
                {loadingCatalogos && (
                  <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                )}
              </h4>

              {}
              {camposParaAccion.some(c => c.validacionMensaje) && (
                <div className="space-y-1.5">
                  {camposParaAccion.filter(c => c.validacionMensaje).map(({ campo, validacionExito, validacionMensaje }) => (
                    <div
                      key={campo.nombreTecnico}
                      className={`rounded-md border px-3 py-2 text-sm ${
                        validacionExito === false
                          ? 'border-red-300 bg-red-50 text-red-800 dark:bg-red-950/20 dark:text-red-400'
                          : 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/20 dark:text-amber-400'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <p className="font-semibold">{campo.etiquetaUsuario}</p>
                          <p className="mt-0.5 text-xs opacity-90">{validacionMensaje}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {}
              {camposParaAccion
                .filter(c => c.campo.tipoControl !== 'Alerta' && c.campo.tipoControl !== 'Validacion')
                .map(({ campo, requerido, inputKey, validacionExito, validacionMensaje }) => {
                const fieldId = `campo-${inputKey}`;
                const value = camposValues[inputKey];

                if (campo.tipoControl === 'Booleano' || campo.tipoControl === 'Checkbox') {
                  return (
                    <div key={inputKey} className="flex items-center gap-2">
                      <Checkbox
                        id={fieldId}
                        checked={Boolean(value)}
                        onCheckedChange={(v) =>
                          setCamposValues((prev) => ({ ...prev, [inputKey]: Boolean(v) }))
                        }
                      />
                      <Label htmlFor={fieldId}>
                        {campo.etiquetaUsuario}
                        {requerido && <span className="ml-1 text-red-500">*</span>}
                      </Label>
                    </div>
                  );
                }

                if (campo.tipoControl === 'Selector' && campo.sourceCatalog) {
                  const options = catalogos[campo.sourceCatalog] || [];
                  const currentValue = String(value ?? '');
                  const selectedLabel = options.find((o) => o.value === currentValue)?.label;
                  return (
                    <div key={inputKey} className="space-y-1.5">
                      <Label htmlFor={fieldId}>
                        {campo.etiquetaUsuario}
                        {requerido && <span className="ml-1 text-red-500">*</span>}
                      </Label>
                      {options.length > 0 ? (
                        <Combobox
                          data={options.map((o) => ({ value: o.label, label: o.label }))}
                          type={campo.etiquetaUsuario.toLowerCase()}
                          value={selectedLabel || ''}
                          onValueChange={(label) => {
                            const opt = options.find((o) => o.label === label);
                            if (opt) {
                              setCamposValues((prev) => ({ ...prev, [inputKey]: opt.value }));
                            }
                          }}
                        >
                          <ComboboxTrigger className="w-full" />
                          <ComboboxContent
                            filter={(value, search) => {
                              if (!search) return 1;
                              const v = value.toLowerCase();
                              const s = search.toLowerCase();
                              return v.includes(s) ? 1 : 0;
                            }}
                          >
                            <ComboboxInput
                              placeholder={`Buscar ${campo.etiquetaUsuario.toLowerCase()}...`}
                            />
                            <ComboboxEmpty>
                              No se encontró {campo.etiquetaUsuario.toLowerCase()}
                            </ComboboxEmpty>
                            <ComboboxList>
                              <ComboboxGroup>
                                {options.map((opt) => (
                                  <ComboboxItem key={opt.value} value={opt.label}>
                                    {opt.label}
                                  </ComboboxItem>
                                ))}
                              </ComboboxGroup>
                            </ComboboxList>
                          </ComboboxContent>
                        </Combobox>
                      ) : (
                        <Input
                          id={fieldId}
                          value={String(value ?? '')}
                          onChange={(e) =>
                            setCamposValues((prev) => ({ ...prev, [inputKey]: e.target.value }))
                          }
                          placeholder={
                            loadingCatalogos ? 'Cargando opciones...' : campo.etiquetaUsuario
                          }
                          disabled={loadingCatalogos}
                        />
                      )}
                    </div>
                  );
                }

                if (campo.tipoControl === 'Numero') {
                  return (
                    <div key={inputKey} className="space-y-1.5">
                      <Label htmlFor={fieldId}>
                        {campo.etiquetaUsuario}
                        {requerido && <span className="ml-1 text-red-500">*</span>}
                      </Label>
                      <Input
                        id={fieldId}
                        type="number"
                        value={String(value ?? '')}
                        onChange={(e) =>
                          setCamposValues((prev) => ({
                            ...prev,
                            [inputKey]: e.target.value === '' ? '' : Number(e.target.value.replace(',', '.')),
                          }))
                        }
                        placeholder={`Ingresa ${campo.etiquetaUsuario.toLowerCase()}`}
                      />
                    </div>
                  );
                }

                if (campo.tipoControl === 'Fecha') {
                  return (
                    <div key={inputKey} className="space-y-1.5">
                      <Label htmlFor={fieldId}>
                        {campo.etiquetaUsuario}
                        {requerido && <span className="ml-1 text-red-500">*</span>}
                      </Label>
                      <Input
                        id={fieldId}
                        type="date"
                        value={String(value ?? '')}
                        onChange={(e) =>
                          setCamposValues((prev) => ({ ...prev, [inputKey]: e.target.value }))
                        }
                      />
                    </div>
                  );
                }

                if (campo.tipoControl === 'Archivo') {
                  const comprobantes = comprobantesWorkflow[inputKey] ?? [];
                  return (
                    <div key={inputKey} className="space-y-1.5">
                      <Label>
                        {campo.etiquetaUsuario}
                        {requerido && <span className="ml-1 text-red-500">*</span>}
                      </Label>
                      {comprobantes.length > 0 ? (
                        <p className="text-xs text-emerald-600 flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {comprobantes.length} comprobante(s) cargado(s)
                        </p>
                      ) : (
                        <p className="text-xs text-amber-600">
                          Sube el comprobante desde la pestaña Comprobantes.
                        </p>
                      )}
                    </div>
                  );
                }

                return (
                  <div key={inputKey} className="space-y-1.5">
                    <Label htmlFor={fieldId}>
                      {campo.etiquetaUsuario}
                      {requerido && <span className="ml-1 text-red-500">*</span>}
                    </Label>
                    <Input
                      id={fieldId}
                      value={String(value ?? '')}
                      onChange={(e) =>
                        setCamposValues((prev) => ({ ...prev, [inputKey]: e.target.value }))
                      }
                      placeholder={`Ingresa ${campo.etiquetaUsuario.toLowerCase()}`}
                    />
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="comentario-firma">
                Comentario
                {(esRechazo || esRetorno || accionSeleccionada?.requiereComentario) && (
                  <span className="ml-1 text-red-500">*</span>
                )}
              </Label>
              {!esRechazo && !esRetorno && !accionSeleccionada?.requiereComentario && (
                <span className="text-xs text-muted-foreground">Opcional</span>
              )}
            </div>
            <Textarea
              id="comentario-firma"
              value={comentarioFirma}
              onChange={(e) => setComentarioFirma(e.target.value)}
              placeholder={
                esRechazo
                  ? 'Explica el motivo del rechazo'
                  : esRetorno
                    ? 'Explica el motivo de la devolución'
                    : 'Escribe un comentario'
              }
              rows={4}
            />
            {(esRechazo || esRetorno) && (
              <p className="text-xs text-red-600">
                El comentario es obligatorio para esta acción.
              </p>
            )}
          </div>

          {}
          {accionSeleccionada?.permiteAdjunto && selectedOrden && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>
                  Documentos adjuntos
                  {accionSeleccionada.requiereAdjunto && (
                    <span className="ml-1 text-red-500">*</span>
                  )}
                  {adjuntosLibres.length > 0 && (
                    <span className="ml-1.5 font-normal text-muted-foreground">
                      ({adjuntosLibres.length}/5)
                    </span>
                  )}
                </Label>
                {!accionSeleccionada?.requiereAdjunto && (
                  <span className="text-xs text-muted-foreground">Opcional</span>
                )}
              </div>

              {}
              {adjuntosLibres.length > 0 && (
                <div className="space-y-1.5">
                  {adjuntosLibres.map((archivo) => (
                    <div
                      key={archivo.id}
                      className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm dark:border-green-800 dark:bg-green-950/20"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-600 dark:text-green-400" />
                      <span className="flex-1 truncate text-green-800 dark:text-green-300">
                        {archivo.nombreOriginal}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {}
              {adjuntosLibres.length < 5 && (
                <FileUploader
                  inline
                  open={true}
                  multiple
                  cantidadMaxima={5 - adjuntosLibres.length}
                  permisoAlternativo="ordenes.subir_adjuntos"
                  entidadTipo="OrdenCompra"
                  entidadId={selectedOrden.idOrden}
                  carpeta="ordenes-compra"
                  metadata={{
                    modulo: 'ordenes_compra',
                    origen: 'workflow',
                    tipo: 'adjunto_libre',
                    paso: selectedOrden.idPasoActual ?? undefined,
                    nombrePaso: currentPaso?.nombrePaso ?? undefined,
                    nombreAccion: accionSeleccionada?.tipoAccionNombre ?? undefined,
                    observaciones: comentarioFirma || undefined,
                  }}
                  tiposPermitidos={['.pdf', '.xml', '.jpg', '.jpeg', '.png', '.doc', '.docx', '.xls', '.xlsx']}
                  descripcion="Arrastra o selecciona documentos de soporte"
                  onUploadComplete={(nuevos) => {
                    if (nuevos.length > 0) {
                      setAdjuntosLibres((prev) => [...prev, ...nuevos].slice(0, 5));
                    }
                  }}
                  onClose={() => {}}
                />
              )}

              {adjuntosLibres.length >= 5 && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Límite de 5 documentos alcanzado.
                </p>
              )}
            </div>
          )}
        </div>
      </Modal>

      {}
      <Modal
        id="modal-comprobaciones-partida"
        open={partidaComprobaciones !== null}
        setOpen={(open) => { if (!open) cerrarComprobacionesPartida(); }}
        title={partidaComprobaciones ? `Comprobaciones de la partida #${partidaComprobaciones.numeroPartida}` : 'Comprobaciones de la partida'}
        subtitle={partidaComprobaciones?.descripcionPartida}
        size="md"
        canClose={eliminandoAsignacionId === null}
        footer={
          <Button variant="outline" onClick={cerrarComprobacionesPartida} disabled={eliminandoAsignacionId !== null}>
            Cerrar
          </Button>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Selecciona la comprobación parcial que deseas eliminar. Se revertirá únicamente su importe y cantidad en esta partida.
          </p>

          {loadingFacturacionPartida ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando comprobaciones...
            </div>
          ) : !facturacionPartida || facturacionPartida.asignaciones.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-lg border bg-muted/20 px-3 py-8 text-sm text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> No hay comprobaciones aplicadas a esta partida.
            </div>
          ) : (
            <div className="space-y-2">
              {facturacionPartida.asignaciones.map((asignacion) => (
                <div key={asignacion.idAsignacion} className="rounded-lg border bg-card p-3 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-full border bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
                      {asignacion.tipoComprobante || 'Comprobante'}
                    </span>
                    <span className="text-sm font-semibold">{formatCurrency(asignacion.importeAsignado)}</span>
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                    <p>
                      Asignado el {new Date(asignacion.fechaAsignacion).toLocaleDateString('es-MX', {
                        day: '2-digit', month: 'long', year: 'numeric',
                      })}
                    </p>
                    {asignacion.uuidCfdi && <p className="truncate font-mono text-[10px]">{asignacion.uuidCfdi}</p>}
                    {asignacion.notas && <p className="text-foreground">{asignacion.notas}</p>}
                  </div>
                  <div className="mt-2 flex justify-end">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={eliminandoAsignacionId !== null}
                      onClick={() => handleEliminarAsignacionParcial(asignacion)}
                    >
                      {eliminandoAsignacionId === asignacion.idAsignacion
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <Trash2 className="h-3.5 w-3.5" />}
                      Eliminar comprobación parcial
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-muted-foreground">
            Las demás asignaciones y comprobantes se conservarán. Si se elimina la última asignación de un comprobante, este se marcará como cancelado.
          </p>
        </div>
      </Modal>

      {}
      <Modal
        id="modal-historial-comprobantes"
        open={isHistorialComprobantesOpen}
        setOpen={setIsHistorialComprobantesOpen}
        title={`Historial de comprobantes de ${historialCategoria === 'pago' ? 'pago' : 'gasto'}`}
        size="lg"
      >
        <div className="space-y-3">
          {historialComprobantes.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-muted-foreground">
              <History className="h-8 w-8" />
              <p className="text-sm">Sin comprobantes registrados.</p>
            </div>
          ) : (
            <>
              {}
              <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2 text-xs">
                <span className="text-muted-foreground">
                  {historialComprobantes.length} comprobante
                  {historialComprobantes.length !== 1 ? 's' : ''}
                </span>
                <span className="font-semibold">
                  Total:{' '}
                  {historialComprobantes
                    .filter((c) => c.activo)
                    .reduce((s, c) => s + c.monto, 0)
                    .toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                </span>
              </div>

              <div className="space-y-2">
                {historialComprobantes.map((comp) => {
                  const formaPagoNombre =
                    comp.idFormaPago != null ? formasPagoMap.get(comp.idFormaPago)?.nombre : null;
                  const tipoLabel = comp.tipoComprobante?.toUpperCase() ?? '';
                  return (
                    <div
                      key={comp.idComprobante}
                      className={`overflow-hidden rounded-lg border text-xs ${
                        comp.activo
                          ? 'bg-background/80'
                          : 'border-red-200 bg-red-50/40 dark:border-red-900/40 dark:bg-red-950/10'
                      }`}
                    >
                      {}
                      <div
                        className={`flex items-center justify-between gap-2 border-b px-3 py-2 ${
                          comp.activo
                            ? 'border-border/50 bg-muted/30'
                            : 'border-red-200/70 bg-red-50/60 dark:border-red-900/40 dark:bg-red-950/20'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 font-medium text-foreground">{comp.medioPago}</span>
                          {tipoLabel && tipoLabel !== comp.medioPago?.toUpperCase() && (
                            <span className="hidden shrink-0 rounded-full border bg-background px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground sm:inline">
                              {tipoLabel}
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${
                              comp.activo
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                                : 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'
                            }`}
                          >
                            {comp.activo ? 'Aplicado' : 'Cancelado'}
                          </span>
                          <span
                            className={`font-semibold ${
                              comp.activo ? 'text-foreground' : 'text-red-600 line-through'
                            }`}
                          >
                            {comp.monto.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                          </span>
                        </div>
                      </div>

                      {}
                      <div className="space-y-1 px-3 py-2">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Fecha</span>
                          <span className="font-medium">
                            {new Date(comp.fechaPago).toLocaleString('es-MX', {
                              day: '2-digit',
                              month: 'long',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        {(comp.numeroCuenta || comp.clabe || comp.nombreBanco) && (
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Cuenta</span>
                            <span className="font-medium">
                              {[comp.numeroCuenta, comp.clabe, comp.nombreBanco]
                                .filter(Boolean)
                                .join(' • ')}
                            </span>
                          </div>
                        )}
                        {formaPagoNombre && (
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Forma de pago</span>
                            <span className="font-medium">{formaPagoNombre}</span>
                          </div>
                        )}
                        {comp.referenciaPago && (
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Referencia</span>
                            <span className="font-medium">{comp.referenciaPago}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1 pt-1 text-muted-foreground">
                          <UserRound className="h-3 w-3" />
                          <span>{comp.nombreUsuarioSubio || `Usuario ${comp.idUsuarioSubio}`}</span>
                        </div>
                      </div>

                      {comp.activo && selectedOrden?.idEstado !== 10 && (
                        <div className="flex justify-end border-t px-3 py-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            disabled={eliminandoComprobanteId !== null}
                            onClick={() => handleBorrarComprobante(comp)}
                          >
                            {eliminandoComprobanteId === comp.idComprobante
                              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              : <Trash2 className="h-3.5 w-3.5" />}
                            Eliminar comprobante
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </Modal>

      {}
      <Modal
        id="modal-historial-archivos"
        open={isHistorialArchivosOpen}
        setOpen={setIsHistorialArchivosOpen}
        title="Historial de cambios · Documentos adjuntos"
        size="lg"
      >
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Se muestran únicamente los archivos eliminados o reemplazados. Esta vista es de solo lectura.
          </p>

          {loadingHistorialArchivos ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              <span className="text-sm">Cargando historial...</span>
            </div>
          ) : archivosHistorial.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-muted-foreground">
              <History className="h-8 w-8 opacity-40" />
              <p className="text-sm">Sin archivos eliminados.</p>
            </div>
          ) : (
            <div className="space-y-1">
              {archivosHistorial.map((archivo) => {
                const meta = parseMetaArchivo(archivo.metadata);
                const ext = archivo.extension?.toLowerCase().replace('.', '') ?? '';
                const esComprobante = meta.tipo === 'comprobante_pago' || meta.tipo === 'comprobante_gasto';
                let tipoLabel: string | undefined;
                if (esComprobante) {
                  const subLabel = meta.subtipo ? meta.subtipo.toUpperCase() : '';
                  const archLabel = meta.archivo === 'xml' ? 'XML' : meta.archivo === 'pdf' ? 'PDF' : '';
                  tipoLabel = [subLabel, archLabel].filter(Boolean).join(' · ') || (meta.tipo === 'comprobante_pago' ? 'Pago' : 'Gasto');
                } else {
                  tipoLabel = meta.tipo ?? meta.observaciones;
                }

                return (
                  <div
                    key={archivo.id}
                    className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/30 px-2.5 py-2 text-xs dark:border-red-900/40 dark:bg-red-950/10"
                  >
                    <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${EXT_BADGE[ext] ?? 'bg-muted text-muted-foreground'}`}>
                      {ext || '?'}
                    </span>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-medium leading-tight" title={archivo.nombreOriginal}>
                          {archivo.nombreOriginal}
                        </p>
                        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${archivo.motivoBaja === 'Reemplazo'
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                          : 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'}`}>
                          {archivo.motivoBaja === 'Reemplazo' ? 'Reemplazado' : 'Eliminado'}
                        </span>
                      </div>
                      {meta.observaciones && (
                        <p className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-xs leading-tight text-blue-800 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-200">
                          {meta.observaciones}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {tipoLabel && (
                          <span className="inline-flex items-center rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-medium text-orange-800 dark:bg-orange-900/30 dark:text-orange-300">
                            {tipoLabel}
                          </span>
                        )}
                        {archivo.fechaEliminacion ? (
                          <span className="text-[10px] font-medium text-red-700 dark:text-red-400">
                            {archivo.usuarioEliminoNombre ?? 'Usuario del sistema'} · {fmtFechaHoraArchivo(archivo.fechaEliminacion)}
                          </span>
                        ) : (
                          <span className="text-[10px] italic text-muted-foreground/50">
                            Sin registro de quién lo eliminó
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-muted-foreground/50">
                        Subido por {archivo.usuarioSubioNombre ?? 'usuario del sistema'} el {fmtFechaHoraArchivo(archivo.fechaCreacion)}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-foreground"
                        title="Ver documento"
                        onClick={() => setViewerArchivoId(archivo.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <a
                        href={archivoService.getDownloadUrl(archivo.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Descargar"
                      >
                        <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground">
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {archivosHistorial.some((a) => !a.fechaEliminacion) && (
            <p className="text-[11px] text-muted-foreground">
              Los archivos eliminados antes de este cambio no tienen registro de quién los eliminó ni de la fecha del borrado.
            </p>
          )}
        </div>
      </Modal>

      {}
      {selectedOrden && (
        <SubirComprobanteModal
          open={isSubirComprobanteOpen}
          onClose={() => setIsSubirComprobanteOpen(false)}
          idEmpresa={selectedOrden.idEmpresa}
          idOrden={selectedOrden.idOrden}
          idPasoWorkflow={selectedOrden.idPasoActual ?? undefined}
          nombrePaso={
            selectedOrden.idPasoActual != null
              ? (pasosMap.get(selectedOrden.idPasoActual)?.nombrePaso ?? null)
              : null
          }
          nombreAccion={accionSeleccionada?.tipoAccionNombre ?? null}
          partidasPendientes={partidasPendientes}
          onComprobanteSubido={(c) => {
            setComprobantesWorkflow((prev) => ({
              ...prev,
              comprobante_gasto: [...(prev['comprobante_gasto'] ?? []), c],
            }));
            fetchPartidasPendientes(selectedOrden.idOrden);
          }}
        />
      )}

      {}
      {selectedOrden && isSubirComprobantePagoOpen && (
        <SubirComprobantePagoModal
          open={!!isSubirComprobantePagoOpen}
          onClose={() => setIsSubirComprobantePagoOpen(null)}
          idEmpresa={selectedOrden.idEmpresa}
          idOrden={selectedOrden.idOrden}
          idPasoWorkflow={selectedOrden.idPasoActual ?? null}
          nombrePaso={
            selectedOrden.idPasoActual != null
              ? (pasosMap.get(selectedOrden.idPasoActual)?.nombrePaso ?? null)
              : null
          }
          nombreAccion={accionSeleccionada?.tipoAccionNombre ?? null}
          totalOrden={selectedOrden.total}
          folioOrden={selectedOrden.folio}
          totalPagado={Math.round(
            (comprobantesWorkflow[isSubirComprobantePagoOpen] ?? []).reduce((sum, c) => sum + c.total, 0) * 100
          ) / 100}
          cuentaPagoInicial={cuentaPagoInicial}
          partidasPendientes={partidasPendientesPago}
          onComprobanteSubido={(c) => {
            const key = isSubirComprobantePagoOpen;
            setComprobantesWorkflow((prev) => ({
              ...prev,
              [key]: [...(prev[key] ?? []), c],
            }));
            fetchPartidasPendientes(selectedOrden.idOrden);
            fetchArchivosOrden(selectedOrden.idOrden);
          }}
        />
      )}

      {}
      {viewerArchivoId !== null && (
        <FileViewer
          archivoId={viewerArchivoId}
          open={viewerArchivoId !== null}
          onClose={() => setViewerArchivoId(null)}
        />
      )}

      {}
      {selectedOrden && progresoPasos.length > 0 && createPortal(
        <FlujoOrdenPDF
          orden={selectedOrden}
          progresoPasos={progresoPasos as ProgresoPasoPDF[]}
          eventosPorPaso={eventosPorPaso as Map<number, HistorialPDFItem[]>}
          pasosMap={pasosMap as Map<number, PasoPDFConfig>}
        />,
        document.body
      )}

      {}
      {selectedOrden && createPortal(
        <OrdenCompraPDF
          orden={selectedOrden}
          historial={historial}
          pasosWorkflow={pasosWorkflow}
          proveedoresMap={proveedoresMap}
          firmasMap={firmasMap}
          formasPagoMap={formasPagoMap}
        />,
        document.body
      )}

      <ProveedorDocumentosModal
        proveedorId={documentosProveedorId}
        open={documentosProveedorId !== null}
        onOpenChange={(open) => {
          if (!open) setDocumentosProveedorId(null);
        }}
      />

    </div>
  );
}
