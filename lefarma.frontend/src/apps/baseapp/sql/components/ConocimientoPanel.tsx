import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { ArrowLeft, ArrowRight, BookOpen, List, Loader2, Network, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { buscarConocimiento, mensajeErrorSql, obtenerConocimiento } from '../services/sqlApi';
import type { SqlConocimiento, SqlConocimientoRelacion, SqlConocimientoResumen } from '../types';
import { formatearFecha } from './sqlUi';

interface Resultados {
  clave: string;
  items: SqlConocimientoResumen[];
}

interface Detalle {
  id: number;
  ficha: SqlConocimiento | null;
}

type Vista = 'lista' | 'grafo';

const GrafoConocimiento = lazy(() => import('./GrafoConocimiento').then((m) => ({ default: m.GrafoConocimiento })));

function nombreObjeto(c: { baseDatos: string; esquema: string; objeto: string }): string {
  return [c.baseDatos, c.esquema, c.objeto].filter(Boolean).join('.');
}

function Markdown({ texto, className }: { texto: string; className?: string }) {
  const html = DOMPurify.sanitize(marked.parse(texto, { async: false }) as string);
  return (
    <div
      className={cn(
        'prose prose-sm max-w-none break-words rounded bg-muted/40 p-2 text-xs',
        'prose-code:before:content-none prose-code:after:content-none',
        '[&_h1]:my-1 [&_h1]:text-base [&_h2]:my-1 [&_h2]:text-sm [&_h3]:my-1 [&_h3]:text-xs',
        '[&_p]:my-1 [&_ul]:my-1 [&_ul]:pl-4 [&_ol]:my-1 [&_ol]:pl-4 [&_li]:my-0.5',
        '[&_code]:rounded [&_code]:bg-background [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[11px]',
        '[&_pre]:my-1 [&_pre]:overflow-auto [&_pre]:rounded [&_pre]:bg-background [&_pre]:p-2',
        '[&_pre_code]:bg-transparent [&_pre_code]:p-0',
        className,
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function Relaciones({ relaciones, onAbrir }: { relaciones: SqlConocimientoRelacion[]; onAbrir: (id: number) => void }) {
  const manuales = relaciones.filter((r) => !r.automatica);
  const menciones = relaciones.filter((r) => r.automatica);
  if (relaciones.length === 0) {
    return (
      <p className="rounded border border-dashed p-2 text-xs text-muted-foreground">
        Sin conexiones. Un agente puede enlazarla con sql_link_knowledge, o se conecta sola cuando otra ficha la menciona.
      </p>
    );
  }
  const fila = (r: SqlConocimientoRelacion) => (
    <button
      key={`${r.automatica ? 'a' : r.idRelacion}-${r.direccion}-${r.ficha.idConocimiento}`}
      type="button"
      onClick={() => onAbrir(r.ficha.idConocimiento)}
      className="flex w-full items-start gap-2 rounded border px-2 py-1.5 text-left text-xs hover:bg-muted/50"
      title={r.motivo ?? undefined}
    >
      {r.direccion === 'sale' ? (
        <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      ) : (
        <ArrowLeft className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge variant={r.automatica ? 'secondary' : 'outline'} className="px-1.5 py-0 text-[10px]">
            {r.automatica ? 'menciona' : r.tipo}
          </Badge>
          <span className="truncate font-mono">{nombreObjeto(r.ficha)}</span>
        </span>
        <span className="block truncate text-muted-foreground">{r.ficha.titulo}</span>
        {r.motivo ? <span className="block italic text-muted-foreground">{r.motivo}</span> : null}
      </span>
      {r.idRelacion ? <span className="shrink-0 text-muted-foreground">#{r.idRelacion}</span> : null}
    </button>
  );
  return (
    <div className="space-y-2 text-xs">
      {manuales.length > 0 ? (
        <div className="space-y-1">
          <p className="font-semibold">Conexiones ({manuales.length})</p>
          {manuales.map(fila)}
        </div>
      ) : null}
      {menciones.length > 0 ? (
        <div className="space-y-1">
          <p className="font-semibold">Menciones ({menciones.length})</p>
          {menciones.map(fila)}
        </div>
      ) : null}
    </div>
  );
}

export function ConocimientoPanel() {
  const [vista, setVista] = useState<Vista>('lista');
  const [texto, setTexto] = useState('');
  const [baseTexto, setBaseTexto] = useState('');
  const [filtro, setFiltro] = useState({ q: '', baseDatos: '' });
  const [resultados, setResultados] = useState<Resultados | null>(null);
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<Detalle | null>(null);

  const clave = `${filtro.q}|${filtro.baseDatos}`;
  const cargando = resultados?.clave !== clave;
  const cargandoDetalle = seleccion !== null && detalle?.id !== seleccion;

  useEffect(() => {
    let vigente = true;
    buscarConocimiento(filtro.q, filtro.baseDatos)
      .then((items) => {
        if (vigente) setResultados({ clave, items });
      })
      .catch((error: unknown) => {
        if (!vigente) return;
        toast.error(mensajeErrorSql(error));
        setResultados({ clave, items: [] });
      });
    return () => {
      vigente = false;
    };
  }, [clave, filtro]);

  useEffect(() => {
    if (seleccion === null) return;
    let vigente = true;
    obtenerConocimiento(seleccion)
      .then((ficha) => {
        if (vigente) setDetalle({ id: seleccion, ficha });
      })
      .catch((error: unknown) => {
        if (!vigente) return;
        toast.error(mensajeErrorSql(error));
        setDetalle({ id: seleccion, ficha: null });
      });
    return () => {
      vigente = false;
    };
  }, [seleccion]);

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    setFiltro({ q: texto, baseDatos: baseTexto });
  };

  const items = resultados?.items ?? [];
  const ficha = detalle?.id === seleccion ? detalle.ficha : null;

  const panelFicha = (
    <div className="min-h-40 rounded-md border p-3">
      {seleccion === null ? (
        <div className="flex h-full flex-col items-center justify-center gap-2 py-10 text-center text-sm text-muted-foreground">
          <BookOpen className="h-6 w-6" />
          {vista === 'grafo'
            ? 'Haz clic en un punto del grafo para ver la ficha y sus conexiones.'
            : 'Elige una ficha para ver su contenido, sus conexiones y sus versiones.'}
        </div>
      ) : cargandoDetalle ? (
        <Loader2 className="mx-auto my-10 h-5 w-5 animate-spin text-muted-foreground" />
      ) : ficha ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{ficha.tipo}</Badge>
            <span className="font-mono text-xs">{nombreObjeto(ficha)}</span>
            <span className="text-xs text-muted-foreground">
              #{ficha.idConocimiento} · v{ficha.version} · {formatearFecha(ficha.fechaModificacion)}
            </span>
          </div>
          <p className="text-sm font-semibold">{ficha.titulo}</p>
          <Markdown texto={ficha.contenido} className="max-h-80 overflow-auto" />
          <Relaciones relaciones={ficha.relaciones ?? []} onAbrir={setSeleccion} />
          {ficha.versiones.length > 1 ? (
            <details className="text-xs">
              <summary className="cursor-pointer font-semibold">Versiones ({ficha.versiones.length})</summary>
              <div className="mt-2 space-y-2">
                {ficha.versiones.map((v) => (
                  <div key={v.numero} className="rounded border p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">v{v.numero}</span>
                      <Badge variant={v.origen === 'descartada' ? 'destructive' : 'secondary'}>{v.origen}</Badge>
                      <span className="text-muted-foreground">
                        {formatearFecha(v.fechaCreacion)}
                        {v.idUsuario ? ` · usuario ${v.idUsuario}` : ''}
                      </span>
                    </div>
                    {v.nota ? <p className="mt-1 italic">{v.nota}</p> : null}
                    <Markdown texto={v.contenido} className="mt-1 max-h-48 overflow-auto" />
                  </div>
                ))}
              </div>
            </details>
          ) : null}
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-muted-foreground">No se pudo cargar la ficha.</p>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-64 flex-1 text-xs text-muted-foreground">
          Conocimiento general de las bases: lo registran los agentes con el MCP sql-lefarma y lo ve cualquiera con acceso
          a SQL. Cada cambio guarda una versión con su autor.
        </p>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={vista}
          onValueChange={(v) => {
            if (v) setVista(v as Vista);
          }}
        >
          <ToggleGroupItem value="lista" aria-label="Ver lista">
            <List className="mr-1 h-4 w-4" /> Lista
          </ToggleGroupItem>
          <ToggleGroupItem value="grafo" aria-label="Ver grafo">
            <Network className="mr-1 h-4 w-4" /> Grafo
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {vista === 'grafo' ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Suspense fallback={<Loader2 className="mx-auto my-20 h-6 w-6 animate-spin text-muted-foreground" />}>
            <GrafoConocimiento seleccion={seleccion} onSeleccionar={setSeleccion} />
          </Suspense>
          <div className="max-h-[75vh] overflow-y-auto">{panelFicha}</div>
        </div>
      ) : (
        <>
          <form onSubmit={enviar} className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-64 flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Tabla, columna, procedimiento o tema"
                className="pl-8"
              />
            </div>
            <Input
              value={baseTexto}
              onChange={(e) => setBaseTexto(e.target.value)}
              placeholder="Base de datos (opcional)"
              className="w-56"
            />
            <Button type="submit" variant="outline">Buscar</Button>
            {cargando ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
          </form>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
              {!cargando && items.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Sin resultados.</p>
              ) : null}
              {items.map((c) => (
                <button
                  key={c.idConocimiento}
                  type="button"
                  onClick={() => setSeleccion(c.idConocimiento)}
                  className={`w-full rounded-md border px-3 py-2 text-left hover:bg-muted/50 ${seleccion === c.idConocimiento ? 'border-primary bg-muted/50' : ''}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{c.tipo}</Badge>
                    <span className="min-w-0 flex-1 truncate font-mono text-xs">{nombreObjeto(c)}</span>
                    <span className="text-xs text-muted-foreground">v{c.version}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium">{c.titulo}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{c.extracto}</p>
                </button>
              ))}
            </div>
            {panelFicha}
          </div>
        </>
      )}
    </div>
  );
}
