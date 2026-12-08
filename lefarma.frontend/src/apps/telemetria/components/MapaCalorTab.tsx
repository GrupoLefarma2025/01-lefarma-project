import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, MonitorPlay, MousePointer2, MousePointerClick, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { telemetriaApi } from '../services/telemetriaApi';
import type { MapaCalorResumen, MapaClicsResumen, RutaResumen } from '../types';
import { descargarCsv, numero } from '../utils';
import { MapaCalorLienzo, type PuntoCalor } from './MapaCalorLienzo';

interface Props {
  desde: Date;
  hasta: Date;
}

type Fuente = 'clics' | 'puntero';

function sinFondo(ruta: string): boolean {
  return ruta.startsWith('/configuracion') || ruta.startsWith('/login');
}

export function MapaCalorTab({ desde, hasta }: Props) {
  const [rutas, setRutas] = useState<RutaResumen[]>([]);
  const [ruta, setRuta] = useState<string>('');
  const [fuente, setFuente] = useState<Fuente>('clics');
  const [mapa, setMapa] = useState<MapaCalorResumen | null>(null);
  const [clics, setClics] = useState<MapaClicsResumen | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conFondo, setConFondo] = useState(true);
  const [escala, setEscala] = useState(1);
  const [globo, setGlobo] = useState<{ x: number; y: number; texto: string } | null>(null);
  const contenedorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let vigente = true;
    void (async () => {
      try {
        const datos = await telemetriaApi.rutas(desde, hasta);
        if (!vigente) return;
        setRutas(datos);
        setRuta(datos[0]?.ruta ?? '');
      } catch {
        if (vigente) setRutas([]);
      }
    })();
    return () => {
      vigente = false;
    };
  }, [desde, hasta]);

  const cargarMapa = useCallback(async () => {
    if (!ruta) return;
    setCargando(true);
    setError(null);
    try {
      if (fuente === 'clics') {
        const datos = await telemetriaApi.mapaClics(ruta, desde, hasta);
        setClics(datos);
        setMapa(null);
      } else {
        const datos = await telemetriaApi.mapaCalor(ruta, desde, hasta);
        setMapa(datos);
        setClics(null);
      }
    } catch {
      setMapa(null);
      setClics(null);
      setError(
        fuente === 'clics'
          ? 'No hay clics con posición registrada para esa ruta en el periodo.'
          : 'No hay movimientos del puntero para esa ruta en el periodo.',
      );
    } finally {
      setCargando(false);
    }
  }, [ruta, fuente, desde, hasta]);

  useEffect(() => {
    void cargarMapa();
  }, [cargarMapa]);

  const activo = fuente === 'clics' ? clics : mapa;

  const ancho =
    fuente === 'clics' ? (clics?.anchoVentana ?? 0) : mapa ? mapa.columnas * mapa.tamanoCelda : 0;
  const alto =
    fuente === 'clics' ? (clics?.altoVentana ?? 0) : mapa ? mapa.filas * mapa.tamanoCelda : 0;

  const puntos = useMemo<PuntoCalor[]>(() => {
    if (fuente === 'clics' && clics) {
      return clics.puntos.map((punto) => ({ x: punto.x, y: punto.y, valor: punto.clics }));
    }
    if (fuente === 'puntero' && mapa) {
      return mapa.celdas
        .map((valor, indice) => ({
          x: (indice % mapa.columnas) * mapa.tamanoCelda,
          y: Math.floor(indice / mapa.columnas) * mapa.tamanoCelda,
          valor,
        }))
        .filter((punto) => punto.valor > 0);
    }
    return [];
  }, [fuente, clics, mapa]);

  const maximo = useMemo(() => puntos.reduce((tope, punto) => Math.max(tope, punto.valor), 1), [puntos]);

  const indiceClics = useMemo(() => {
    const indice = new Map<string, number>();
    if (clics) {
      for (const punto of clics.puntos) {
        indice.set(`${punto.x}:${punto.y}`, punto.clics);
      }
    }
    return indice;
  }, [clics]);

  const conPantalla = Boolean(ancho && conFondo && !sinFondo(ruta));

  useEffect(() => {
    const elemento = contenedorRef.current;
    if (!elemento || !ancho) return;
    const ajustar = () => {
      setEscala(Math.min(1, elemento.clientWidth / ancho));
    };
    ajustar();
    if (typeof ResizeObserver === 'undefined') return;
    const observador = new ResizeObserver(ajustar);
    observador.observe(elemento);
    return () => observador.disconnect();
  }, [ancho, conPantalla]);

  const moverPuntero = (evento: React.PointerEvent<HTMLDivElement>) => {
    if (!ancho || !alto) return;
    const caja = evento.currentTarget.getBoundingClientRect();
    const x = ((evento.clientX - caja.left) / caja.width) * ancho;
    const y = ((evento.clientY - caja.top) / caja.height) * alto;

    if (fuente === 'clics' && clics) {
      let mejor = 0;
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          const celdaX = Math.floor(x / 8) * 8 + dx * 8;
          const celdaY = Math.floor(y / 8) * 8 + dy * 8;
          mejor = Math.max(mejor, indiceClics.get(`${celdaX}:${celdaY}`) ?? 0);
        }
      }
      setGlobo(mejor ? { x, y, texto: `${numero(mejor)} ${mejor === 1 ? 'clic' : 'clics'}` } : null);
      return;
    }

    if (fuente === 'puntero' && mapa) {
      const columna = Math.floor(x / mapa.tamanoCelda);
      const fila = Math.floor(y / mapa.tamanoCelda);
      if (columna < 0 || fila < 0 || columna >= mapa.columnas || fila >= mapa.filas) {
        setGlobo(null);
        return;
      }
      const valor = mapa.celdas[fila * mapa.columnas + columna] ?? 0;
      setGlobo(valor ? { x, y, texto: `${numero(valor)} movimientos` } : null);
      return;
    }

    setGlobo(null);
  };

  const detalle =
    fuente === 'clics' && clics
      ? `${numero(clics.clics)} clics · ${numero(clics.usuarios)} personas · ventana ${clics.anchoVentana}×${clics.altoVentana} px${
          clics.clicsTotales > clics.clics
            ? ` · ${numero(clics.clicsTotales - clics.clics)} en otras ventanas`
            : ''
        }`
      : fuente === 'puntero' && mapa
        ? `${numero(mapa.totalMovimientos)} movimientos · rejilla ${mapa.columnas}×${mapa.filas} de ${mapa.tamanoCelda} px · ventana de ${ancho}×${alto} px`
        : null;

  const marco = (
    <div className="relative" style={{ width: ancho, height: alto }}>
      {conPantalla && (
        <iframe
          title={`Pantalla de ${ruta}`}
          src={`${ruta}?telemetria=off`}
          width={ancho}
          height={alto}
          className="pointer-events-none absolute left-0 top-0 block border-0 bg-background"
        />
      )}
      <div
        className="absolute inset-0"
        style={{ cursor: globo ? 'crosshair' : 'default' }}
        onPointerMove={moverPuntero}
        onPointerLeave={() => setGlobo(null)}
      >
        <MapaCalorLienzo
          ancho={ancho}
          alto={alto}
          puntos={puntos}
          maximo={maximo}
          tamanoCelda={fuente === 'puntero' ? mapa?.tamanoCelda : undefined}
          mezclar={conPantalla}
          titulo={`Mapa de calor de ${ruta}`}
        />
        {globo && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[130%] whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-white shadow"
            style={{ left: globo.x, top: globo.y }}
          >
            {globo.texto}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select value={ruta} onValueChange={setRuta}>
          <SelectTrigger className="w-[320px]" aria-label="Ruta del mapa de calor">
            <SelectValue placeholder="Elige una ruta" />
          </SelectTrigger>
          <SelectContent>
            {rutas.map((item) => (
              <SelectItem key={item.ruta} value={item.ruta}>
                {item.ruta} ({numero(item.clics)} clics)
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="inline-flex rounded-md border p-0.5" role="group" aria-label="Qué se dibuja">
          <Button
            variant={fuente === 'clics' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setFuente('clics')}
            aria-pressed={fuente === 'clics'}
          >
            <MousePointerClick className="mr-2 h-4 w-4" />
            Clics
          </Button>
          <Button
            variant={fuente === 'puntero' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setFuente('puntero')}
            aria-pressed={fuente === 'puntero'}
            title="Movimiento del ratón, no clics"
          >
            <MousePointer2 className="mr-2 h-4 w-4" />
            Puntero
          </Button>
        </div>
        <Button variant="outline" size="sm" onClick={() => void cargarMapa()} disabled={cargando || !ruta}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Actualizar
        </Button>
        <Button
          variant={conFondo ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => setConFondo((actual) => !actual)}
          aria-pressed={conFondo}
          title="Superpone el calor sobre la pantalla real de esa ruta"
        >
          <MonitorPlay className="mr-2 h-4 w-4" />
          {conFondo ? 'Viendo la pantalla' : 'Ver la pantalla'}
        </Button>
        {activo && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const nombre = ruta.replace(/[^a-z0-9]+/gi, '-');
              if (clics) {
                descargarCsv(
                  `clics-${nombre}.csv`,
                  clics.elementos.map((elemento) => ({
                    elemento: elemento.elemento,
                    etiqueta: elemento.etiqueta ?? '',
                    tipo: elemento.tipoElemento,
                    clics: elemento.clics,
                    personas: elemento.usuarios,
                  })),
                );
                return;
              }
              if (mapa) {
                descargarCsv(
                  `mapa-calor-${nombre}.csv`,
                  mapa.celdas.map((valor, indice) => ({
                    celda: indice,
                    columna: indice % mapa.columnas,
                    fila: Math.floor(indice / mapa.columnas),
                    movimientos: valor,
                  })),
                );
              }
            }}
          >
            <Download className="mr-2 h-4 w-4" />
            CSV
          </Button>
        )}
        <span className="text-xs text-muted-foreground">
          {rutas.length} rutas con actividad ·{' '}
          {fuente === 'clics' && clics
            ? `${numero(clics.clics)} clics en ${numero(puntos.length)} zonas`
            : `${numero(puntos.length)} celdas con movimiento`}
        </span>
      </div>

      {error && <p className="text-sm text-amber-600">{error}</p>}

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">{ruta || 'Dónde se hace clic'}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {detalle ?? 'Elige una ruta para ver dónde se hace clic.'}
            </p>
          </div>
          {activo && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {fuente === 'clics' ? (
                <MousePointerClick className="h-4 w-4" />
              ) : (
                <MousePointer2 className="h-4 w-4" />
              )}
              <div className="flex items-end gap-1">
                <span>menos</span>
                {[0.2, 0.45, 0.7, 1].map((intensidad) => (
                  <span
                    key={intensidad}
                    className="inline-block rounded-full bg-[#eb6c36]"
                    style={{
                      width: 6 + intensidad * 10,
                      height: 6 + intensidad * 10,
                      opacity: 0.25 + intensidad * 0.75,
                    }}
                  />
                ))}
                <span>más</span>
              </div>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {cargando ? (
            <Skeleton className="h-[420px] w-full" />
          ) : activo ? (
            <div className="space-y-3">
              {conPantalla ? (
                <div
                  ref={contenedorRef}
                  className="relative overflow-hidden rounded-md border bg-muted/20"
                  style={{ height: alto * escala }}
                >
                  <div
                    className="absolute left-0 top-0"
                    style={{
                      width: ancho,
                      height: alto,
                      transform: `scale(${escala})`,
                      transformOrigin: 'top left',
                    }}
                  >
                    {marco}
                  </div>
                </div>
              ) : (
                <div ref={contenedorRef} className="max-w-full overflow-x-auto rounded-md border bg-muted/20">
                  {marco}
                </div>
              )}

              {clics && clics.elementos.length > 0 && (
                <div className="overflow-hidden rounded-md border">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                    <span>Elementos más clicados en esta ruta</span>
                    <span>Los botones del modal aparecen aquí aunque el modal no se vea en el fondo</span>
                  </div>
                  <div className="divide-y">
                    {clics.elementos.map((elemento, indice) => {
                      const proporcion = elemento.clics / Math.max(1, clics.elementos[0]?.clics ?? 1);
                      const identificador =
                        elemento.elemento &&
                        elemento.elemento !== elemento.tipoElemento &&
                        elemento.elemento !== `aria-label:${elemento.etiqueta ?? ''}`;
                      return (
                        <div
                          key={`${elemento.elemento}-${elemento.etiqueta ?? indice}`}
                          className="flex items-center gap-3 px-3 py-2"
                        >
                          <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                            {indice + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm">
                                {elemento.etiqueta || elemento.elemento || 'Sin etiqueta'}
                              </span>
                              <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
                                {elemento.tipoElemento || 'elemento'}
                              </Badge>
                            </div>
                            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-1 rounded-full bg-[#eb6c36]"
                                style={{ width: `${Math.max(3, proporcion * 100)}%` }}
                              />
                            </div>
                            {identificador && (
                              <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                                {elemento.elemento}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-medium tabular-nums">{numero(elemento.clics)}</p>
                            <p className="text-[10px] text-muted-foreground">
                              {numero(elemento.usuarios)} personas
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                {fuente === 'clics'
                  ? 'Cada mancha es un clic real, dibujado sobre la pantalla de esa ruta con la ventana que más se usó. La lista de abajo nombra el botón exacto. Los clics dentro de un modal se cuentan y se nombran ahí, aunque el modal no aparezca en el fondo porque solo existe al abrirlo. Se ubican sobre la ventana visible, no sobre el desplazamiento de la página.'
                  : 'El fondo es la pantalla real de esa ruta, dibujada al tamaño de ventana que tenía quien la usó; el calor encima marca dónde se detuvo el ratón, no dónde miró la persona. Si el diseño cambió dentro del periodo, las zonas viejas no coinciden.'}
                {sinFondo(ruta) ? ' Esta ruta se muestra solo como rejilla.' : ''}
              </p>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {!ruta
                ? 'Sin rutas con actividad en el periodo.'
                : fuente === 'clics'
                  ? 'Sin clics con posición para esa ruta en el periodo.'
                  : 'Sin movimientos del puntero para esa ruta en el periodo.'}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
