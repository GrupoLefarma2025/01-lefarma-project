import { useEffect, useState, type FormEvent } from 'react';
import { BookOpen, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { buscarConocimiento, mensajeErrorSql, obtenerConocimiento } from '../services/sqlApi';
import type { SqlConocimiento, SqlConocimientoResumen } from '../types';
import { formatearFecha } from './sqlUi';

interface Resultados {
  clave: string;
  items: SqlConocimientoResumen[];
}

interface Detalle {
  id: number;
  ficha: SqlConocimiento | null;
}

function nombreObjeto(c: { baseDatos: string; esquema: string; objeto: string }): string {
  return [c.baseDatos, c.esquema, c.objeto].filter(Boolean).join('.');
}

export function ConocimientoPanel() {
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

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Conocimiento general de las bases: lo registran los agentes con el MCP sql-lefarma y lo ve cualquiera con acceso
        a SQL. Cada cambio guarda una versión con su autor.
      </p>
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

        <div className="min-h-40 rounded-md border p-3">
          {seleccion === null ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <BookOpen className="h-6 w-6" />
              Elige una ficha para ver su contenido y sus versiones.
            </div>
          ) : cargandoDetalle ? (
            <Loader2 className="mx-auto my-10 h-5 w-5 animate-spin text-muted-foreground" />
          ) : ficha ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{ficha.tipo}</Badge>
                <span className="font-mono text-xs">{nombreObjeto(ficha)}</span>
                <span className="text-xs text-muted-foreground">
                  v{ficha.version} · {formatearFecha(ficha.fechaModificacion)}
                </span>
              </div>
              <p className="text-sm font-semibold">{ficha.titulo}</p>
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{ficha.contenido}</pre>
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
                        <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap">{v.contenido}</pre>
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
      </div>
    </div>
  );
}
