import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, HardDriveDownload, Loader2, RefreshCw, Search, Users, Wifi } from 'lucide-react';
import { toast } from 'sonner';
import { usePageTitle } from '@/hooks/usePageTitle';
import { toApiError } from '@/utils/errors';
import { useAuthStore } from '@/shared/auth/authStore';
import { recargarSiHayVersionNueva } from '@/shared/version/deteccionVersion';
import { recibirEpocaDelServidor, sincronizarEpocaConServidor } from '@/shared/version/limpiezaCache';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { InlineLoader } from '@/components/ui/inline-loader';
import { EmptyState } from '@/components/ui/EmptyState';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
  limpiarCache,
  obtenerEstadoCache,
  obtenerHistorialCache,
  type EstadoCache,
  type LimpiezaCache,
  type UsuarioCache,
} from '../services/cacheUsuariosApi';

const REFRESCO_MS = 30_000;
const MAXIMO_FILAS = 200;
const LARGO_MOTIVO = 300;

const FORMATO_FECHA = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

function fecha(valor: string | null | undefined): string {
  if (!valor) return '—';
  const f = new Date(valor);
  return Number.isNaN(f.getTime()) ? valor : FORMATO_FECHA.format(f);
}

type Destino = { alcance: 'global' } | { alcance: 'usuario'; usuario: UsuarioCache };

function EstadoLimpieza({ limpieza, conectado }: { limpieza: LimpiezaCache | null; conectado?: boolean }) {
  if (!limpieza) return <span className="text-xs text-muted-foreground">Nunca</span>;
  if (limpieza.alcance === 'global') return <span className="text-xs text-muted-foreground">—</span>;

  return (
    <div className="flex flex-col gap-1">
      {limpieza.fechaAplicacion ? (
        <Badge variant="outline" className="w-fit gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3 w-3" />
          Aplicada
        </Badge>
      ) : (
        <Badge variant="outline" className="w-fit gap-1 border-amber-500/40 text-amber-700 dark:text-amber-400">
          <Clock className="h-3 w-3" />
          {conectado ? 'Enviada' : 'Pendiente'}
        </Badge>
      )}
      <span className="text-xs text-muted-foreground">
        {limpieza.fechaAplicacion
          ? `el ${fecha(limpieza.fechaAplicacion)}`
          : conectado
            ? `se aplica al cambiar de pantalla · ${fecha(limpieza.fechaCreacion)}`
            : `se aplicará al entrar · ${fecha(limpieza.fechaCreacion)}`}
      </span>
    </div>
  );
}

function Conexion({ conectado }: { conectado: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span
        aria-hidden
        className={conectado ? 'h-2 w-2 rounded-full bg-emerald-500' : 'h-2 w-2 rounded-full bg-muted-foreground/40'}
      />
      {conectado ? 'Conectado' : 'Sin conexión'}
    </span>
  );
}

export function CachePage() {
  usePageTitle('Caché de usuarios', 'Haz que los navegadores reciban la versión publicada');

  const [estado, setEstado] = useState<EstadoCache | null>(null);
  const [cargando, setCargando] = useState(true);
  const [buscar, setBuscar] = useState('');
  const [historial, setHistorial] = useState<LimpiezaCache[] | null>(null);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [destino, setDestino] = useState<Destino | null>(null);
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);

  const cargarEstado = useCallback(async (avisarError: boolean) => {
    try {
      setEstado(await obtenerEstadoCache());
    } catch (error) {
      if (avisarError) toast.error(toApiError(error).message || 'No se pudo cargar el estado de la caché.');
    } finally {
      setCargando(false);
    }
  }, []);

  const actualizar = () => {
    setCargando(true);
    void cargarEstado(true);
  };

  const cargarHistorial = useCallback(async () => {
    setCargandoHistorial(true);
    try {
      setHistorial(await obtenerHistorialCache());
    } catch (error) {
      toast.error(toApiError(error).message || 'No se pudo cargar el historial.');
    } finally {
      setCargandoHistorial(false);
    }
  }, []);

  useEffect(() => {
    // Primero el acuse de este navegador, para que su propia fila salga al día.
    void sincronizarEpocaConServidor().finally(() => cargarEstado(true));
    // La conexión y el acuse de cada usuario cambian solos: se refresca en silencio.
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargarEstado(false);
    }, REFRESCO_MS);
    return () => window.clearInterval(intervalo);
  }, [cargarEstado]);

  const filtrados = useMemo(() => {
    const usuarios = estado?.usuarios ?? [];
    const texto = buscar.trim().toLowerCase();
    if (!texto) return usuarios;
    return usuarios.filter(
      (u) =>
        u.nombreCompleto.toLowerCase().includes(texto) ||
        (u.samAccountName ?? '').toLowerCase().includes(texto) ||
        (u.correo ?? '').toLowerCase().includes(texto),
    );
  }, [estado, buscar]);

  const conectados = useMemo(() => estado?.usuarios.filter((u) => u.conectado).length ?? 0, [estado]);

  const abrir = (nuevo: Destino) => {
    setMotivo('');
    setDestino(nuevo);
  };

  const confirmar = async () => {
    if (!destino) return;
    setEnviando(true);
    try {
      const { mensaje, limpieza } = await limpiarCache({
        alcance: destino.alcance,
        idUsuario: destino.alcance === 'usuario' ? destino.usuario.idUsuario : undefined,
        motivo: motivo.trim() || undefined,
      });
      toast.success(mensaje);
      setDestino(null);
      // Quien se limpia a sí mismo está aquí, sin captura a medias: se aplica ya.
      if (destino.alcance === 'usuario' && destino.usuario.idUsuario === useAuthStore.getState().user?.id) {
        recibirEpocaDelServidor(limpieza.idCacheLimpieza);
        recargarSiHayVersionNueva();
      }
      await cargarEstado(false);
      if (historial) void cargarHistorial();
    } catch (error) {
      toast.error(toApiError(error).message || 'No se pudo enviar la limpieza.');
    } finally {
      setEnviando(false);
    }
  };

  if (cargando && !estado) return <InlineLoader message="Cargando caché de usuarios…" />;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Versión publicada</CardDescription>
            <CardTitle className="font-mono text-lg">{estado?.version ?? '—'}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Cada navegador la detecta solo y recarga al cambiar de pantalla.
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Última limpieza para todos</CardDescription>
            <CardTitle className="text-lg">
              {estado?.ultimaLimpiezaGlobal ? fecha(estado.ultimaLimpiezaGlobal.fechaCreacion) : 'Nunca'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {estado?.ultimaLimpiezaGlobal
              ? `Por ${estado.ultimaLimpiezaGlobal.nombreUsuarioCreacion ?? 'usuario ' + estado.ultimaLimpiezaGlobal.idUsuarioCreacion}${
                  estado.ultimaLimpiezaGlobal.motivo ? ` · ${estado.ultimaLimpiezaGlobal.motivo}` : ''
                }`
              : 'Aún no se ha ordenado ninguna limpieza global.'}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Conectados ahora</CardDescription>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Wifi className="h-4 w-4 text-emerald-500" />
              {conectados} {conectados === 1 ? 'usuario' : 'usuarios'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {estado?.conexionesActivas ?? 0} pestañas abiertas reciben la orden al instante.
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 space-y-0 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base">Limpiar la caché de todos</CardTitle>
            <CardDescription className="max-w-2xl">
              Úsalo después de publicar un cambio. Cada navegador borra sus datos temporales (conserva la sesión y
              las preferencias) y recarga la versión publicada en su siguiente cambio de pantalla. Quien no esté
              conectado lo aplica al volver a entrar.
            </CardDescription>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" onClick={actualizar} disabled={cargando}>
              <RefreshCw className={cargando ? 'mr-1.5 h-4 w-4 animate-spin' : 'mr-1.5 h-4 w-4'} />
              Actualizar
            </Button>
            <Button size="sm" onClick={() => abrir({ alcance: 'global' })}>
              <HardDriveDownload className="mr-1.5 h-4 w-4" />
              Limpiar caché de todos
            </Button>
          </div>
        </CardHeader>
      </Card>

      <Tabs
        defaultValue="usuarios"
        onValueChange={(valor) => {
          if (valor === 'historial' && !historial && !cargandoHistorial) void cargarHistorial();
        }}
      >
        <TabsList>
          <TabsTrigger value="usuarios">Usuarios</TabsTrigger>
          <TabsTrigger value="historial">Historial</TabsTrigger>
        </TabsList>

        <TabsContent value="usuarios" className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
                placeholder="Buscar por nombre, usuario o correo"
                className="pl-8"
              />
            </div>
            <span className="text-xs text-muted-foreground">
              {filtrados.length > MAXIMO_FILAS
                ? `Mostrando ${MAXIMO_FILAS} de ${filtrados.length}; usa la búsqueda para acotar.`
                : `${filtrados.length} usuarios`}
            </span>
          </div>

          {filtrados.length === 0 ? (
            <EmptyState
              icon={<Users className="h-8 w-8" />}
              title="Sin usuarios"
              description={buscar ? 'Ningún usuario coincide con la búsqueda.' : 'No hay usuarios activos.'}
            />
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Usuario</TableHead>
                    <TableHead>Conexión</TableHead>
                    <TableHead>Última limpieza personal</TableHead>
                    <TableHead className="w-[1%] text-right">Acción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtrados.slice(0, MAXIMO_FILAS).map((usuario) => (
                    <TableRow key={usuario.idUsuario}>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">{usuario.nombreCompleto}</span>
                          <span className="text-xs text-muted-foreground">
                            {usuario.samAccountName ?? '—'}
                            {usuario.correo ? ` · ${usuario.correo}` : ''}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Conexion conectado={usuario.conectado} />
                      </TableCell>
                      <TableCell>
                        <EstadoLimpieza limpieza={usuario.ultimaLimpieza} conectado={usuario.conectado} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 whitespace-nowrap"
                          onClick={() => abrir({ alcance: 'usuario', usuario })}
                        >
                          <HardDriveDownload className="mr-1.5 h-3.5 w-3.5" />
                          Limpiar caché
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="historial">
          {cargandoHistorial && !historial ? (
            <InlineLoader message="Cargando historial…" />
          ) : !historial || historial.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-8 w-8" />}
              title="Sin limpiezas"
              description="Aquí aparecerá cada limpieza ordenada: quién, cuándo, a quién y por qué."
            />
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Para</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead>Ordenó</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historial.map((limpieza) => (
                    <TableRow key={limpieza.idCacheLimpieza}>
                      <TableCell className="whitespace-nowrap text-sm">{fecha(limpieza.fechaCreacion)}</TableCell>
                      <TableCell className="text-sm">
                        {limpieza.alcance === 'global' ? (
                          <Badge variant="secondary">Todos</Badge>
                        ) : (
                          (limpieza.nombreUsuarioObjetivo ?? `Usuario ${limpieza.idUsuarioObjetivo}`)
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-sm text-muted-foreground" title={limpieza.motivo ?? ''}>
                        {limpieza.motivo ?? '—'}
                      </TableCell>
                      <TableCell className="text-sm">
                        {limpieza.nombreUsuarioCreacion ?? `Usuario ${limpieza.idUsuarioCreacion}`}
                      </TableCell>
                      <TableCell>
                        <EstadoLimpieza limpieza={limpieza} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog open={destino !== null} onOpenChange={(abierto) => !abierto && !enviando && setDestino(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {destino?.alcance === 'usuario'
                ? `Limpiar la caché de ${destino.usuario.nombreCompleto}`
                : 'Limpiar la caché de todos los usuarios'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {destino?.alcance === 'usuario'
                ? destino.usuario.conectado
                  ? 'Está conectado: su navegador recibe la orden ahora y la aplica en su siguiente cambio de pantalla.'
                  : 'No está conectado: la orden queda guardada y la aplicará en cuanto vuelva a entrar.'
                : 'Las pestañas abiertas reciben la orden ahora y la aplican en su siguiente cambio de pantalla; el resto, al volver a entrar.'}{' '}
              Se borran los datos temporales del navegador; la sesión y las preferencias se conservan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="motivo-limpieza">Motivo (opcional)</Label>
            <Textarea
              id="motivo-limpieza"
              value={motivo}
              maxLength={LARGO_MOTIVO}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ej. Publicación 1.31.0: corrección en órdenes de compra"
              rows={3}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={enviando}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={enviando}
              onClick={(evento) => {
                evento.preventDefault();
                void confirmar();
              }}
            >
              {enviando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Limpiar caché
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
