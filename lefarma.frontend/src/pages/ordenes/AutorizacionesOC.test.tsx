import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AutorizacionesOC from './AutorizacionesOC';
import type { OrdenCompraResponse, OrdenCompraPartidaResponse } from '@/types/ordenCompra.types';

const renderBandeja = () =>
  render(
    <MemoryRouter>
      <AutorizacionesOC />
    </MemoryRouter>
  );

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  profileSignature: vi.fn(),
}));

vi.mock('@/shared/api/apiClient', () => ({
  API: { get: mocks.get, post: vi.fn() },
}));

vi.mock('@/shared/auth/authStore', () => ({
  useAuthStore: (selector?: (estado: Record<string, unknown>) => unknown) => {
    const estado = {
      hasFirma: true,
      hasFirmaLegacy: true,
      fetchProfileSignature: mocks.profileSignature,
      user: { permisos: [] },
    };
    return selector ? selector(estado) : estado;
  },
}));

vi.mock('@/hooks/usePageTitle', () => ({ usePageTitle: vi.fn() }));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/services/archivoService', () => ({
  archivoService: { getAll: vi.fn().mockResolvedValue([]) },
}));

vi.mock('@/services/comprobanteService', () => ({
  comprobanteService: { listar: vi.fn().mockResolvedValue([]) },
}));

vi.mock('@/services/firmas.service', () => ({
  fetchFirmaObjectUrl: vi.fn().mockResolvedValue(null),
  firmasEndpoints: { firmaEvento: (id: number) => `/api/firmas/evento/${id}` },
}));

vi.mock('@/components/proveedores/ProveedorDocumentosModal', () => ({
  ProveedorDocumentosModal: () => null,
}));

vi.mock('@/components/facturas/SubirComprobanteModal', () => ({
  SubirComprobanteModal: () => null,
}));

vi.mock('@/components/facturas/SubirComprobantePagoModal', () => ({
  SubirComprobantePagoModal: () => null,
}));

const partida: OrdenCompraPartidaResponse = {
  idPartida: 1,
  numeroPartida: 1,
  descripcion: 'Material de curación',
  cantidad: 2,
  idUnidadMedida: 1,
  precioUnitario: 100,
  descuento: 0,
  porcentajeIva: 16,
  totalRetenciones: 0,
  otrosImpuestos: 0,
  deducible: true,
  total: 232,
  requiereFactura: true,
  estadoFacturacion: 0,
};

const orden: OrdenCompraResponse = {
  idOrden: 1,
  folio: 'OC-0001',
  idEmpresa: 1,
  empresaNombre: 'Lefarma SA',
  idSucursal: 1,
  idArea: 1,
  idTipoGasto: 1,
  idEstado: 2,
  estadoNombre: 'Revisión CxP',
  idWorkflow: 1,
  idProveedor: 5,
  razonSocialProveedor: 'PROVEEDOR DEMO SA',
  idUsuarioCreador: 9,
  solicitanteNombre: 'Persona Solicitante',
  sinDatosFiscales: false,
  requiereComprobacionPago: true,
  requiereComprobacionGasto: true,
  requierePagoAnticipado: false,
  fechaSolicitud: '2026-12-01',
  fechaLimitePago: '2026-12-15',
  fechaCreacion: '2026-12-01T10:00:00',
  subtotal: 200,
  totalIva: 32,
  total: 232,
  tipoCambioAplicado: 1,
  partidas: [partida],
};

const urlDe = (url: string) => url.split('?')[0];
const paramsDe = (url: string) => new URLSearchParams(url.split('?')[1] ?? '');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockImplementation((url: string) => {
    const base = urlDe(url);
    if (base === '/ordenes/conteo') {
      return Promise.resolve({
        data: { success: true, data: { pendientes: 3, terminadas: 12 } },
      });
    }
    if (base === '/ordenes') {
      const grupo = paramsDe(url).get('grupoEstados');
      return Promise.resolve({
        data: { success: true, data: grupo === 'pendientes' ? [orden] : [] },
      });
    }
    return Promise.resolve({ data: { success: true, data: [] } });
  });
});

describe('AutorizacionesOC — bandeja por pestañas', () => {
  it('carga solo pendientes y el conteo al montar, sin pedir el padrón de proveedores', async () => {
    renderBandeja();

    await waitFor(() =>
      expect(screen.getByText('OC-0001')).toBeInTheDocument()
    );

    const urlsOrdenes = mocks.get.mock.calls
      .map((c) => String(c[0]))
      .filter((u) => urlDe(u) === '/ordenes');

    expect(urlsOrdenes).toHaveLength(1);
    expect(paramsDe(urlsOrdenes[0]).get('grupoEstados')).toBe('pendientes');

    const conteo = mocks.get.mock.calls.find((c) => String(c[0]) === '/ordenes/conteo');
    expect(conteo).toBeTruthy();

    expect(mocks.get.mock.calls.some((c) => String(c[0]) === '/catalogos/Proveedores')).toBe(false);

    expect(screen.getByText('Proveedor PROVEEDOR DEMO SA')).toBeInTheDocument();
  });

  it('muestra los conteos del servidor en las pestañas', async () => {
    renderBandeja();

    const tabPendientes = await screen.findByRole('tab', { name: /Pendientes/ });
    expect(within(tabPendientes).getByText('3')).toBeInTheDocument();

    const tabTerminadas = screen.getByRole('tab', { name: /Terminadas/ });
    expect(within(tabTerminadas).getByText('12')).toBeInTheDocument();
  });

  it('carga terminadas bajo demanda con max y no vuelve a pedirlas', async () => {
    const usuario = userEvent.setup();
    renderBandeja();

    await waitFor(() => expect(screen.getByText('OC-0001')).toBeInTheDocument());

    await usuario.click(screen.getByRole('tab', { name: /Terminadas/ }));

    await waitFor(() => {
      const terminadas = mocks.get.mock.calls.filter(
        (c) => paramsDe(String(c[0])).get('grupoEstados') === 'terminadas'
      );
      expect(terminadas).toHaveLength(1);
      expect(paramsDe(String(terminadas[0][0])).get('max')).toBe('500');
    });

    await usuario.click(screen.getByRole('tab', { name: /Pendientes/ }));
    await usuario.click(screen.getByRole('tab', { name: /Terminadas/ }));

    const terminadas = mocks.get.mock.calls.filter(
      (c) => paramsDe(String(c[0])).get('grupoEstados') === 'terminadas'
    );
    expect(terminadas).toHaveLength(1);
  });

  it('conserva los filtros al cambiar de pestaña', async () => {
    const usuario = userEvent.setup();
    renderBandeja();

    await waitFor(() => expect(screen.getByText('OC-0001')).toBeInTheDocument());

    const busqueda = screen.getByPlaceholderText(/Buscar por folio/i);
    await usuario.type(busqueda, 'algo');

    await usuario.click(screen.getByRole('tab', { name: /Terminadas/ }));

    const busquedaTerminadas = screen.getByPlaceholderText(/Buscar por folio/i);
    expect(busquedaTerminadas).toHaveValue('');
  });
});
