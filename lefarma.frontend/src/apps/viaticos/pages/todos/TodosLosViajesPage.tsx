import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuthStore } from '@/shared/auth/authStore';
import { toApiError } from '@/utils/errors';
import { solicitudesApi } from '../../services/solicitudes.api';
import type { PaginaSolicitudes, Solicitud } from '../../types/solicitud.types';
import { VistaDetalle } from '../mis-viajes/MisViajesPage';
import { SolicitudesViajeTable, type FiltrosTablaViajes } from '../mis-viajes/SolicitudesViajeTable';
import {
  ETIQUETA_PERIODO,
  leerDatosViaje,
  rangoDelFiltro,
  type FilaViaje,
  type FiltroPeriodo,
} from '../mis-viajes/viajes.helpers';

const RETARDO_BUSQUEDA_MS = 350;

export function TodosLosViajesPage({ hoy }: { hoy?: Date }) {
  usePageTitle('Todos los viajes', 'Viáticos');
  const miId = useAuthStore((s) => s.user?.id);
  const miNombre = useAuthStore((s) => s.user?.nombre);

  const [pagina, setPagina] = useState({ pageIndex: 0, pageSize: 10 });
  const [filtros, setFiltros] = useState<FiltrosTablaViajes>({ buscar: '', transporte: 'todos', estado: 'todos' });
  const [busqueda, setBusqueda] = useState('');
  const [periodo, setPeriodo] = useState<FiltroPeriodo>('todo');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [resultado, setResultado] = useState<PaginaSolicitudes | null>(null);
  const [respuesta, setRespuesta] = useState<{ clave: string; error: string | null } | null>(null);
  const [viendoId, setViendoId] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<Solicitud | null>(null);
  const detallePedido = useRef<number | null>(null);

  const rango = rangoDelFiltro(periodo, hoy ?? new Date(), desde, hasta);
  const inicio = periodo === 'personalizado' ? desde : rango?.inicio;
  const fin = periodo === 'personalizado' ? hasta : rango?.fin;
  const { transporte, estado } = filtros;
  const clave = JSON.stringify([pagina, busqueda, estado, transporte, inicio, fin, recarga]);
  const cargando = respuesta?.clave !== clave;
  const error = cargando ? null : respuesta.error;

  const volverAlInicio = () => setPagina((actual) => ({ ...actual, pageIndex: 0 }));

  useEffect(() => {
    const texto = filtros.buscar.trim();
    if (texto === busqueda) return;
    const espera = window.setTimeout(() => {
      setBusqueda(texto);
      volverAlInicio();
    }, RETARDO_BUSQUEDA_MS);
    return () => window.clearTimeout(espera);
  }, [filtros.buscar, busqueda]);

  useEffect(() => {
    const control = new AbortController();
    const terminar = (falla: string | null) => setRespuesta({ clave, error: falla });
    solicitudesApi
      .todas(
        {
          pagina: pagina.pageIndex + 1,
          tamano: pagina.pageSize,
          buscar: busqueda || undefined,
          estado: estado === 'todos' ? undefined : estado,
          transporte: transporte === 'todos' ? undefined : transporte,
          desde: inicio || undefined,
          hasta: fin || undefined,
        },
        control.signal,
      )
      .then((res) => {
        if (control.signal.aborted) return;
        if (!res.data.success || !res.data.data) {
          terminar(res.data.message ?? 'No se pudieron cargar los viajes.');
          return;
        }
        const recibida = res.data.data;
        setResultado(recibida);
        terminar(null);
        if (recibida.items.length === 0 && recibida.totalCount > 0) {
          setPagina((actual) => ({ ...actual, pageIndex: Math.max(0, recibida.totalPages - 1) }));
        }
      })
      .catch((falla: unknown) => {
        if (!control.signal.aborted) terminar(toApiError(falla).message || 'No se pudieron cargar los viajes.');
      });
    return () => control.abort();
  }, [clave, pagina, busqueda, estado, transporte, inicio, fin]);

  const filas = useMemo<FilaViaje[]>(
    () => (resultado?.items ?? []).map((solicitud) => ({ solicitud, resumen: leerDatosViaje(solicitud.datos) })),
    [resultado],
  );

  const cambiarFiltros = (nuevos: FiltrosTablaViajes) => {
    setFiltros(nuevos);
    if (nuevos.transporte !== transporte || nuevos.estado !== estado) volverAlInicio();
  };

  const cerrarDetalle = () => {
    detallePedido.current = null;
    setViendoId(null);
    setDetalle(null);
  };

  const verDetalle = useCallback(async (id: number) => {
    detallePedido.current = id;
    setViendoId(id);
    setDetalle(null);
    try {
      const res = await solicitudesApi.detalle(id);
      if (detallePedido.current !== id) return;
      if (res.data.success && res.data.data) {
        setDetalle(res.data.data);
        return;
      }
      toast.error(res.data.message ?? 'No se pudo cargar el detalle.');
    } catch (falla: unknown) {
      if (detallePedido.current !== id) return;
      toast.error(toApiError(falla).message || 'No se pudo cargar el detalle.');
    }
    detallePedido.current = null;
    setViendoId(null);
  }, []);

  const acciones = useCallback(
    ({ solicitud }: FilaViaje) => (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5"
        data-track="viaticos.todos.ver-detalle"
        aria-label={`Ver detalle ${solicitud.folio ?? `#${solicitud.id_solicitud}`}`}
        onClick={() => { void verDetalle(solicitud.id_solicitud); }}
      >
        <Eye className="h-4 w-4" aria-hidden />
        Ver detalle
      </Button>
    ),
    [verDetalle],
  );

  return (
    <div className="space-y-4" data-testid="todos-los-viajes">
      <div className="flex flex-wrap items-end gap-3 rounded-md border bg-card px-4 py-3">
        <div className="w-full space-y-1 sm:w-72">
          <Label htmlFor="todos-periodo">Fecha de creación</Label>
          <select
            id="todos-periodo"
            className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            value={periodo}
            onChange={(e) => {
              setPeriodo(e.target.value as FiltroPeriodo);
              volverAlInicio();
            }}
          >
            {(Object.keys(ETIQUETA_PERIODO) as FiltroPeriodo[]).map((p) => (
              <option key={p} value={p}>{ETIQUETA_PERIODO[p]}</option>
            ))}
          </select>
        </div>
        {periodo === 'personalizado' ? (
          <>
            <div className="space-y-1">
              <Label htmlFor="todos-desde">Desde</Label>
              <Input
                id="todos-desde"
                type="date"
                max={hasta || undefined}
                value={desde}
                onChange={(e) => {
                  setDesde(e.target.value);
                  volverAlInicio();
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="todos-hasta">Hasta</Label>
              <Input
                id="todos-hasta"
                type="date"
                min={desde || undefined}
                value={hasta}
                onChange={(e) => {
                  setHasta(e.target.value);
                  volverAlInicio();
                }}
              />
            </div>
          </>
        ) : null}
        {rango ? (
          <p data-testid="rango-visible" className="pb-2.5 text-xs text-muted-foreground">
            Del {rango.inicio} al {rango.fin}
          </p>
        ) : null}
      </div>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

      <SolicitudesViajeTable
        filas={filas}
        cargando={cargando}
        titulo="Todos los viajes"
        tableId="viaticos.todos"
        miId={miId}
        miNombre={miNombre}
        onVerDetalle={(id) => { void verDetalle(id); }}
        onRefresh={() => setRecarga((n) => n + 1)}
        acciones={acciones}
        servidor={{
          total: resultado?.totalCount ?? 0,
          pagina,
          onPagina: setPagina,
          filtros,
          onFiltros: cambiarFiltros,
        }}
      />

      <Dialog open={viendoId !== null} onOpenChange={(abierto) => { if (!abierto) cerrarDetalle(); }}>
        <DialogContent data-testid="detalle-viaje" className="w-[90vw] max-w-[1400px]">
          <DialogHeader>
            <DialogTitle>Detalle del viaje {detalle?.folio ?? (viendoId !== null ? `#${viendoId}` : '')}</DialogTitle>
            <DialogDescription>Resumen capturado en la solicitud y, si existe, la cotización.</DialogDescription>
          </DialogHeader>
          {detalle ? (
            <VistaDetalle solicitud={detalle} onSolicitudActualizada={setDetalle} />
          ) : (
            <p role="status">Cargando detalle…</p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={cerrarDetalle}>Cerrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
