import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronRight, Loader2, Search, X } from 'lucide-react';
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

const LIMITE_INICIAL = 10;

export function HistorialPanel({ fuente = {}, nombres }: HistorialPanelProps) {
  const [texto, setTexto] = useState('');
  const [buscar, setBuscar] = useState('');
  const [abierto, setAbierto] = useState<string | null>(null);
  const [datos, setDatos] = useState<DatosHistorial | null>(null);
  const [limite, setLimite] = useState(LIMITE_INICIAL);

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

  useEffect(() => {
    const espera = setTimeout(() => setBuscar(texto.trim()), 350);
    return () => clearTimeout(espera);
  }, [texto]);

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    setBuscar(texto.trim());
    setLimite(LIMITE_INICIAL);
  };

  const alternar = (id: string) => setAbierto((actual) => (actual === id ? null : id));
  const consultas = datos?.consultas ?? [];
  const bitacora = datos?.bitacora ?? [];
  const consultasVisibles = consultas.slice(0, limite);
  const bitacoraVisible = bitacora.slice(0, limite);

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-3 px-2 pb-2 pt-6">
        <h3 className="text-xl font-semibold tracking-tight">¿Qué consulta buscas?</h3>
        <form onSubmit={enviar} className="relative w-full max-w-2xl">
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setLimite(LIMITE_INICIAL);
            }}
            placeholder="saldo de proveedores, facturas canceladas, dbo.Pedidos…"
            className="h-12 rounded-full pl-12 pr-12 text-base shadow-sm"
          />
          {cargando ? (
            <Loader2 className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-muted-foreground" />
          ) : texto ? (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={() => {
                setTexto('');
                setBuscar('');
                setLimite(LIMITE_INICIAL);
              }}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </form>
        <p className="text-center text-xs text-muted-foreground">
          {buscar
            ? `${consultas.length + bitacora.length} resultados para «${buscar}», del más parecido al menos parecido.`
            : 'Busca por título, propósito, tabla, base o el SQL. No importan acentos, plurales ni el orden de las palabras.'}
        </p>
      </div>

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
          {consultasVisibles.map((c) => {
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
          {consultas.length > limite ? (
            <div className="flex justify-center pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setLimite((actual) => actual + LIMITE_INICIAL)}>
                <ChevronDown className="mr-1 h-3.5 w-3.5" />
                Ver más ({consultas.length - limite} restantes)
              </Button>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="bitacora" className="space-y-2">
          {!cargando && bitacora.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Todavía no hay eventos en el historial.</p>
          ) : null}
          {bitacoraVisible.map((b) => {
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
          {bitacora.length > limite ? (
            <div className="flex justify-center pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setLimite((actual) => actual + LIMITE_INICIAL)}>
                <ChevronDown className="mr-1 h-3.5 w-3.5" />
                Ver más ({bitacora.length - limite} restantes)
              </Button>
            </div>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
