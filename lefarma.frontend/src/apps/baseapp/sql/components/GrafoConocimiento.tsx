import { useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph2D, { type ForceGraphMethods, type LinkObject, type NodeObject } from 'react-force-graph-2d';
import { Loader2, Maximize2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { mensajeErrorSql, obtenerGrafoConocimiento } from '../services/sqlApi';
import type { SqlConocimientoGrafo } from '../types';

interface NodoGrafo {
  id: number;
  tipo: string;
  base: string;
  nombre: string;
  titulo: string;
  grado: number;
  busqueda: string;
}

interface EnlaceGrafo {
  tipo: string;
  automatica: boolean;
  motivo: string | null;
}

type Nodo = NodeObject<NodoGrafo>;
type Enlace = LinkObject<NodoGrafo, EnlaceGrafo>;

const TODAS = '__todas__';
const ACENTO = '#eb6c36';
const COLORES: Record<string, string> = {
  tabla: '#3b82f6',
  vista: '#06b6d4',
  procedimiento: '#8b5cf6',
  funcion: '#d946ef',
  job: '#f59e0b',
  tema: '#eb6c36',
  nota: '#10b981',
  referencia: '#64748b',
};

function colorDe(tipo: string, alfa: number): string {
  const hex = COLORES[tipo] ?? '#94a3b8';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alfa})`;
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function idDe(extremo: Enlace['source']): number {
  return typeof extremo === 'object' && extremo !== null ? Number(extremo.id) : Number(extremo);
}

interface GrafoConocimientoProps {
  seleccion: number | null;
  onSeleccionar: (id: number) => void;
}

export function GrafoConocimiento({ seleccion, onSeleccionar }: GrafoConocimientoProps) {
  const contenedor = useRef<HTMLDivElement>(null);
  const grafoRef = useRef<ForceGraphMethods<Nodo, Enlace> | undefined>(undefined);
  const ajustado = useRef(false);
  const [datos, setDatos] = useState<SqlConocimientoGrafo | null>(null);
  const [tamano, setTamano] = useState({ ancho: 600, alto: 500 });
  const [base, setBase] = useState(TODAS);
  const [texto, setTexto] = useState('');
  const [conHuerfanos, setConHuerfanos] = useState(true);
  const [encima, setEncima] = useState<number | null>(null);

  useEffect(() => {
    let vigente = true;
    obtenerGrafoConocimiento()
      .then((grafo) => {
        if (vigente) setDatos(grafo);
      })
      .catch((error: unknown) => {
        if (!vigente) return;
        toast.error(mensajeErrorSql(error));
        setDatos({ nodos: [], enlaces: [] });
      });
    return () => {
      vigente = false;
    };
  }, []);

  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => {
      setTamano({ ancho: Math.floor(entrada.contentRect.width), alto: Math.floor(entrada.contentRect.height) });
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  const bases = useMemo(
    () => Array.from(new Set((datos?.nodos ?? []).map((n) => n.baseDatos).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es')),
    [datos],
  );

  const grafo = useMemo(() => {
    const nodos = (datos?.nodos ?? [])
      .filter((n) => base === TODAS || n.baseDatos === base)
      .filter((n) => conHuerfanos || n.grado > 0)
      .map<Nodo>((n) => {
        const nombre = [n.esquema, n.objeto].filter(Boolean).join('.');
        return {
          id: n.idConocimiento,
          tipo: n.tipo,
          base: n.baseDatos,
          nombre,
          titulo: n.titulo,
          grado: n.grado,
          busqueda: normalizar(`${n.baseDatos} ${nombre} ${n.titulo}`),
        };
      });
    const visibles = new Set(nodos.map((n) => n.id));
    const enlaces = (datos?.enlaces ?? [])
      .filter((e) => visibles.has(e.origen) && visibles.has(e.destino))
      .map<Enlace>((e) => ({ source: e.origen, target: e.destino, tipo: e.tipo, automatica: e.automatica, motivo: e.motivo }));
    return { nodes: nodos, links: enlaces };
  }, [datos, base, conHuerfanos]);

  const vecinos = useMemo(() => {
    const foco = encima ?? seleccion;
    const conjunto = new Set<number>();
    if (foco === null) return conjunto;
    conjunto.add(foco);
    for (const e of datos?.enlaces ?? []) {
      if (e.origen === foco) conjunto.add(e.destino);
      if (e.destino === foco) conjunto.add(e.origen);
    }
    return conjunto;
  }, [datos, encima, seleccion]);

  const coincidencias = useMemo(() => {
    const terminos = normalizar(texto).split(/\s+/).filter(Boolean);
    if (terminos.length === 0) return null;
    return new Set(grafo.nodes.filter((n) => terminos.every((t) => n.busqueda.includes(t))).map((n) => n.id as number));
  }, [grafo, texto]);

  const resumen = useMemo(() => {
    const enlaces = datos?.enlaces ?? [];
    const nodos = datos?.nodos ?? [];
    return {
      fichas: nodos.length,
      manuales: enlaces.filter((e) => !e.automatica).length,
      automaticas: enlaces.filter((e) => e.automatica).length,
      sinConexion: nodos.filter((n) => n.grado === 0).length,
    };
  }, [datos]);

  const resaltado = (id: number) => {
    if (coincidencias) return coincidencias.has(id);
    if (vecinos.size > 0) return vecinos.has(id);
    return true;
  };

  const enfocar = (nodo: Nodo) => {
    onSeleccionar(Number(nodo.id));
    if (nodo.x !== undefined && nodo.y !== undefined) {
      grafoRef.current?.centerAt(nodo.x, nodo.y, 600);
      grafoRef.current?.zoom(4, 600);
    }
  };

  const irAPrimera = () => {
    if (!coincidencias || coincidencias.size === 0) return;
    const primera = grafo.nodes.find((n) => coincidencias.has(n.id as number));
    if (primera) enfocar(primera);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="relative min-w-56 flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            irAPrimera();
          }}
        >
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Resaltar tabla, procedimiento o tema (Enter para ir)"
            className="pl-8"
          />
        </form>
        <Select value={base} onValueChange={setBase}>
          <SelectTrigger className="w-52">
            <SelectValue placeholder="Base" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODAS}>Base: todas</SelectItem>
            {bases.map((b) => (
              <SelectItem key={b} value={b}>
                {b}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={conHuerfanos} onCheckedChange={(v) => setConHuerfanos(v === true)} />
          Sin conexión
        </label>
        <Button type="button" variant="outline" size="sm" onClick={() => grafoRef.current?.zoomToFit(400, 40)}>
          <Maximize2 className="mr-1 h-3.5 w-3.5" /> Ajustar
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>
          {resumen.fichas} fichas · {resumen.manuales} conexiones manuales · {resumen.automaticas} menciones ·{' '}
          <strong className="text-foreground">{resumen.sinConexion} sin conexión</strong>
        </span>
        <span className="flex-1" />
        {Object.keys(COLORES).map((tipo) => (
          <span key={tipo} className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORES[tipo] }} />
            {tipo}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span className="h-0.5 w-4" style={{ backgroundColor: ACENTO }} /> manual
        </span>
        <span className="flex items-center gap-1">
          <span className="h-px w-4 bg-slate-400" /> menciona
        </span>
      </div>

      <div ref={contenedor} className="relative h-[65vh] overflow-hidden rounded-md border bg-slate-950">
        {datos === null ? (
          <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin" /> Armando el grafo…
          </div>
        ) : (
          <ForceGraph2D<NodoGrafo, EnlaceGrafo>
            ref={grafoRef}
            graphData={grafo}
            width={tamano.ancho}
            height={tamano.alto}
            backgroundColor="#020617"
            nodeRelSize={3}
            nodeVal={(n) => 1 + Math.sqrt(n.grado) * 1.6}
            nodeColor={(n) => {
              const id = n.id as number;
              if (id === seleccion) return ACENTO;
              const alfa = resaltado(id) ? (n.grado === 0 ? 0.55 : 0.95) : 0.12;
              return colorDe(n.tipo, alfa);
            }}
            nodeLabel={(n) =>
              `<div style="font-size:12px"><b>${escaparHtml(n.nombre)}</b><br/>${escaparHtml(n.tipo)}${n.base ? ` · ${escaparHtml(n.base)}` : ''}<br/>${escaparHtml(n.titulo)}</div>`
            }
            nodeCanvasObjectMode={() => 'after'}
            nodeCanvasObject={(n, ctx, escala) => {
              const id = n.id as number;
              const visible = id === seleccion || id === encima || (coincidencias?.has(id) ?? false) || (escala > 3.5 && resaltado(id));
              if (!visible || n.x === undefined || n.y === undefined) return;
              const tamanoLetra = 11 / escala;
              ctx.font = `${tamanoLetra}px Geist, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'top';
              ctx.fillStyle = 'rgba(226, 232, 240, 0.95)';
              ctx.fillText(n.nombre, n.x, n.y + 5 + Math.sqrt(n.grado));
            }}
            linkColor={(e) => {
              const activo = vecinos.size === 0 || (vecinos.has(idDe(e.source)) && vecinos.has(idDe(e.target)));
              if (e.automatica) return activo ? 'rgba(148, 163, 184, 0.35)' : 'rgba(148, 163, 184, 0.06)';
              return activo ? 'rgba(235, 108, 54, 0.9)' : 'rgba(235, 108, 54, 0.15)';
            }}
            linkWidth={(e) => (e.automatica ? 0.5 : 1.4)}
            linkDirectionalArrowLength={(e) => (e.automatica ? 0 : 3)}
            linkDirectionalArrowRelPos={1}
            linkLabel={(e) => escaparHtml(e.automatica ? 'menciona' : `${e.tipo}${e.motivo ? `: ${e.motivo}` : ''}`)}
            cooldownTicks={250}
            onEngineStop={() => {
              if (ajustado.current) return;
              ajustado.current = true;
              grafoRef.current?.zoomToFit(400, 40);
            }}
            onNodeHover={(n) => setEncima(n ? Number(n.id) : null)}
            onNodeClick={(n) => enfocar(n)}
          />
        )}
      </div>
    </div>
  );
}
