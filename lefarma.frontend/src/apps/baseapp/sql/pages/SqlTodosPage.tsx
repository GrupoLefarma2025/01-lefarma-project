import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Eye, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePageTitle } from '@/hooks/usePageTitle';
import { HistorialPanel } from '../components/HistorialPanel';
import { BadgeAmbiente, BadgeEstado, BadgeRiesgo, formatearFecha } from '../components/sqlUi';
import { listarBandejaTodos, listarUsuariosSql, mensajeErrorSql, obtenerConsultaTodos } from '../services/sqlApi';
import type { SqlConsultaDetalle, SqlConsultaResumen, SqlUsuarioConDatos } from '../types';

const TODOS = 'todos';

interface ListaBandeja {
  clave: string;
  items: SqlConsultaResumen[];
}

interface DetalleBandeja {
  id: number;
  consulta: SqlConsultaDetalle | null;
}

function BandejaTodos({ idUsuario, nombres }: { idUsuario: number | null; nombres: Record<number, string> }) {
  const [texto, setTexto] = useState('');
  const [buscar, setBuscar] = useState('');
  const [lista, setLista] = useState<ListaBandeja | null>(null);
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<DetalleBandeja | null>(null);

  const clave = `${idUsuario ?? ''}|${buscar}`;
  const cargando = lista?.clave !== clave;

  useEffect(() => {
    let vigente = true;
    listarBandejaTodos(idUsuario, buscar)
      .then((items) => {
        if (vigente) setLista({ clave, items });
      })
      .catch((error: unknown) => {
        if (!vigente) return;
        toast.error(mensajeErrorSql(error));
        setLista({ clave, items: [] });
      });
    return () => {
      vigente = false;
    };
  }, [clave, idUsuario, buscar]);

  useEffect(() => {
    if (seleccion === null) return;
    let vigente = true;
    obtenerConsultaTodos(seleccion)
      .then((consulta) => {
        if (vigente) setDetalle({ id: seleccion, consulta });
      })
      .catch((error: unknown) => {
        if (!vigente) return;
        toast.error(mensajeErrorSql(error));
        setDetalle({ id: seleccion, consulta: null });
      });
    return () => {
      vigente = false;
    };
  }, [seleccion]);

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    setBuscar(texto);
  };

  const items = lista?.items ?? [];
  const cargandoDetalle = seleccion !== null && detalle?.id !== seleccion;
  const consulta = cargandoDetalle ? null : detalle?.consulta ?? null;

  return (
    <div className="space-y-3">
      <form onSubmit={enviar} className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-64 flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Buscar por código, nombre o resumen"
            className="pl-8"
          />
        </div>
        <Button type="submit" variant="outline">Buscar</Button>
        {cargando ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
      </form>

      {!cargando && items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No hay consultas en la bandeja.</p>
      ) : null}
      <div className="space-y-2">
        {items.map((c) => (
          <button
            key={c.idConsulta}
            type="button"
            onClick={() => setSeleccion(c.idConsulta)}
            className="flex w-full flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-left hover:bg-muted/50"
          >
            <span className="font-mono text-xs text-muted-foreground">{c.codigo}</span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.nombre}</span>
            <Badge variant="outline">
              {c.idUsuarioCreacion ? nombres[c.idUsuarioCreacion] ?? `Usuario ${c.idUsuarioCreacion}` : 'Sin dueño'}
            </Badge>
            <BadgeAmbiente ambiente={c.ambiente} esProductivo={c.esProductivo} />
            <BadgeRiesgo riesgo={c.riesgo} />
            <BadgeEstado estado={c.estado} />
            <span className="text-xs text-muted-foreground">{formatearFecha(c.fechaCreacion)}</span>
          </button>
        ))}
      </div>

      <Dialog open={seleccion !== null} onOpenChange={(open) => { if (!open) setSeleccion(null); }}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{consulta ? `${consulta.codigo} · ${consulta.nombre}` : 'Consulta'}</DialogTitle>
            <DialogDescription>Solo lectura. Para actuar sobre ella, su dueño la abre en su bandeja.</DialogDescription>
          </DialogHeader>
          {cargandoDetalle ? (
            <Loader2 className="mx-auto my-8 h-5 w-5 animate-spin text-muted-foreground" />
          ) : consulta === null ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No se pudo cargar la consulta.</p>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <BadgeEstado estado={consulta.estado} />
                <BadgeRiesgo riesgo={consulta.riesgo} />
                <BadgeAmbiente ambiente={consulta.ambiente} esProductivo={consulta.esProductivo} />
                <span className="text-xs text-muted-foreground">
                  {consulta.nombreConexion} · {consulta.baseDatos} · v{consulta.version}
                </span>
              </div>
              {consulta.resumen ? <p>{consulta.resumen}</p> : null}
              <div>
                <p className="text-xs font-semibold">SQL</p>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-xs">{consulta.sql}</pre>
              </div>
              <div>
                <p className="text-xs font-semibold">Rollback</p>
                {consulta.rollbackSql ? (
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-xs">{consulta.rollbackSql}</pre>
                ) : (
                  <p className="text-xs text-muted-foreground">{consulta.sinRollbackMotivo ?? 'Sin rollback.'}</p>
                )}
              </div>
              {consulta.resultado ? (
                <p className="text-xs"><span className="font-semibold">Resultado:</span> {consulta.resultado}</p>
              ) : null}
              {consulta.mensajes.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-xs font-semibold">Mensajes</p>
                  {consulta.mensajes.map((m) => (
                    <div key={m.idMensaje} className="rounded border p-2 text-xs">
                      <span className="font-semibold">{m.autor}{m.esAgente ? ' (agente)' : ''}</span>
                      <span className="text-muted-foreground"> · {formatearFecha(m.fechaCreacion)}</span>
                      <p className="mt-1 whitespace-pre-wrap">{m.texto}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function SqlTodosPage() {
  usePageTitle('SQL · todos', 'Bandeja, consultas e historial SQL de todos los usuarios');

  const [usuarios, setUsuarios] = useState<SqlUsuarioConDatos[]>([]);
  const [usuario, setUsuario] = useState(TODOS);

  useEffect(() => {
    let vigente = true;
    listarUsuariosSql()
      .then((lista) => {
        if (vigente) setUsuarios(lista);
      })
      .catch((error: unknown) => {
        if (vigente) toast.error(mensajeErrorSql(error));
      });
    return () => {
      vigente = false;
    };
  }, []);

  const nombres = useMemo(
    () => Object.fromEntries(usuarios.map((u) => [u.idUsuario, u.nombre])) as Record<number, string>,
    [usuarios],
  );
  const idUsuario = usuario === TODOS ? null : Number(usuario);

  return (
    <Tabs defaultValue="bandeja" className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#eb6c36]/10">
              <Eye className="h-5 w-5 text-[#eb6c36]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold leading-tight">SQL · lo de todos</h1>
              <p className="text-xs text-muted-foreground">
                Solo lectura. Cada usuario ve lo suyo en SQL; aquí se revisa lo de todos (permiso sql.ver_todas).
              </p>
            </div>
          </div>
          <Select value={usuario} onValueChange={setUsuario}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder="Usuario" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos los usuarios</SelectItem>
              {usuarios.map((u) => (
                <SelectItem key={u.idUsuario} value={String(u.idUsuario)}>
                  {u.nombre} · {u.bandeja}/{u.consultas}/{u.bitacora}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <TabsList>
            <TabsTrigger value="bandeja">Bandeja</TabsTrigger>
            <TabsTrigger value="historial">Consultas e historial</TabsTrigger>
          </TabsList>
          <Button asChild variant="ghost" size="sm">
            <Link to="/configuracion/sql">
              <ArrowLeft className="mr-1 h-4 w-4" /> SQL
            </Link>
          </Button>
        </CardContent>
      </Card>

      <TabsContent value="bandeja" className="mt-0">
        <Card>
          <CardContent className="p-4">
            <BandejaTodos idUsuario={idUsuario} nombres={nombres} />
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="historial" className="mt-0">
        <Card>
          <CardContent className="p-4">
            <HistorialPanel fuente={{ todos: true, idUsuario }} nombres={nombres} />
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
