import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ColumnDef } from '@tanstack/react-table';
import { consultar, obtenerEsquema } from './consultasApi';
import { useServerSource } from './useServerSource';
import type { ConsultaEsquema, ConsultaResultado, FilaConsulta } from './types';

vi.mock('./consultasApi', () => ({
  obtenerEsquema: vi.fn(),
  consultar: vi.fn(),
}));

const obtenerEsquemaMock = vi.mocked(obtenerEsquema);
const consultarMock = vi.mocked(consultar);

const FUENTE = 'configuracion.variables';

const ESQUEMA: ConsultaEsquema = {
  fuente: FUENTE,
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
      id: 'activo',
      etiqueta: 'Activa',
      tipo: 'booleano',
      ordenable: true,
      filtrable: true,
      buscable: false,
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
  acciones: [
    { id: 'editar', etiqueta: 'Editar', icono: 'pencil', variante: 'default', confirmar: null },
  ],
  ordenDefault: [{ campo: 'nombre', desc: false }],
  tamanoDefault: 25,
};

const RESULTADO: ConsultaResultado = {
  filas: [{ idVariable: 1, nombre: 'SMTP', activo: true }],
  totalCount: 1,
  pagina: 1,
  tamano: 25,
  totalPages: 1,
  agregados: {},
  accionesPorFila: { '1': ['editar'] },
};

beforeEach(() => {
  vi.clearAllMocks();
  obtenerEsquemaMock.mockResolvedValue(ESQUEMA);
  consultarMock.mockResolvedValue(RESULTADO);
});

describe('useServerSource', () => {
  it('carga el esquema y consulta la primera página con el orden por defecto', async () => {
    const { result } = renderHook(() =>
      useServerSource({ fuente: FUENTE, acciones: { editar: vi.fn() } })
    );

    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(obtenerEsquemaMock).toHaveBeenCalledTimes(1);
    expect(consultarMock).toHaveBeenCalledTimes(1);
    expect(consultarMock).toHaveBeenCalledWith(
      FUENTE,
      expect.objectContaining({
        pagina: 1,
        tamano: 25,
        orden: [{ campo: 'nombre', desc: false }],
      }),
      expect.any(AbortSignal)
    );
    expect(result.current.esquema).toEqual(ESQUEMA);
    expect(result.current.filas).toEqual(RESULTADO.filas);
    expect(result.current.totalCount).toBe(1);
    expect(result.current.error).toBeNull();
    expect(result.current.pagination).toEqual({ pageIndex: 0, pageSize: 25 });
    expect(result.current.sorting).toEqual([{ id: 'nombre', desc: false }]);
    expect(result.current.columnas.map((columna) => columna.id)).toEqual([
      'nombre',
      'activo',
      'clave',
      'acciones',
    ]);
  });

  it('envía columnas, filtros y búsqueda en la petición', async () => {
    const filtros = [{ campo: 'activo', op: 'eq' as const, valor: true }];

    const { result } = renderHook(() =>
      useServerSource({
        fuente: FUENTE,
        columnas: ['nombre', 'activo'],
        filtros,
        buscar: 'smtp',
      })
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(consultarMock).toHaveBeenCalledWith(
      FUENTE,
      expect.objectContaining({
        columnas: ['nombre', 'activo'],
        filtros,
        buscar: 'smtp',
      }),
      expect.any(AbortSignal)
    );
  });

  it('respeta el orden de source.columnas y deja disponibles las ocultas', async () => {
    const { result } = renderHook(() =>
      useServerSource({
        fuente: FUENTE,
        columnas: ['activo', 'nombre'],
        columnasOcultas: ['clave'],
        acciones: { editar: vi.fn() },
      })
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(consultarMock).toHaveBeenCalledWith(
      FUENTE,
      expect.objectContaining({ columnas: ['activo', 'nombre', 'clave'] }),
      expect.any(AbortSignal)
    );
    expect(result.current.columnas.map((columna) => columna.id)).toEqual([
      'activo',
      'nombre',
      'clave',
      'acciones',
    ]);
    expect(result.current.visibilidadInicial).toEqual({ clave: false });
  });

  it('marca como no visibles las columnas ocultas cuando no se limita source.columnas', async () => {
    const { result } = renderHook(() =>
      useServerSource({ fuente: FUENTE, columnasOcultas: ['clave'] })
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.columnas.map((columna) => columna.id)).toEqual([
      'nombre',
      'activo',
      'clave',
    ]);
    expect(result.current.visibilidadInicial).toEqual({ clave: false });
  });

  it('no duplica ni oculta una columna oculta que el frontend reemplaza con una extra', async () => {
    const { result } = renderHook(() =>
      useServerSource({
        fuente: FUENTE,
        columnas: ['nombre'],
        columnasOcultas: ['clave'],
        columnasExtra: [{ id: 'clave', header: 'Clave', cell: () => <span>clave</span> }],
      })
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.columnas.map((columna) => columna.id)).toEqual(['nombre', 'clave']);
    expect(result.current.visibilidadInicial).toEqual({});
  });

  it('inserta las columnas extra del frontend en la posición indicada', async () => {
    const { result } = renderHook(() =>
      useServerSource({
        fuente: FUENTE,
        acciones: { editar: vi.fn() },
        columnasExtra: [
          {
            id: 'destinos',
            header: 'Destinos',
            cell: () => <span>destinos</span>,
            meta: { despuesDe: 'nombre' },
          },
          {
            id: 'copiar',
            header: '',
            cell: () => <span>copiar</span>,
          },
        ],
      })
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.columnas.map((columna) => columna.id)).toEqual([
      'nombre',
      'destinos',
      'activo',
      'clave',
      'copiar',
      'acciones',
    ]);
  });

  it('mantiene la identidad de las columnas cuando solo cambian los renderers', async () => {
    const extras: ColumnDef<FilaConsulta, unknown>[] = [
      {
        id: 'copiar',
        header: '',
        cell: () => <span>copiar</span>,
      },
    ];
    const { result, rerender } = renderHook(
      ({ etiqueta }: { etiqueta: string }) =>
        useServerSource({
          fuente: FUENTE,
          acciones: { editar: vi.fn() },
          renderers: {
            nombre: (fila) => (
              <span>
                {etiqueta}
                {String(fila.nombre)}
              </span>
            ),
          },
          columnasExtra: extras,
        }),
      { initialProps: { etiqueta: 'A' } }
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    const columnasPrevias = result.current.columnas;

    rerender({ etiqueta: 'B' });

    expect(result.current.columnas).toBe(columnasPrevias);
  });

  it('cambia de página manteniendo el tamaño', async () => {
    const { result } = renderHook(() => useServerSource({ fuente: FUENTE }));

    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setPagination({ pageIndex: 2, pageSize: 25 }));

    expect(result.current.pagination.pageIndex).toBe(2);
    await waitFor(() =>
      expect(consultarMock).toHaveBeenLastCalledWith(
        FUENTE,
        expect.objectContaining({ pagina: 3, tamano: 25 }),
        expect.any(AbortSignal)
      )
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it('al cambiar el tamaño regresa a la primera página', async () => {
    const { result } = renderHook(() => useServerSource({ fuente: FUENTE }));

    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setPagination({ pageIndex: 2, pageSize: 50 }));

    expect(result.current.pagination).toEqual({ pageIndex: 0, pageSize: 50 });
    await waitFor(() =>
      expect(consultarMock).toHaveBeenLastCalledWith(
        FUENTE,
        expect.objectContaining({ pagina: 1, tamano: 50 }),
        expect.any(AbortSignal)
      )
    );
  });

  it('reenvía el orden elegido al servidor', async () => {
    const { result } = renderHook(() => useServerSource({ fuente: FUENTE }));

    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setSorting([{ id: 'activo', desc: true }]));

    expect(result.current.sorting).toEqual([{ id: 'activo', desc: true }]);
    await waitFor(() =>
      expect(consultarMock).toHaveBeenLastCalledWith(
        FUENTE,
        expect.objectContaining({ orden: [{ campo: 'activo', desc: true }] }),
        expect.any(AbortSignal)
      )
    );
  });

  it('vuelve a consultar cuando cambia refreshKey', async () => {
    const { result, rerender } = renderHook(
      ({ clave }: { clave: number }) => useServerSource({ fuente: FUENTE, refreshKey: clave }),
      { initialProps: { clave: 0 } }
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(consultarMock).toHaveBeenCalledTimes(1);

    rerender({ clave: 1 });

    await waitFor(() => expect(consultarMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it('no vuelve a consultar si la fuente se entrega en un objeto nuevo con el mismo contenido', async () => {
    const { result, rerender } = renderHook(
      ({ fuente }: { fuente: string }) => useServerSource({ fuente }),
      { initialProps: { fuente: FUENTE } }
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    rerender({ fuente: FUENTE });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(obtenerEsquemaMock).toHaveBeenCalledTimes(1);
    expect(consultarMock).toHaveBeenCalledTimes(1);
  });

  it('expone el error de la consulta sin dejar la tabla cargando', async () => {
    consultarMock.mockRejectedValueOnce({ message: 'Sin permiso de lectura', statusCode: 403 });

    const { result } = renderHook(() => useServerSource({ fuente: FUENTE }));

    await waitFor(() => expect(result.current.error).toBe('Sin permiso de lectura'));

    expect(result.current.loading).toBe(false);
    expect(result.current.filas).toEqual([]);
    expect(result.current.totalCount).toBe(0);
  });

  it('expone el error del esquema y no consulta', async () => {
    obtenerEsquemaMock.mockRejectedValueOnce({ message: 'Fuente no registrada', statusCode: 404 });

    const { result } = renderHook(() => useServerSource({ fuente: FUENTE }));

    await waitFor(() => expect(result.current.error).toBe('Fuente no registrada'));

    expect(result.current.loading).toBe(false);
    expect(consultarMock).not.toHaveBeenCalled();
  });

  it('aborta la consulta anterior cuando cambian los parámetros', async () => {
    let primeraSenal: AbortSignal | undefined;
    consultarMock.mockImplementationOnce((_fuente, _request, signal) => {
      primeraSenal = signal;
      return new Promise<ConsultaResultado>(() => {});
    });

    const { result } = renderHook(() => useServerSource({ fuente: FUENTE }));

    await waitFor(() => expect(consultarMock).toHaveBeenCalledTimes(1));

    act(() => result.current.setPagination({ pageIndex: 1, pageSize: 25 }));

    await waitFor(() => expect(primeraSenal?.aborted).toBe(true));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.filas).toEqual(RESULTADO.filas);
  });

  it('al cambiar filtros o búsqueda regresa a la primera página', async () => {
    const { result, rerender } = renderHook(
      ({ buscar }: { buscar: string }) => useServerSource({ fuente: FUENTE, buscar }),
      { initialProps: { buscar: '' } }
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setPagination({ pageIndex: 3, pageSize: 25 }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    rerender({ buscar: 'smtp' });

    expect(result.current.pagination.pageIndex).toBe(0);
    await waitFor(() =>
      expect(consultarMock).toHaveBeenLastCalledWith(
        FUENTE,
        expect.objectContaining({ pagina: 1, buscar: 'smtp' }),
        expect.any(AbortSignal)
      )
    );
  });

  it('reconsulta cuando la página cambia source.orden', async () => {
    const { result, rerender } = renderHook(
      ({ desc }: { desc: boolean }) =>
        useServerSource({ fuente: FUENTE, orden: [{ campo: 'nombre', desc }] }),
      { initialProps: { desc: false } }
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    rerender({ desc: true });

    expect(result.current.sorting).toEqual([{ id: 'nombre', desc: true }]);
    await waitFor(() =>
      expect(consultarMock).toHaveBeenLastCalledWith(
        FUENTE,
        expect.objectContaining({ orden: [{ campo: 'nombre', desc: true }] }),
        expect.any(AbortSignal)
      )
    );
  });
});
