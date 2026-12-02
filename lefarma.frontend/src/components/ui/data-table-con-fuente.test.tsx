import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { consultar, obtenerEsquema } from './data-table-source/consultasApi';
import type { ConsultaEsquema, ConsultaResultado } from './data-table-source/types';
import { DataTable } from './data-table';

vi.mock('./data-table-source/consultasApi', () => ({
  obtenerEsquema: vi.fn(),
  consultar: vi.fn(),
}));

const obtenerEsquemaMock = vi.mocked(obtenerEsquema);
const consultarMock = vi.mocked(consultar);

const ESQUEMA: ConsultaEsquema = {
  fuente: 'configuracion.variables',
  rowKey: 'idVariable',
  columnas: [
    {
      id: 'nombre',
      etiqueta: 'Variable',
      tipo: 'texto',
      ordenable: true,
      filtrable: true,
      buscable: true,
      opciones: null,
    },
    {
      id: 'clave',
      etiqueta: 'Clave',
      tipo: 'codigo',
      ordenable: true,
      filtrable: true,
      buscable: true,
      opciones: null,
    },
  ],
  acciones: [],
  ordenDefault: [{ campo: 'nombre', desc: false }],
  tamanoDefault: 20,
};

const RESULTADO: ConsultaResultado = {
  filas: [{ idVariable: 1, nombre: 'SMTP' }],
  totalCount: 3,
  pagina: 1,
  tamano: 20,
  totalPages: 1,
  agregados: {},
  accionesPorFila: {},
};

function TablaConFiltroDeTipo() {
  const [tipo, setTipo] = useState('todos');

  return (
    <DataTable
      source={{
        fuente: 'configuracion.variables',
        filtros:
          tipo === 'todos'
            ? []
            : [{ campo: 'tipoDato', op: 'eq', valor: tipo }],
      }}
      toolbar={{
        comboboxes: [
          {
            id: 'tipo',
            label: 'Filtrar por tipo',
            value: tipo,
            onValueChange: setTipo,
            options: [
              { value: 'todos', label: 'Todos los tipos' },
              { value: 'string', label: 'Texto' },
            ],
          },
        ],
      }}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  obtenerEsquemaMock.mockResolvedValue(ESQUEMA);
  consultarMock.mockResolvedValue(RESULTADO);
});

describe('DataTable con fuente del servidor', () => {
  it('avisa el total de filas que devuelve la consulta', async () => {
    const onTotalChange = vi.fn();

    render(
      <DataTable source={{ fuente: 'configuracion.variables' }} onTotalChange={onTotalChange} />
    );

    await waitFor(() => expect(onTotalChange).toHaveBeenLastCalledWith(3));
  });

  it('envía el filtro del combobox al servidor y vuelve a la primera página', async () => {
    const user = userEvent.setup();
    consultarMock.mockResolvedValue({ ...RESULTADO, totalCount: 60, totalPages: 3 });

    render(<TablaConFiltroDeTipo />);

    const siguiente = screen.getByRole('button', { name: '›' });
    await waitFor(() => expect(siguiente).toBeEnabled());
    await user.click(siguiente);
    await screen.findByText('Página 2 de 3');

    await user.click(screen.getByRole('combobox', { name: 'Filtrar por tipo' }));
    await user.click(await screen.findByRole('option', { name: 'Texto' }));

    await waitFor(() => {
      const ultimaConsulta = consultarMock.mock.calls.at(-1)?.[1];
      expect(ultimaConsulta).toMatchObject({
        pagina: 1,
        filtros: [{ campo: 'tipoDato', op: 'eq', valor: 'string' }],
      });
    });
  });

  it('deshabilita el ordenamiento de las columnas excluidas por el consumidor', async () => {
    render(
      <DataTable
        source={{
          fuente: 'configuracion.variables',
          columnasNoOrdenables: ['nombre'],
        }}
      />
    );

    await waitFor(() => expect(screen.getByText('Variable')).toBeInTheDocument());
    const encabezado = screen.getByText('Variable').closest('th');

    expect(encabezado).not.toHaveClass('cursor-pointer');
    expect(encabezado?.querySelector('svg')).toBeNull();
  });

  it('traduce el orden de una columna local a los campos del servidor', async () => {
    render(
      <DataTable
        source={{
          fuente: 'configuracion.variables',
          orden: [{ campo: 'destinos', desc: true }],
          camposOrden: { destinos: ['disponibleBackend', 'disponibleSql'] },
        }}
      />
    );

    await waitFor(() =>
      expect(consultarMock.mock.calls.at(-1)?.[1].orden).toEqual([
        { campo: 'disponibleBackend', desc: true },
        { campo: 'disponibleSql', desc: true },
      ])
    );
  });

  it('agrega y quita columnas desde el selector', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        source={{
          fuente: 'configuracion.variables',
          columnas: ['nombre'],
          columnasOcultas: ['clave'],
        }}
        showColumnToggle
      />
    );

    const encabezados = () =>
      Array.from(container.querySelectorAll('thead th')).map((th) => th.textContent?.trim() ?? '');

    await waitFor(() => expect(encabezados()).toEqual(['Variable']));

    await user.click(screen.getByRole('button', { name: 'Configurar columnas' }));
    await user.click(screen.getByRole('checkbox', { name: 'Clave' }));

    await waitFor(() => expect(encabezados()).toEqual(['Variable', 'Clave']));

    await user.click(screen.getByRole('checkbox', { name: 'Variable' }));

    await waitFor(() => expect(encabezados()).toEqual(['Clave']));
    expect(screen.getByRole('checkbox', { name: 'Clave' })).toBeDisabled();
  });
});

describe('DataTable con fuente · tamaño de página', () => {
  it('pide de nuevo con el tamaño cuando la página lo cambia', async () => {
    const { rerender } = render(
      <DataTable source={{ fuente: 'configuracion.variables', tamano: 20 }} />
    );
    await waitFor(() => expect(consultarMock.mock.calls.at(-1)?.[1].tamano).toBe(20));

    rerender(<DataTable source={{ fuente: 'configuracion.variables', tamano: 50 }} />);

    await waitFor(() => expect(consultarMock.mock.calls.at(-1)?.[1].tamano).toBe(50));
  });
});
