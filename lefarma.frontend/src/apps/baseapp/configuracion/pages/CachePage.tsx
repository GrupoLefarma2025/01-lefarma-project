import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, HardDriveDownload, LogOut, RefreshCw, Users, Wifi } from 'lucide-react';
import { toast } from 'sonner';
import { usePageTitle } from '@/hooks/usePageTitle';
import { toApiError } from '@/utils/errors';
import { sincronizarEpocaConServidor } from '@/shared/version/limpiezaCache';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InlineLoader } from '@/components/ui/inline-loader';
import { EmptyState } from '@/components/ui/EmptyState';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablaServidor } from '@/components/table/TablaServidor';
import { filaComo } from '@/components/table/filtrosTablaServidor';
import {
  EnviarLimpiezaDialog,
  type DestinoLimpieza,
  type EnvioLimpieza,
} from '../components/EnviarLimpiezaDialog';
import { LimpiezasProgramadasPanel } from '../components/LimpiezasProgramadasPanel';
import {
  obtenerEstadoCache,
  obtenerHistorialCache,
  type EstadoCache,
  type LimpiezaCache,
  type UsuarioCache,
} from '../services/cacheUsuariosApi';
import {
  COLUMNAS_TECNICAS_CACHE,
  DEFINICION_TABLA_CACHE,
  FILTROS_BARRA_CACHE,
  FUENTE_CACHE_USUARIOS,
  TIPOS_FILTRO_CACHE,
} from '../cacheUsuariosTabla';

const REFRESCO_MS = 30_000;
const ESPERA_ACUSE_MS = 5_000;

const FORMATO_FECHA = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

function fecha(valor: string | null | undefined): string {
  if (!valor) return '—';
  const f = new Date(valor);
  return Number.isNaN(f.getTime()) ? valor : FORMATO_FECHA.format(f);
}

function EstadoLimpieza({ limpieza, conectado }: { limpieza: LimpiezaCache | null; conectado?: boolean }) {
  if (!limpieza) return <span className="text-xs text-muted-foreground">Nunca</span>;
  if (limpieza.cierraSesion) {
    return (
      <div className="flex flex-col gap-1">
        <Badge variant="outline" className="w-fit gap-1 border-destructive/40 text-destructive">
          <LogOut className="h-3 w-3" />
          Sesión cerrada
        </Badge>
        <span className="text-xs text-muted-foreground">
          {`el ${fecha(limpieza.fechaCreacion)}`}
          {limpieza.alcance === 'usuario' &&
            (limpieza.fechaAplicacion ? ` · volvió a entrar el ${fecha(limpieza.fechaAplicacion)}` : ' · no ha vuelto a entrar')}
        </span>
      </div>
    );
  }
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
            ? `esperando a que actualice · ${fecha(limpieza.fechaCreacion)}`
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
  const [recargas, setRecargas] = useState(0);
  const [historial, setHistorial] = useState<LimpiezaCache[] | null>(null);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [destino, setDestino] = useState<DestinoLimpieza | null>(null);
  const [pestana, setPestana] = useState('usuarios');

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
    setRecargas((actual) => actual + 1);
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
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargarEstado(false);
    }, REFRESCO_MS);
    return () => window.clearInterval(intervalo);
  }, [cargarEstado]);

  const conectados = estado?.usuariosConectados ?? 0;

  const alEnviar = (envio: EnvioLimpieza, conectado: boolean) => {
    setDestino(null);
    setRecargas((actual) => actual + 1);
    if (envio === 'programada') {
      setPestana('programadas');
      return;
    }
    void cargarEstado(false);
    if (historial) void cargarHistorial();
    if (envio !== 'aviso' && conectado) {
      window.setTimeout(() => setRecargas((actual) => actual + 1), ESPERA_ACUSE_MS);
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
              las preferencias) y recarga la versión publicada: ahora mismo, con aviso o a la hora que programes.
              También puedes cerrar la sesión y borrar todo. Quien no esté conectado lo aplica al volver a entrar.
            </CardDescription>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" onClick={actualizar} disabled={cargando}>
              <RefreshCw className={cargando ? 'mr-1.5 h-4 w-4 animate-spin' : 'mr-1.5 h-4 w-4'} />
              Actualizar
            </Button>
            <Button size="sm" onClick={() => setDestino({ alcance: 'global' })}>
              <HardDriveDownload className="mr-1.5 h-4 w-4" />
              Limpiar caché de todos
            </Button>
          </div>
        </CardHeader>
      </Card>

      <Tabs
        value={pestana}
        onValueChange={(valor) => {
          setPestana(valor);
          if (valor === 'historial' && !historial && !cargandoHistorial) void cargarHistorial();
        }}
      >
        <TabsList>
          <TabsTrigger value="usuarios">Usuarios</TabsTrigger>
          <TabsTrigger value="programadas">Programadas</TabsTrigger>
          <TabsTrigger value="historial">Historial</TabsTrigger>
        </TabsList>

        <TabsContent value="usuarios" className="space-y-3">
          <TablaServidor
            definicion={DEFINICION_TABLA_CACHE}
            fuente={FUENTE_CACHE_USUARIOS}
            busqueda={{
              placeholder: 'Buscar por nombre, usuario o correo',
              ariaLabel: 'Buscar usuarios',
            }}
            filtrosBarra={FILTROS_BARRA_CACHE}
            tiposFiltro={TIPOS_FILTRO_CACHE}
            columnasTecnicas={COLUMNAS_TECNICAS_CACHE}
            refreshKey={recargas}
            renderers={{
              nombreCompleto: (fila) => {
                const usuario = filaComo<UsuarioCache>(fila);
                return (
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{usuario.nombreCompleto}</span>
                    <span className="text-xs text-muted-foreground">
                      {usuario.samAccountName ?? '—'}
                      {usuario.correo ? ` · ${usuario.correo}` : ''}
                    </span>
                  </div>
                );
              },
              conectado: (fila) => <Conexion conectado={filaComo<UsuarioCache>(fila).conectado} />,
              ultimaLimpieza: (fila) => {
                const usuario = filaComo<UsuarioCache>(fila);
                return <EstadoLimpieza limpieza={usuario.ultimaLimpieza} conectado={usuario.conectado} />;
              },
            }}
            accionesExtra={(fila) => (
              <Button
                variant="outline"
                size="sm"
                className="h-8 whitespace-nowrap"
                onClick={() => setDestino({ alcance: 'usuario', usuario: filaComo<UsuarioCache>(fila) })}
              >
                <HardDriveDownload className="mr-1.5 h-3.5 w-3.5" />
                Limpiar caché
              </Button>
            )}
            vacio={{
              icono: <Users className="h-8 w-8" />,
              titulo: 'Sin usuarios',
              descripcion: 'No hay usuarios activos.',
            }}
          />
        </TabsContent>

        <TabsContent value="programadas">
          <LimpiezasProgramadasPanel key={recargas} />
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

      {destino && (
        <EnviarLimpiezaDialog destino={destino} onCerrar={() => setDestino(null)} onEnviada={alEnviar} />
      )}
    </div>
  );
}
