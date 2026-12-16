import { Suspense, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AppSidebar } from './AppSidebar';
import { ErrorBoundary } from '@/shared/telemetria/ErrorBoundary';
import { InlineLoader } from '@/components/ui/inline-loader';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { Header } from './Header';
import { AvisoLimpieza } from './AvisoLimpieza';
import { AvisoMantenimiento } from './AvisoMantenimiento';
import { AyudaPdfModal } from '@/components/ayuda/AyudaPdfModal';
import type { HelpMenuItem, SidebarMenuItemConfig } from '@/components/layout/sidebar-types';

export interface MainLayoutProps {
  items: SidebarMenuItemConfig[];
  brandTitle: string;
  brandPath: string;
  configPath?: string;
  showContext?: boolean;
}

export const MainLayout = ({ items, brandTitle, brandPath, configPath, showContext }: MainLayoutProps) => {
  const defaultCollapsed = true;
  const helpPdf = items.find((item): item is HelpMenuItem => 'helpPdf' in item)?.helpPdf;
  const [helpOpen, setHelpOpen] = useState(false);
  const { pathname } = useLocation();

  const openHelp = () => setHelpOpen(true);

  return (
    <SidebarProvider defaultOpen={!defaultCollapsed} className="h-svh overflow-hidden">
      <AppSidebar
        items={items}
        brandTitle={brandTitle}
        brandPath={brandPath}
        configPath={configPath}
        onOpenHelp={openHelp}
      />
      <SidebarInset className="overflow-hidden">
        <Header
          showContext={showContext}
          configPath={configPath}
          showHelp={!!helpPdf}
          onOpenHelp={openHelp}
        />
        <AvisoMantenimiento />
        <AvisoLimpieza />
        <main className="flex-1 overflow-y-auto p-6">
          <ErrorBoundary resetKey={pathname}>
            {/* Las páginas son lazy: sin este Suspense, al cargar una se ocultaría todo el layout. */}
            <Suspense fallback={<InlineLoader message="Cargando…" />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </SidebarInset>
      {helpPdf && (
        <AyudaPdfModal open={helpOpen} setOpen={setHelpOpen} pdfPath={helpPdf} />
      )}
    </SidebarProvider>
  );
};
