import type { ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { LucideIcon } from 'lucide-react';
import {
  Ban,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  History,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatCurrency } from '@/utils/currency';
import type { AccionEsquema, ColumnaEsquema, FilaConsulta } from './types';

const ICONOS_ACCION: Record<string, LucideIcon> = {
  ban: Ban,
  check: Check,
  copy: Copy,
  download: Download,
  external: ExternalLink,
  eye: Eye,
  history: History,
  pencil: Pencil,
  plus: Plus,
  power: Power,
  poweroff: PowerOff,
  refresh: RefreshCw,
  'rotate-ccw': RotateCcw,
  trash: Trash2,
  x: X,
};

const FORMATO_NUMERO = new Intl.NumberFormat('es-MX');

const FORMATO_FECHA = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const FORMATO_FECHA_HORA = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export interface OpcionesColumnasDesdeEsquema<TFila> {
  rowKey: string;
  accionesEsquema?: AccionEsquema[];
  accionesPorFila?: Record<string, string[]>;
  columnasExtra?: ColumnDef<FilaConsulta, unknown>[];
  renderizar?: (idColumna: string, fila: TFila) => ReactNode;
  ejecutarAccion?: (idAccion: string, fila: TFila) => void;
  /** Botones de la página que se pintan en Acciones, antes del menú. */
  accionesExtra?: (fila: TFila) => ReactNode;
}

function esVacio(valor: unknown): boolean {
  return valor === null || valor === undefined || valor === '';
}

function textoDeValor(valor: unknown): string {
  if (esVacio(valor)) return '—';
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  return String(valor);
}

function formatearFecha(valor: unknown, conHora: boolean): string {
  if (esVacio(valor)) return '—';
  const texto = String(valor);
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(texto);
  const fecha = new Date(soloFecha ? `${texto}T00:00:00` : texto);
  if (Number.isNaN(fecha.getTime())) return texto;
  return conHora ? FORMATO_FECHA_HORA.format(fecha) : FORMATO_FECHA.format(fecha);
}

function formatearNumero(valor: unknown): string {
  if (esVacio(valor)) return '—';
  if (typeof valor === 'number') return FORMATO_NUMERO.format(valor);
  return String(valor);
}

function formatearMoneda(valor: unknown): string {
  if (esVacio(valor)) return '—';
  const numero = typeof valor === 'number' ? valor : Number(valor);
  if (Number.isNaN(numero)) return String(valor);
  return formatCurrency(numero);
}

function resumirJson(valor: unknown): string {
  if (esVacio(valor)) return '—';
  if (typeof valor === 'string') return valor;
  if (typeof valor === 'boolean' || typeof valor === 'number') return String(valor);
  try {
    const texto = JSON.stringify(valor);
    if (!texto) return '—';
    return texto.length > 72 ? `${texto.slice(0, 72)}…` : texto;
  } catch {
    return String(valor);
  }
}

function insertarColumnasExtra<TFila>(
  definidas: ColumnDef<TFila, unknown>[],
  extras: ColumnDef<FilaConsulta, unknown>[]
): void {
  const extrasPorAncla = new Map<string, ColumnDef<TFila, unknown>[]>();
  const sinAncla: ColumnDef<TFila, unknown>[] = [];

  for (const extra of extras) {
    const ancla = (extra.meta as { despuesDe?: string } | undefined)?.despuesDe;
    if (ancla) {
      const lista = extrasPorAncla.get(ancla) ?? [];
      lista.push(extra as unknown as ColumnDef<TFila, unknown>);
      extrasPorAncla.set(ancla, lista);
    } else {
      sinAncla.push(extra as unknown as ColumnDef<TFila, unknown>);
    }
  }

  const resultado: ColumnDef<TFila, unknown>[] = [...definidas];
  let pendientes = new Map(extrasPorAncla);

  while (pendientes.size > 0) {
    const colocadas = new Set<string>();
    for (const [ancla, lista] of pendientes) {
      const indice = resultado.findIndex((columna) => String(columna.id ?? '') === ancla);
      if (indice === -1) continue;
      resultado.splice(indice + 1, 0, ...lista);
      colocadas.add(ancla);
    }
    if (colocadas.size === 0) break;
    pendientes = new Map([...pendientes].filter(([ancla]) => !colocadas.has(ancla)));
  }

  for (const extrasAncla of pendientes.values()) {
    resultado.push(...extrasAncla);
  }
  resultado.push(...sinAncla);

  definidas.splice(0, definidas.length, ...resultado);
}

function valorPorTipo(tipo: ColumnaEsquema['tipo'], valor: unknown): ReactNode {
  switch (tipo) {
    case 'numero':
      return formatearNumero(valor);
    case 'moneda':
      return formatearMoneda(valor);
    case 'fecha':
      return formatearFecha(valor, false);
    case 'fechaHora':
      return formatearFecha(valor, true);
    case 'booleano':
      return textoDeValor(valor);
    case 'badge':
      return (
        <Badge variant="outline" className="whitespace-nowrap">
          {textoDeValor(valor)}
        </Badge>
      );
    case 'codigo':
      return <span className="font-mono text-xs">{textoDeValor(valor)}</span>;
    case 'json':
      return (
        <span className="font-mono text-xs" title={resumirJson(valor)}>
          {resumirJson(valor)}
        </span>
      );
    case 'texto':
    default:
      return textoDeValor(valor);
  }
}

export function columnasDesdeEsquema<TFila>(
  columnas: ColumnaEsquema[],
  opciones: OpcionesColumnasDesdeEsquema<TFila>
): ColumnDef<TFila, unknown>[] {
  const definidas: ColumnDef<TFila, unknown>[] = columnas.map((columna) => ({
    id: columna.id,
    header: columna.etiqueta,
    accessorFn: (fila) => (fila as Record<string, unknown>)[columna.id],
    enableSorting: columna.ordenable,
    cell: ({ row }) => {
      const personalizado = opciones.renderizar?.(columna.id, row.original);
      if (personalizado !== undefined) return personalizado;
      return valorPorTipo(columna.tipo, (row.original as Record<string, unknown>)[columna.id]);
    },
  }));

  if (opciones.columnasExtra?.length) {
    insertarColumnasExtra(definidas, opciones.columnasExtra);
  }

  if (!opciones.ejecutarAccion && !opciones.accionesExtra) return definidas;

  const acciones = opciones.accionesEsquema ?? [];

  definidas.push({
    id: 'acciones',
    header: () => <span className="block w-full text-right">Acciones</span>,
    enableSorting: false,
    enableHiding: false,
    cell: ({ row }) => {
      const clave = String((row.original as Record<string, unknown>)[opciones.rowKey]);
      const disponibles = (opciones.accionesPorFila?.[clave] ?? [])
        .map((id) => acciones.find((accion) => accion.id === id))
        .filter((accion): accion is AccionEsquema => Boolean(accion));

      const extra = opciones.accionesExtra?.(row.original);

      if (disponibles.length === 0 && !extra) {
        return <span className="block w-full text-right text-xs text-muted-foreground">—</span>;
      }

      return (
        <div className="flex items-center justify-end gap-1">
          {extra}
          {disponibles.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Acciones"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {disponibles.map((accion) => {
                  const Icono = ICONOS_ACCION[(accion.icono ?? '').toLowerCase()] ?? MoreHorizontal;
                  return (
                    <DropdownMenuItem
                      key={accion.id}
                      onSelect={() => opciones.ejecutarAccion?.(accion.id, row.original)}
                      className={
                        accion.variante === 'destructive'
                          ? 'text-destructive focus:text-destructive'
                          : undefined
                      }
                    >
                      <Icono className="mr-2 h-3.5 w-3.5" />
                      {accion.etiqueta}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      );
    },
  });

  return definidas;
}
