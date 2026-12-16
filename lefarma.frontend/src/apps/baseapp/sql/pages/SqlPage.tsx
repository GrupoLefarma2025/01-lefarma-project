import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Database, Eye, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { InlineLoader } from '@/components/ui/inline-loader';
import { usePageTitle } from '@/hooks/usePageTitle';
import { checkPermission, usePermissionVersion } from '@/utils/permissions';
import { AyudaMcpDialog } from '../components/AyudaMcpDialog';
import { BandejaPanel } from '../components/BandejaPanel';
import { ConexionesPanel } from '../components/ConexionesPanel';
import { ConocimientoPanel } from '../components/ConocimientoPanel';
import { HistorialPanel } from '../components/HistorialPanel';
import { listarBandeja, listarConexiones, mensajeErrorSql } from '../services/sqlApi';
import type { SqlConexion, SqlConsultaDetalle } from '../types';
import type { SolicitudAperturaEditor } from '../components/SqlEditorPanel';

const SqlEditorPanel = lazy(() =>
  import('../components/SqlEditorPanel').then((modulo) => ({
    default: modulo.SqlEditorPanel,
  })),
);

export function SqlPage() {
  usePageTitle('SQL', 'Bandeja del agente y bóveda de conexiones');
  usePermissionVersion();

  const puedeGestionar = checkPermission({ require: 'sql.gestionar' });
  const puedeEjecutar = checkPermission({ require: 'sql.ejecutar' });
  const puedeVerTodas = checkPermission({ require: 'sql.ver_todas' });

  const [conexiones, setConexiones] = useState<SqlConexion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [pestanaActiva, setPestanaActiva] = useState('editor');
  const [solicitudEditor, setSolicitudEditor] = useState<SolicitudAperturaEditor | null>(null);
  const [pendientesBandeja, setPendientesBandeja] = useState<number | null>(null);
  const secuenciaApertura = useRef(0);

  const recargarConexiones = useCallback(async () => {
    setCargando(true);
    try {
      setConexiones(await listarConexiones());
    } catch (error) {
      toast.error(mensajeErrorSql(error));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void recargarConexiones();
  }, [recargarConexiones]);

  const recargarPendientes = useCallback(async () => {
    try {
      const lista = await listarBandeja();
      setPendientesBandeja(lista.filter((item) => item.estado === 'pendiente').length);
    } catch {
    }
  }, []);

  useEffect(() => {
    void recargarPendientes();
  }, [recargarPendientes]);

  const abrirEnEditor = useCallback((detalle: SqlConsultaDetalle) => {
    setSolicitudEditor({
      id: (secuenciaApertura.current += 1),
      sql: detalle.sql,
      titulo: detalle.nombre || detalle.codigo,
      idConexion: detalle.idConexion,
      baseDatos: detalle.baseDatos,
    });
    setPestanaActiva('editor');
  }, []);

  const atenderSolicitudEditor = useCallback(() => {
    setSolicitudEditor(null);
  }, []);

  return (
    <Tabs value={pestanaActiva} onValueChange={setPestanaActiva} className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#eb6c36]/10">
              <Database className="h-5 w-5 text-[#eb6c36]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold leading-tight">SQL</h1>
              <p className="text-xs text-muted-foreground">
                Editor, bandeja del agente (los agentes dejan consultas; una persona las ejecuta) y conexiones con
                2 usuarios cifrados.
              </p>
            </div>
            {cargando ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" /> : null}
          </div>
          <TabsList>
            <TabsTrigger value="editor">Editor SQL</TabsTrigger>
            <TabsTrigger value="bandeja">
              Bandeja del agente
              {pendientesBandeja !== null ? (
                <Badge variant="secondary" className="ml-1.5 h-4 px-1.5 text-[10px] font-semibold">
                  {pendientesBandeja}
                </Badge>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="historial">Mi historial</TabsTrigger>
            <TabsTrigger value="conocimiento">Conocimiento</TabsTrigger>
            {puedeVerTodas ? <TabsTrigger value="conexiones">Conexiones y bóveda</TabsTrigger> : null}
          </TabsList>
          <AyudaMcpDialog />
          {puedeVerTodas ? (
            <Button asChild variant="outline" size="sm">
              <Link to="/configuracion/sql/todos">
                <Eye className="mr-1 h-4 w-4" /> Ver lo de todos
              </Link>
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <TabsContent value="editor" className="mt-0">
        <Card>
          <CardContent className="p-4">
            <Suspense fallback={<InlineLoader message="Cargando editor SQL…" />}>
              <SqlEditorPanel
                conexiones={conexiones}
                puedeGestionar={puedeGestionar}
                puedeEjecutar={puedeEjecutar}
                solicitudApertura={solicitudEditor}
                onAperturaAtendida={atenderSolicitudEditor}
              />
            </Suspense>
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="bandeja" className="mt-0">
        <Card>
          <CardContent className="p-4">
            <BandejaPanel
              conexiones={conexiones}
              puedeGestionar={puedeGestionar}
              puedeEjecutar={puedeEjecutar}
              onAbrirEnEditor={abrirEnEditor}
              onBandejaCambiada={recargarPendientes}
            />
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="historial" className="mt-0">
        <Card>
          <CardContent className="p-4">
            <HistorialPanel />
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="conocimiento" className="mt-0">
        <Card>
          <CardContent className="p-4">
            <ConocimientoPanel />
          </CardContent>
        </Card>
      </TabsContent>
      {puedeVerTodas ? (
        <TabsContent value="conexiones" className="mt-0">
          <Card>
            <CardContent className="p-4">
              <ConexionesPanel
                conexiones={conexiones}
                cargando={cargando}
                puedeGestionar={puedeGestionar}
                onRecargar={recargarConexiones}
              />
            </CardContent>
          </Card>
        </TabsContent>
      ) : null}
    </Tabs>
  );
}
