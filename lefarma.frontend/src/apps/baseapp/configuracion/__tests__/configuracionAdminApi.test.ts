import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiError } from '@/types/api.types';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('@/shared/api/apiClient', () => ({
  default: { get: api.get, post: api.post },
}));

import { listarNamespaces } from '../services/configuracionAdminApi';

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
  data: '<!DOCTYPE html><html lang="es"><head><title>Lefarma</title></head><body><div id="root"></div><script type="module" src="/assets/index.js"></script></body></html>',
});

const sobre = (data: unknown, success = true) => ({
  status: 200,
  statusText: 'OK',
  headers: {},
  config: {},
  data: { success, message: 'ok', data },
});

describe('listarNamespaces · guardas contra respuestas que no son la lista', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
  });

  it('rechaza un 200 con el HTML del SPA y nunca resuelve con algo que no sea array', async () => {
    api.get.mockResolvedValue(respuestaHtml());

    const resultado = await ejecutar(listarNamespaces());

    expect(resultado).toMatchObject({
      ok: false,
      error: {
        message: expect.stringMatching(/no devolvió la lista de namespaces/i),
        statusCode: 200,
      },
    });
    expect(api.get).toHaveBeenCalledWith(
      '/configuracion/variables/namespaces',
      expect.objectContaining({ timeout: 15000 })
    );
  });

  it('devuelve un array vacío cuando el sobre trae data: []', async () => {
    api.get.mockResolvedValue(sobre([]));

    await expect(listarNamespaces()).resolves.toEqual([]);
  });

  it('devuelve el array del sobre cuando trae namespaces', async () => {
    api.get.mockResolvedValue(sobre(['smtp', 'clave']));

    await expect(listarNamespaces()).resolves.toEqual(['smtp', 'clave']);
  });

  it('rechaza con el mensaje del backend cuando success es false', async () => {
    api.get.mockResolvedValue({
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
      data: {
        success: false,
        message: 'No tiene el permiso configuracion.view.',
        data: null,
      },
    });

    const resultado = await ejecutar(listarNamespaces());

    expect(resultado).toMatchObject({
      ok: false,
      error: {
        message: 'No tiene el permiso configuracion.view.',
        statusCode: 400,
      },
    });
  });

  it('rechaza cuando data es un objeto en vez de un array', async () => {
    api.get.mockResolvedValue(sobre({ smtp: true }));

    const resultado = await ejecutar(listarNamespaces());

    expect(resultado).toMatchObject({
      ok: false,
      error: {
        message: expect.stringMatching(/no devolvió la lista de namespaces/i),
        statusCode: 200,
      },
    });
  });
});
