import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Solicitud } from '../../types/solicitud.types';
import { SolicitudesViajeTable } from './SolicitudesViajeTable';
import { leerDatosViaje, type FilaViaje } from './viajes.helpers';

function fila(id: number, folio: string, destino: string, estado = 'enviada'): FilaViaje {
  const solicitud = {
    id_solicitud: id,
    folio,
    estado,
    fecha_creacion: `2026-11-0${id}T10:00:00`,
    fecha_modificacion: `2026-11-0${id}T12:00:00`,
    datos: { destino },
    opciones: [],
    persona_solicitante: 'Ana López',
    persona_viajera: 'Ana López',
  } as unknown as Solicitud;
  return { solicitud, resumen: { ...leerDatosViaje(solicitud.datos), destino } };
}

const FILAS = [fila(1, 'VIA-1', 'Monterrey'), fila(2, 'VIA-2', 'Guadalajara', 'borrador')];

function renderTabla() {
  return render(
    <SolicitudesViajeTable
      filas={FILAS}
      cargando={false}
      titulo="Enviadas"
      tableId="prueba.viajes"
      onVerDetalle={vi.fn()}
      onRefresh={vi.fn()}
      acciones={() => null}
    />
  );
}

describe('SolicitudesViajeTable', () => {
  beforeEach(() => localStorage.clear());

  it('agrupa las columnas en cabeceras de dos niveles', () => {
    renderTabla();

    for (const grupo of ['Solicitud', 'Viaje', 'Registro', 'Participantes', 'Itinerario', 'Importe']) {
      expect(screen.getByText(grupo).closest('th')).toHaveAttribute('scope', 'colgroup');
    }
  });

  it('busca por folio, destino o persona desde la barra', async () => {
    const user = userEvent.setup();
    renderTabla();

    await user.type(screen.getByRole('textbox', { name: 'Buscar en enviadas' }), 'guada');

    expect(screen.queryByTestId('viaje-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('viaje-2')).toBeInTheDocument();
  });

  it('oculta una columna desde «Configurar tabla» y lo recuerda', async () => {
    const user = userEvent.setup();
    const { unmount } = renderTabla();

    await user.click(screen.getByRole('button', { name: /Configurar tabla/ }));
    const dialogo = screen.getByRole('dialog');
    expect(within(dialogo).getByText('Configurar tabla: Enviadas')).toBeInTheDocument();
    await user.click(within(dialogo).getByRole('checkbox', { name: 'Destino' }));
    await user.click(within(dialogo).getByRole('button', { name: 'Aplicar cambios' }));

    expect(screen.queryByRole('columnheader', { name: /^Destino/ })).not.toBeInTheDocument();

    unmount();
    renderTabla();
    expect(screen.queryByRole('columnheader', { name: /^Destino/ })).not.toBeInTheDocument();
  });
});
