import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronRight, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { listarBitacora, listarConsultasAprendidas, mensajeErrorSql, type FuenteMemoriaSql } from '../services/sqlApi';
import type { SqlBitacoraEvento, SqlConsultaAprendida } from '../types';
import { formatearFecha } from './sqlUi';

interface HistorialPanelProps {
  fuente?: FuenteMemoriaSql;
  nombres?: Record<number, string>;
}

interface DatosHistorial {
  clave: string;
  consultas: SqlConsultaAprendida[];
  bitacora: SqlBitacoraEvento[];
}

function Usuario({ id, nombres }: { id: number; nombres?: Record<number, string> }) {
  if (!nombres) return null;
  return <Badge variant="outline">{nombres[id] ?? `Usuario ${id}`}</Badge>;
}

export function HistorialPanel({ fuente = {}, nombres }: HistorialPanelProps) {
  const [texto, setTexto] = useState('');
  const [buscar, setBuscar] = useState('');
  const [abierto, setAbierto] = useState<string | null>(null);
  const [datos, setDatos] = useState<DatosHistorial | null>(null);

  const todos = fuente.todos ?? false;
  const idUsuario = fuente.idUsuario ?? null;
  const clave = `${todos}|${idUsuario ?? ''}|${buscar}`;
  const cargando = datos?.clave !== clave;

  useEffect(() => {
    let vigente = true;
    const origen = { todos, idUsuario };
    Promise.all([listarConsultasAprendidas(buscar, origen), listarBitacora(buscar, origen)])
      .then(([consultas, bitacora]) => {
        if (vigente) setDatos({ clave, consultas, bitacora });
      })
      .catch((error: unknown) => {
        if (!vigente) return;
        toast.error(mensajeErrorSql(error));
        setDatos({ clave, consultas: [], bitacora: [] });
      });
    return () => {
      vigente = false;
    };
  }, [clave, buscar, todos, idUsuario]);

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    setBuscar(texto);
  };

  const alternar = (id: string) => setAbierto((actual) => (actual === id ? null : id));
  const consultas = datos?.consultas ?? [];
  const bitacora = datos?.bitacora ?? [];

  return (
    <div className="space-y-4">
      <form onSubmit={enviar} className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-64 flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Buscar por título, tabla, base o SQL"
            className="pl-8"
          />
        </div>
        <Button type="submit" variant="outline">Buscar</Button>
        {cargando ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
      </form>

      <Tabs defaultValue="consultas">
        <TabsList>
          <TabsTrigger value="consultas">Consultas aprendidas ({consultas.length})</TabsTrigger>
          <TabsTrigger value="bitacora">Historial ({bitacora.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="consultas" className="space-y-2">
          {!cargando && consultas.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Todavía no hay consultas aprendidas. Cada lectura SELECT (en el editor o desde el MCP) se guarda aquí sin repetirse.
            </p>
          ) : null}
          {consultas.map((c) => {
            const id = `c-${c.idConsultaAprendida}`;
            return (
              <div key={id} className="rounded-md border">
                <button
                  type="button"
                  onClick={() => alternar(id)}
                  className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left hover:bg-muted/50"
                >
                  {abierto === id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.titulo}</span>
                  <Usuario id={c.idUsuario} nombres={nombres} />
                  <Badge variant="secondary">{c.baseDatos || 'sin base'}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {c.usos} {c.usos === 1 ? 'uso' : 'usos'} · {formatearFecha(c.fechaUltimoUso)}
                  </span>
                </button>
                {abierto === id ? (
                  <div className="space-y-2 border-t px-3 py-2 text-xs">
                    {c.proposito ? <p><span className="font-semibold">Propósito:</span> {c.proposito}</p> : null}
                    {c.tablas ? <p><span className="font-semibold">Tablas:</span> {c.tablas}</p> : null}
                    {c.ultimoResultado ? <p><span className="font-semibold">Último resultado:</span> {c.ultimoResultado}</p> : null}
                    <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono">{c.sqlTexto}</pre>
                    <p className="text-muted-foreground">
                      Origen: {c.origen} · primer uso {formatearFecha(c.fechaPrimerUso)}
                    </p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </TabsContent>

        <TabsContent value="bitacora" className="space-y-2">
          {!cargando && bitacora.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Todavía no hay eventos en el historial.</p>
          ) : null}
          {bitacora.map((b) => {
            const id = `b-${b.idBitacora}`;
            return (
              <div key={id} className="rounded-md border">
                <button
                  type="button"
                  onClick={() => alternar(id)}
                  className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left hover:bg-muted/50"
                >
                  {abierto === id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  <Badge variant="outline">{b.tipo}</Badge>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{b.titulo}</span>
                  <Usuario id={b.idUsuario} nombres={nombres} />
                  {b.baseDatos ? <Badge variant="secondary">{b.baseDatos}</Badge> : null}
                  <span className="text-xs text-muted-foreground">{formatearFecha(b.fechaEvento)}</span>
                </button>
                {abierto === id ? (
                  <div className="space-y-2 border-t px-3 py-2 text-xs">
                    {b.objeto ? <p><span className="font-semibold">Objeto:</span> {b.objeto}</p> : null}
                    {b.referencia ? <p><span className="font-semibold">Referencia:</span> {b.referencia}</p> : null}
                    <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono">{b.contenido}</pre>
                  </div>
                ) : null}
              </div>
            );
          })}
        </TabsContent>
      </Tabs>
    </div>
  );
}
