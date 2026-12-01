import { useEffect, useId, useMemo, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface DataTableComboBoxOption {
  value: string;
  label: string;
}

type CargadorOpciones = (signal: AbortSignal) => Promise<readonly DataTableComboBoxOption[]>;

interface DataTableComboBoxBaseProps {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  refreshKey?: unknown;
}

export type DataTableComboBoxProps = DataTableComboBoxBaseProps &
  (
    | {
        options: readonly DataTableComboBoxOption[];
        loadOptions?: never;
      }
    | {
        options?: never;
        loadOptions: CargadorOpciones;
      }
  );

interface EstadoCarga {
  loadOptions: CargadorOpciones | undefined;
  refreshKey: unknown;
  opciones: readonly DataTableComboBoxOption[];
  error: string | null;
  completada: boolean;
}

function validarOpciones(
  opciones: readonly DataTableComboBoxOption[]
): readonly DataTableComboBoxOption[] {
  if (!Array.isArray(opciones)) throw new Error('Opciones inválidas');

  const valores = new Set<string>();
  for (const opcion of opciones) {
    if (
      !opcion ||
      typeof opcion.value !== 'string' ||
      opcion.value.trim() === '' ||
      typeof opcion.label !== 'string' ||
      opcion.label.trim() === '' ||
      valores.has(opcion.value)
    ) {
      throw new Error('Opciones inválidas');
    }
    valores.add(opcion.value);
  }

  return opciones;
}

function esCancelacion(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidato = error as { name?: string; code?: string };
  return (
    candidato.name === 'AbortError' ||
    candidato.name === 'CanceledError' ||
    candidato.code === 'ERR_CANCELED'
  );
}

export function DataTableComboBox(props: DataTableComboBoxProps) {
  const {
    label,
    value,
    onValueChange,
    placeholder,
    className,
    disabled = false,
    refreshKey,
  } = props;
  const triggerId = useId();
  const errorId = useId();
  const loadOptions = props.loadOptions;
  const [carga, setCarga] = useState<EstadoCarga>({
    loadOptions,
    refreshKey,
    opciones: [],
    error: null,
    completada: !loadOptions,
  });

  useEffect(() => {
    if (!loadOptions) return;

    const controller = new AbortController();

    void Promise.resolve()
      .then(() => loadOptions(controller.signal))
      .then((opciones) => {
        if (controller.signal.aborted) return;
        setCarga({
          loadOptions,
          refreshKey,
          opciones: [...validarOpciones(opciones)],
          error: null,
          completada: true,
        });
      })
      .catch((errorCarga: unknown) => {
        if (controller.signal.aborted || esCancelacion(errorCarga)) return;
        setCarga((anterior) =>
          anterior.loadOptions === loadOptions && anterior.refreshKey === refreshKey
            ? {
                ...anterior,
                error: 'No se pudieron cargar las opciones.',
                completada: true,
              }
            : anterior
        );
      });

    return () => controller.abort();
  }, [loadOptions, refreshKey]);

  const pendiente =
    Boolean(loadOptions) &&
    (!carga.completada ||
      carga.loadOptions !== loadOptions ||
      carga.refreshKey !== refreshKey);
  const cargando = Boolean(loadOptions) && pendiente;
  const error = loadOptions && !pendiente ? carga.error : null;
  const opcionesBase = props.options ?? carga.opciones;
  const opciones = useMemo(() => {
    if (cargando && opcionesBase.length === 0) return opcionesBase;
    if (!value || opcionesBase.some((opcion) => opcion.value === value)) return opcionesBase;
    return [{ value, label: value }, ...opcionesBase];
  }, [cargando, opcionesBase, value]);
  const sinOpcionesRemotas = Boolean(loadOptions) && opcionesBase.length === 0;
  const deshabilitado = disabled || cargando || (error !== null && sinOpcionesRemotas);
  const placeholderActual = cargando
    ? 'Cargando…'
    : error && sinOpcionesRemotas
      ? 'Sin opciones'
      : placeholder ?? label;

  return (
    <div className={cn('min-w-0', className)}>
      <Select value={value} onValueChange={onValueChange} disabled={deshabilitado}>
        <SelectTrigger
          id={triggerId}
          className={cn(
            'h-8 w-full rounded-full border-border/60 bg-background pl-3 pr-2 text-xs font-medium shadow-none transition-colors hover:bg-muted/40 data-[state=open]:bg-muted/60 focus:ring-2 focus:ring-ring/30 [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:opacity-60',
            error && 'border-destructive'
          )}
          aria-label={label}
          aria-busy={cargando || undefined}
          aria-describedby={error ? errorId : undefined}
        >
          <SelectValue placeholder={placeholderActual} />
        </SelectTrigger>
        <SelectContent className="rounded-xl border-border/70 shadow-xl">
          {opciones.map((opcion) => (
            <SelectItem key={opcion.value} value={opcion.value} className="rounded-lg text-xs">
              {opcion.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && (
        <p id={errorId} role="status" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
