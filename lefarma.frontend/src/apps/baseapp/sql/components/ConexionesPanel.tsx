import { useEffect, useState } from 'react';
import {
  Database,
  KeyRound,
  Loader2,
  Palette,
  Pencil,
  PlugZap,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  actualizarConexion,
  cambiarEstadoConexion,
  crearConexion,
  eliminarConexion,
  eliminarCredencial,
  guardarColorProyecto,
  guardarCredencial,
  listarBasesConexion,
  mensajeErrorSql,
  obtenerServidorExplorador,
  probarConexion,
} from '../services/sqlApi';
import type { CredencialInfo, SqlConexion, TipoAccesoSql } from '../types';
import { COLOR_MODULO_POR_OMISION } from '../../configuracion/colores';
import { ColorPickerModulo } from '../../configuracion/components/ColorPickerModulo';
import { BadgeAmbiente, formatearFecha } from './sqlUi';

const AMBIENTES = ['Produccion', 'Desarrollo', 'Pruebas'];

interface CredencialNueva {
  usuario: string;
  contrasena: string;
}

const CREDENCIAL_VACIA: CredencialNueva = { usuario: '', contrasena: '' };

const CREDENCIALES_NUEVAS: { tipo: TipoAccesoSql; titulo: string; ayuda: string }[] = [
  { tipo: 'lectura', titulo: 'Credencial de lectura', ayuda: 'Agente/IA y editor: solo SELECT.' },
  { tipo: 'ejecucion', titulo: 'Credencial de ejecución', ayuda: 'Ejecuta la bandeja y sus rollbacks.' },
];
const SIN_FILTRO = '__todos__';
const SIN_PROYECTO = 'Sin proyecto';

interface GrupoConexiones {
  clave: string;
  proyecto: string | null;
  color: string | null;
  conexiones: SqlConexion[];
}

function agruparPorProyecto(conexiones: SqlConexion[]): GrupoConexiones[] {
  const grupos = new Map<string, GrupoConexiones>();
  for (const conexion of conexiones) {
    const clave = conexion.proyecto?.toLowerCase() ?? '';
    const grupo = grupos.get(clave);
    if (grupo) {
      grupo.conexiones.push(conexion);
    } else {
      grupos.set(clave, {
        clave,
        proyecto: conexion.proyecto,
        color: conexion.colorProyecto,
        conexiones: [conexion],
      });
    }
  }
  return [...grupos.values()].sort(
    (a, b) => Number(!a.proyecto) - Number(!b.proyecto) || a.clave.localeCompare(b.clave, 'es'),
  );
}

interface ConexionesPanelProps {
  conexiones: SqlConexion[];
  cargando: boolean;
  puedeGestionar: boolean;
  onRecargar: () => Promise<void>;
}

function accesoDe(conexion: SqlConexion, tipo: TipoAccesoSql): CredencialInfo | null {
  return tipo === 'lectura' ? conexion.accesoLectura : conexion.accesoEjecucion;
}

function CredencialFila({
  titulo,
  descripcion,
  acceso,
}: {
  titulo: string;
  descripcion: string;
  acceso: CredencialInfo | null;
}) {
  const tiene = acceso?.tieneCredencial === true;
  return (
    <div className="flex items-center gap-2 rounded-md border px-3 py-2">
      {tiene ? (
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
      ) : (
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium">{titulo}</p>
        <p className="truncate text-[11px] text-muted-foreground">{descripcion}</p>
      </div>
      {tiene ? (
        <Badge variant="outline" className="whitespace-nowrap border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          {acceso?.usuarioEnmascarado ?? 'Configurada'}
        </Badge>
      ) : (
        <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400">
          Sin capturar
        </Badge>
      )}
    </div>
  );
}

export function ConexionesPanel({ conexiones, cargando, puedeGestionar, onRecargar }: ConexionesPanelProps) {
  const [editorAbierto, setEditorAbierto] = useState(false);
  const [editando, setEditando] = useState<SqlConexion | null>(null);
  const [nombre, setNombre] = useState('');
  const [servidor, setServidor] = useState('');
  const [puerto, setPuerto] = useState('1433');
  const [baseDatos, setBaseDatos] = useState('');
  const [basesDisponibles, setBasesDisponibles] = useState<string[]>([]);
  const [cargandoBases, setCargandoBases] = useState(false);
  const [avisoBases, setAvisoBases] = useState<string | null>(null);
  const [ambiente, setAmbiente] = useState('Produccion');
  const [esProductivo, setEsProductivo] = useState(true);
  const [proyecto, setProyecto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [credencialesNuevas, setCredencialesNuevas] = useState<Record<TipoAccesoSql, CredencialNueva>>({
    lectura: CREDENCIAL_VACIA,
    ejecucion: CREDENCIAL_VACIA,
  });

  const [credencial, setCredencial] = useState<{ conexion: SqlConexion; tipo: TipoAccesoSql } | null>(null);
  const [usuarioCred, setUsuarioCred] = useState('');
  const [contrasenaCred, setContrasenaCred] = useState('');
  const [guardandoCred, setGuardandoCred] = useState(false);
  const [confirmarBorrarCred, setConfirmarBorrarCred] = useState(false);
  const [conexionAEliminar, setConexionAEliminar] = useState<SqlConexion | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [probando, setProbando] = useState<string | null>(null);
  const [proyectoColor, setProyectoColor] = useState<{ proyecto: string; tieneColor: boolean } | null>(null);
  const [colorElegido, setColorElegido] = useState(COLOR_MODULO_POR_OMISION);
  const [guardandoColor, setGuardandoColor] = useState(false);

  const cargarBasesExistentes = async (idConexion: number) => {
    setCargandoBases(true);
    setAvisoBases(null);
    try {
      const datos = await obtenerServidorExplorador(idConexion);
      setBasesDisponibles(datos.bases.map((base) => base.nombre));
      if (datos.aviso) setAvisoBases(datos.aviso);
    } catch (error) {
      setBasesDisponibles([]);
      setAvisoBases(mensajeErrorSql(error));
    } finally {
      setCargandoBases(false);
    }
  };

  useEffect(() => {
    if (!editorAbierto) return;
    setNombre(editando?.nombre ?? '');
    setServidor(editando?.servidor ?? '');
    setPuerto(String(editando?.puerto ?? 1433));
    setBaseDatos(editando?.baseDatos ?? '');
    setAmbiente(editando?.ambiente ?? 'Produccion');
    setEsProductivo(editando?.esProductivo ?? true);
    setProyecto(editando?.proyecto ?? '');
    setCredencialesNuevas({ lectura: CREDENCIAL_VACIA, ejecucion: CREDENCIAL_VACIA });
    setGuardando(false);
    setCargandoBases(false);
    setBasesDisponibles([]);
    setAvisoBases(null);
    if (editando) {
      void cargarBasesExistentes(editando.idConexion);
    }
  }, [editorAbierto, editando]);

  useEffect(() => {
    if (!credencial) return;
    setUsuarioCred('');
    setContrasenaCred('');
    setGuardandoCred(false);
  }, [credencial]);

  const abrirCrear = () => {
    setEditando(null);
    setEditorAbierto(true);
  };

  const abrirEditar = (conexion: SqlConexion) => {
    setEditando(conexion);
    setEditorAbierto(true);
  };

  const guardarConexion = async () => {
    if (guardando) return;
    if (!nombre.trim() || !servidor.trim() || !baseDatos.trim()) {
      toast.error('Nombre, servidor y base de datos principal son obligatorios.');
      return;
    }
    if (!editando) {
      const incompleta = CREDENCIALES_NUEVAS.find(({ tipo }) => {
        const { usuario, contrasena } = credencialesNuevas[tipo];
        return Boolean(usuario.trim()) !== Boolean(contrasena);
      });
      if (incompleta) {
        toast.error(`${incompleta.titulo}: captura usuario y contraseña, o deja ambos vacíos.`);
        return;
      }
    }
    const payload = {
      nombre: nombre.trim(),
      servidor: servidor.trim(),
      puerto: Number(puerto) || 1433,
      baseDatos: baseDatos.trim(),
      ambiente,
      esProductivo,
      proyecto: proyecto.trim() || null,
    };
    setGuardando(true);
    try {
      if (editando) {
        await actualizarConexion(editando.idConexion, payload);
        toast.success('Conexión actualizada.');
      } else {
        const nueva = await crearConexion(payload);
        const faltantes: string[] = [];
        for (const { tipo, titulo } of CREDENCIALES_NUEVAS) {
          const { usuario, contrasena } = credencialesNuevas[tipo];
          if (!usuario.trim()) {
            faltantes.push(tipo === 'lectura' ? 'lectura' : 'ejecución');
            continue;
          }
          try {
            await guardarCredencial(nueva.idConexion, tipo, usuario.trim(), contrasena);
          } catch (error) {
            toast.error(`${titulo}: ${mensajeErrorSql(error)}`);
            faltantes.push(tipo === 'lectura' ? 'lectura' : 'ejecución');
          }
        }
        toast.success(
          faltantes.length === 0
            ? 'Conexión creada con sus 2 credenciales cifradas.'
            : `Conexión creada. Falta la credencial de ${faltantes.join(' y ')}: captúrala con su botón en la tarjeta.`,
        );
      }
      setEditorAbierto(false);
      await onRecargar();
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setGuardando(false);
    }
  };

  const guardarLaCredencial = async () => {
    if (!credencial || guardandoCred) return;
    if (!usuarioCred.trim()) {
      toast.error('El usuario SQL es obligatorio.');
      return;
    }
    setGuardandoCred(true);
    try {
      await guardarCredencial(
        credencial.conexion.idConexion,
        credencial.tipo,
        usuarioCred.trim(),
        contrasenaCred || null,
      );
      toast.success('Credencial guardada cifrada en la bóveda.');
      setCredencial(null);
      await onRecargar();
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setGuardandoCred(false);
    }
  };

  const borrarLaCredencial = async () => {
    if (!credencial) return;
    try {
      await eliminarCredencial(credencial.conexion.idConexion, credencial.tipo);
      toast.success('Credencial eliminada de la bóveda.');
      setConfirmarBorrarCred(false);
      setCredencial(null);
      await onRecargar();
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    }
  };

  const probar = async (conexion: SqlConexion, tipo: TipoAccesoSql) => {
    const clave = `${conexion.idConexion}:${tipo}`;
    if (probando) return;
    setProbando(clave);
    try {
      const resultado = await probarConexion(conexion.idConexion, tipo);
      if (resultado.ok) {
        toast.success(resultado.mensaje);
      } else {
        toast.error(resultado.mensaje);
      }
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setProbando(null);
    }
  };

  const cambiarEstado = async (conexion: SqlConexion) => {
    try {
      await cambiarEstadoConexion(conexion.idConexion, !conexion.activo);
      toast.success(conexion.activo ? 'Conexión desactivada.' : 'Conexión activada.');
      await onRecargar();
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    }
  };

  const eliminarLaConexion = async () => {
    if (!conexionAEliminar || eliminando) return;
    setEliminando(true);
    try {
      await eliminarConexion(conexionAEliminar.idConexion);
      toast.success('Conexión eliminada con sus credenciales.');
      setConexionAEliminar(null);
      await onRecargar();
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setEliminando(false);
    }
  };

  const abrirColor = (proyecto: string, color: string | null) => {
    setColorElegido(color ?? COLOR_MODULO_POR_OMISION);
    setProyectoColor({ proyecto, tieneColor: color !== null });
  };

  const guardarColor = async (color: string | null) => {
    if (!proyectoColor || guardandoColor) return;
    setGuardandoColor(true);
    try {
      await guardarColorProyecto(proyectoColor.proyecto, color);
      toast.success(color ? 'Color del proyecto guardado.' : 'Color del proyecto quitado.');
      setProyectoColor(null);
      await onRecargar();
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setGuardandoColor(false);
    }
  };

  const cargarBases = async () => {
    if (cargandoBases) return;
    if (editando) {
      await cargarBasesExistentes(editando.idConexion);
      return;
    }
    if (!servidor.trim()) {
      toast.error('Captura el servidor primero.');
      return;
    }
    const lectura = credencialesNuevas.lectura;
    const ejecucion = credencialesNuevas.ejecucion;
    const credencial = lectura.usuario.trim() && lectura.contrasena
      ? lectura
      : ejecucion.usuario.trim() && ejecucion.contrasena
        ? ejecucion
        : null;
    if (!credencial) {
      toast.error('Captura usuario y contraseña de lectura (o ejecución) para cargar las bases.');
      return;
    }
    setCargandoBases(true);
    setAvisoBases(null);
    try {
      const datos = await listarBasesConexion({
        servidor: servidor.trim(),
        puerto: Number(puerto) || 1433,
        usuario: credencial.usuario.trim(),
        contrasena: credencial.contrasena,
      });
      setBasesDisponibles(datos.bases.map((base) => base.nombre));
      if (datos.aviso) setAvisoBases(datos.aviso);
      if (!baseDatos.trim()) {
        const candidata = datos.bases.find((base) => !base.esSistema)?.nombre;
        if (candidata) setBaseDatos(candidata);
      }
    } catch (error) {
      setBasesDisponibles([]);
      setAvisoBases(mensajeErrorSql(error));
      toast.error(mensajeErrorSql(error));
    } finally {
      setCargandoBases(false);
    }
  };

  const opcionesBase = Array.from(new Set([
    ...basesDisponibles,
    ...(baseDatos.trim() ? [baseDatos.trim()] : []),
  ])).sort((a, b) => a.localeCompare(b, 'es'));

  const accesoCredencial = credencial ? accesoDe(credencial.conexion, credencial.tipo) : null;

  const tarjeta = (conexion: SqlConexion) => (
    <div
      key={conexion.idConexion}
      className={`rounded-lg border bg-muted/30 p-4 ${conexion.activo ? '' : 'opacity-60'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{conexion.nombre}</p>
          <p className="text-xs text-muted-foreground">
            {conexion.servidor}:{conexion.puerto}
            {conexion.baseDatos ? ` · ${conexion.baseDatos}` : ''}
          </p>
        </div>
        <BadgeAmbiente ambiente={conexion.ambiente} esProductivo={conexion.esProductivo} />
      </div>

      <div className="mt-2 flex flex-wrap gap-1 text-[11px] text-muted-foreground">
        <span>Ambiente: {conexion.ambiente}</span>
          {!conexion.activo ? <span>· Inactiva</span> : null}
        <span>· Actualizada {formatearFecha(conexion.fechaModificacion)}</span>
      </div>

      <div className="mt-3 space-y-2">
        <CredencialFila
          titulo="Lectura (agente/IA)"
          descripcion="Solo SELECT, transacción revertida, tope de filas."
          acceso={conexion.accesoLectura}
        />
        <CredencialFila
          titulo="Ejecución (persona)"
          descripcion="Ejecuta la bandeja y los rollbacks desde esta pantalla."
          acceso={conexion.accesoEjecucion}
        />
      </div>

      {puedeGestionar ? (
        <div className="mt-3 flex flex-wrap gap-1">
          <Button variant="outline" size="sm" onClick={() => abrirEditar(conexion)}>
            <Pencil className="mr-1 h-3 w-3" /> Editar
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={probando !== null}
            onClick={() => void probar(conexion, 'lectura')}
          >
            {probando === `${conexion.idConexion}:lectura` ? (
              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
            ) : (
              <PlugZap className="mr-1 h-3 w-3" />
            )}
            Probar lectura
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={probando !== null}
            onClick={() => void probar(conexion, 'ejecucion')}
          >
            {probando === `${conexion.idConexion}:ejecucion` ? (
              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
            ) : (
              <PlugZap className="mr-1 h-3 w-3" />
            )}
            Probar ejecución
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCredencial({ conexion, tipo: 'lectura' })}>
            <KeyRound className="mr-1 h-3 w-3" /> Lectura
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCredencial({ conexion, tipo: 'ejecucion' })}>
            <KeyRound className="mr-1 h-3 w-3" /> Ejecución
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void cambiarEstado(conexion)}>
            {conexion.activo ? 'Desactivar' : 'Activar'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConexionAEliminar(conexion)}
          >
            <Trash2 className="mr-1 h-3 w-3" /> Eliminar
          </Button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-xs text-muted-foreground">
          Cada conexión guarda <strong>2 usuarios</strong>: lectura (agente/IA, solo SELECT) y ejecución (persona que
          ejecuta la bandeja). Usuario y contraseña se guardan <strong>cifrados</strong> y nunca se muestran en claro.
        </p>
        {puedeGestionar ? (
          <Button onClick={abrirCrear}>
            <Plus className="mr-1 h-4 w-4" /> Nueva conexión
          </Button>
        ) : null}
      </div>

      {cargando ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando conexiones…
        </div>
      ) : conexiones.length === 0 ? (
        <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
          <Database className="mx-auto mb-2 h-8 w-8 opacity-50" />
          No hay conexiones capturadas. {puedeGestionar ? 'Crea la primera con «Nueva conexión».' : ''}
        </div>
      ) : (
        <div className="space-y-4">
          {agruparPorProyecto(conexiones).map(({ clave, proyecto: nombreProyecto, color, conexiones: delProyecto }) => (
            <section
              key={clave}
              aria-label={nombreProyecto ?? SIN_PROYECTO}
              className="overflow-hidden rounded-lg border"
              style={color ? { borderColor: `${color}80` } : undefined}
            >
              <header
                className="flex min-h-11 items-center gap-2 border-b bg-muted/50 px-4 py-1.5"
                style={color ? { backgroundColor: `${color}1f`, borderColor: `${color}80` } : undefined}
              >
                {color ? <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} /> : null}
                <h2 className="truncate text-sm font-semibold">{nombreProyecto ?? SIN_PROYECTO}</h2>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {delProyecto.length === 1 ? '1 conexión' : `${delProyecto.length} conexiones`}
                </span>
                {puedeGestionar && nombreProyecto ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    onClick={() => abrirColor(nombreProyecto, color)}
                  >
                    <Palette className="mr-1 h-3 w-3" /> Color
                  </Button>
                ) : null}
              </header>
              <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">{delProyecto.map(tarjeta)}</div>
            </section>
          ))}
        </div>
      )}

      <Modal
        id="sql-conexion-editor"
        open={editorAbierto}
        setOpen={setEditorAbierto}
        title={editando ? `Editar ${editando.nombre}` : 'Nueva conexión SQL'}
        subtitle={
          editando
            ? 'Servidor, base de datos principal y ambiente. Las credenciales se cambian con los botones «Lectura» y «Ejecución» de la tarjeta.'
            : 'Servidor, base de datos principal, ambiente y sus 2 credenciales. Verás todas las bases del servidor; usuario y contraseña se guardan cifrados.'
        }
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditorAbierto(false)} disabled={guardando}>
              Cancelar
            </Button>
            <Button onClick={() => void guardarConexion()} disabled={guardando}>
              {guardando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Guardar
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="sql-con-nombre">Nombre *</Label>
            <Input id="sql-con-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Artricenter_Produccion" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sql-con-servidor">Servidor *</Label>
            <Input id="sql-con-servidor" value={servidor} onChange={(e) => setServidor(e.target.value)} placeholder="192.168.1.5" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sql-con-puerto">Puerto</Label>
            <Input id="sql-con-puerto" value={puerto} onChange={(e) => setPuerto(e.target.value)} inputMode="numeric" />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="sql-con-base">Base de datos principal *</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-[11px]"
                onClick={() => void cargarBases()}
                disabled={cargandoBases}
              >
                {cargandoBases ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <RefreshCw className="mr-1 h-3 w-3" />}
                {editando ? 'Recargar bases' : 'Cargar bases'}
              </Button>
            </div>
            <Select value={baseDatos || undefined} onValueChange={setBaseDatos} disabled={cargandoBases || opcionesBase.length === 0}>
              <SelectTrigger id="sql-con-base">
                <SelectValue placeholder={cargandoBases ? 'Cargando bases…' : opcionesBase.length === 0 ? 'Sin bases cargadas' : 'Elige la base principal'} />
              </SelectTrigger>
              <SelectContent>
                {opcionesBase.map((base) => (
                  <SelectItem key={base} value={base}>
                    {base}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {avisoBases ? (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">{avisoBases}</p>
            ) : null}
            <p className="text-[11px] text-muted-foreground">
              {editando
                ? 'Es la base por defecto para el editor, la bandeja y el agente cuando no se elige otra.'
                : 'Captura la credencial de lectura y pulsa «Cargar bases». Es la base por defecto para el editor, la bandeja y el agente.'}
            </p>
          </div>
          <div className="space-y-1">
            <Label>Ambiente</Label>
            <Select
              value={ambiente}
              onValueChange={(valor) => {
                setAmbiente(valor);
                if (valor === 'Produccion') setEsProductivo(true);
                if (valor !== 'Produccion') setEsProductivo(false);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AMBIENTES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="sql-con-proyecto">Proyecto</Label>
            <Input
              id="sql-con-proyecto"
              list="sql-con-proyectos"
              value={proyecto}
              onChange={(e) => setProyecto(e.target.value)}
              placeholder="core-manager"
              autoComplete="off"
            />
            <datalist id="sql-con-proyectos">
              {agruparPorProyecto(conexiones).map((grupo) =>
                grupo.proyecto ? <option key={grupo.clave} value={grupo.proyecto} /> : null,
              )}
            </datalist>
            <p className="text-[11px] text-muted-foreground">
              Las conexiones con el mismo proyecto se muestran juntas.
            </p>
          </div>
          <label className="flex items-center gap-2 pt-6 text-sm">
            <Checkbox checked={esProductivo} onCheckedChange={(v) => setEsProductivo(v === true)} />
            Es productivo (aviso rojo al ejecutar)
          </label>
          {!editando
            ? CREDENCIALES_NUEVAS.map(({ tipo, titulo, ayuda }) => (
                <div key={tipo} className="space-y-2 rounded-md border p-3 sm:col-span-2">
                  <div>
                    <p className="flex items-center gap-1 text-sm font-medium">
                      <KeyRound className="h-3.5 w-3.5" /> {titulo}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{ayuda}</p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      aria-label={`${titulo}: usuario SQL`}
                      value={credencialesNuevas[tipo].usuario}
                      onChange={(e) =>
                        setCredencialesNuevas((previas) => ({
                          ...previas,
                          [tipo]: { ...previas[tipo], usuario: e.target.value },
                        }))
                      }
                      placeholder="Usuario SQL"
                      autoComplete="off"
                    />
                    <Input
                      aria-label={`${titulo}: contraseña`}
                      type="password"
                      value={credencialesNuevas[tipo].contrasena}
                      onChange={(e) =>
                        setCredencialesNuevas((previas) => ({
                          ...previas,
                          [tipo]: { ...previas[tipo], contrasena: e.target.value },
                        }))
                      }
                      placeholder="Contraseña"
                      autoComplete="new-password"
                    />
                  </div>
                </div>
              ))
            : null}
        </div>
      </Modal>

      <Modal
        id="sql-credencial-editor"
        open={credencial !== null}
        setOpen={(open) => {
          if (!open) setCredencial(null);
        }}
        title={
          credencial
            ? `${credencial.tipo === 'lectura' ? 'Credencial de lectura' : 'Credencial de ejecución'} · ${credencial.conexion.nombre}`
            : 'Credencial'
        }
        subtitle="Se cifra (AES-GCM) antes de guardarse. Nunca se vuelve a mostrar en claro: solo el usuario enmascarado."
        size="md"
        footer={
          <>
            {accesoCredencial?.tieneCredencial ? (
              <Button variant="destructive" onClick={() => setConfirmarBorrarCred(true)} disabled={guardandoCred}>
                <Trash2 className="mr-1 h-4 w-4" /> Borrar
              </Button>
            ) : null}
            <span className="flex-1" />
            <Button variant="outline" onClick={() => setCredencial(null)} disabled={guardandoCred}>
              Cancelar
            </Button>
            <Button onClick={() => void guardarLaCredencial()} disabled={guardandoCred}>
              {guardandoCred ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Guardar cifrada
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="sql-cred-usuario">Usuario SQL *</Label>
            <Input
              id="sql-cred-usuario"
              value={usuarioCred}
              onChange={(e) => setUsuarioCred(e.target.value)}
              placeholder={accesoCredencial?.usuarioEnmascarado ?? 'usuario_sql'}
              autoComplete="off"
            />
            {accesoCredencial?.tieneCredencial ? (
              <p className="text-[11px] text-muted-foreground">
                Hoy hay una credencial guardada ({accesoCredencial.usuarioEnmascarado}). Escribe el nuevo usuario para rotarla.
              </p>
            ) : null}
          </div>
          <div className="space-y-1">
            <Label htmlFor="sql-cred-contrasena">Contraseña</Label>
            <Input
              id="sql-cred-contrasena"
              type="password"
              value={contrasenaCred}
              onChange={(e) => setContrasenaCred(e.target.value)}
              placeholder={accesoCredencial?.tieneCredencial ? 'Déjala vacía para conservar la actual' : ''}
              autoComplete="new-password"
            />
          </div>
          <p className="rounded-md bg-muted/60 px-3 py-2 text-[11px] text-muted-foreground">
            {credencial?.tipo === 'lectura'
              ? 'Con esta credencial el agente solo puede leer (SELECT). La verificación SELECT/WITH y la transacción revertida corren en el servidor.'
              : 'Con esta credencial se ejecutan las consultas de la bandeja y sus rollbacks. Solo personas con permiso sql.ejecutar pueden dispararlas.'}
          </p>
        </div>
      </Modal>

      <Modal
        id="sql-color-proyecto"
        open={proyectoColor !== null}
        setOpen={(open) => {
          if (!open) setProyectoColor(null);
        }}
        title={`Color de ${proyectoColor?.proyecto ?? 'proyecto'}`}
        subtitle="Identifica a todas las conexiones de este proyecto."
        size="sm"
        footer={
          <>
            {proyectoColor?.tieneColor ? (
              <Button variant="ghost" onClick={() => void guardarColor(null)} disabled={guardandoColor}>
                Quitar color
              </Button>
            ) : null}
            <span className="flex-1" />
            <Button variant="outline" onClick={() => setProyectoColor(null)} disabled={guardandoColor}>
              Cancelar
            </Button>
            <Button onClick={() => void guardarColor(colorElegido)} disabled={guardandoColor}>
              {guardandoColor ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Guardar
            </Button>
          </>
        }
      >
        <ColorPickerModulo
          value={colorElegido}
          onChange={setColorElegido}
          disabled={guardandoColor}
          etiqueta="Color del proyecto"
        />
      </Modal>

      <AlertDialog open={confirmarBorrarCred} onOpenChange={setConfirmarBorrarCred}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Borrar esta credencial de la bóveda?</AlertDialogTitle>
            <AlertDialogDescription>
              Se elimina el usuario y la contraseña cifrados. Las ejecuciones con este acceso dejarán de funcionar hasta
              que captures una credencial nueva.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void borrarLaCredencial()}>Sí, borrar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={conexionAEliminar !== null}
        onOpenChange={(open) => {
          if (!open && !eliminando) setConexionAEliminar(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la conexión {conexionAEliminar?.nombre}?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borra la conexión y sus 2 credenciales cifradas de la bóveda. Las consultas de la bandeja conservan su
              historial, pero las pendientes de esta conexión ya no se podrán ejecutar. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={eliminando}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={eliminando}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void eliminarLaConexion();
              }}
            >
              {eliminando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Sí, eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export const SIN_FILTRO_SQL = SIN_FILTRO;
