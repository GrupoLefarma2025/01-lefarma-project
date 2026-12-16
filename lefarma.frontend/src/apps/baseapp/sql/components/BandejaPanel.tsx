import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Archive, Ban, CheckCircle2, Copy, FileEdit, Loader2, Pencil, Play, Plus, RotateCcw, Send } from 'lucide-react';
import { toast } from 'sonner';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  actualizarSql,
  agregarMensaje,
  archivarConsulta,
  cancelarConsulta,
  crearConsulta,
  ejecutarConsulta,
  ejecutarRollback,
  establecerRollback,
  listarBandeja,
  mensajeErrorSql,
  obtenerConsulta,
  restaurarVersion,
} from '../services/sqlApi';
import type { SqlConexion, SqlConsultaDetalle, SqlConsultaResumen } from '../types';
import { BadgeAmbiente, BadgeEstado, BadgeRiesgo, BadgeVersion, etiquetaTipoCambio, formatearFecha } from './sqlUi';
import { claveDia, etiquetaDia, fechaDeApi } from './sqlFechas';
import { moverComentariosAlFinal } from './sqlTsql';

type VistaDetalle = 'sql' | 'resultado' | 'mensajes' | 'versiones';

const SIN_FILTRO = '__todos__';
const PESTANAS = [
  { clave: 'pendiente', etiqueta: 'Pendientes' },
  { clave: 'ejecutada', etiqueta: 'Ejecutadas' },
  { clave: 'error', etiqueta: 'Errores' },
  { clave: 'archivada', etiqueta: 'Archivadas' },
  { clave: 'cancelada', etiqueta: 'Canceladas' },
  { clave: 'todos', etiqueta: 'Todos' },
] as const;

function diaDe(item: SqlConsultaResumen): string {
  return claveDia(fechaDeApi(item.fechaModificacion));
}

function diaRelativo(dias: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return claveDia(fecha);
}

const RANGOS = [
  { etiqueta: 'Hoy', desde: 0, hasta: 0 },
  { etiqueta: 'Ayer', desde: 1, hasta: 1 },
  { etiqueta: 'Últimos 7 días', desde: 6, hasta: 0 },
  { etiqueta: 'Últimos 30 días', desde: 29, hasta: 0 },
] as const;

interface BandejaPanelProps {
  conexiones: SqlConexion[];
  puedeGestionar: boolean;
  puedeEjecutar: boolean;
  onAbrirEnEditor: (detalle: SqlConsultaDetalle) => void;
  onBandejaCambiada?: () => void;
}

interface Confirmacion {
  titulo: string;
  descripcion: string;
  textoConfirmar: string;
  peligro?: boolean;
  accion: () => Promise<void>;
}

function valorCelda(valor: unknown): string {
  if (valor === null || valor === undefined) return 'NULL';
  if (typeof valor === 'object') return JSON.stringify(valor);
  return String(valor);
}

function BloqueCodigo({ titulo, texto }: { titulo: string; texto: string }) {
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success('SQL copiado al portapapeles.');
    } catch {
      toast.error('No se pudo copiar automáticamente.');
    }
  };
  return (
    <div className="overflow-hidden rounded-md border">
      <div className="flex items-center justify-between bg-muted/60 px-3 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</span>
        <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[11px]" onClick={() => void copiar()}>
          <Copy className="mr-1 h-3 w-3" /> Copiar
        </Button>
      </div>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words bg-background p-2 font-mono text-[11px] leading-relaxed">
        {texto}
      </pre>
    </div>
  );
}

export function BandejaPanel({ conexiones, puedeGestionar, puedeEjecutar, onAbrirEnEditor, onBandejaCambiada }: BandejaPanelProps) {
  const [items, setItems] = useState<SqlConsultaResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorLista, setErrorLista] = useState<string | null>(null);
  const [pestana, setPestana] = useState<string>('pendiente');

  const [buscarInput, setBuscarInput] = useState('');
  const [buscar, setBuscar] = useState('');
  const [proyecto, setProyecto] = useState(SIN_FILTRO);
  const [riesgo, setRiesgo] = useState(SIN_FILTRO);
  const [tipoCambio, setTipoCambio] = useState(SIN_FILTRO);
  const [idConexionFiltro, setIdConexionFiltro] = useState(SIN_FILTRO);
  const [ambiente, setAmbiente] = useState(SIN_FILTRO);
  const [soloActualizaciones, setSoloActualizaciones] = useState(false);
  const [desde, setDesde] = useState(() => diaRelativo(0));
  const [hasta, setHasta] = useState(() => diaRelativo(0));

  const [detalle, setDetalle] = useState<SqlConsultaDetalle | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [vistaDetalle, setVistaDetalle] = useState<VistaDetalle>('sql');
  const [mensajeTexto, setMensajeTexto] = useState('');
  const [enviandoMensaje, setEnviandoMensaje] = useState(false);

  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editSql, setEditSql] = useState('');
  const [editRollback, setEditRollback] = useState('');
  const [editSinMotivo, setEditSinMotivo] = useState('');
  const [editMensaje, setEditMensaje] = useState('');
  const [editGuardando, setEditGuardando] = useState(false);

  const [rollbackOpen, setRollbackOpen] = useState(false);
  const [rbTexto, setRbTexto] = useState('');
  const [rbSinMotivo, setRbSinMotivo] = useState('');
  const [rbMensaje, setRbMensaje] = useState('');
  const [rbGuardando, setRbGuardando] = useState(false);

  const [archivarOpen, setArchivarOpen] = useState(false);
  const [notaArchivo, setNotaArchivo] = useState('');
  const [cancelarOpen, setCancelarOpen] = useState(false);
  const [motivoCancelacion, setMotivoCancelacion] = useState('');
  const [accionGuardando, setAccionGuardando] = useState(false);

  const [nuevaOpen, setNuevaOpen] = useState(false);
  const [nuevaGuardando, setNuevaGuardando] = useState(false);
  const [nNombre, setNNombre] = useState('');
  const [nResumen, setNResumen] = useState('');
  const [nIdConexion, setNIdConexion] = useState('');
  const [nProyecto, setNProyecto] = useState('');
  const [nTipo, setNTipo] = useState('datos');
  const [nRiesgo, setNRiesgo] = useState('medio');
  const [nActualizacion, setNActualizacion] = useState(false);
  const [nNotas, setNNotas] = useState('');
  const [nSql, setNSql] = useState('');
  const [nRollback, setNRollback] = useState('');
  const [nSinMotivo, setNSinMotivo] = useState('');
  const [nParametros, setNParametros] = useState('');

  const cargarLista = useCallback(async () => {
    setCargando(true);
    setErrorLista(null);
    try {
      const lista = await listarBandeja({
        buscar,
        proyecto: proyecto === SIN_FILTRO ? undefined : proyecto,
        riesgo: riesgo === SIN_FILTRO ? undefined : riesgo,
        tipoCambio: tipoCambio === SIN_FILTRO ? undefined : tipoCambio,
        idConexion: idConexionFiltro === SIN_FILTRO ? undefined : Number(idConexionFiltro),
        ambiente: ambiente === SIN_FILTRO ? undefined : ambiente,
        soloActualizaciones,
      });
      setItems(lista);
      onBandejaCambiada?.();
    } catch (error) {
      setErrorLista(mensajeErrorSql(error));
    } finally {
      setCargando(false);
    }
  }, [buscar, proyecto, riesgo, tipoCambio, idConexionFiltro, ambiente, soloActualizaciones, onBandejaCambiada]);

  useEffect(() => {
    const temporizador = setTimeout(() => setBuscar(buscarInput.trim()), 400);
    return () => clearTimeout(temporizador);
  }, [buscarInput]);

  useEffect(() => {
    void cargarLista();
  }, [cargarLista]);

  const hoy = diaRelativo(0);

  const enPestana = useCallback(
    (item: SqlConsultaResumen, clave: string) => {
      if (clave === 'pendiente') return item.estado === 'pendiente';
      const dia = diaDe(item);
      if (clave === 'todos') return (!desde || dia >= desde) && (!hasta || dia <= hasta);
      return item.estado === clave && dia === hoy;
    },
    [desde, hasta, hoy],
  );

  const conteos = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const tab of PESTANAS) {
      mapa.set(tab.clave, items.filter((item) => enPestana(item, tab.clave)).length);
    }
    return mapa;
  }, [items, enPestana]);

  const visibles = useMemo(
    () =>
      items
        .filter((item) => enPestana(item, pestana))
        .sort((a, b) => fechaDeApi(b.fechaModificacion).getTime() - fechaDeApi(a.fechaModificacion).getTime()),
    [items, pestana, enPestana],
  );

  const gruposPorDia = useMemo(() => {
    const grupos = new Map<string, SqlConsultaResumen[]>();
    for (const item of visibles) {
      const dia = diaDe(item);
      grupos.set(dia, [...(grupos.get(dia) ?? []), item]);
    }
    return Array.from(grupos.entries());
  }, [visibles]);

  const proyectos = useMemo(() => {
    const valores = new Set<string>();
    for (const item of items) {
      if (item.proyecto) valores.add(item.proyecto);
    }
    for (const conexion of conexiones) {
      if (conexion.proyecto) valores.add(conexion.proyecto);
    }
    return Array.from(valores).sort((a, b) => a.localeCompare(b, 'es'));
  }, [items, conexiones]);

  const cargarDetalle = useCallback(async (id: number) => {
    setCargandoDetalle(true);
    try {
      setDetalle(await obtenerConsulta(id));
    } catch (error) {
      toast.error(mensajeErrorSql(error));
      setDetalle(null);
    } finally {
      setCargandoDetalle(false);
    }
  }, []);

  const seleccionar = (item: SqlConsultaResumen) => {
    setVistaDetalle('sql');
    void cargarDetalle(item.idConsulta);
  };

  useEffect(() => {
    if (!editorOpen || !detalle) return;
    setEditSql(detalle.sql);
    setEditRollback(detalle.rollbackSql ?? '');
    setEditSinMotivo(detalle.sinRollbackMotivo ?? '');
    setEditMensaje('');
  }, [editorOpen, detalle]);

  useEffect(() => {
    if (!rollbackOpen || !detalle) return;
    setRbTexto(detalle.rollbackSql ?? '');
    setRbSinMotivo(detalle.sinRollbackMotivo ?? '');
    setRbMensaje('');
  }, [rollbackOpen, detalle]);

  const conexionNueva = useMemo(
    () => conexiones.find((c) => String(c.idConexion) === nIdConexion) ?? null,
    [conexiones, nIdConexion],
  );

  const confirmarEjecutar = () => {
    if (!detalle) return;
    const actual = detalle;
    const requiereAviso = actual.riesgo !== 'bajo';
    setConfirmacion({
      titulo: 'Ejecutar esta consulta',
      descripcion: requiereAviso
        ? `${actual.codigo} · ${actual.nombre}\n` +
          `Contra ${actual.nombreConexion} (${actual.baseDatos}), ambiente ${actual.ambiente}, riesgo ${actual.riesgo}. ` +
          (actual.esProductivo
            ? 'OJO: es una base PRODUCTIVA. La credencial de ejecución de la bóveda se usará tal cual, sin red de seguridad. '
            : 'Se ejecutará con la credencial de ejecución de la bóveda. ') +
          'El resultado queda registrado en la consulta y en su hilo.' +
          (actual.notasEjecucion ? `\n\nNotas antes de ejecutar:\n${actual.notasEjecucion}` : '')
        : `${actual.codigo} · ${actual.nombre}\nSe ejecutará en ${actual.nombreConexion} (${actual.baseDatos}).`,
      textoConfirmar: 'Sí, ejecutar',
      peligro: actual.esProductivo,
      accion: async () => {
        const resultado = await ejecutarConsulta(actual.idConsulta);
        setDetalle(resultado);
        setVistaDetalle('resultado');
        await cargarLista();
        if (resultado.estado === 'ejecutada') {
          toast.success(`Consulta ejecutada. ${resultado.resultado ?? ''}`);
        } else {
          toast.error(`La ejecución falló: ${resultado.resultado ?? 'sin detalle'}`);
        }
      },
    });
  };

  const confirmarRollback = () => {
    if (!detalle) return;
    const actual = detalle;
    setConfirmacion({
      titulo: 'Ejecutar el rollback',
      descripcion:
        `Se ejecutará el rollback_sql registrado de ${actual.codigo} contra ${actual.nombreConexion} (${actual.baseDatos}).` +
        (actual.esProductivo ? ' OJO: es PRODUCTIVO.' : ''),
      textoConfirmar: 'Sí, ejecutar rollback',
      peligro: actual.esProductivo,
      accion: async () => {
        const resultado = await ejecutarRollback(actual.idConsulta);
        setDetalle(resultado);
        setVistaDetalle('resultado');
        await cargarLista();
        toast.success('Rollback registrado en la consulta.');
      },
    });
  };

  const confirmarRestaurar = (numero: number) => {
    if (!detalle) return;
    const actual = detalle;
    setConfirmacion({
      titulo: `Restaurar la versión ${numero}`,
      descripcion: 'El SQL y el rollback actuales se reemplazan por los de esa versión. Se guarda como una versión nueva; el historial no se borra.',
      textoConfirmar: 'Sí, restaurar',
      accion: async () => {
        const resultado = await restaurarVersion(actual.idConsulta, numero, actual.version);
        setDetalle(resultado);
        await cargarLista();
        toast.success(`Versión ${numero} restaurada como versión ${resultado.version}.`);
      },
    });
  };

  const correrConfirmacion = async () => {
    if (!confirmacion || confirmando) return;
    setConfirmando(true);
    try {
      await confirmacion.accion();
      setConfirmacion(null);
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setConfirmando(false);
    }
  };

  const guardarEdicionSql = async () => {
    if (!detalle || editGuardando) return;
    if (!editRollback.trim() && !editSinMotivo.trim()) {
      toast.error('Registra el rollback o el motivo de no tenerlo.');
      return;
    }
    setEditGuardando(true);
    try {
      const resultado = await actualizarSql(detalle.idConsulta, {
        sql: editSql,
        mensaje: editMensaje.trim() || null,
        rollbackSql: editRollback.trim() || null,
        sinRollbackMotivo: editRollback.trim() ? null : editSinMotivo.trim() || null,
        versionEsperada: detalle.version,
      });
      setDetalle(resultado);
      setVistaDetalle('sql');
      setEditorOpen(false);
      await cargarLista();
      toast.success(`Versión ${resultado.version} guardada.`);
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setEditGuardando(false);
    }
  };

  const guardarRollback = async () => {
    if (!detalle || rbGuardando) return;
    if (!rbTexto.trim() && !rbSinMotivo.trim()) {
      toast.error('Registra el rollback o el motivo de no tenerlo.');
      return;
    }
    setRbGuardando(true);
    try {
      const resultado = await establecerRollback(detalle.idConsulta, {
        rollbackSql: rbTexto.trim() || null,
        sinRollbackMotivo: rbTexto.trim() ? null : rbSinMotivo.trim() || null,
        mensaje: rbMensaje.trim() || null,
        versionEsperada: detalle.version,
      });
      setDetalle(resultado);
      setVistaDetalle('sql');
      setRollbackOpen(false);
      await cargarLista();
      toast.success('Rollback guardado.');
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setRbGuardando(false);
    }
  };

  const enviarMensaje = async () => {
    if (!detalle || enviandoMensaje || !mensajeTexto.trim()) return;
    setEnviandoMensaje(true);
    try {
      const nuevo = await agregarMensaje(detalle.idConsulta, mensajeTexto.trim());
      setDetalle((actual) => (actual ? { ...actual, mensajes: [...actual.mensajes, nuevo] } : actual));
      setMensajeTexto('');
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setEnviandoMensaje(false);
    }
  };

  const guardarArchivar = async () => {
    if (!detalle || accionGuardando) return;
    setAccionGuardando(true);
    try {
      const resultado = await archivarConsulta(detalle.idConsulta, notaArchivo.trim() || null);
      setDetalle(resultado);
      setArchivarOpen(false);
      setNotaArchivo('');
      await cargarLista();
      toast.success('Consulta archivada.');
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setAccionGuardando(false);
    }
  };

  const guardarCancelar = async () => {
    if (!detalle || accionGuardando) return;
    if (!motivoCancelacion.trim()) {
      toast.error('El motivo de cancelación es obligatorio.');
      return;
    }
    setAccionGuardando(true);
    try {
      const resultado = await cancelarConsulta(detalle.idConsulta, motivoCancelacion.trim());
      setDetalle(resultado);
      setCancelarOpen(false);
      setMotivoCancelacion('');
      await cargarLista();
      toast.success('Consulta cancelada.');
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setAccionGuardando(false);
    }
  };

  const guardarNueva = async () => {
    if (nuevaGuardando) return;
    if (!nIdConexion) {
      toast.error('Elige una conexión.');
      return;
    }
    if (!nRollback.trim() && !nSinMotivo.trim()) {
      toast.error('Registra el rollback o el motivo de no tenerlo.');
      return;
    }
    let parametros: unknown;
    if (nParametros.trim()) {
      try {
        parametros = JSON.parse(nParametros.trim()) as unknown;
      } catch {
        toast.error('Los parámetros no son JSON válido.');
        return;
      }
    }
    setNuevaGuardando(true);
    try {
      const creada = await crearConsulta({
        nombre: nNombre.trim(),
        resumen: nResumen.trim() || null,
        sql: nSql,
        rollbackSql: nRollback.trim() || null,
        sinRollbackMotivo: nRollback.trim() ? null : nSinMotivo.trim() || null,
        idConexion: Number(nIdConexion),
        proyecto: nProyecto.trim() || null,
        tipoCambio: nTipo,
        esActualizacion: nActualizacion,
        riesgo: nRiesgo,
        notasEjecucion: nNotas.trim() || null,
        parametros,
      });
      setNuevaOpen(false);
      setDetalle(creada);
      setVistaDetalle('sql');
      setPestana('pendiente');
      await cargarLista();
      toast.success(`Consulta ${creada.codigo} dejada en la bandeja.`);
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setNuevaGuardando(false);
    }
  };

  const abrirNueva = () => {
    setNNombre('');
    setNResumen('');
    setNIdConexion(conexiones.find((c) => c.activo)?.idConexion.toString() ?? '');
    setNProyecto('');
    setNTipo('datos');
    setNRiesgo('medio');
    setNActualizacion(false);
    setNNotas('');
    setNSql('');
    setNRollback('');
    setNSinMotivo('');
    setNParametros('');
    setNuevaGuardando(false);
    setNuevaOpen(true);
  };

  const puedeEscribirHilo = detalle !== null && detalle.estado !== 'cancelada' && detalle.estado !== 'archivada';
  const resultadosDetalle = detalle?.resultados ?? [];
  const mensajesServidor = detalle?.mensajesEjecucion ?? [];

  const tarjeta = (item: SqlConsultaResumen, conEstado: boolean) => (
    <button
      key={item.idConsulta}
      type="button"
      onClick={() => seleccionar(item)}
      className={cn(
        'w-full rounded-md border p-2 text-left transition-colors hover:bg-muted/50',
        detalle?.idConsulta === item.idConsulta ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'bg-card',
      )}
    >
      <span className="flex items-center justify-between gap-1">
        <span className="truncate font-mono text-[10px] text-muted-foreground">{item.codigo}</span>
        <span className="flex shrink-0 items-center gap-1">
          <BadgeVersion version={item.version} />
          {conEstado ? <BadgeEstado estado={item.estado} /> : null}
        </span>
      </span>
      <span className="mt-0.5 block truncate text-sm font-semibold">{item.nombre}</span>
      {item.resumen ? (
        <span className="mt-0.5 line-clamp-1 block text-[11px] text-muted-foreground">{item.resumen}</span>
      ) : null}
      <span className="mt-1.5 flex flex-wrap items-center gap-1">
        <BadgeAmbiente ambiente={item.ambiente} esProductivo={item.esProductivo} />
        <BadgeRiesgo riesgo={item.riesgo} />
        <Badge variant="outline" className="whitespace-nowrap">
          {item.baseDatos}
        </Badge>
        {item.proyecto ? (
          <Badge variant="outline" className="whitespace-nowrap">
            {item.proyecto}
          </Badge>
        ) : null}
        <span className="ml-auto text-[10px] text-muted-foreground">{formatearFecha(item.fechaModificacion)}</span>
      </span>
    </button>
  );

  const vistasDetalle: Array<{ clave: VistaDetalle; etiqueta: string; contador?: number }> = [
    { clave: 'sql', etiqueta: 'SQL' },
    { clave: 'resultado', etiqueta: 'Resultado' },
    { clave: 'mensajes', etiqueta: 'Mensajes', contador: detalle?.mensajes.length },
    { clave: 'versiones', etiqueta: 'Versiones', contador: detalle?.versiones.length },
  ];

  return (
    <div className="flex h-[calc(100dvh-240px)] min-h-[540px] flex-col gap-2 overflow-hidden">
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex flex-wrap gap-1">
          {PESTANAS.map((tab) => (
            <Button
              key={tab.clave}
              type="button"
              size="sm"
              className="h-7 px-2 text-xs"
              variant={pestana === tab.clave ? 'default' : 'outline'}
              onClick={() => setPestana(tab.clave)}
            >
              {tab.etiqueta}
              <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">
                {conteos.get(tab.clave) ?? 0}
              </Badge>
            </Button>
          ))}
        </div>
        <span className="flex-1" />
        <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => void cargarLista()} disabled={cargando}>
          {cargando ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
          Actualizar
        </Button>
        {puedeGestionar ? (
          <Button size="sm" className="h-7 px-2 text-xs" onClick={abrirNueva}>
            <Plus className="mr-1 h-3 w-3" /> Nueva consulta
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-1.5">
        <Input
          value={buscarInput}
          onChange={(e) => setBuscarInput(e.target.value)}
          placeholder="Buscar por nombre, código o resumen…"
          className="h-8 w-[220px] text-xs"
        />
        <Select value={proyecto} onValueChange={setProyecto}>
          <SelectTrigger className="h-8 w-[140px] text-xs">
            <SelectValue placeholder="Proyecto" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SIN_FILTRO}>Proyecto: todos</SelectItem>
            {proyectos.map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={riesgo} onValueChange={setRiesgo}>
          <SelectTrigger className="h-8 w-[120px] text-xs">
            <SelectValue placeholder="Riesgo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SIN_FILTRO}>Riesgo: todos</SelectItem>
            <SelectItem value="bajo">Bajo</SelectItem>
            <SelectItem value="medio">Medio</SelectItem>
            <SelectItem value="alto">Alto</SelectItem>
            <SelectItem value="critico">Crítico</SelectItem>
          </SelectContent>
        </Select>
        <Select value={tipoCambio} onValueChange={setTipoCambio}>
          <SelectTrigger className="h-8 w-[130px] text-xs">
            <SelectValue placeholder="Tipo de cambio" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SIN_FILTRO}>Cambio: todos</SelectItem>
            <SelectItem value="datos">Datos</SelectItem>
            <SelectItem value="esquema">Esquema</SelectItem>
            <SelectItem value="procedimiento">Procedimiento</SelectItem>
            <SelectItem value="consulta">Consulta</SelectItem>
            <SelectItem value="mixta">Mixta</SelectItem>
          </SelectContent>
        </Select>
        <Select value={idConexionFiltro} onValueChange={setIdConexionFiltro}>
          <SelectTrigger className="h-8 w-[130px] text-xs">
            <SelectValue placeholder="Base / conexión" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SIN_FILTRO}>Base: todas</SelectItem>
            {conexiones.map((conexion) => (
              <SelectItem key={conexion.idConexion} value={String(conexion.idConexion)}>
                {conexion.nombre} ({conexion.baseDatos})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={ambiente} onValueChange={setAmbiente}>
          <SelectTrigger className="h-8 w-[130px] text-xs">
            <SelectValue placeholder="Entorno" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SIN_FILTRO}>Entorno: todos</SelectItem>
            <SelectItem value="Produccion">Producción</SelectItem>
            <SelectItem value="Desarrollo">Desarrollo</SelectItem>
            <SelectItem value="Pruebas">Pruebas</SelectItem>
          </SelectContent>
        </Select>
        <label className="flex items-center gap-1.5 text-xs">
          <Checkbox checked={soloActualizaciones} onCheckedChange={(v) => setSoloActualizaciones(v === true)} />
          Solo actualizaciones
        </label>
      </div>

      {pestana === 'todos' ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-1.5">
          {RANGOS.map((rango) => {
            const rDesde = diaRelativo(rango.desde);
            const rHasta = diaRelativo(rango.hasta);
            return (
              <Button
                key={rango.etiqueta}
                type="button"
                size="sm"
                className="h-7 px-2 text-xs"
                variant={desde === rDesde && hasta === rHasta ? 'default' : 'outline'}
                onClick={() => {
                  setDesde(rDesde);
                  setHasta(rHasta);
                }}
              >
                {rango.etiqueta}
              </Button>
            );
          })}
          <Button
            type="button"
            size="sm"
            className="h-7 px-2 text-xs"
            variant={!desde && !hasta ? 'default' : 'outline'}
            onClick={() => {
              setDesde('');
              setHasta('');
            }}
          >
            Todo
          </Button>
          <span className="flex-1" />
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Desde</span>
            <DatePicker value={desde || null} onChange={(v) => setDesde(v ?? '')} placeholder="Sin límite" className="h-8 w-40" />
            <span className="text-muted-foreground">hasta</span>
            <DatePicker value={hasta || null} onChange={(v) => setHasta(v ?? '')} placeholder="Sin límite" className="h-8 w-40" />
          </div>
        </div>
      ) : null}

      {errorLista ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
          {errorLista}
        </p>
      ) : null}

      <div className="grid min-h-0 flex-1 items-stretch gap-2 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="min-h-0 overflow-y-auto rounded-md border bg-muted/20 p-1.5">
          <div className="space-y-1.5">
            {cargando ? (
              <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Cargando bandeja…
              </div>
            ) : visibles.length === 0 ? (
              <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                {pestana === 'pendiente'
                  ? 'No hay consultas pendientes con los filtros actuales.'
                  : pestana === 'todos'
                    ? 'No hay consultas en esos días con los filtros actuales.'
                    : 'Hoy no hay consultas en este estado. Las de días anteriores están en Todos.'}
              </p>
            ) : pestana === 'todos' ? (
              gruposPorDia.map(([dia, delDia]) => (
                <div key={dia} className="space-y-1.5">
                  <p className="sticky top-0 z-10 bg-muted/95 px-1 py-1 text-[11px] font-semibold capitalize text-muted-foreground backdrop-blur">
                    {dia === hoy ? 'Hoy · ' : ''}
                    {etiquetaDia(dia)} · {delDia.length}
                  </p>
                  {delDia.map((item) => tarjeta(item, true))}
                </div>
              ))
            ) : (
              visibles.map((item) => tarjeta(item, false))
            )}
          </div>
        </div>

        <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border bg-card">
          {cargandoDetalle ? (
            <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando consulta…
            </div>
          ) : !detalle ? (
            <p className="p-8 text-center text-sm text-muted-foreground">
              Selecciona una consulta de la lista para ver su SQL, su rollback, su resultado y su hilo.
            </p>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex shrink-0 flex-wrap gap-1 border-b px-2.5 py-1.5 empty:hidden">
                {puedeEjecutar && (detalle.estado === 'pendiente' || detalle.estado === 'error' || detalle.estado === 'ejecutada') ? (
                  <Button size="sm" className="h-7 px-2 text-xs" onClick={confirmarEjecutar}>
                    <Play className="mr-1 h-3.5 w-3.5" /> {detalle.estado === 'ejecutada' ? 'Volver a ejecutar' : 'Ejecutar'}
                  </Button>
                ) : null}
                {puedeEjecutar && detalle.estado === 'ejecutada' && detalle.rollbackSql ? (
                  <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={confirmarRollback}>
                    <RotateCcw className="mr-1 h-3.5 w-3.5" /> Ejecutar rollback
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => onAbrirEnEditor(detalle)}>
                  <FileEdit className="mr-1 h-3.5 w-3.5" /> Abrir en editor
                </Button>
                {puedeGestionar && detalle.estado === 'pendiente' ? (
                  <>
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setEditorOpen(true)}>
                      <Pencil className="mr-1 h-3.5 w-3.5" /> Nueva versión
                    </Button>
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setRollbackOpen(true)}>
                      <RotateCcw className="mr-1 h-3.5 w-3.5" /> Rollback
                    </Button>
                  </>
                ) : null}
                {puedeGestionar && detalle.estado !== 'archivada' && detalle.estado !== 'cancelada' ? (
                  <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setArchivarOpen(true)}>
                    <Archive className="mr-1 h-3.5 w-3.5" /> Archivar
                  </Button>
                ) : null}
                {puedeGestionar && (detalle.estado === 'pendiente' || detalle.estado === 'error') ? (
                  <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setCancelarOpen(true)}>
                    <Ban className="mr-1 h-3.5 w-3.5" /> Cancelar consulta
                  </Button>
                ) : null}
              </div>

              <div className="shrink-0 px-2.5 pt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] text-muted-foreground">{detalle.codigo}</span>
                  <BadgeEstado estado={detalle.estado} />
                  <BadgeVersion version={detalle.version} />
                  <BadgeAmbiente ambiente={detalle.ambiente} esProductivo={detalle.esProductivo} />
                  <BadgeRiesgo riesgo={detalle.riesgo} />
                  <Badge variant="outline">{etiquetaTipoCambio(detalle.tipoCambio)}</Badge>
                  <Badge variant="outline">{detalle.baseDatos}</Badge>
                  {detalle.proyecto ? <Badge variant="outline">{detalle.proyecto}</Badge> : null}
                </div>
                <h2 className="mt-1.5 text-base font-semibold leading-tight">{detalle.nombre}</h2>
                {detalle.resumen ? <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{detalle.resumen}</p> : null}
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4 xl:grid-cols-5">
                  <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Conexión</dt><dd className="truncate font-medium">{detalle.nombreConexion}</dd></div>
                  <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Servidor</dt><dd className="truncate font-medium">{detalle.servidor}:{detalle.puerto}</dd></div>
                  <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Base</dt><dd className="truncate font-medium">{detalle.baseDatos}</dd></div>
                  <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Ambiente</dt><dd className="truncate font-medium">{detalle.ambiente}{detalle.esProductivo ? ' (PRODUCTIVO)' : ''}</dd></div>
                  <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Solicitante</dt><dd className="truncate font-medium">{detalle.solicitante ?? '—'}</dd></div>
                  <div className="min-w-0">
                    <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Sesión</dt>
                    <dd className="truncate font-medium">
                      {detalle.sesionId ? (
                        <span className="inline-block max-w-full truncate rounded border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px]" title={detalle.sesionId}>
                          {detalle.sesionId}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Sin sesión</span>
                      )}
                    </dd>
                  </div>
                  <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Creada</dt><dd className="truncate font-medium">{formatearFecha(detalle.fechaCreacion)}</dd></div>
                  <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Modificada</dt><dd className="truncate font-medium">{formatearFecha(detalle.fechaModificacion)}</dd></div>
                  <div className="min-w-0">
                    <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Ejecutada</dt>
                    <dd className="truncate font-medium">
                      {detalle.fechaEjecucion ? (
                        <span
                          className={cn(
                            'inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-0.5 text-[11px]',
                            detalle.estado === 'ejecutada'
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                              : 'border-destructive/40 bg-destructive/10 text-destructive',
                          )}
                        >
                          {detalle.estado === 'ejecutada' ? (
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                          ) : (
                            <AlertCircle className="h-3 w-3 shrink-0" />
                          )}
                          <span className="truncate">{formatearFecha(detalle.fechaEjecucion)}</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Sin ejecutar</span>
                      )}
                    </dd>
                  </div>
                </dl>
                {detalle.motivoCancelacion ? (
                  <p className="mt-2 rounded-md bg-muted px-2 py-1 text-xs"><strong>Cancelada:</strong> {detalle.motivoCancelacion}</p>
                ) : null}
                {detalle.notaArchivo ? (
                  <p className="mt-2 rounded-md bg-muted px-2 py-1 text-xs"><strong>Archivo:</strong> {detalle.notaArchivo}</p>
                ) : null}
              </div>

              <div className="mt-1.5 flex shrink-0 items-center gap-0.5 border-b px-2.5">
                {vistasDetalle.map((vista) => (
                  <button
                    key={vista.clave}
                    type="button"
                    className={cn(
                      'flex items-center gap-1 border-b-2 px-2 py-1.5 text-xs font-medium transition-colors',
                      vistaDetalle === vista.clave
                        ? 'border-primary text-foreground'
                        : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                    onClick={() => setVistaDetalle(vista.clave)}
                  >
                    {vista.etiqueta}
                    {vista.contador !== undefined ? (
                      <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                        {vista.contador}
                      </Badge>
                    ) : null}
                  </button>
                ))}
              </div>

              <div className="min-h-0 flex-1 overflow-hidden">
                {vistaDetalle === 'sql' ? (
                  <div className="h-full space-y-2 overflow-y-auto p-2.5">
                    <BloqueCodigo titulo="SQL (versión actual)" texto={moverComentariosAlFinal(detalle.sql)} />
                    {detalle.rollbackSql ? (
                      <BloqueCodigo titulo="Rollback" texto={detalle.rollbackSql} />
                    ) : (
                      <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
                        <strong>Sin rollback:</strong> {detalle.sinRollbackMotivo ?? '—'}
                      </p>
                    )}
                  </div>
                ) : null}

                {vistaDetalle === 'resultado' ? (
                  <div className="flex h-full min-h-0 flex-col gap-2 overflow-auto p-2.5">
                    {!detalle.resultado && resultadosDetalle.length === 0 ? (
                      <p className="p-6 text-center text-sm text-muted-foreground">
                        Aún no hay resultado. Cuando la persona ejecute la consulta, aquí aparecen el mensaje y las filas afectadas.
                      </p>
                    ) : resultadosDetalle.length > 0 ? (
                      resultadosDetalle.map((conjunto, indiceConjunto) => (
                        <div key={indiceConjunto} className="overflow-hidden rounded-md border">
                          <div className="flex items-center justify-between gap-2 border-b bg-muted/50 px-2.5 py-1 text-[11px] text-muted-foreground">
                            <span className="font-semibold uppercase tracking-wide">
                              Resultado{resultadosDetalle.length > 1 ? ` ${indiceConjunto + 1}` : ''}
                            </span>
                            <span>
                              {conjunto.totalFilas} fila{conjunto.totalFilas === 1 ? '' : 's'}
                              {conjunto.truncado ? ' · truncado al máximo' : ''}
                            </span>
                          </div>
                          {conjunto.columnas.length === 0 ? (
                            <p className="p-3 text-xs text-muted-foreground">Sin columnas.</p>
                          ) : (
                            <div className="overflow-auto">
                              <table className="min-w-full text-left text-[11px]">
                                <thead className="sticky top-0 bg-muted">
                                  <tr>
                                    <th className="border-b px-2 py-1 font-mono font-normal text-muted-foreground">#</th>
                                    {conjunto.columnas.map((columna, indiceColumna) => (
                                      <th key={`${columna}-${indiceColumna}`} className="whitespace-nowrap border-b px-2 py-1 font-mono font-semibold">
                                        {columna}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {conjunto.filas.length === 0 ? (
                                    <tr>
                                      <td colSpan={conjunto.columnas.length + 1} className="border-b px-2 py-2 text-muted-foreground">
                                        Sin filas.
                                      </td>
                                    </tr>
                                  ) : (
                                    conjunto.filas.map((fila, indiceFila) => (
                                      <tr key={indiceFila} className="odd:bg-muted/20">
                                        <td className="border-b px-2 py-1 font-mono text-muted-foreground">{indiceFila + 1}</td>
                                        {conjunto.columnas.map((columna, indiceColumna) => {
                                          const valor = fila[columna] ?? Object.values(fila)[indiceColumna];
                                          return (
                                            <td
                                              key={`${columna}-${indiceColumna}`}
                                              className="max-w-[320px] truncate border-b px-2 py-1 font-mono"
                                              title={valorCelda(valor)}
                                            >
                                              {valorCelda(valor)}
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="flex min-h-0 flex-1 flex-col rounded-md border px-3 py-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Resultado{detalle.filasAfectadas != null ? ` · ${detalle.filasAfectadas} filas afectadas` : ''}
                        </p>
                        <pre
                          className={cn(
                            'mt-1 min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words font-mono text-xs',
                            detalle.estado === 'error' && 'text-destructive',
                          )}
                        >
                          {detalle.resultado}
                        </pre>
                      </div>
                    )}
                  </div>
                ) : null}

                {vistaDetalle === 'mensajes' ? (
                  <div className="flex h-full min-h-0 flex-col">
                    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
                      {mensajesServidor.length > 0 ? (
                        <div className="rounded-md border bg-muted/20 p-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Mensajes de SQL Server</p>
                          <div className="mt-1 space-y-0.5 font-mono text-[11px] leading-relaxed">
                            {mensajesServidor.map((linea, indice) => (
                              <p key={`${indice}-${linea.slice(0, 24)}`} className="whitespace-pre-wrap break-words">
                                {linea}
                              </p>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      <p className="text-xs text-muted-foreground">
                        El hilo queda en la consulta. El agente que la creó responde por la API con tu API key personal (MCP sql-lefarma).
                      </p>
                      {detalle.mensajes.length === 0 ? (
                        <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                          Todavía no hay mensajes.
                        </p>
                      ) : (
                        detalle.mensajes.map((mensaje) => (
                          <div key={mensaje.idMensaje} className="text-sm">
                            <span className="font-medium">{mensaje.autor}</span>
                            {mensaje.esAgente ? (
                              <Badge variant="outline" className="ml-2 text-[10px]">Agente</Badge>
                            ) : null}
                            <span className="ml-2 text-[11px] text-muted-foreground">{formatearFecha(mensaje.fechaCreacion)}</span>
                            <p className="whitespace-pre-wrap">{mensaje.texto}</p>
                          </div>
                        ))
                      )}
                    </div>
                    {puedeEscribirHilo ? (
                      <div className="flex shrink-0 gap-2 border-t p-2">
                        <Input
                          className="h-8 text-xs"
                          value={mensajeTexto}
                          onChange={(e) => setMensajeTexto(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              void enviarMensaje();
                            }
                          }}
                          placeholder="Escribe qué necesitas: una explicación, un cambio en el SQL, el rollback…"
                        />
                        <Button size="sm" className="h-8 px-2 text-xs" onClick={() => void enviarMensaje()} disabled={enviandoMensaje || !mensajeTexto.trim()}>
                          {enviandoMensaje ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1 h-3.5 w-3.5" />}
                          Enviar
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {vistaDetalle === 'versiones' ? (
                  <div className="h-full space-y-1 overflow-y-auto p-2.5">
                    {detalle.versiones.map((version) => (
                      <div key={version.numero} className="flex flex-wrap items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs">
                        <BadgeVersion version={version.numero} />
                        {version.numero === detalle.version ? (
                          <Badge variant="secondary" className="text-[10px]">Actual</Badge>
                        ) : null}
                        <span className="flex-1 text-muted-foreground">{version.mensaje ?? '—'} · {formatearFecha(version.fechaCreacion)}</span>
                        {puedeGestionar && detalle.estado === 'pendiente' && version.numero !== detalle.version ? (
                          <Button type="button" variant="outline" size="sm" className="h-7" onClick={() => confirmarRestaurar(version.numero)}>
                            Restaurar
                          </Button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        id="sql-bandeja-editor"
        open={editorOpen}
        setOpen={setEditorOpen}
        title={detalle ? `Editar SQL · ${detalle.codigo}` : 'Editar SQL'}
        subtitle="Guardas una versión nueva (v+1). El historial conserva todas las anteriores."
        size="wide"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditorOpen(false)} disabled={editGuardando}>Cancelar</Button>
            <Button onClick={() => void guardarEdicionSql()} disabled={editGuardando || !editSql.trim()}>
              {editGuardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Guardar versión nueva
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>SQL *</Label>
            <Textarea value={editSql} onChange={(e) => setEditSql(e.target.value)} rows={12} className="font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label>Rollback</Label>
            <Textarea value={editRollback} onChange={(e) => setEditRollback(e.target.value)} rows={6} className="font-mono text-xs" placeholder="SQL que deshace el cambio…" />
          </div>
          <div className="space-y-1">
            <Label>Motivo si no hay rollback</Label>
            <Input value={editSinMotivo} onChange={(e) => setEditSinMotivo(e.target.value)} placeholder="Solo si el rollback va vacío" disabled={editRollback.trim().length > 0} />
          </div>
          <div className="space-y-1">
            <Label>Mensaje de la versión</Label>
            <Input value={editMensaje} onChange={(e) => setEditMensaje(e.target.value)} placeholder="Qué cambió y por qué (hasta 200 caracteres aprox.)" />
          </div>
        </div>
      </Modal>

      <Modal
        id="sql-bandeja-rollback"
        open={rollbackOpen}
        setOpen={setRollbackOpen}
        title={detalle ? `Rollback · ${detalle.codigo}` : 'Rollback'}
        subtitle="Se guarda como versión nueva, con el mismo SQL."
        size="wide"
        footer={
          <>
            <Button variant="outline" onClick={() => setRollbackOpen(false)} disabled={rbGuardando}>Cancelar</Button>
            <Button onClick={() => void guardarRollback()} disabled={rbGuardando}>
              {rbGuardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Guardar rollback
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Rollback SQL</Label>
            <Textarea value={rbTexto} onChange={(e) => setRbTexto(e.target.value)} rows={8} className="font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label>Motivo si no hay rollback</Label>
            <Input value={rbSinMotivo} onChange={(e) => setRbSinMotivo(e.target.value)} disabled={rbTexto.trim().length > 0} />
          </div>
          <div className="space-y-1">
            <Label>Mensaje</Label>
            <Input value={rbMensaje} onChange={(e) => setRbMensaje(e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal
        id="sql-bandeja-archivar"
        open={archivarOpen}
        setOpen={setArchivarOpen}
        title="Archivar consulta"
        subtitle="Sale de la bandeja activa y queda en Archivadas con su nota."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setArchivarOpen(false)} disabled={accionGuardando}>Cancelar</Button>
            <Button onClick={() => void guardarArchivar()} disabled={accionGuardando}>
              {accionGuardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Archivar
            </Button>
          </>
        }
      >
        <div className="space-y-1">
          <Label>Nota de archivo (opcional)</Label>
          <Input value={notaArchivo} onChange={(e) => setNotaArchivo(e.target.value)} placeholder="Ya se aplicó a mano, duplicada…" />
        </div>
      </Modal>

      <Modal
        id="sql-bandeja-cancelar"
        open={cancelarOpen}
        setOpen={setCancelarOpen}
        title="Cancelar consulta"
        subtitle="Queda en Canceladas con el motivo. Ya no se puede ejecutar ni editar."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelarOpen(false)} disabled={accionGuardando}>Cancelar</Button>
            <Button variant="destructive" onClick={() => void guardarCancelar()} disabled={accionGuardando}>
              {accionGuardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Cancelar consulta
            </Button>
          </>
        }
      >
        <div className="space-y-1">
          <Label>Motivo *</Label>
          <Input value={motivoCancelacion} onChange={(e) => setMotivoCancelacion(e.target.value)} placeholder="No hace falta, cambió el plan…" />
        </div>
      </Modal>

      <Modal
        id="sql-bandeja-nueva"
        open={nuevaOpen}
        setOpen={setNuevaOpen}
        title="Nueva consulta en la bandeja"
        subtitle="Queda pendiente. Solo una persona con sql.ejecutar la corre, con la credencial de ejecución de la bóveda."
        size="wide"
        footer={
          <>
            <Button variant="outline" onClick={() => setNuevaOpen(false)} disabled={nuevaGuardando}>Cancelar</Button>
            <Button onClick={() => void guardarNueva()} disabled={nuevaGuardando || !nNombre.trim() || !nSql.trim()}>
              {nuevaGuardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Dejar en bandeja
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {conexionNueva?.esProductivo ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              La conexión elegida es <strong>PRODUCTIVA</strong>. Quien la ejecute verá la misma advertencia.
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label>Nombre *</Label>
              <Input value={nNombre} onChange={(e) => setNNombre(e.target.value)} placeholder="03 PROD: cargar citas futuras de IOAC" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Resumen</Label>
              <Input value={nResumen} onChange={(e) => setNResumen(e.target.value)} placeholder="Qué trae o qué modifica, en una frase." />
            </div>
            <div className="space-y-1">
              <Label>Conexión *</Label>
              <Select value={nIdConexion} onValueChange={setNIdConexion}>
                <SelectTrigger><SelectValue placeholder="Elige conexión" /></SelectTrigger>
                <SelectContent>
                  {conexiones.filter((c) => c.activo).map((conexion) => (
                    <SelectItem key={conexion.idConexion} value={String(conexion.idConexion)}>
                      {conexion.nombre} · {conexion.baseDatos} ({conexion.ambiente})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Proyecto</Label>
              <Input value={nProyecto} onChange={(e) => setNProyecto(e.target.value)} placeholder="core-manager" />
            </div>
            <div className="space-y-1">
              <Label>Tipo de cambio</Label>
              <Select value={nTipo} onValueChange={setNTipo}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="datos">Datos</SelectItem>
                  <SelectItem value="esquema">Esquema</SelectItem>
                  <SelectItem value="procedimiento">Procedimiento</SelectItem>
                  <SelectItem value="consulta">Consulta</SelectItem>
                  <SelectItem value="mixta">Mixta</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Riesgo</Label>
              <Select value={nRiesgo} onValueChange={setNRiesgo}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bajo">Bajo</SelectItem>
                  <SelectItem value="medio">Medio</SelectItem>
                  <SelectItem value="alto">Alto</SelectItem>
                  <SelectItem value="critico">Crítico</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={nActualizacion} onCheckedChange={(v) => setNActualizacion(v === true)} />
            Es una actualización (INSERT/UPDATE de datos)
          </label>
          <div className="space-y-1">
            <Label>Notas antes de ejecutar (horario, orden, respaldo…)</Label>
            <Textarea value={nNotas} onChange={(e) => setNNotas(e.target.value)} rows={2} />
          </div>
          <div className="space-y-1">
            <Label>SQL *</Label>
            <Textarea value={nSql} onChange={(e) => setNSql(e.target.value)} rows={10} className="font-mono text-xs" placeholder="Escribe el T-SQL que ejecutará la persona…" />
          </div>
          <div className="space-y-1">
            <Label>Rollback SQL</Label>
            <Textarea value={nRollback} onChange={(e) => setNRollback(e.target.value)} rows={5} className="font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label>Motivo si no hay rollback</Label>
            <Input value={nSinMotivo} onChange={(e) => setNSinMotivo(e.target.value)} disabled={nRollback.trim().length > 0} />
          </div>
          <div className="space-y-1">
            <Label>Parámetros (JSON, opcional)</Label>
            <Textarea value={nParametros} onChange={(e) => setNParametros(e.target.value)} rows={2} className="font-mono text-xs" placeholder='{"idEmpresa": 1}' />
          </div>
        </div>
      </Modal>

      <AlertDialog open={confirmacion !== null} onOpenChange={(open) => { if (!open && !confirmando) setConfirmacion(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmacion?.titulo}</AlertDialogTitle>
            <AlertDialogDescription className="whitespace-pre-wrap">{confirmacion?.descripcion}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={confirmando}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={confirmando}
              className={confirmacion?.peligro ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : undefined}
              onClick={(e) => {
                e.preventDefault();
                void correrConfirmacion();
              }}
            >
              {confirmando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              {confirmacion?.textoConfirmar}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
