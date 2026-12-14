import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Database, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { InlineLoader } from '@/components/ui/inline-loader';
import { usePageTitle } from '@/hooks/usePageTitle';
import { checkPermission, usePermissionVersion } from '@/utils/permissions';
import { BandejaPanel } from '../components/BandejaPanel';
import { ConexionesPanel } from '../components/ConexionesPanel';
import { listarConexiones, mensajeErrorSql } from '../services/sqlApi';
import type { SqlConexion } from '../types';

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

  const [conexiones, setConexiones] = useState<SqlConexion[]>([]);
  const [cargando, setCargando] = useState(true);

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

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Database className="h-5 w-5 text-[#eb6c36]" />
        <div>
          <h1 className="text-lg font-semibold">SQL</h1>
          <p className="text-xs text-muted-foreground">
            Bandeja del agente (los agentes dejan consultas; una persona las ejecuta) y bóveda de conexiones con
            2 usuarios cifrados.
          </p>
        </div>
        {cargando ? <Loader2 className="ml-auto h-4 w-4 animate-spin text-muted-foreground" /> : null}
      </div>

      <Tabs defaultValue="editor">
        <TabsList>
          <TabsTrigger value="editor">Editor SQL</TabsTrigger>
          <TabsTrigger value="bandeja">Bandeja del agente</TabsTrigger>
          <TabsTrigger value="conexiones">Conexiones y bóveda</TabsTrigger>
        </TabsList>
        <TabsContent value="editor" className="pt-3">
          <Suspense fallback={<InlineLoader message="Cargando editor SQL…" />}>
            <SqlEditorPanel conexiones={conexiones} puedeGestionar={puedeGestionar} puedeEjecutar={puedeEjecutar} />
          </Suspense>
        </TabsContent>
        <TabsContent value="bandeja" className="pt-3">
          <BandejaPanel conexiones={conexiones} puedeGestionar={puedeGestionar} puedeEjecutar={puedeEjecutar} />
        </TabsContent>
        <TabsContent value="conexiones" className="pt-3">
          <ConexionesPanel
            conexiones={conexiones}
            cargando={cargando}
            puedeGestionar={puedeGestionar}
            onRecargar={recargarConexiones}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
