import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FilePlus2,
  FolderOpen,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  consultarLectura,
  crearConsulta,
  mensajeErrorSql,
  obtenerCatalogo,
  obtenerDetalleExplorador,
  obtenerServidorExplorador,
} from '../services/sqlApi';
import type {
  CatalogoSql,
  ExploradorDetalle,
  ExploradorServidor,
  SqlConexion,
} from '../types';
import { BadgeAmbiente } from './sqlUi';
import { MonacoSqlEditor } from './MonacoSqlEditor';
import type { ApiEditorSql } from './MonacoSqlEditor';
import { ObjectExplorer } from './ObjectExplorer';
import type { AperturaObjeto } from './ObjectExplorer';
import {
  dividirSentencias,
  esConsultaLectura,
  quitarLineasGo,
  sentenciaConCursor,
} from './sqlTsql';

const CLAVE_PERSISTENCIA = 'lefarma-sql-editor-v1';
const PLANTILLA_INICIAL = `SELECT TOP (100) *
FROM dbo.`;

const AYUDA_ANTERIOR =
  /^-- Escribe T-SQL\. F5 ejecuta la selección o la sentencia bajo el cursor\.\r?\n-- Las escrituras \(INSERT\/UPDATE\/DDL\) no se ejecutan aquí: usa "Enviar a bandeja"\.\r?\n/;

interface PestanaSql {
  id: string;
  titulo: string;
  sql: string;
}

interface ResultadoEditor {
  columnas: string[];
  filas: Array<Record<string, unknown>>;
  totalFilas: number;
  truncado: boolean;
  error: string | null;
  duracionMs: number;
  aviso: string | null;
}

export interface SolicitudAperturaEditor {
  id: number;
  sql: string;
  titulo: string;
  idConexion: number;
  baseDatos: string;
}

interface SqlEditorPanelProps {
  conexiones: SqlConexion[];
  puedeGestionar: boolean;
  puedeEjecutar: boolean;
  solicitudApertura?: SolicitudAperturaEditor | null;
  onAperturaAtendida?: () => void;
}

function nuevoId(): string {
  return `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function ahoraMs(): number {
  return performance.now();
}

function textoDetalle(detalle: ExploradorDetalle): string {
  const lineas = [`-- ${detalle.titulo}`, ...detalle.lineas.map((linea) => `-- ${linea.etiqueta}: ${linea.valor}`)];
  return lineas.join('\n') + (detalle.lineas.length > 0 ? '\n\n' : '');
}

function valorCelda(valor: unknown): string {
  if (valor === null || valor === undefined) return 'NULL';
  if (typeof valor === 'object') return JSON.stringify(valor);
  return String(valor);
}

export function SqlEditorPanel({
  conexiones,
  puedeGestionar,
  puedeEjecutar,
  solicitudApertura = null,
  onAperturaAtendida,
}: SqlEditorPanelProps) {
  const aperturaConexion = solicitudApertura && conexiones.some((conexion) => conexion.idConexion === solicitudApertura.idConexion)
    ? solicitudApertura
    : null;
  const [idConexionSel, setIdConexionSel] = useState<number | null>(aperturaConexion?.idConexion ?? null);
  const [baseSel, setBaseSel] = useState<string | null>(aperturaConexion?.baseDatos ?? null);
  const [servidorEstado, setServidorEstado] = useState<{ idConexion: number; datos: ExploradorServidor | null } | null>(null);
  const [catalogoEstado, setCatalogoEstado] = useState<{ clave: string; datos: CatalogoSql | null } | null>(null);
  const servidor = servidorEstado && servidorEstado.idConexion === idConexionSel ? servidorEstado.datos : null;
  const claveCatalogo = idConexionSel !== null && baseSel ? `${idConexionSel}|${baseSel}` : '';
  const catalogo = catalogoEstado && claveCatalogo.length > 0 && catalogoEstado.clave === claveCatalogo ? catalogoEstado.datos : null;
  const cargandoCatalogo = claveCatalogo.length > 0 && (!catalogoEstado || catalogoEstado.clave !== claveCatalogo);
  const [inicialPestanas] = useState<{ pestanas: PestanaSql[]; activaId: string }>(() => {
    let guardadas: PestanaSql[] = [];
    try {
      const crudo = localStorage.getItem(CLAVE_PERSISTENCIA);
      if (crudo) {
        const datos = JSON.parse(crudo) as { pestanas?: PestanaSql[] };
        if (datos.pestanas && datos.pestanas.length > 0) {
          guardadas = datos.pestanas.map((p) => ({ ...p, sql: p.sql.replace(AYUDA_ANTERIOR, '') }));
        }
      }
    } catch {
      // sin persistencia previa
    }
    if (guardadas.length === 0) {
      guardadas = [{ id: nuevoId(), titulo: 'Consulta 1', sql: PLANTILLA_INICIAL }];
    }
    if (solicitudApertura) {
      const pestana: PestanaSql = {
        id: nuevoId(),
        titulo: solicitudApertura.titulo.trim() || 'Consulta de bandeja',
        sql: solicitudApertura.sql,
      };
      return { pestanas: [...guardadas, pestana], activaId: pestana.id };
    }
    return { pestanas: guardadas, activaId: guardadas[0]?.id ?? '' };
  });
  const [pestanas, setPestanas] = useState<PestanaSql[]>(inicialPestanas.pestanas);
  const [activaId, setActivaId] = useState<string>(inicialPestanas.activaId);
  const [resultado, setResultado] = useState<ResultadoEditor | null>(null);
  const [ejecutando, setEjecutando] = useState(false);
  const [maxFilas, setMaxFilas] = useState('100');
  const [mostrarInferior, setMostrarInferior] = useState(true);
  const [pestanaInferior, setPestanaInferior] = useState<'resultados' | 'mensajes'>('resultados');
  const [mensajes, setMensajes] = useState<string[]>([]);
  const [refrescoExplorador, setRefrescoExplorador] = useState(0);
  const [validarTick, setValidarTick] = useState(0);
  const [temaOscuro, setTemaOscuro] = useState(() => document.documentElement.classList.contains('dark'));

  const [bAbierto, setBAbierto] = useState(false);
  const [bSql, setBSql] = useState('');
  const [bNombre, setBNombre] = useState('');
  const [bResumen, setBResumen] = useState('');
  const [bTipo, setBTipo] = useState('datos');
  const [bRiesgo, setBRiesgo] = useState('medio');
  const [bRollback, setBRollback] = useState('');
  const [bSinMotivo, setBSinMotivo] = useState('');
  const [bNotas, setBNotas] = useState('');
  const [bActualizacion, setBActualizacion] = useState(false);
  const [bGuardando, setBGuardando] = useState(false);

  const apiRef = useRef<ApiEditorSql | null>(null);
  const archivoRef = useRef<HTMLInputElement | null>(null);
  const secuenciaServidorRef = useRef(0);
  const secuenciaCatalogoRef = useRef(0);

  const conexionSel = conexiones.find((conexion) => conexion.idConexion === idConexionSel) ?? null;
  const activa = pestanas.find((pestana) => pestana.id === activaId) ?? pestanas[0] ?? null;
  const bases = servidor?.bases.map((base) => base.nombre) ?? (conexionSel ? [conexionSel.baseDatos] : []);

  const agregarMensaje = useCallback((texto: string) => {
    const hora = new Date().toLocaleTimeString('es-MX');
    setMensajes((previo) => [`[${hora}] ${texto}`, ...previo].slice(0, 100));
  }, []);

  useEffect(() => {
    const observador = new MutationObserver(() => {
      setTemaOscuro(document.documentElement.classList.contains('dark'));
    });
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observador.disconnect();
  }, []);

  const [conexionesPrevias, setConexionesPrevias] = useState<SqlConexion[]>(conexiones);
  if (conexiones !== conexionesPrevias) {
    setConexionesPrevias(conexiones);
    const seleccionVigente = idConexionSel !== null && conexiones.some((conexion) => conexion.idConexion === idConexionSel);
    if (!seleccionVigente) {
      const inicial = conexiones.find((conexion) => conexion.activo && conexion.accesoLectura?.tieneCredencial)
        ?? conexiones.find((conexion) => conexion.activo)
        ?? conexiones[0];
      if (inicial) {
        setIdConexionSel(inicial.idConexion);
        setBaseSel(inicial.baseDatos);
      } else {
        setIdConexionSel(null);
        setBaseSel(null);
      }
    }
  }

  useEffect(() => {
    if (solicitudApertura) onAperturaAtendida?.();
  }, [solicitudApertura, onAperturaAtendida]);

  useEffect(() => {
    const temporizador = setTimeout(() => {
      try {
        const datos = { pestanas, activaId, idConexion: idConexionSel, base: baseSel };
        localStorage.setItem(CLAVE_PERSISTENCIA, JSON.stringify(datos));
      } catch {
        // localStorage no disponible
      }
    }, 800);
    return () => clearTimeout(temporizador);
  }, [pestanas, activaId, idConexionSel, baseSel]);

  useEffect(() => {
    if (!idConexionSel) return;
    const secuencia = (secuenciaServidorRef.current += 1);
    void obtenerServidorExplorador(idConexionSel)
      .then((datosServidor) => {
        if (secuencia !== secuenciaServidorRef.current) return;
        setServidorEstado({ idConexion: idConexionSel, datos: datosServidor });
        if (datosServidor.aviso) agregarMensaje(`Servidor: ${datosServidor.aviso}`);
      })
      .catch((error) => {
        if (secuencia !== secuenciaServidorRef.current) return;
        agregarMensaje(`No se pudo leer el servidor: ${mensajeErrorSql(error)}`);
        setServidorEstado({ idConexion: idConexionSel, datos: null });
      });
  }, [idConexionSel, agregarMensaje]);

  useEffect(() => {
    if (!idConexionSel || !baseSel) return;
    const secuencia = (secuenciaCatalogoRef.current += 1);
    const claveActual = `${idConexionSel}|${baseSel}`;
    void obtenerCatalogo(idConexionSel, baseSel)
      .then((datosCatalogo) => {
        if (secuencia !== secuenciaCatalogoRef.current) return;
        setCatalogoEstado({ clave: claveActual, datos: datosCatalogo });
        agregarMensaje(`Catálogo de ${baseSel}: ${datosCatalogo.objetos.length} objetos.`);
        if (datosCatalogo.aviso) agregarMensaje(`Catálogo: ${datosCatalogo.aviso}`);
      })
      .catch((error) => {
        if (secuencia !== secuenciaCatalogoRef.current) return;
        setCatalogoEstado({ clave: claveActual, datos: null });
        agregarMensaje(`No se pudo cargar el catálogo de ${baseSel}: ${mensajeErrorSql(error)}`);
      });
  }, [idConexionSel, baseSel, agregarMensaje]);

  const nuevaPestana = useCallback((sql = '', titulo?: string) => {
    const pestana: PestanaSql = {
      id: nuevoId(),
      titulo: titulo?.trim() || `Consulta ${pestanas.length + 1}`,
      sql,
    };
    setPestanas((previo) => [...previo, pestana]);
    setActivaId(pestana.id);
    setResultado(null);
    return pestana;
  }, [pestanas.length]);

  const cerrarPestana = (id: string) => {
    setPestanas((previo) => {
      if (previo.length <= 1) return [{ id: nuevoId(), titulo: 'Consulta 1', sql: '' }];
      const restantes = previo.filter((pestana) => pestana.id !== id);
      if (id === activaId) setActivaId(restantes[restantes.length - 1].id);
      return restantes;
    });
  };

  const cambiarSql = (valor: string) => {
    if (!activa) return;
    const id = activa.id;
    setPestanas((previo) => previo.map((pestana) => (pestana.id === id ? { ...pestana, sql: valor } : pestana)));
  };

  const elegirConexion = (valor: string) => {
    const id = Number(valor);
    if (!Number.isFinite(id)) return;
    const conexion = conexiones.find((item) => item.idConexion === id);
    setIdConexionSel(id);
    if (conexion) setBaseSel(conexion.baseDatos);
    setResultado(null);
  };

  const elegirBase = useCallback((base: string) => {
    setBaseSel(base);
    setResultado(null);
  }, []);

  const refrescarCatalogo = async () => {
    if (!idConexionSel || !baseSel) return;
    try {
      const datosCatalogo = await obtenerCatalogo(idConexionSel, baseSel, true);
      setCatalogoEstado({ clave: `${idConexionSel}|${baseSel}`, datos: datosCatalogo });
      setRefrescoExplorador((previo) => previo + 1);
      agregarMensaje(`Catálogo de ${baseSel} actualizado: ${datosCatalogo.objetos.length} objetos.`);
      toast.success('Catálogo actualizado.');
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    }
  };

  const abrirItem = useCallback(async (apertura: AperturaObjeto) => {
    if (!idConexionSel) {
      toast.error('Elige una conexión primero.');
      return;
    }
    try {
      const detalle = await obtenerDetalleExplorador(idConexionSel, {
        ambito: apertura.ambito,
        baseDatos: apertura.baseDatos ?? baseSel ?? undefined,
        categoria: apertura.categoria,
        esquema: apertura.esquema,
        nombre: apertura.nombre,
        objectId: apertura.objectId,
      });
      let contenido: string;
      if (apertura.modo === 'script') {
        contenido = detalle.script ?? detalle.definicion ?? textoDetalle(detalle);
      } else if (apertura.modo === 'definicion') {
        contenido = detalle.definicion ?? detalle.script ?? textoDetalle(detalle);
      } else {
        contenido = textoDetalle(detalle)
          + (detalle.definicion ? `\n${detalle.definicion}` : '')
          + (detalle.script ? `\n${detalle.script}` : '');
      }
      if (detalle.aviso) toast.warning(detalle.aviso);
      nuevaPestana(contenido, apertura.nombre);
      agregarMensaje(`Abierto ${apertura.nombre} (${apertura.categoria}).`);
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    }
  }, [idConexionSel, baseSel, nuevaPestana, agregarMensaje]);

  const abrirBandeja = (sqlText: string) => {
    if (!idConexionSel || !conexionSel) {
      toast.error('Elige una conexión primero.');
      return;
    }
    const limpio = sqlText.trim();
    if (limpio.length === 0) {
      toast.error('Escribe SQL antes de enviar a la bandeja.');
      return;
    }
    const baseDestino = baseSel ?? conexionSel.baseDatos;
    const baseDistinta = baseDestino.toLowerCase() !== conexionSel.baseDatos.toLowerCase();
    const tipoInferido = /CREATE\s+(TABLE|VIEW|PROCEDURE|FUNCTION|TRIGGER|INDEX)|ALTER\s+TABLE|DROP\s+/i.test(limpio)
      ? 'esquema'
      : /\bEXEC(UTE)?\b/i.test(limpio)
        ? 'procedimiento'
        : /^\s*(SELECT|WITH)\b/i.test(limpio)
          ? 'consulta'
          : 'datos';
    setBTipo(tipoInferido);
    setBActualizacion(tipoInferido === 'datos');
    setBNombre(`${activa?.titulo ?? 'Consulta'} · ${baseDestino}`.slice(0, 200));
    setBResumen('');
    setBRiesgo(conexionSel.esProductivo ? 'alto' : 'medio');
    setBRollback('');
    setBSinMotivo('');
    setBNotas(
      `Dejado desde el editor SQL (Object Explorer).\nConexión: ${conexionSel.nombre} (${conexionSel.servidor}:${conexionSel.puerto})\nBase destino: ${baseDestino}`
      + (baseDistinta ? `\nOJO: la bandeja ejecuta en la base de la conexión (${conexionSel.baseDatos}); se antepuso USE [${baseDestino}].` : ''),
    );
    setBSql(baseDistinta ? `USE [${baseDestino.replace(/\]]/g, ']]')}];\n${limpio}` : limpio);
    setBAbierto(true);
  };

  const ejecutar = async (seleccion: string | null, posicionCursor: number) => {
    if (!activa) return;
    if (!idConexionSel) {
      toast.error('Elige una conexión primero.');
      return;
    }
    if (ejecutando) return;

    const fuente = seleccion && seleccion.trim().length > 0 ? seleccion : activa.sql;
    const sentencias = dividirSentencias(fuente);
    let objetivo = fuente.trim();
    let aviso: string | null = null;
    if (!seleccion && sentencias.length > 1) {
      objetivo = sentenciaConCursor(fuente, posicionCursor);
      aviso = `Hay ${sentencias.length} sentencias: se ejecutó la del cursor. Selecciona para ejecutar otro fragmento.`;
    }
    const limpio = quitarLineasGo(objetivo).trim();
    if (limpio.length === 0) {
      toast.warning('Escribe SQL para ejecutar.');
      return;
    }

    if (!esConsultaLectura(limpio)) {
      toast.warning('Esto no es una lectura: no se ejecuta directo. Se deja en la bandeja para que una persona con sql.ejecutar lo corra.');
      agregarMensaje('Ejecución directa bloqueada (no es SELECT/WITH): se abrió la bandeja.');
      abrirBandeja(limpio);
      return;
    }

    setEjecutando(true);
    setMostrarInferior(true);
    setPestanaInferior('resultados');
    const inicio = ahoraMs();
    try {
      const respuestas = await consultarLectura(
        idConexionSel,
        limpio,
        `Editor SQL SSMS: ${activa.titulo}`,
        Number(maxFilas) || 100,
        baseSel ?? undefined,
      );
      const duracionMs = Math.round(ahoraMs() - inicio);
      setResultado({
        columnas: respuestas.columnas,
        filas: respuestas.filas,
        totalFilas: respuestas.totalFilas,
        truncado: respuestas.truncado,
        error: null,
        duracionMs,
        aviso,
      });
      agregarMensaje(`Consulta ejecutada en ${duracionMs} ms: ${respuestas.totalFilas} filas${respuestas.truncado ? ' (truncado)' : ''}.`);
    } catch (error) {
      const duracionMs = Math.round(ahoraMs() - inicio);
      const textoError = mensajeErrorSql(error);
      setResultado({
        columnas: [],
        filas: [],
        totalFilas: 0,
        truncado: false,
        error: textoError,
        duracionMs,
        aviso,
      });
      agregarMensaje(`Error al ejecutar: ${textoError}`);
      toast.error(textoError);
    } finally {
      setEjecutando(false);
    }
  };

  const guardarArchivo = () => {
    if (!activa) return;
    const blob = new Blob([activa.sql], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `${activa.titulo.replace(/[^\w\- ]+/g, '').trim() || 'consulta'}.sql`;
    enlace.click();
    URL.revokeObjectURL(url);
  };

  const abrirArchivo = async (archivo: File) => {
    try {
      const texto = await archivo.text();
      nuevaPestana(texto, archivo.name.replace(/\.[^.]+$/, ''));
    } catch {
      toast.error('No se pudo leer el archivo.');
    }
  };

  const guardarEnBandeja = async () => {
    if (!idConexionSel || !conexionSel || bGuardando) return;
    if (!bNombre.trim()) {
      toast.error('El nombre es obligatorio.');
      return;
    }
    if (!bRollback.trim() && !bSinMotivo.trim()) {
      toast.error('Registra el rollback o el motivo de no tenerlo.');
      return;
    }
    setBGuardando(true);
    try {
      const creada = await crearConsulta({
        nombre: bNombre.trim(),
        resumen: bResumen.trim() || null,
        sql: bSql,
        rollbackSql: bRollback.trim() || null,
        sinRollbackMotivo: bRollback.trim() ? null : bSinMotivo.trim() || null,
        idConexion: idConexionSel,
        proyecto: conexionSel.proyecto,
        tipoCambio: bTipo,
        esActualizacion: bActualizacion,
        riesgo: bRiesgo,
        notasEjecucion: bNotas.trim() || null,
      });
      toast.success(`Consulta ${creada.codigo} dejada en la bandeja.`);
      agregarMensaje(`Bandeja: se creó ${creada.codigo} · ${creada.nombre}`);
      setBAbierto(false);
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setBGuardando(false);
    }
  };

  const alAbrirItem = useCallback((apertura: AperturaObjeto) => {
    void abrirItem(apertura);
  }, [abrirItem]);

  const alInsertarEnEditor = useCallback((texto: string) => {
    if (apiRef.current) {
      apiRef.current.insertar(texto);
    } else {
      toast.warning('Abre una pestaña del editor primero.');
    }
  }, []);

  const alNuevaConsulta = useCallback((plantilla: string) => {
    nuevaPestana(plantilla, 'Consulta');
    setTimeout(() => apiRef.current?.enfocar(), 60);
  }, [nuevaPestana]);

  if (conexiones.length === 0) {
    return (
      <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
        Todavía no hay conexiones SQL. Créal una en la pestaña «Conexiones y bóveda» y dale su credencial de lectura.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={idConexionSel ? String(idConexionSel) : undefined} onValueChange={elegirConexion}>
          <SelectTrigger className="w-[260px]">
            <SelectValue placeholder="Elige conexión (servidor)" />
          </SelectTrigger>
          <SelectContent>
            {conexiones.map((conexion) => (
              <SelectItem key={conexion.idConexion} value={String(conexion.idConexion)}>
                {conexion.nombre} · {conexion.servidor}:{conexion.puerto} ({conexion.baseDatos})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={baseSel ?? undefined} onValueChange={elegirBase}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Base de datos" />
          </SelectTrigger>
          <SelectContent>
            {bases.map((base) => (
              <SelectItem key={base} value={base}>
                {base}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {conexionSel?.esProductivo ? (
          <Badge variant="outline" className="border-destructive/50 bg-destructive/10 font-semibold text-destructive">
            PRODUCTIVO
          </Badge>
        ) : conexionSel ? (
          <BadgeAmbiente ambiente={conexionSel.ambiente} esProductivo={conexionSel.esProductivo} />
        ) : null}
        <span className="text-[11px] text-muted-foreground">
          {cargandoCatalogo ? (
            <span className="inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Cargando catálogo…</span>
          ) : catalogo ? (
            `Catálogo: ${catalogo.objetos.length} objetos · ${catalogo.esquemas.length} esquemas`
          ) : servidor?.version ? (
            `SQL Server ${servidor.version}`
          ) : null}
        </span>
        <span className="flex-1" />
        {!puedeEjecutar ? (
          <span className="text-[11px] text-muted-foreground">Sin sql.ejecutar: las escrituras solo quedan en bandeja.</span>
        ) : null}
      </div>

      {servidor?.aviso ? (
        <p className="flex items-start gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{servidor.aviso} Se muestra al menos la base de la conexión.</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <Button type="button" size="sm" variant="outline" onClick={() => nuevaPestana('SELECT TOP (100) *\nFROM ')} disabled={ejecutando}>
          <FilePlus2 className="mr-1 h-3.5 w-3.5" /> Nuevo query
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => archivoRef.current?.click()}>
          <FolderOpen className="mr-1 h-3.5 w-3.5" /> Abrir .sql
        </Button>
        <input
          ref={archivoRef}
          type="file"
          accept=".sql,.txt,text/plain"
          className="hidden"
          onChange={(evento) => {
            const archivo = evento.target.files?.[0];
            if (archivo) void abrirArchivo(archivo);
            evento.target.value = '';
          }}
        />
        <Button type="button" size="sm" variant="outline" onClick={guardarArchivo}>
          <Save className="mr-1 h-3.5 w-3.5" /> Guardar
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const api = apiRef.current;
            const textoFormateado = api?.formatear() ?? false;
            if (textoFormateado) {
              toast.success('SQL formateado.');
              agregarMensaje('Documento formateado.');
            } else {
              toast.warning('Sin cambios al formatear (revisa la sintaxis marcada en rojo).');
            }
          }}
        >
          <Sparkles className="mr-1 h-3.5 w-3.5" /> Formatear
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setValidarTick((previo) => previo + 1);
            agregarMensaje('Validación de sintaxis solicitada al servidor (SET PARSEONLY).');
          }}
        >
          <ShieldCheck className="mr-1 h-3.5 w-3.5" /> Validar
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => void refrescarCatalogo()} disabled={cargandoCatalogo || !baseSel}>
          {cargandoCatalogo ? <RefreshCw className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1 h-3.5 w-3.5" />}
          Refrescar catálogo
        </Button>
        <span className="flex-1" />
        <Select value={maxFilas} onValueChange={setMaxFilas}>
          <SelectTrigger className="w-[110px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="100">100 filas</SelectItem>
            <SelectItem value="500">500 filas</SelectItem>
            <SelectItem value="1000">1000 filas</SelectItem>
          </SelectContent>
        </Select>
        <Button type="button" size="sm" onClick={() => void ejecutar(null, 0)} disabled={ejecutando || !activa?.sql.trim()}>
          {ejecutando ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1 h-3.5 w-3.5" />}
          Ejecutar (F5)
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => abrirBandeja(activa?.sql ?? '')} disabled={!puedeGestionar || !activa?.sql.trim()}>
          <Send className="mr-1 h-3.5 w-3.5" /> Enviar a bandeja
        </Button>
      </div>

      <div className="flex h-[calc(100dvh-230px)] min-h-[520px] flex-col overflow-hidden rounded-lg border bg-card lg:flex-row">
        <div className="flex max-h-[320px] w-full shrink-0 flex-col border-b lg:max-h-none lg:w-[320px] lg:border-b-0 lg:border-r">
          <ObjectExplorer
            idConexion={idConexionSel}
            servidor={servidor}
            baseActual={baseSel}
            refresco={refrescoExplorador}
            onSeleccionarBase={elegirBase}
            onAbrirItem={alAbrirItem}
            onInsertar={alInsertarEnEditor}
            onNuevaConsulta={alNuevaConsulta}
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-end gap-1 overflow-x-auto border-b bg-muted/40 px-2 pt-1.5">
            {pestanas.map((pestana) => (
              <div
                key={pestana.id}
                className={cn(
                  'group flex shrink-0 items-center gap-1 rounded-t-md border border-b-0 px-2.5 py-1 text-xs',
                  pestana.id === activa?.id ? 'border-border bg-background font-semibold' : 'border-transparent text-muted-foreground hover:bg-accent',
                )}
              >
                <button
                  type="button"
                  className="max-w-[180px] truncate"
                  onClick={() => {
                    setActivaId(pestana.id);
                    setResultado(null);
                  }}
                  onDoubleClick={() => {
                    const nombre = window.prompt('Nombre de la pestaña', pestana.titulo);
                    if (nombre && nombre.trim().length > 0) {
                      setPestanas((previo) => previo.map((item) => (item.id === pestana.id ? { ...item, titulo: nombre.trim() } : item)));
                    }
                  }}
                  title="Doble clic para renombrar"
                >
                  {pestana.titulo}
                </button>
                <button
                  type="button"
                  className="rounded-sm p-0.5 opacity-0 hover:bg-accent-foreground/10 group-hover:opacity-100"
                  onClick={() => cerrarPestana(pestana.id)}
                  aria-label="Cerrar pestaña"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="mb-0.5 rounded-sm p-1 text-muted-foreground hover:bg-accent"
              onClick={() => nuevaPestana('SELECT ')}
              title="Nueva pestaña"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
            </button>
            <span className="flex-1" />
            <span className="hidden pb-1 text-[10px] text-muted-foreground md:block">
              F5 / Ctrl+Enter: ejecutar · Ctrl+Mayúsculas+F: formatear · Ctrl+Espacio: autocompletar
            </span>
          </div>

          <div className="min-h-[240px] flex-1">
            {activa ? (
              <MonacoSqlEditor
                key="editor-sql"
                valor={activa.sql}
                onCambio={cambiarSql}
                catalogo={catalogo}
                bases={bases}
                baseDatos={baseSel}
                idConexion={idConexionSel}
                temaOscuro={temaOscuro}
                validarTick={validarTick}
                onEjecutar={(seleccion, posicion) => void ejecutar(seleccion, posicion)}
                apiRef={apiRef}
              />
            ) : null}
          </div>

          <div className="border-t">
            <div className="flex items-center gap-1 px-2 py-1">
              <button
                type="button"
                className={cn('rounded-sm px-2 py-0.5 text-[11px] font-semibold', pestanaInferior === 'resultados' ? 'bg-accent' : 'text-muted-foreground')}
                onClick={() => {
                  setPestanaInferior('resultados');
                  setMostrarInferior(true);
                }}
              >
                Resultados
              </button>
              <button
                type="button"
                className={cn('rounded-sm px-2 py-0.5 text-[11px] font-semibold', pestanaInferior === 'mensajes' ? 'bg-accent' : 'text-muted-foreground')}
                onClick={() => {
                  setPestanaInferior('mensajes');
                  setMostrarInferior(true);
                }}
              >
                Mensajes
              </button>
              {resultado && !resultado.error ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  {resultado.totalFilas} filas · {resultado.duracionMs} ms{resultado.truncado ? ' · truncado al máximo elegido' : ''}
                </span>
              ) : null}
              <span className="flex-1" />
              <button
                type="button"
                className="rounded-sm p-0.5 text-muted-foreground hover:bg-accent"
                onClick={() => setMostrarInferior((previo) => !previo)}
                aria-label={mostrarInferior ? 'Ocultar panel inferior' : 'Mostrar panel inferior'}
              >
                {mostrarInferior ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              </button>
            </div>

            {mostrarInferior ? (
              <div className="h-52 overflow-auto border-t bg-background">
                {pestanaInferior === 'mensajes' ? (
                  mensajes.length === 0 ? (
                    <p className="p-3 text-xs text-muted-foreground">Sin mensajes todavía. Aquí quedan la validación, el catálogo y las ejecuciones.</p>
                  ) : (
                    <div className="space-y-0.5 p-2 font-mono text-[11px] leading-relaxed">
                      {mensajes.map((mensaje, indice) => (
                        <p key={`${indice}-${mensaje.slice(0, 24)}`} className="whitespace-pre-wrap break-words">{mensaje}</p>
                      ))}
                    </div>
                  )
                ) : !resultado ? (
                  <p className="p-3 text-xs text-muted-foreground">
                    Ejecuta con F5 o Ctrl+Enter (con selección, ese fragmento). Solo se corren lecturas SELECT/WITH; el resto va a la bandeja.
                  </p>
                ) : resultado.error ? (
                  <div className="p-3">
                    <p className="text-xs font-semibold text-destructive">La consulta falló tras {resultado.duracionMs} ms</p>
                    <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-xs text-destructive">{resultado.error}</pre>
                    {resultado.aviso ? <p className="mt-1 text-[11px] text-muted-foreground">{resultado.aviso}</p> : null}
                  </div>
                ) : (
                  <div>
                    {resultado.aviso ? <p className="border-b px-3 py-1 text-[11px] text-muted-foreground">{resultado.aviso}</p> : null}
                    {resultado.columnas.length === 0 ? (
                      <p className="p-3 text-xs text-muted-foreground">La consulta no devolvió columnas.</p>
                    ) : (
                      <table className="min-w-full text-left text-[11px]">
                        <thead className="sticky top-0 bg-muted">
                          <tr>
                            <th className="border-b px-2 py-1 font-mono text-muted-foreground">#</th>
                            {resultado.columnas.map((columna, indice) => (
                              <th key={`${columna}-${indice}`} className="whitespace-nowrap border-b px-2 py-1 font-mono font-semibold">
                                {columna}
                                <span className="ml-1 font-normal text-muted-foreground">
                                  <Copy
                                    className="inline h-2.5 w-2.5 cursor-pointer"
                                    onClick={() => void navigator.clipboard.writeText(columna)}
                                  />
                                </span>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {resultado.filas.map((fila, indiceFila) => (
                            <tr key={indiceFila} className="odd:bg-muted/20">
                              <td className="border-b px-2 py-1 font-mono text-muted-foreground">{indiceFila + 1}</td>
                              {resultado.columnas.map((columna, indiceColumna) => {
                                const valor = fila[columna] ?? Object.values(fila)[indiceColumna];
                                return (
                                  <td
                                    key={`${columna}-${indiceColumna}`}
                                    className={cn('max-w-[320px] truncate border-b px-2 py-1 font-mono', valor === null && 'italic text-muted-foreground')}
                                    title={valorCelda(valor)}
                                  >
                                    {valorCelda(valor)}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <Modal
        id="sql-editor-bandeja"
        open={bAbierto}
        setOpen={setBAbierto}
        title="Enviar a la bandeja del agente"
        subtitle="Queda pendiente. Solo una persona con sql.ejecutar la corre, con la credencial de ejecución de la bóveda. Nada se ejecuta desde aquí."
        size="wide"
        footer={
          <>
            <Button variant="outline" onClick={() => setBAbierto(false)} disabled={bGuardando}>Cancelar</Button>
            <Button onClick={() => void guardarEnBandeja()} disabled={bGuardando || !bNombre.trim() || !bSql.trim()}>
              {bGuardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
              Dejar en bandeja
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {conexionSel?.esProductivo ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              La conexión elegida es <strong>PRODUCTIVA</strong>. Quien la ejecute verá la misma advertencia.
            </p>
          ) : null}
          {baseSel && conexionSel && baseSel.toLowerCase() !== conexionSel.baseDatos.toLowerCase() ? (
            <p className="rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm">
              La base elegida (<strong>{baseSel}</strong>) no es la base de la conexión ({conexionSel.baseDatos}). Se antepuso <span className="font-mono">USE [{baseSel}];</span> al SQL.
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label>Nombre *</Label>
              <Input value={bNombre} onChange={(evento) => setBNombre(evento.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Resumen</Label>
              <Input value={bResumen} onChange={(evento) => setBResumen(evento.target.value)} placeholder="Qué trae o qué modifica, en una frase." />
            </div>
            <div className="space-y-1">
              <Label>Tipo de cambio</Label>
              <Select value={bTipo} onValueChange={setBTipo}>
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
              <Select value={bRiesgo} onValueChange={setBRiesgo}>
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
            <Checkbox checked={bActualizacion} onCheckedChange={(valor) => setBActualizacion(valor === true)} />
            Es una actualización (INSERT/UPDATE de datos)
          </label>
          <div className="space-y-1">
            <Label>Notas antes de ejecutar</Label>
            <Textarea value={bNotas} onChange={(evento) => setBNotas(evento.target.value)} rows={3} />
          </div>
          <div className="space-y-1">
            <Label>SQL *</Label>
            <Textarea value={bSql} onChange={(evento) => setBSql(evento.target.value)} rows={10} className="font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label>Rollback SQL</Label>
            <Textarea value={bRollback} onChange={(evento) => setBRollback(evento.target.value)} rows={5} className="font-mono text-xs" placeholder="SQL que deshace el cambio…" />
          </div>
          <div className="space-y-1">
            <Label>Motivo si no hay rollback</Label>
            <Input value={bSinMotivo} onChange={(evento) => setBSinMotivo(evento.target.value)} disabled={bRollback.trim().length > 0} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
