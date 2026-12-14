import { useEffect, useState } from 'react';
import {
  Database,
  KeyRound,
  Loader2,
  Pencil,
  PlugZap,
  Plus,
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
  eliminarCredencial,
  guardarCredencial,
  mensajeErrorSql,
  probarConexion,
} from '../services/sqlApi';
import type { CredencialInfo, SqlConexion, TipoAccesoSql } from '../types';
import { BadgeAmbiente, formatearFecha } from './sqlUi';

const AMBIENTES = ['Produccion', 'Desarrollo', 'Pruebas'];
const SIN_FILTRO = '__todos__';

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
  const [ambiente, setAmbiente] = useState('Produccion');
  const [esProductivo, setEsProductivo] = useState(true);
  const [proyecto, setProyecto] = useState('');
  const [guardando, setGuardando] = useState(false);

  const [credencial, setCredencial] = useState<{ conexion: SqlConexion; tipo: TipoAccesoSql } | null>(null);
  const [usuarioCred, setUsuarioCred] = useState('');
  const [contrasenaCred, setContrasenaCred] = useState('');
  const [guardandoCred, setGuardandoCred] = useState(false);
  const [confirmarBorrarCred, setConfirmarBorrarCred] = useState(false);
  const [probando, setProbando] = useState<string | null>(null);

  useEffect(() => {
    if (!editorAbierto) return;
    setNombre(editando?.nombre ?? '');
    setServidor(editando?.servidor ?? '');
    setPuerto(String(editando?.puerto ?? 1433));
    setBaseDatos(editando?.baseDatos ?? '');
    setAmbiente(editando?.ambiente ?? 'Produccion');
    setEsProductivo(editando?.esProductivo ?? true);
    setProyecto(editando?.proyecto ?? '');
    setGuardando(false);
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
      toast.error('Nombre, servidor y base de datos son obligatorios.');
      return;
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
        await crearConexion(payload);
        toast.success('Conexión creada. Ahora captura sus 2 credenciales en la bóveda.');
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

  const accesoCredencial = credencial ? accesoDe(credencial.conexion, credencial.tipo) : null;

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
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {conexiones.map((conexion) => (
            <div
              key={conexion.idConexion}
              className={`rounded-lg border bg-card p-4 ${conexion.activo ? '' : 'opacity-60'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{conexion.nombre}</p>
                  <p className="text-xs text-muted-foreground">
                    {conexion.servidor}:{conexion.puerto} · {conexion.baseDatos}
                  </p>
                </div>
                <BadgeAmbiente ambiente={conexion.ambiente} esProductivo={conexion.esProductivo} />
              </div>

              <div className="mt-2 flex flex-wrap gap-1 text-[11px] text-muted-foreground">
                <span>Ambiente: {conexion.ambiente}</span>
                {conexion.proyecto ? <span>· Proyecto: {conexion.proyecto}</span> : null}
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
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <Modal
        id="sql-conexion-editor"
        open={editorAbierto}
        setOpen={setEditorAbierto}
        title={editando ? `Editar ${editando.nombre}` : 'Nueva conexión SQL'}
        subtitle="Servidor, base y ambiente. Las credenciales se capturan aparte, en la bóveda cifrada."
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
          <div className="space-y-1">
            <Label htmlFor="sql-con-base">Base de datos *</Label>
            <Input id="sql-con-base" value={baseDatos} onChange={(e) => setBaseDatos(e.target.value)} placeholder="Artricenter_Produccion" />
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
            <Label htmlFor="sql-con-proyecto">Proyecto (informativo)</Label>
            <Input id="sql-con-proyecto" value={proyecto} onChange={(e) => setProyecto(e.target.value)} placeholder="core-manager" />
          </div>
          <label className="flex items-center gap-2 pt-6 text-sm">
            <Checkbox checked={esProductivo} onCheckedChange={(v) => setEsProductivo(v === true)} />
            Es productivo (aviso rojo al ejecutar)
          </label>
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
    </div>
  );
}

export const SIN_FILTRO_SQL = SIN_FILTRO;
