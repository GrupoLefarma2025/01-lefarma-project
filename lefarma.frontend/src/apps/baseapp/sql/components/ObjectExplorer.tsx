import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  BarChart3,
  Bot,
  Boxes,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  Database,
  Eye,
  FileCode2,
  FilePlus2,
  Folder,
  Gauge,
  HardDrive,
  KeyRound,
  Link2,
  ListTree,
  Loader2,
  Lock,
  MessagesSquare,
  Network,
  PenLine,
  RadioTower,
  ScrollText,
  Server,
  Settings2,
  Shapes,
  Shield,
  Siren,
  Table2,
  Users,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { listarExplorador, mensajeErrorSql } from '../services/sqlApi';
import type { ExploradorItem, ExploradorServidor } from '../types';

export interface AperturaObjeto {
  titulo: string;
  ambito: 'base' | 'servidor';
  baseDatos?: string;
  categoria: string;
  esquema?: string;
  nombre: string;
  objectId: number | null;
  modo: 'definicion' | 'script' | 'detalle';
}

interface ObjectExplorerProps {
  idConexion: number | null;
  servidor: ExploradorServidor | null;
  baseActual: string | null;
  refresco: number;
  onSeleccionarBase: (base: string) => void;
  onAbrirItem: (apertura: AperturaObjeto) => void;
  onInsertar: (texto: string) => void;
  onNuevaConsulta: (plantilla: string) => void;
}

type TipoNodo = 'servidor' | 'grupo' | 'base' | 'categoria' | 'objeto' | 'nota';

interface NodoArbol {
  clave: string;
  etiqueta: string;
  tipo: TipoNodo;
  detalle?: string;
  ambito?: 'base' | 'servidor';
  categoria?: string;
  base?: string;
  item?: ExploradorItem;
  hijosEstaticos?: NodoArbol[];
  cargarHijos?: () => Promise<NodoArbol[]>;
}

const PLANTILLAS_CATEGORIA: Record<string, string> = {
  tablas: 'SELECT TOP (100) *\nFROM ',
  'tablas-sistema': 'SELECT TOP (100) *\nFROM ',
  vistas: 'SELECT TOP (100) *\nFROM ',
  procedimientos: "EXEC ",
  funciones: 'SELECT ',
  sinonimos: 'SELECT TOP (100) *\nFROM ',
  disparadores: 'SELECT name, type_desc\nFROM sys.triggers\nWHERE is_ms_shipped = 0\nORDER BY name;',
  secuencias: 'SELECT NEXT VALUE FOR ',
  tipos: 'SELECT ',
  esquemas: 'SELECT name\nFROM sys.schemas\nORDER BY name;',
  usuarios: 'SELECT name, type_desc, default_schema_name\nFROM sys.database_principals\nORDER BY name;',
  'roles-db': 'SELECT name\nFROM sys.database_principals\nWHERE type = \'R\'\nORDER BY name;',
  logins: 'SELECT name, type_desc, default_database_name\nFROM sys.server_principals\nORDER BY name;',
  'trabajos-agente': 'SELECT name, enabled, date_created\nFROM msdb.dbo.sysjobs\nORDER BY name;',
  'sesiones-activas': 'SELECT session_id, login_name, status, cpu_time\nFROM sys.dm_exec_sessions\nWHERE session_id > 50\nORDER BY session_id;',
};

function iconoDeNodo(nodo: NodoArbol) {
  const clase = 'h-3.5 w-3.5 shrink-0';
  if (nodo.tipo === 'servidor') return <Server className={clase} />;
  if (nodo.tipo === 'base') return <Database className={nodo.base === '' ? clase : `${clase} text-[#eb6c36]`} />;
  if (nodo.tipo === 'objeto') {
    switch (nodo.categoria) {
      case 'tablas':
      case 'tablas-sistema':
        return <Table2 className={clase} />;
      case 'vistas':
        return <Eye className={clase} />;
      case 'procedimientos':
        return <ScrollText className={clase} />;
      case 'funciones':
        return <Zap className={clase} />;
      case 'disparadores':
      case 'disparadores-servidor':
        return <Siren className={clase} />;
      case 'sinonimos':
        return <Link2 className={clase} />;
      case 'secuencias':
        return <ListTree className={clase} />;
      case 'tipos':
        return <Shapes className={clase} />;
      case 'logins':
        return <Lock className={clase} />;
      case 'roles-servidor':
      case 'roles-db':
        return <Shield className={clase} />;
      case 'usuarios':
        return <Users className={clase} />;
      case 'certificados':
        return <KeyRound className={clase} />;
      case 'almacenamiento':
        return <HardDrive className={clase} />;
      case 'query-store':
        return <BarChart3 className={clase} />;
      case 'service-broker':
        return <MessagesSquare className={clase} />;
      case 'diagramas':
        return <Network className={clase} />;
      case 'recursos-externos':
        return <Cloud className={clase} />;
      case 'sesiones-xevent':
        return <AudioWaveform className={clase} />;
      case 'trabajos-agente':
        return <Bot className={clase} />;
      case 'sesiones-activas':
        return <Activity className={clase} />;
      case 'endpoints':
        return <RadioTower className={clase} />;
      case 'auditorias':
        return <FileCode2 className={clase} />;
      case 'grupos-disponibilidad':
        return <Boxes className={clase} />;
      case 'opciones-configuracion':
        return <Settings2 className={clase} />;
      case 'servidores-vinculados':
        return <Link2 className={clase} />;
      default:
        return <FileCode2 className={clase} />;
    }
  }
  if (nodo.categoria === 'sesiones-activas') return <Gauge className={clase} />;
  return <Folder className={clase} />;
}

export const ObjectExplorer = memo(function ObjectExplorer({
  idConexion,
  servidor,
  baseActual,
  refresco,
  onSeleccionarBase,
  onAbrirItem,
  onInsertar,
  onNuevaConsulta,
}: ObjectExplorerProps) {
  const [filtro, setFiltro] = useState('');
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({ 'servidor': true });
  const [hijos, setHijos] = useState<Record<string, NodoArbol[]>>({});
  const [cargando, setCargando] = useState<Record<string, boolean>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const conexionRef = useRef(idConexion);
  conexionRef.current = idConexion;

  useEffect(() => {
    setHijos({});
    setCargando({});
    setErrores({});
    setAbiertos({ servidor: true });
  }, [refresco, idConexion]);

  const itemsANodos = (items: ExploradorItem[], categoria: string, ambito: 'base' | 'servidor', base?: string): NodoArbol[] =>
    items.map((item) => ({
      clave: `${ambito}|${base ?? ''}|${categoria}|${item.esquema ?? ''}|${item.nombre}|${item.objectId ?? ''}`,
      etiqueta: item.nombre,
      tipo: 'objeto',
      detalle: [item.esquema ? `${item.esquema}.${item.nombre}` : item.nombre, item.tipo ?? '', item.detalle ?? ''].filter(Boolean).join(' · '),
      ambito,
      categoria,
      base,
      item,
    }));

  const cargarCategoria = (categoria: string, ambito: 'base' | 'servidor', base?: string) => async (): Promise<NodoArbol[]> => {
    const id = conexionRef.current;
    if (!id) throw new Error('Elige una conexión para explorar el servidor.');
    const lista = await listarExplorador(id, ambito, categoria, base);
    if (lista.aviso) {
      toast.warning(lista.aviso);
      return [{ clave: `aviso-${categoria}-${base ?? 'srv'}`, etiqueta: lista.aviso, tipo: 'nota' }];
    }
    return itemsANodos(lista.items, categoria, ambito, base);
  };

  const nodoCategoria = (etiqueta: string, categoria: string, ambito: 'base' | 'servidor', base?: string): NodoArbol => ({
    clave: `${ambito}|${base ?? ''}|cat|${categoria}`,
    etiqueta,
    tipo: 'categoria',
    ambito,
    categoria,
    base,
    cargarHijos: cargarCategoria(categoria, ambito, base),
  });

  const raiz = useMemo<NodoArbol | null>(() => {
    if (!servidor) return null;

    const nodoBase = (base: ExploradorServidor['bases'][number]): NodoArbol => {
      const categoriasBase: NodoArbol[] = [
        nodoCategoria('Database Diagrams', 'diagramas', 'base', base.nombre),
        {
          clave: `base|${base.nombre}|tablas-grupo`,
          etiqueta: 'Tables',
          tipo: 'grupo',
          hijosEstaticos: [
            nodoCategoria('Tablas de usuario', 'tablas', 'base', base.nombre),
            nodoCategoria('System Tables', 'tablas-sistema', 'base', base.nombre),
          ],
        },
        nodoCategoria('Views', 'vistas', 'base', base.nombre),
        nodoCategoria('External Resources', 'recursos-externos', 'base', base.nombre),
        nodoCategoria('Synonyms', 'sinonimos', 'base', base.nombre),
        {
          clave: `base|${base.nombre}|programmability`,
          etiqueta: 'Programmability',
          tipo: 'grupo',
          hijosEstaticos: [
            nodoCategoria('Stored Procedures', 'procedimientos', 'base', base.nombre),
            nodoCategoria('Functions', 'funciones', 'base', base.nombre),
            nodoCategoria('Triggers', 'disparadores', 'base', base.nombre),
            nodoCategoria('Types', 'tipos', 'base', base.nombre),
            nodoCategoria('Sequences', 'secuencias', 'base', base.nombre),
          ],
        },
        nodoCategoria('Query Store', 'query-store', 'base', base.nombre),
        nodoCategoria('Service Broker', 'service-broker', 'base', base.nombre),
        nodoCategoria('Storage', 'almacenamiento', 'base', base.nombre),
        {
          clave: `base|${base.nombre}|seguridad-db`,
          etiqueta: 'Security',
          tipo: 'grupo',
          hijosEstaticos: [
            nodoCategoria('Schemas', 'esquemas', 'base', base.nombre),
            nodoCategoria('Users', 'usuarios', 'base', base.nombre),
            nodoCategoria('Database Roles', 'roles-db', 'base', base.nombre),
            nodoCategoria('Certificates', 'certificados', 'base', base.nombre),
          ],
        },
      ];
      return {
        clave: `base|${base.nombre}`,
        etiqueta: base.nombre,
        tipo: 'base',
        detalle: `${base.nombre}${base.estado ? ` · ${base.estado}` : ''}${base.esSistema ? ' · sistema' : ''}`,
        base: base.nombre,
        hijosEstaticos: categoriasBase,
      };
    };

    const basesSistema = servidor.bases.filter((base) => base.esSistema);
    const basesUsuario = servidor.bases.filter((base) => !base.esSistema);

    const nodoServidor: NodoArbol = {
      clave: 'servidor',
      etiqueta: `${servidor.servidor}:${servidor.puerto}`,
      tipo: 'servidor',
      detalle: servidor.version ? `SQL Server ${servidor.version}` : servidor.servidor,
      hijosEstaticos: [
        {
          clave: 'bases-grupo',
          etiqueta: 'Databases',
          tipo: 'grupo',
          hijosEstaticos: [
            {
              clave: 'bases-sistema',
              etiqueta: 'System Databases',
              tipo: 'grupo',
              hijosEstaticos: basesSistema.map(nodoBase),
            },
            {
              clave: 'snapshots',
              etiqueta: 'Database Snapshots',
              tipo: 'categoria',
              cargarHijos: async () => [
                { clave: 'snapshots-nota', etiqueta: 'Sin snapshots accesibles con la credencial de lectura.', tipo: 'nota' },
              ],
            },
            ...basesUsuario.map(nodoBase),
          ],
        },
        {
          clave: 'seguridad-servidor',
          etiqueta: 'Security',
          tipo: 'grupo',
          hijosEstaticos: [
            nodoCategoria('Logins', 'logins', 'servidor'),
            nodoCategoria('Server Roles', 'roles-servidor', 'servidor'),
          ],
        },
        {
          clave: 'objetos-servidor',
          etiqueta: 'Server Objects',
          tipo: 'grupo',
          hijosEstaticos: [
            nodoCategoria('Linked Servers', 'servidores-vinculados', 'servidor'),
            nodoCategoria('Endpoints', 'endpoints', 'servidor'),
            nodoCategoria('Triggers', 'disparadores-servidor', 'servidor'),
            nodoCategoria('Audits', 'auditorias', 'servidor'),
            nodoCategoria('Extended Events Sessions', 'sesiones-xevent', 'servidor'),
            nodoCategoria('Configuration Options', 'opciones-configuracion', 'servidor'),
          ],
        },
        {
          clave: 'replication',
          etiqueta: 'Replication',
          tipo: 'categoria',
          cargarHijos: async () => [
            { clave: 'replication-nota', etiqueta: 'Replicación no visible con la credencial de lectura.', tipo: 'nota' },
          ],
        },
        {
          clave: 'always-on',
          etiqueta: 'Always On High Availability',
          tipo: 'grupo',
          hijosEstaticos: [nodoCategoria('Availability Groups', 'grupos-disponibilidad', 'servidor')],
        },
        {
          clave: 'management',
          etiqueta: 'Management',
          tipo: 'grupo',
          hijosEstaticos: [nodoCategoria('Activity Monitor · Sesiones activas', 'sesiones-activas', 'servidor')],
        },
        {
          clave: 'ssis',
          etiqueta: 'Integration Services Catalogs',
          tipo: 'categoria',
          cargarHijos: async () => [
            { clave: 'ssis-nota', etiqueta: 'Catálogos SSIS no incluidos en la credencial de lectura.', tipo: 'nota' },
          ],
        },
        {
          clave: 'agente',
          etiqueta: 'SQL Server Agent',
          tipo: 'grupo',
          hijosEstaticos: [nodoCategoria('Jobs', 'trabajos-agente', 'servidor')],
        },
        {
          clave: 'xevent',
          etiqueta: 'XEvent Profiler',
          tipo: 'grupo',
          hijosEstaticos: [nodoCategoria('Sesiones XEvents', 'sesiones-xevent', 'servidor')],
        },
      ],
    };
    return nodoServidor;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servidor, refresco, idConexion]);

  const alternar = async (nodo: NodoArbol) => {
    const estaAbierto = abiertos[nodo.clave] === true;
    setAbiertos((previo) => ({ ...previo, [nodo.clave]: !estaAbierto }));
    if (estaAbierto) return;
    const yaCargados = nodo.hijosEstaticos ?? hijos[nodo.clave];
    if (yaCargados || !nodo.cargarHijos) return;
    setCargando((previo) => ({ ...previo, [nodo.clave]: true }));
    setErrores((previo) => ({ ...previo, [nodo.clave]: '' }));
    try {
      const resultado = await nodo.cargarHijos();
      setHijos((previo) => ({ ...previo, [nodo.clave]: resultado }));
    } catch (error) {
      setErrores((previo) => ({ ...previo, [nodo.clave]: mensajeErrorSql(error) }));
    } finally {
      setCargando((previo) => ({ ...previo, [nodo.clave]: false }));
    }
  };

  const esExpandible = (nodo: NodoArbol) => Boolean(nodo.hijosEstaticos || nodo.cargarHijos);

  const abrirItem = (nodo: NodoArbol, modo: AperturaObjeto['modo']) => {
    if (!nodo.item || !nodo.ambito || !nodo.categoria) return;
    onAbrirItem({
      titulo: nodo.item.nombre,
      ambito: nodo.ambito,
      baseDatos: nodo.base,
      categoria: nodo.categoria,
      esquema: nodo.item.esquema ?? undefined,
      nombre: nodo.item.nombre,
      objectId: nodo.item.objectId,
      modo,
    });
  };

  const modoPrincipal = (nodo: NodoArbol): AperturaObjeto['modo'] => {
    if (nodo.categoria === 'tablas' || nodo.categoria === 'tablas-sistema') return 'script';
    if (['vistas', 'procedimientos', 'funciones', 'disparadores', 'disparadores-servidor'].includes(nodo.categoria ?? '')) return 'definicion';
    return 'detalle';
  };

  const insertarNombre = (nodo: NodoArbol) => {
    if (!nodo.item) return;
    const esquema = nodo.item.esquema;
    const nombre = nodo.item.nombre;
    const parte = (texto: string) => (/[^A-Za-z0-9_$]/.test(texto) ? `[${texto.replace(/\]]/g, ']]')}]` : texto);
    onInsertar(esquema ? `${parte(esquema)}.${parte(nombre)}` : parte(nombre));
  };

  const copiar = async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success('Nombre copiado.');
    } catch {
      toast.error('No se pudo copiar automáticamente.');
    }
  };

  const renderNodo = (nodo: NodoArbol, profundidad: number): React.ReactNode => {
    if (filtro.trim().length > 0 && nodo.tipo === 'objeto') {
      const coincide = `${nodo.item?.esquema ?? ''}.${nodo.item?.nombre ?? ''} ${nodo.item?.detalle ?? ''}`.toLowerCase().includes(filtro.trim().toLowerCase());
      if (!coincide) return null;
    }
    const abierto = abiertos[nodo.clave] === true;
    const expandible = esExpandible(nodo);
    const hijosVisibles = nodo.hijosEstaticos ?? hijos[nodo.clave];
    const esBaseActual = nodo.tipo === 'base' && baseActual?.toLowerCase() === nodo.base?.toLowerCase();

    return (
      <div key={nodo.clave}>
        <div
          className={cn(
            'group flex items-center gap-1 rounded-sm px-1 py-[3px] text-[12px] leading-tight hover:bg-accent',
            nodo.tipo === 'nota' && 'text-muted-foreground italic',
            esBaseActual && 'bg-[#eb6c36]/10 font-semibold',
          )}
          style={{ paddingLeft: `${profundidad * 14 + 4}px` }}
          title={nodo.detalle ?? nodo.etiqueta}
        >
          {expandible ? (
            <button
              type="button"
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm hover:bg-accent-foreground/10"
              onClick={() => void alternar(nodo)}
              aria-label={abierto ? 'Contraer' : 'Expandir'}
            >
              {cargando[nodo.clave] ? <Loader2 className="h-3 w-3 animate-spin" /> : abierto ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}
          <span className="text-muted-foreground">{iconoDeNodo(nodo)}</span>
          <button
            type="button"
            className="min-w-0 flex-1 truncate text-left"
            onClick={() => {
              if (nodo.tipo === 'base' && nodo.base) onSeleccionarBase(nodo.base);
              if (expandible) void alternar(nodo);
              else if (nodo.tipo === 'objeto') abrirItem(nodo, modoPrincipal(nodo));
            }}
          >
            {nodo.etiqueta}
          </button>
          {nodo.tipo === 'categoria' && nodo.categoria ? (
            <button
              type="button"
              className="hidden shrink-0 rounded-sm p-0.5 hover:bg-accent-foreground/10 group-hover:block"
              title="Nueva consulta con plantilla"
              onClick={() => onNuevaConsulta(PLANTILLAS_CATEGORIA[nodo.categoria ?? ''] ?? 'SELECT ')}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {nodo.tipo === 'objeto' ? (
            <span className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
              <button type="button" className="rounded-sm p-0.5 hover:bg-accent-foreground/10" title="Abrir definición o detalle" onClick={() => abrirItem(nodo, modoPrincipal(nodo))}>
                <Eye className="h-3.5 w-3.5" />
              </button>
              {nodo.categoria === 'tablas' || nodo.categoria === 'tablas-sistema' ? (
                <button type="button" className="rounded-sm p-0.5 hover:bg-accent-foreground/10" title="Script CREATE TABLE" onClick={() => abrirItem(nodo, 'script')}>
                  <ScrollText className="h-3.5 w-3.5" />
                </button>
              ) : ['vistas', 'procedimientos', 'funciones', 'disparadores', 'disparadores-servidor'].includes(nodo.categoria ?? '') ? (
                <button type="button" className="rounded-sm p-0.5 hover:bg-accent-foreground/10" title="Ver definición" onClick={() => abrirItem(nodo, 'definicion')}>
                  <FileCode2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
              <button type="button" className="rounded-sm p-0.5 hover:bg-accent-foreground/10" title="Insertar nombre en el editor" onClick={() => insertarNombre(nodo)}>
                <PenLine className="h-3.5 w-3.5" />
              </button>
              <button type="button" className="rounded-sm p-0.5 hover:bg-accent-foreground/10" title="Copiar nombre" onClick={() => void copiar(nodo.item?.esquema ? `${nodo.item.esquema}.${nodo.item.nombre}` : nodo.item?.nombre ?? nodo.etiqueta)}>
                <Copy className="h-3.5 w-3.5" />
              </button>
            </span>
          ) : null}
        </div>
        {abierto && cargando[nodo.clave] ? (
          <p className="flex items-center gap-1 py-1 text-[11px] text-muted-foreground" style={{ paddingLeft: `${(profundidad + 1) * 14 + 20}px` }}>
            <Loader2 className="h-3 w-3 animate-spin" /> Cargando…
          </p>
        ) : null}
        {abierto && errores[nodo.clave] ? (
          <p className="py-1 text-[11px] text-destructive" style={{ paddingLeft: `${(profundidad + 1) * 14 + 20}px` }}>
            {errores[nodo.clave]}
          </p>
        ) : null}
        {abierto && hijosVisibles ? hijosVisibles.map((hijo) => renderNodo(hijo, profundidad + 1)) : null}
      </div>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b p-2">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Object Explorer</p>
        <Input
          value={filtro}
          onChange={(event) => setFiltro(event.target.value)}
          placeholder="Filtro rápido de objetos cargados…"
          className="h-7 text-xs"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-1.5">
        {!servidor ? (
          <p className="flex items-center gap-2 p-3 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Conectando al servidor…
          </p>
        ) : raiz ? (
          renderNodo(raiz, 0)
        ) : null}
      </div>
    </div>
  );
});
