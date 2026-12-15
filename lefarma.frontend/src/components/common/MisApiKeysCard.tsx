import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, KeyRound, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { API } from '@/shared/api/apiClient';
import type { ApiResponse } from '@/types/api.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toApiError } from '@/utils/errors';

interface ApiKeyPersonal {
  idApiKey: number;
  nombre: string;
  prefijoLlave: string;
  activo: boolean;
  vigente: boolean;
  fechaCreacion: string;
  fechaExpiracion: string | null;
  fechaUltimoUso: string | null;
  fechaRevocacion: string | null;
}

interface ApiKeyPersonalCreada extends ApiKeyPersonal {
  llave: string;
}

const RUTA = '/profile/api-keys';

function formatearFecha(valor: string | null): string {
  if (!valor) return '—';
  const fecha = new Date(valor.endsWith('Z') ? valor : `${valor}Z`);
  return Number.isNaN(fecha.getTime())
    ? valor
    : fecha.toLocaleString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function EstadoLlave({ llave }: { llave: ApiKeyPersonal }) {
  if (!llave.activo) {
    return <Badge variant="outline" className="text-muted-foreground">Revocada</Badge>;
  }
  if (!llave.vigente) {
    return <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400">Expirada</Badge>;
  }
  return <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">Activa</Badge>;
}

export function MisApiKeysCard() {
  const [llaves, setLlaves] = useState<ApiKeyPersonal[]>([]);
  const [cargando, setCargando] = useState(true);
  const [creando, setCreando] = useState(false);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const [nombre, setNombre] = useState('');
  const [expira, setExpira] = useState(false);
  const [fechaExpiracion, setFechaExpiracion] = useState('');
  const [llaveNueva, setLlaveNueva] = useState<ApiKeyPersonalCreada | null>(null);
  const [copiada, setCopiada] = useState(false);
  const campoLlave = useRef<HTMLInputElement>(null);
  const [porRevocar, setPorRevocar] = useState<ApiKeyPersonal | null>(null);
  const [revocando, setRevocando] = useState(false);
  const [manana] = useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));

  const cargar = useCallback(async () => {
    try {
      const respuesta = await API.get<ApiResponse<ApiKeyPersonal[]>>(RUTA);
      setLlaves(respuesta.data.data ?? []);
    } catch (error) {
      toast.error(toApiError(error).message);
    }
  }, []);

  useEffect(() => {
    let vigente = true;
    API.get<ApiResponse<ApiKeyPersonal[]>>(RUTA)
      .then((respuesta) => {
        if (vigente) setLlaves(respuesta.data.data ?? []);
      })
      .catch((error: unknown) => toast.error(toApiError(error).message))
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, []);

  const abrirCrear = () => {
    setNombre('');
    setExpira(false);
    setFechaExpiracion('');
    setLlaveNueva(null);
    setCopiada(false);
    setDialogoAbierto(true);
  };

  const crear = async () => {
    if (!nombre.trim()) {
      toast.error('Escribe un nombre para identificar la API key.');
      return;
    }
    if (expira && !fechaExpiracion) {
      toast.error('Elige la fecha de expiración o quita la opción de expirar.');
      return;
    }
    setCreando(true);
    try {
      const respuesta = await API.post<ApiResponse<ApiKeyPersonalCreada>>(RUTA, {
        nombre: nombre.trim(),
        fechaExpiracion: expira ? new Date(`${fechaExpiracion}T23:59:59`).toISOString() : null,
      });
      setLlaveNueva(respuesta.data.data);
      await cargar();
    } catch (error) {
      toast.error(toApiError(error).message);
    } finally {
      setCreando(false);
    }
  };

  const copiar = async () => {
    if (!llaveNueva) return;
    let copiadaAhora = false;
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(llaveNueva.llave);
        copiadaAhora = true;
      } catch {
        copiadaAhora = false;
      }
    }
    if (!copiadaAhora && campoLlave.current) {
      campoLlave.current.focus();
      campoLlave.current.select();
      copiadaAhora = document.execCommand('copy');
    }
    if (copiadaAhora) {
      setCopiada(true);
      toast.success('API key copiada.');
    } else {
      toast.error('No se pudo copiar; selecciónala y cópiala manualmente.');
    }
  };

  const revocar = async () => {
    if (!porRevocar) return;
    setRevocando(true);
    try {
      await API.delete(`${RUTA}/${porRevocar.idApiKey}`);
      toast.success(`API key «${porRevocar.nombre}» revocada.`);
      setPorRevocar(null);
      await cargar();
    } catch (error) {
      toast.error(toApiError(error).message);
    } finally {
      setRevocando(false);
    }
  };


  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" />
            Mis API keys
          </CardTitle>
          <CardDescription>
            Llaves para que un agente o una herramienta (por ejemplo el MCP sql-lefarma) use la API como tú, con tus
            mismos permisos. Se envían en el encabezado <code className="font-mono text-xs">X-API-Key</code>.
          </CardDescription>
        </div>
        <Button type="button" onClick={abrirCrear}>
          <Plus className="mr-1 h-4 w-4" /> Nueva API key
        </Button>
      </CardHeader>
      <CardContent>
        {cargando ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando API keys…
          </div>
        ) : llaves.length === 0 ? (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
            No tienes API keys. Crea una con «Nueva API key».
          </p>
        ) : (
          <div className="divide-y rounded-md border">
            {llaves.map((llave) => (
              <div key={llave.idApiKey} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{llave.nombre}</span>
                    <EstadoLlave llave={llave} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-mono">{llave.prefijoLlave}…</span>
                    {' · '}Creada {formatearFecha(llave.fechaCreacion)}
                    {' · '}
                    {llave.fechaExpiracion ? `Expira ${formatearFecha(llave.fechaExpiracion)}` : 'No expira'}
                    {' · '}Último uso {formatearFecha(llave.fechaUltimoUso)}
                  </p>
                </div>
                {llave.activo ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setPorRevocar(llave)}>
                    <Trash2 className="mr-1 h-4 w-4" /> Revocar
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={dialogoAbierto} onOpenChange={setDialogoAbierto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{llaveNueva ? 'Copia tu API key' : 'Nueva API key'}</DialogTitle>
            <DialogDescription>
              {llaveNueva
                ? 'Esta es la única vez que se muestra. Guárdala en un lugar seguro: quien la tenga entra con tus permisos.'
                : 'La llave actuará con tus permisos actuales y los que te asignen después.'}
            </DialogDescription>
          </DialogHeader>

          {llaveNueva ? (
            <div className="space-y-2">
              <Label>API key</Label>
              <div className="flex gap-2">
                <Input ref={campoLlave} readOnly value={llaveNueva.llave} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
                <Button type="button" variant="outline" onClick={() => void copiar()}>
                  {copiada ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="api-key-nombre">Nombre</Label>
                <Input
                  id="api-key-nombre"
                  value={nombre}
                  maxLength={200}
                  placeholder="Ej. MCP sql-lefarma en mi equipo"
                  onChange={(e) => setNombre(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Vigencia</Label>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant={expira ? 'outline' : 'default'} onClick={() => setExpira(false)}>
                    No expira
                  </Button>
                  <Button type="button" size="sm" variant={expira ? 'default' : 'outline'} onClick={() => setExpira(true)}>
                    Expira el día…
                  </Button>
                </div>
                {expira ? (
                  <Input
                    type="date"
                    min={manana}
                    value={fechaExpiracion}
                    onChange={(e) => setFechaExpiracion(e.target.value)}
                  />
                ) : null}
              </div>
            </div>
          )}

          <DialogFooter>
            {llaveNueva ? (
              <Button type="button" onClick={() => setDialogoAbierto(false)}>
                Ya la guardé
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={() => setDialogoAbierto(false)}>
                  Cancelar
                </Button>
                <Button type="button" disabled={creando} onClick={() => void crear()}>
                  {creando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Crear
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={porRevocar !== null} onOpenChange={(abierto) => !abierto && setPorRevocar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Revocar «{porRevocar?.nombre}»?</AlertDialogTitle>
            <AlertDialogDescription>
              Deja de funcionar en menos de un minuto. Lo que la use (por ejemplo el MCP) necesitará una llave nueva.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revocando}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={revocando} onClick={() => void revocar()}>
              {revocando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Revocar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
