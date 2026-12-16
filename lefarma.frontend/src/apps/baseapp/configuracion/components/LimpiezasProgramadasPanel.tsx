import { useEffect, useState } from 'react';
import { CalendarClock, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { toApiError } from '@/utils/errors';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/EmptyState';
import { InlineLoader } from '@/components/ui/inline-loader';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  cancelarLimpiezaProgramada,
  obtenerLimpiezasProgramadas,
  type LimpiezaCacheProgramada,
} from '../services/cacheUsuariosApi';

const FORMATO_FECHA = new Intl.DateTimeFormat('es-MX', { dateStyle: 'full', timeStyle: 'short' });

export function LimpiezasProgramadasPanel() {
  const [programadas, setProgramadas] = useState<LimpiezaCacheProgramada[] | null>(null);
  const [cancelando, setCancelando] = useState<number | null>(null);

  useEffect(() => {
    let vigente = true;
    obtenerLimpiezasProgramadas()
      .then((datos) => vigente && setProgramadas(datos))
      .catch((error) => {
        if (!vigente) return;
        toast.error(toApiError(error).message || 'No se pudieron cargar las limpiezas programadas.');
        setProgramadas([]);
      });
    return () => {
      vigente = false;
    };
  }, []);

  const cancelar = async (idProgramada: number) => {
    setCancelando(idProgramada);
    try {
      await cancelarLimpiezaProgramada(idProgramada);
      toast.success('Limpieza programada cancelada.');
      setProgramadas(await obtenerLimpiezasProgramadas());
    } catch (error) {
      toast.error(toApiError(error).message || 'No se pudo cancelar la limpieza programada.');
    } finally {
      setCancelando(null);
    }
  };

  if (!programadas) return <InlineLoader message="Cargando limpiezas programadas…" />;

  if (programadas.length === 0) {
    return (
      <EmptyState
        icon={<CalendarClock className="h-8 w-8" />}
        title="Sin limpiezas programadas"
        description="Al limpiar la caché elige «Programar» para dejarla con fecha y hora."
      />
    );
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Se aplicará</TableHead>
            <TableHead>Para</TableHead>
            <TableHead>Motivo</TableHead>
            <TableHead>Programó</TableHead>
            <TableHead className="text-right">Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {programadas.map((programada) => (
            <TableRow key={programada.idCacheLimpiezaProgramada}>
              <TableCell className="text-sm">{FORMATO_FECHA.format(new Date(programada.fechaProgramada))}</TableCell>
              <TableCell className="text-sm">
                {programada.alcance === 'global' ? (
                  <Badge variant="secondary">Todos</Badge>
                ) : (
                  (programada.nombreUsuarioObjetivo ?? `Usuario ${programada.idUsuarioObjetivo}`)
                )}
              </TableCell>
              <TableCell className="max-w-xs text-sm text-muted-foreground">{programada.motivo ?? '—'}</TableCell>
              <TableCell className="text-sm">
                {programada.nombreUsuarioCreacion ?? `Usuario ${programada.idUsuarioCreacion}`}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={cancelando !== null}
                  onClick={() => void cancelar(programada.idCacheLimpiezaProgramada)}
                >
                  {cancelando === programada.idCacheLimpiezaProgramada && <Loader2 className="animate-spin" />}
                  Cancelar
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
