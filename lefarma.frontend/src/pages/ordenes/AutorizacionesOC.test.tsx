import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AutorizacionesOC from './AutorizacionesOC';
import type { OrdenCompraResponse, OrdenCompraPartidaResponse } from '@/types/ordenCompra.types';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  profileSignature: vi.fn(),
  getEmpresas: vi.fn(),
}));

vi.mock('@/shared/api/apiClient', () => ({
  API: { get: mocks.get, post: vi.fn() },
}));

vi.mock('@/shared/auth/authService', () => ({
  authService: { getEmpresas: mocks.getEmpresas },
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

const renderBandeja = () =>
  render(
    <MemoryRouter>
      <AutorizacionesOC />
    </MemoryRouter>
  );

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

const resumen = {
  total: 25,
  montoTotal: 5800,
  vencidas: 2,
  porVencerSieteDias: 1,
  pagadas: 0,
  cerradas: 0,
  rechazadas: 0,
  canceladas: 0,
};

const urlDe = (url: string) => url.split('?')[0];
const paramsDe = (url: string) => new URLSearchParams(url.split('?')[1] ?? '');
const llamadasBandeja = () =>
  mocks.get.mock.calls.map((c) => String(c[0])).filter((u) => urlDe(u) === '/ordenes/bandeja');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getEmpresas.mockResolvedValue([
    {
      idEmpresa: 1,
      nombre: 'Lefarma SA',
      codigo: 'L',
      activo: true,
      puedeSeleccionarEmpresas: true,
    },
  ]);
  mocks.get.mockImplementation((url: string) => {
    const base = urlDe(url);
    const params = paramsDe(url);

    if (base === '/ordenes/conteo') {
      return Promise.resolve({
        data: { success: true, data: { pendientes: 3, terminadas: 12 } },
      });
    }
    if (base === '/ordenes/creadores') {
      return Promise.resolve({
        data: { success: true, data: [{ idUsuario: 9, nombre: 'Persona Solicitante' }] },
      });
    }
    if (base === '/ordenes/flujos') {
      return Promise.resolve({
        data: { success: true, data: [{ idWorkflow: 1, nombre: 'OC estándar' }] },
      });
    }
    if (base === '/ordenes/bandeja') {
      const grupo = params.get('grupoEstados');
      const page = Number(params.get('page') ?? '1');
      const items = grupo === 'pendientes' && page === 1 ? [orden] : [];
      return Promise.resolve({
        data: {
          success: true,
          data: {
            items,
            totalCount: grupo === 'pendientes' ? 25 : 0,
            page,
            pageSize: 10,
            totalPages: 3,
            resumen,
          },
        },
      });
    }
    return Promise.resolve({ data: { success: true, data: [] } });
  });
});

describe('AutorizacionesOC — bandeja paginada', () => {
  it('carga solo pendientes y el conteo al montar, sin pedir el padrón de proveedores', async () => {
    renderBandeja();

    await waitFor(() => expect(screen.getByText('OC-0001')).toBeInTheDocument());

    const llamadas = llamadasBandeja();
    expect(llamadas).toHaveLength(1);
    expect(paramsDe(llamadas[0]).get('grupoEstados')).toBe('pendientes');
    expect(paramsDe(llamadas[0]).get('page')).toBe('1');
    expect(paramsDe(llamadas[0]).get('pageSize')).toBe('10');

    expect(mocks.get.mock.calls.some((c) => String(c[0]) === '/ordenes/conteo')).toBe(true);
    expect(mocks.get.mock.calls.some((c) => String(c[0]) === '/ordenes/creadores')).toBe(true);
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

  it('pide terminadas al abrir la pestaña, con página 1 y sin tope', async () => {
    const usuario = userEvent.setup();
    renderBandeja();

    await waitFor(() => expect(screen.getByText('OC-0001')).toBeInTheDocument());
    expect(llamadasBandeja().some((u) => paramsDe(u).get('grupoEstados') === 'terminadas')).toBe(false);

    await usuario.click(screen.getByRole('tab', { name: /Terminadas/ }));

    await waitFor(() => {
      const terminadas = llamadasBandeja().filter(
        (u) => paramsDe(u).get('grupoEstados') === 'terminadas'
      );
      expect(terminadas).toHaveLength(1);
      expect(paramsDe(terminadas[0]).get('page')).toBe('1');
      expect(paramsDe(terminadas[0]).get('max')).toBeNull();
    });
  });

  it('pide la siguiente página al servidor', async () => {
    const usuario = userEvent.setup();
    renderBandeja();

    await waitFor(() => expect(screen.getByText('OC-0001')).toBeInTheDocument());

    await usuario.click(screen.getByRole('button', { name: '›' }));

    await waitFor(() => {
      expect(llamadasBandeja().some((u) => paramsDe(u).get('page') === '2')).toBe(true);
    });
  });

  it('envía el filtro de empresa al servidor y reinicia la página', async () => {
    const usuario = userEvent.setup();
    renderBandeja();

    await waitFor(() => expect(screen.getByText('OC-0001')).toBeInTheDocument());

    await usuario.click(screen.getAllByRole('button', { name: /Filtros/i })[0]);
    await usuario.click(await screen.findByLabelText('Empresa'));
    await usuario.click(await screen.findByRole('option', { name: 'Lefarma SA' }));

    await waitFor(() => {
      const conEmpresa = llamadasBandeja().find(
        (u) => paramsDe(u).get('idEmpresa') === '1'
      );
      expect(conEmpresa).toBeTruthy();
      expect(paramsDe(conEmpresa!).get('page')).toBe('1');
    });
  });

  it('envía el filtro de año de creación al servidor', async () => {
    const usuario = userEvent.setup();
    renderBandeja();

    await waitFor(() => expect(screen.getByText('OC-0001')).toBeInTheDocument());

    await usuario.click(screen.getAllByRole('button', { name: /Filtros/i })[0]);
    await usuario.click(await screen.findByLabelText('Año de creación'));
    await usuario.click(await screen.findByRole('option', { name: '2026' }));

    await waitFor(() => {
      expect(llamadasBandeja().some((u) => paramsDe(u).get('anioCreacion') === '2026')).toBe(true);
    });
  });

  it('muestra el filtro activo como chip y permite quitarlo', async () => {
    const usuario = userEvent.setup();
    renderBandeja();

    await waitFor(() => expect(screen.getByText('OC-0001')).toBeInTheDocument());

    await usuario.click(screen.getAllByRole('button', { name: /Filtros/i })[0]);
    await usuario.click(await screen.findByLabelText('Empresa'));
    await usuario.click(await screen.findByRole('option', { name: 'Lefarma SA' }));

    const chip = await screen.findByText('Empresa: Lefarma SA');
    expect(chip).toBeInTheDocument();

    await usuario.click(within(chip).getByRole('button'));

    await waitFor(() => expect(screen.queryByText('Empresa: Lefarma SA')).not.toBeInTheDocument());
  });

  it('busca en el servidor con debounce y conserva filtros por pestaña', async () => {
    const usuario = userEvent.setup();
    renderBandeja();

    await waitFor(() => expect(screen.getByText('OC-0001')).toBeInTheDocument());

    await usuario.type(screen.getByPlaceholderText(/Buscar por folio/i), 'algo');

    await waitFor(
      () => {
        expect(llamadasBandeja().some((u) => paramsDe(u).get('buscar') === 'algo')).toBe(true);
      },
      { timeout: 2500 }
    );

    await usuario.click(screen.getByRole('tab', { name: /Terminadas/ }));

    expect(screen.getByPlaceholderText(/Buscar por folio/i)).toHaveValue('');
  });
});
