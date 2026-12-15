import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { fechaDeApi } from './sqlFechas';

export function formatearFecha(valor: string | null | undefined): string {
  if (!valor) return '—';
  const fecha = fechaDeApi(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ETIQUETAS_ESTADO: Record<string, string> = {
  pendiente: 'Pendiente',
  ejecutada: 'Ejecutada',
  error: 'Error',
  archivada: 'Archivada',
  cancelada: 'Cancelada',
};

const CLASES_ESTADO: Record<string, string> = {
  pendiente: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  ejecutada: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  error: 'border-destructive/40 bg-destructive/10 text-destructive',
  archivada: 'border-muted-foreground/30 bg-muted text-muted-foreground',
  cancelada: 'border-muted-foreground/30 bg-muted text-muted-foreground line-through',
};

export function BadgeEstado({ estado }: { estado: string }) {
  return (
    <Badge variant="outline" className={cn('whitespace-nowrap', CLASES_ESTADO[estado])}>
      {ETIQUETAS_ESTADO[estado] ?? estado}
    </Badge>
  );
}

export function BadgeVersion({ version }: { version: number }) {
  return (
    <Badge variant="outline" className="whitespace-nowrap font-mono text-[10px] font-semibold">
      v{version}
    </Badge>
  );
}

const ETIQUETAS_RIESGO: Record<string, string> = {
  bajo: 'Bajo',
  medio: 'Medio',
  alto: 'Alto',
  critico: 'Crítico',
};

const CLASES_RIESGO: Record<string, string> = {
  bajo: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  medio: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  alto: 'border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-400',
  critico: 'border-destructive/50 bg-destructive/15 text-destructive',
};

export function BadgeRiesgo({ riesgo }: { riesgo: string }) {
  const critico = riesgo === 'critico' || riesgo === 'alto';
  return (
    <Badge variant="outline" className={cn('whitespace-nowrap', CLASES_RIESGO[riesgo])}>
      {critico ? <AlertTriangle className="mr-1 h-3 w-3" /> : null}
      {ETIQUETAS_RIESGO[riesgo] ?? riesgo}
    </Badge>
  );
}

export function BadgeAmbiente({ ambiente, esProductivo }: { ambiente: string; esProductivo: boolean }) {
  if (esProductivo) {
    return (
      <Badge variant="outline" className="border-destructive/50 bg-destructive/10 font-semibold text-destructive">
        PRODUCTIVO
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="whitespace-nowrap text-muted-foreground">
      {ambiente}
    </Badge>
  );
}

export function etiquetaTipoCambio(tipo: string): string {
  const mapa: Record<string, string> = {
    datos: 'Datos',
    esquema: 'Esquema',
    procedimiento: 'Procedimiento',
    consulta: 'Consulta',
    mixta: 'Mixta',
  };
  return mapa[tipo] ?? tipo;
}
