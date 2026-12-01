import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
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
});
