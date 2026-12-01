import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiError } from '@/types/api.types';
import type { ConsultaEsquema, ConsultaResultado } from './types';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('@/shared/api/apiClient', () => ({
  default: { get: api.get, post: api.post },
}));

import { consultar, obtenerEsquema } from './consultasApi';

type Resultado<T> = { ok: true; valor: T } | { ok: false; error: ApiError };

const ejecutar = async <T>(promesa: Promise<T>): Promise<Resultado<T>> => {
  try {
    return { ok: true, valor: await promesa };
  } catch (error) {
    return { ok: false, error: error as ApiError };
  }
};

const respuestaHtml = () => ({
  status: 200,
  statusText: 'OK',
  headers: {},
  config: {},
  data: '<!DOCTYPE html><html lang="es"><head><title>Lefarma</title></head><body><div id="root"></div></body></html>',
});

const sobre = <T>(data: T) => ({
  status: 200,
  statusText: 'OK',
  headers: {},
  config: {},
  data: { success: true, message: 'ok', data },
});

const ESQUEMA: ConsultaEsquema = {
  fuente: 'config-variables',
  rowKey: 'id',
  columnas: [
    {
      id: 'clave',
      etiqueta: 'Clave',
      tipo: 'texto',
      ordenable: true,
      filtrable: true,
      buscable: true,
      opciones: null,
    },
  ],
  acciones: [],
  ordenDefault: [],
  tamanoDefault: 25,
};

const RESULTADO: ConsultaResultado = {
  filas: [{ id: 1, clave: 'smtp.host' }],
  totalCount: 1,
  pagina: 1,
  tamano: 25,
  totalPages: 1,
  agregados: {},
  accionesPorFila: {},
};

describe('consultasApi · guardas contra respuestas que no son el sobre', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
  });

  it('obtenerEsquema rechaza un 200 con HTML del SPA como respuesta inesperada', async () => {
    api.get.mockResolvedValue(respuestaHtml());

    const resultado = await ejecutar(obtenerEsquema('config-variables'));

    expect(resultado).toMatchObject({
      ok: false,
      error: {
        message: expect.stringMatching(/respuesta inesperada/i),
        statusCode: 200,
      },
    });
  });

  it('consultar rechaza un 200 con HTML del SPA como respuesta inesperada', async () => {
    api.post.mockResolvedValue(respuestaHtml());

    const resultado = await ejecutar(consultar('config-variables', { pagina: 1, tamano: 25 }));

    expect(resultado).toMatchObject({
      ok: false,
      error: {
        message: expect.stringMatching(/respuesta inesperada/i),
        statusCode: 200,
      },
    });
  });

  it('obtenerEsquema devuelve el esquema del sobre válido', async () => {
    api.get.mockResolvedValue(sobre(ESQUEMA));

    await expect(obtenerEsquema('config-variables')).resolves.toEqual(ESQUEMA);
    expect(api.get).toHaveBeenCalledWith(
      '/consultas/config-variables/esquema',
      expect.objectContaining({ timeout: 20000 })
    );
  });

  it('consultar devuelve los datos del sobre válido', async () => {
    api.post.mockResolvedValue(sobre(RESULTADO));

    await expect(consultar('config-variables', { pagina: 1, tamano: 25 })).resolves.toEqual(
      RESULTADO
    );
    expect(api.post).toHaveBeenCalledWith(
      '/consultas/config-variables',
      { pagina: 1, tamano: 25 },
      expect.objectContaining({ timeout: 20000 })
    );
  });

  it('obtenerEsquema rechaza con el mensaje del backend cuando success es false', async () => {
    api.get.mockResolvedValue({
      status: 404,
      statusText: 'Not Found',
      headers: {},
      config: {},
      data: {
        success: false,
        message: "La fuente 'config-variables' no está registrada.",
        data: null,
      },
    });

    const resultado = await ejecutar(obtenerEsquema('config-variables'));

    expect(resultado).toMatchObject({
      ok: false,
      error: {
        message: "La fuente 'config-variables' no está registrada.",
        statusCode: 400,
      },
    });
  });
});
