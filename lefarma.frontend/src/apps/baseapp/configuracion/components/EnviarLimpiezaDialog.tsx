import { useState, type ReactNode } from 'react';
import { Bell, CalendarClock, Loader2, LogOut, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { toApiError } from '@/utils/errors';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { TimePicker } from '@/components/ui/time-picker';
import { limpiarCache, programarLimpiezaCache, type UsuarioCache } from '../services/cacheUsuariosApi';

export type DestinoLimpieza = { alcance: 'global' } | { alcance: 'usuario'; usuario: UsuarioCache };
export type EnvioLimpieza = 'inmediata' | 'aviso' | 'programada' | 'sesion';

const LARGO_MOTIVO = 300;

const TEXTOS = {
  global: {
    inmediata:
      'Todas las páginas abiertas se recargan en este momento. Quien esté capturando pierde lo que no haya guardado.',
    aviso: 'A cada quien le aparece un aviso para actualizar ahora o esperar a su próxima recarga.',
    programada: 'Se les avisa desde ahora y, a la hora que elijas, se limpia solo.',
    sesion: 'Saca a todas las personas, también a ti, y borra todo lo guardado en sus navegadores.',
    confirmacion:
      'Todos tendrán que volver a entrar. Se pierde lo que no hayan guardado, sus preferencias y lo que tengan en el editor SQL. No se puede deshacer.',
    confirmar: 'Cerrar la sesión de todos y borrar todo',
  },
  usuario: {
    inmediata: 'Su página se recarga en este momento. Si está capturando, pierde lo que no haya guardado.',
    aviso: 'Le aparece un aviso para actualizar ahora o esperar a su próxima recarga.',
    programada: 'Se le avisa desde ahora y, a la hora que elijas, se limpia solo.',
    sesion: 'Cierra su sesión en este momento y borra todo lo guardado en su navegador.',
    confirmacion:
      'Tendrá que volver a entrar. Se pierde lo que no haya guardado, sus preferencias y lo que tenga en el editor SQL. No se puede deshacer.',
    confirmar: 'Cerrar su sesión y borrar todo',
  },
};

const hoy = () => {
  const fecha = new Date();
  fecha.setHours(0, 0, 0, 0);
  return fecha;
};

interface OpcionEnvioProps {
  icono: ReactNode;
  titulo: string;
  descripcion: string;
  activa?: boolean;
  destructiva?: boolean;
  enviando?: boolean;
  disabled: boolean;
  onClick: () => void;
}

function OpcionEnvio({
  icono,
  titulo,
  descripcion,
  activa,
  destructiva,
  enviando,
  disabled,
  onClick,
}: OpcionEnvioProps) {
  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled}
      aria-expanded={activa}
      onClick={onClick}
      className={cn(
        'h-auto w-full items-start justify-start gap-3 whitespace-normal px-4 py-3 text-left hover:bg-muted hover:text-foreground',
        activa && 'border-primary bg-muted',
        activa && destructiva && 'border-destructive',
      )}
    >
      <span className={cn('mt-0.5', destructiva ? 'text-destructive' : 'text-primary')}>{enviando ? <Loader2 className="animate-spin" /> : icono}</span>
      <span className="space-y-0.5">
        <span className={cn('block text-sm font-medium', destructiva && 'text-destructive')}>{titulo}</span>
        <span className="block text-xs font-normal text-muted-foreground">{descripcion}</span>
      </span>
    </Button>
  );
}

interface EnviarLimpiezaDialogProps {
  destino: DestinoLimpieza;
  onCerrar: () => void;
  onEnviada: (envio: EnvioLimpieza, conectado: boolean) => void;
}

export function EnviarLimpiezaDialog({ destino, onCerrar, onEnviada }: EnviarLimpiezaDialogProps) {
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState<EnvioLimpieza | null>(null);
  const [abierta, setAbierta] = useState<'programada' | 'sesion' | null>(null);
  const [fecha, setFecha] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(null);

  const usuario = destino.alcance === 'usuario' ? destino.usuario : null;
  const textos = TEXTOS[destino.alcance];

  const alternar = (opcion: 'programada' | 'sesion') =>
    setAbierta((actual) => (actual === opcion ? null : opcion));

  const enviar = async (envio: EnvioLimpieza) => {
    const momento = new Date(`${fecha}T${hora}:00`);
    if (envio === 'programada' && momento.getTime() <= Date.now()) {
      toast.error('Elige una hora posterior a este momento.');
      return;
    }

    setEnviando(envio);
    const datos = {
      alcance: destino.alcance,
      idUsuario: usuario?.idUsuario,
      motivo: motivo.trim() || undefined,
    };
    try {
      if (envio === 'programada') {
        await programarLimpiezaCache({ ...datos, fechaProgramada: momento.toISOString() });
        toast.success('Limpieza programada.');
        onEnviada(envio, false);
      } else {
        const { mensaje, limpieza } = await limpiarCache({ ...datos, modo: envio });
        toast.success(mensaje);
        onEnviada(envio, limpieza.conectado ?? true);
      }
    } catch (error) {
      toast.error(toApiError(error).message || 'No se pudo enviar la limpieza.');
      setEnviando(null);
    }
  };

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && onCerrar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {usuario ? `Limpiar la caché de ${usuario.nombreCompleto}` : 'Limpiar la caché de todos los usuarios'}
          </DialogTitle>
          <DialogDescription>
            Se borran los datos temporales del navegador; la sesión y las preferencias se conservan, salvo que
            elijas cerrar la sesión.{' '}
            {usuario
              ? !usuario.conectado && 'No está conectado: se aplicará en cuanto vuelva a entrar.'
              : 'Quien no esté conectado la aplica al volver a entrar.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="motivo-limpieza">Motivo (opcional)</Label>
          <Textarea
            id="motivo-limpieza"
            value={motivo}
            maxLength={LARGO_MOTIVO}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Publicación 1.31.0: corrección en órdenes de compra"
            rows={2}
          />
        </div>

        <div className="space-y-2">
          <OpcionEnvio
            icono={<Zap />}
            titulo="Limpiar ahora"
            descripcion={textos.inmediata}
            enviando={enviando === 'inmediata'}
            disabled={enviando !== null}
            onClick={() => void enviar('inmediata')}
          />
          <OpcionEnvio
            icono={<Bell />}
            titulo="Enviar aviso"
            descripcion={textos.aviso}
            enviando={enviando === 'aviso'}
            disabled={enviando !== null}
            onClick={() => void enviar('aviso')}
          />
          <OpcionEnvio
            icono={<CalendarClock />}
            titulo="Programar"
            descripcion={textos.programada}
            activa={abierta === 'programada'}
            disabled={enviando !== null}
            onClick={() => alternar('programada')}
          />
          {abierta === 'programada' && (
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2 rounded-md border p-3">
              <DatePicker
                value={fecha}
                onChange={setFecha}
                placeholder="Fecha"
                disabled={enviando !== null}
                disabledDays={{ before: hoy() }}
              />
              <TimePicker
                value={hora}
                onValueChange={setHora}
                conSegundos={false}
                placeholder="Hora"
                disabled={enviando !== null}
                className="h-9"
              />
              <Button
                className="col-span-2"
                disabled={!fecha || !hora || enviando !== null}
                onClick={() => void enviar('programada')}
              >
                {enviando === 'programada' && <Loader2 className="animate-spin" />}
                Programar limpieza
              </Button>
            </div>
          )}
          <OpcionEnvio
            icono={<LogOut />}
            titulo="Cerrar sesión y borrar todo"
            descripcion={textos.sesion}
            activa={abierta === 'sesion'}
            destructiva
            disabled={enviando !== null}
            onClick={() => alternar('sesion')}
          />
          {abierta === 'sesion' && (
            <div className="space-y-3 rounded-md border border-destructive/50 p-3">
              <p className="text-xs text-muted-foreground">{textos.confirmacion}</p>
              <Button
                variant="destructive"
                className="w-full"
                disabled={enviando !== null}
                onClick={() => void enviar('sesion')}
              >
                {enviando === 'sesion' && <Loader2 className="animate-spin" />}
                {textos.confirmar}
              </Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" disabled={enviando !== null} onClick={onCerrar}>
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
