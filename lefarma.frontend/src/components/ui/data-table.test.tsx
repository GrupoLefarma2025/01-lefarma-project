import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataTable, type ColumnDef } from './data-table';

interface Persona {
  nombre: string;
  puesto: string;
}

const COLUMNS: ColumnDef<Persona, unknown>[] = [
  { accessorKey: 'nombre', header: 'Nombre' },
  { accessorKey: 'puesto', header: 'Puesto' },
  { id: 'acciones', header: 'Acciones', cell: () => <span>Ver</span> },
];

const DATOS: Persona[] = [{ nombre: 'Ana', puesto: 'RH' }];

const bodyRows = (container: HTMLElement) => Array.from(container.querySelectorAll('tbody tr'));

const headerRows = (container: HTMLElement) => Array.from(container.querySelectorAll('thead tr'));

const expectCabeceraCompleta = (container: HTMLElement, titulos: string[], columnas: number) => {
  const hojas = Array.from(container.querySelectorAll('thead th[scope="col"]')).map(
    (th) => th.textContent?.trim() ?? ''
  );
  expect(hojas.sort()).toEqual([...titulos].sort());

  const filas = headerRows(container);
  const ocupadas = filas.map(() => new Set<number>());

  filas.forEach((fila, indiceFila) => {
    let posicion = 0;
    Array.from(fila.querySelectorAll('th')).forEach((th) => {
      while (ocupadas[indiceFila].has(posicion)) posicion += 1;
      const colSpan = Number(th.getAttribute('colspan') ?? 1);
      const rowSpan = Number(th.getAttribute('rowspan') ?? 1);

      for (let filaCubierta = indiceFila; filaCubierta < indiceFila + rowSpan; filaCubierta += 1) {
        expect(ocupadas[filaCubierta]).toBeDefined();
        if (!ocupadas[filaCubierta]) continue;
        for (let columna = posicion; columna < posicion + colSpan; columna += 1) {
          expect(ocupadas[filaCubierta].has(columna)).toBe(false);
          ocupadas[filaCubierta].add(columna);
        }
      }

      posicion += colSpan;
    });
  });

  ocupadas.forEach((filaOcupada) => expect(filaOcupada.size).toBe(columnas));
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('DataTable', () => {
  it('con `loader` pinta un skeleton por columna visible', () => {
    const { container } = render(<DataTable columns={COLUMNS} data={[]} loader />);

    const rows = bodyRows(container);
    expect(rows).toHaveLength(10);
    rows.forEach((row) => expect(row.querySelectorAll('td')).toHaveLength(COLUMNS.length));
    expect(screen.queryByText('Sin resultados.')).toBeNull();
  });

  it('sin `loader` se comporta normal: pinta las filas de datos', () => {
    const { container } = render(<DataTable columns={COLUMNS} data={DATOS} />);

    expect(bodyRows(container)).toHaveLength(1);
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(0);
  });

  it('sin `loader` y sin datos muestra el estado vacío', () => {
    render(<DataTable columns={COLUMNS} data={[]} />);

    expect(screen.getByText('Sin resultados.')).toBeInTheDocument();
  });

  it('sigue aceptando `loading` por compatibilidad', () => {
    const { container } = render(<DataTable columns={COLUMNS} data={[]} loading />);

    expect(bodyRows(container)).toHaveLength(10);
  });

  it('con paginación manual usa solo las filas de la página y el total del servidor', () => {
    render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        pagination
        manualPagination
        totalCount={95}
        paginationState={{ pageIndex: 1, pageSize: 10 }}
        onPaginationChange={() => undefined}
      />
    );

    expect(screen.getByText(/Página 2 de 10/)).toBeInTheDocument();
    expect(
      screen.getByText(
        (_contenido, elemento) =>
          elemento?.tagName === 'SPAN' &&
          (elemento.textContent ?? '').replace(/\s+/g, ' ').trim() === 'Mostrando 1 de 95 registros'
      )
    ).toBeInTheDocument();
  });

  it('con orden manual delega el estado de orden al servidor', async () => {
    const onSortingChange = vi.fn();
    const user = userEvent.setup();
    render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        manualSorting
        sortingState={[]}
        onSortingChange={onSortingChange}
      />
    );

    await user.click(screen.getByText('Nombre'));
    expect(onSortingChange).toHaveBeenCalledWith([{ id: 'nombre', desc: false }]);
  });
});

describe('DataTable · filtro por valores (estilo Excel)', () => {
  interface Modulo {
    modulo: string;
    namespace: string;
  }

  const COLUMNAS_MODULO: ColumnDef<Modulo, unknown>[] = [
    { accessorKey: 'modulo', header: 'Módulo' },
    { accessorKey: 'namespace', header: 'Namespace' },
  ];

  const DATOS_MODULO: Modulo[] = [
    { modulo: 'global', namespace: 'uno' },
    { modulo: 'global', namespace: 'dos' },
    { modulo: 'configuracion', namespace: 'tres' },
  ];

  it('lista los valores repetidos una sola vez y filtra al elegirlos', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        columns={COLUMNAS_MODULO}
        data={DATOS_MODULO}
        filterConfig={{ tableId: 'prueba-valores', searchableColumns: ['modulo'] }}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Filtrar Módulo' }));

    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    await user.click(screen.getByRole('checkbox', { name: 'configuracion' }));
    await user.click(screen.getByRole('button', { name: 'Aceptar' }));

    expect(bodyRows(container)).toHaveLength(1);
    expect(screen.getByText('tres')).toBeInTheDocument();
    expect(screen.queryByText('uno')).toBeNull();
  });

  it('Cancelar cierra el embudo sin aplicar los valores marcados', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        columns={COLUMNAS_MODULO}
        data={DATOS_MODULO}
        filterConfig={{ tableId: 'prueba-cancelar', searchableColumns: ['modulo'] }}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Filtrar Módulo' }));
    await user.click(screen.getByRole('checkbox', { name: 'configuracion' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(bodyRows(container)).toHaveLength(3);
    expect(screen.getByText('uno')).toBeInTheDocument();
  });

  it('expone el embudo y emite el filtro al consumidor en modo servidor', async () => {
    const user = userEvent.setup();
    const onColumnFiltersChange = vi.fn();
    const { container } = render(
      <DataTable
        columns={COLUMNAS_MODULO}
        data={DATOS_MODULO}
        manualFiltering
        filterableColumns={['modulo']}
        filterTableId="prueba-filtrable-servidor"
        onColumnFiltersChange={onColumnFiltersChange}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Filtrar Módulo' }));
    await user.click(screen.getByRole('checkbox', { name: 'configuracion' }));
    await user.click(screen.getByRole('button', { name: 'Aceptar' }));

    expect(bodyRows(container)).toHaveLength(3);
    expect(onColumnFiltersChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ columnId: 'modulo', value: ['configuracion'] }),
    ]);
  });

  it('con filtrado manual no filtra las filas en el cliente', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        columns={COLUMNAS_MODULO}
        data={DATOS_MODULO}
        manualFiltering
        filterConfig={{ tableId: 'prueba-manual', searchableColumns: ['modulo'] }}
      />
    );

    await user.click(screen.getByRole('button', { name: /Filtrar/ }));
    await user.click(screen.getByRole('checkbox', { name: 'configuracion' }));
    await user.click(screen.getByRole('button', { name: 'Aceptar' }));

    expect(bodyRows(container)).toHaveLength(3);
  });

  it('filtra por texto en una columna sin `filterFn` propio (regresión «heredado is not a function»)', async () => {
    interface Variable {
      namespace: string;
      valor: string;
    }

    const COLUMNAS_VARIABLE: ColumnDef<Variable, unknown>[] = [
      { accessorKey: 'namespace', header: 'Namespace' },
      { accessorKey: 'valor', header: 'Valor' },
    ];

    const DATOS_VARIABLE: Variable[] = [
      { namespace: 'uno', valor: '4' },
      { namespace: 'dos', valor: '42' },
      { namespace: 'tres', valor: 'texto' },
    ];

    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        columns={COLUMNAS_VARIABLE}
        data={DATOS_VARIABLE}
        filterConfig={{ tableId: 'prueba-texto', searchableColumns: ['valor'] }}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Filtrar Valor' }));
    await user.click(screen.getByRole('button', { name: 'Texto' }));
    await user.type(screen.getByPlaceholderText('Ingrese valor...'), '4');
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));

    expect(bodyRows(container)).toHaveLength(2);
    expect(screen.getByText('uno')).toBeInTheDocument();
    expect(screen.getByText('dos')).toBeInTheDocument();
    expect(screen.queryByText('tres')).toBeNull();
  });
});

describe('DataTable · cabeceras agrupadas', () => {
  interface Letras {
    a: string;
    b: string;
    c: string;
    d: string;
    e: string;
    f: string;
  }

  const COLUMNAS_LETRAS: ColumnDef<Letras, unknown>[] = [
    { accessorKey: 'a', header: 'A' },
    { accessorKey: 'b', header: 'B' },
    { accessorKey: 'c', header: 'C' },
    { accessorKey: 'd', header: 'D' },
    { accessorKey: 'e', header: 'E' },
    { accessorKey: 'f', header: 'F' },
  ];

  const DATOS_LETRAS: Letras[] = [{ a: '1', b: '2', c: '3', d: '4', e: '5', f: '6' }];

  it('sin props nuevas conserva una sola fila de encabezados', () => {
    const { container } = render(<DataTable columns={COLUMNS} data={DATOS} />);

    expect(headerRows(container)).toHaveLength(1);
    expect(container.querySelectorAll('thead th[scope]')).toHaveLength(0);
  });

  it('con extraCabeceros pinta dos niveles y mantiene ordenables las hojas', async () => {
    const onSortingChange = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        extraCabeceros={[{ id: 'datos', titulo: 'Datos', columnas: ['nombre', 'puesto'] }]}
        manualSorting
        sortingState={[]}
        onSortingChange={onSortingChange}
      />
    );

    expect(headerRows(container)).toHaveLength(2);
    const grupo = screen.getByText('Datos').closest('th');
    expect(grupo).toHaveAttribute('scope', 'colgroup');
    expect(grupo).toHaveAttribute('colspan', '2');

    await user.click(screen.getByText('Nombre'));
    expect(onSortingChange).toHaveBeenCalledWith([{ id: 'nombre', desc: false }]);
  });

  it('colorea cada grupo con su tono y cicla los tonos cuando no se indica', () => {
    const { container } = render(
      <DataTable
        columns={COLUMNAS_LETRAS.slice(0, 3)}
        data={DATOS_LETRAS}
        extraCabeceros={[
          { id: 'primero', titulo: 'Primero', columnas: ['a'] },
          { id: 'segundo', titulo: 'Segundo', columnas: ['b'], tono: 'esmeralda' },
          { id: 'tercero', titulo: 'Tercero', columnas: ['c'] },
        ]}
      />
    );

    const capsula = (titulo: string) => {
      const celda = screen.getByText(titulo).closest('th');
      return celda?.querySelector('span');
    };

    expect(capsula('Primero')).toHaveAttribute('data-tono', 'indigo');
    expect(capsula('Segundo')).toHaveAttribute('data-tono', 'esmeralda');
    expect(capsula('Tercero')).toHaveAttribute('data-tono', 'ambar');
    // Acento sobrio: raya inferior, sin relleno pastel.
    expect(capsula('Primero')?.className).toContain('border-b-2');
    expect(capsula('Primero')?.className).not.toMatch(/\bbg-/);
    expect(headerRows(container)).toHaveLength(2);
  });

  it('con extraCabeceros y extraExtracabeceros pinta tres niveles con spans correctos', () => {
    interface Registro {
      fechaCreacion: string;
      fechaInicio: string;
      monto: number;
      estatus: string;
    }

    const COLUMNAS_REGISTRO: ColumnDef<Registro, unknown>[] = [
      { accessorKey: 'fechaCreacion', header: 'Fecha creación' },
      { accessorKey: 'fechaInicio', header: 'Fecha inicio' },
      { accessorKey: 'monto', header: 'Monto' },
      { accessorKey: 'estatus', header: 'Estatus' },
    ];

    const DATOS_REGISTRO: Registro[] = [
      { fechaCreacion: '2026-01-01', fechaInicio: '2026-01-02', monto: 10, estatus: 'Activo' },
    ];

    const { container } = render(
      <DataTable
        columns={COLUMNAS_REGISTRO}
        data={DATOS_REGISTRO}
        extraCabeceros={[
          { id: 'fechas', titulo: 'Fechas', columnas: ['fechaCreacion', 'fechaInicio'] },
          { id: 'importe', titulo: 'Importe', columnas: ['monto'] },
        ]}
        extraExtracabeceros={[
          {
            id: 'resumen',
            titulo: 'Resumen',
            columnas: ['fechaCreacion', 'fechaInicio', 'monto'],
          },
        ]}
      />
    );

    const filas = headerRows(container);
    expect(filas).toHaveLength(3);

    const resumen = screen.getByText('Resumen').closest('th');
    expect(resumen).toHaveAttribute('scope', 'colgroup');
    expect(resumen).toHaveAttribute('colspan', '3');

    const fechas = screen.getByText('Fechas').closest('th');
    expect(fechas).toHaveAttribute('colspan', '2');
    const importe = screen.getByText('Importe').closest('th');
    expect(importe).toHaveAttribute('colspan', '1');

    const estatus = screen.getByText('Estatus').closest('th');
    expect(estatus).toHaveAttribute('scope', 'col');
    expect(estatus).toHaveAttribute('rowspan', '3');
    expect(filas[0].querySelectorAll('th')).toHaveLength(2);
    expect(filas[1].querySelectorAll('th')).toHaveLength(2);
    expect(filas[2].querySelectorAll('th')).toHaveLength(3);
  });

  it('permite grupos medios sin superior y los coloca en la primera fila con rowSpan 2', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = render(
      <DataTable
        columns={COLUMNAS_LETRAS.slice(0, 4)}
        data={DATOS_LETRAS}
        extraCabeceros={[
          { id: 'izquierda', titulo: 'Izquierda', columnas: ['a'] },
          { id: 'derecha', titulo: 'Derecha', columnas: ['c'] },
        ]}
        extraExtracabeceros={[{ id: 'superior', titulo: 'Superior', columnas: ['a', 'b'] }]}
      />
    );

    const derecha = screen.getByText('Derecha').closest('th');
    expect(derecha).toHaveAttribute('scope', 'colgroup');
    expect(derecha).toHaveAttribute('rowspan', '2');
    expect(headerRows(container)[0]).toContainElement(derecha);
    expect(warn).not.toHaveBeenCalled();
    expectCabeceraCompleta(container, ['A', 'B', 'C', 'D'], 4);
  });

  it('ignora un grupo medio que intersecta parcialmente al superior', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = render(
      <DataTable
        columns={COLUMNAS_LETRAS.slice(0, 4)}
        data={DATOS_LETRAS}
        extraCabeceros={[{ id: 'parcial', titulo: 'Parcial', columnas: ['b', 'c'] }]}
        extraExtracabeceros={[{ id: 'superior', titulo: 'Superior', columnas: ['a', 'b'] }]}
      />
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no está contenido'));
    expect(screen.queryByText('Parcial')).toBeNull();
    expectCabeceraCompleta(container, ['A', 'B', 'C', 'D'], 4);
  });

  it('mantiene columnas no agrupadas antes, entre y después de los grupos', () => {
    const { container } = render(
      <DataTable
        columns={COLUMNAS_LETRAS}
        data={DATOS_LETRAS}
        extraCabeceros={[
          { id: 'izquierda', titulo: 'Izquierda', columnas: ['b', 'c'] },
          { id: 'derecha', titulo: 'Derecha', columnas: ['e'] },
        ]}
      />
    );

    expectCabeceraCompleta(container, ['A', 'B', 'C', 'D', 'E', 'F'], 6);

    const sinGrupoA = screen.getByText('A').closest('th');
    expect(sinGrupoA).toHaveAttribute('rowspan', '2');
    expect(sinGrupoA?.className).toContain('align-bottom');

    const sinGrupoD = screen.getByText('D').closest('th');
    expect(sinGrupoD?.className).toContain('shadow-[inset_1px_0_0_var(--border)]');
    expect(sinGrupoD?.className).not.toContain('border-l');
    expect(sinGrupoD?.className).toContain('align-bottom');
  });

  it('reduce el span del grupo medio y del superior al ocultar una hoja', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        columns={COLUMNAS_LETRAS.slice(0, 4)}
        data={DATOS_LETRAS}
        showColumnToggle
        extraCabeceros={[
          { id: 'izquierda', titulo: 'Izquierda', columnas: ['a', 'b'] },
          { id: 'derecha', titulo: 'Derecha', columnas: ['c', 'd'] },
        ]}
        extraExtracabeceros={[
          { id: 'superior', titulo: 'Superior', columnas: ['a', 'b', 'c', 'd'] },
        ]}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Configurar columnas' }));
    await user.click(screen.getByRole('checkbox', { name: 'B' }));

    expect(screen.getByText('Superior').closest('th')).toHaveAttribute('colspan', '3');
    expect(screen.getByText('Izquierda').closest('th')).toHaveAttribute('colspan', '1');
    expect(screen.getByText('Derecha').closest('th')).toHaveAttribute('colspan', '2');
    expectCabeceraCompleta(container, ['A', 'C', 'D'], 3);
  });

  it('muestra el configurador de columnas con etiqueta textual cuando se solicita', async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        showColumnToggle
        columnToggleLabel="Configurar tabla"
      />
    );

    const boton = screen.getByRole('button', { name: 'Configurar tabla' });
    expect(boton).toHaveTextContent('Configurar tabla');

    await user.click(boton);
    expect(screen.getByRole('checkbox', { name: 'Nombre' })).toBeVisible();
  });

  it('respeta la visibilidad controlada por el consumidor', () => {
    render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        columnVisibilityState={{ nombre: true, puesto: false, acciones: true }}
      />
    );

    expect(screen.getByRole('columnheader', { name: 'Nombre' })).toBeVisible();
    expect(screen.queryByRole('columnheader', { name: 'Puesto' })).toBeNull();
  });

  it('delega la configuración de tabla cuando el consumidor proporciona la acción', async () => {
    const user = userEvent.setup();
    const onConfigureTable = vi.fn();
    render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        onConfigureTable={onConfigureTable}
        configureTableLabel="Configurar tabla"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Configurar tabla' }));

    expect(onConfigureTable).toHaveBeenCalledOnce();
    expect(screen.queryByRole('checkbox', { name: 'Nombre' })).toBeNull();
  });

  it('reevalúa el solapamiento sobre las columnas visibles al ocultar la compartida', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        columns={COLUMNAS_LETRAS.slice(0, 3)}
        data={DATOS_LETRAS}
        showColumnToggle
        extraCabeceros={[
          { id: 'g1', titulo: 'G1', columnas: ['a', 'b'] },
          { id: 'g2', titulo: 'G2', columnas: ['b', 'c'] },
        ]}
      />
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('se solapan'));
    expect(screen.queryByText('G2')).toBeNull();

    warn.mockClear();
    await user.click(screen.getByRole('button', { name: 'Configurar columnas' }));
    await user.click(screen.getByRole('checkbox', { name: 'B' }));

    expect(screen.getByText('G2')).toBeInTheDocument();
    expect(warn).not.toHaveBeenCalled();
    expectCabeceraCompleta(container, ['A', 'C'], 2);
  });

  it('reevalúa la contigüidad sobre las columnas visibles al ocultar la intermedia', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        columns={COLUMNAS_LETRAS.slice(0, 3)}
        data={DATOS_LETRAS}
        showColumnToggle
        extraCabeceros={[{ id: 'extremos', titulo: 'Extremos', columnas: ['a', 'c'] }]}
      />
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('bloque contiguo'));
    expect(screen.queryByText('Extremos')).toBeNull();

    warn.mockClear();
    await user.click(screen.getByRole('button', { name: 'Configurar columnas' }));
    await user.click(screen.getByRole('checkbox', { name: 'B' }));

    expect(screen.getByText('Extremos')).toBeInTheDocument();
    expect(warn).not.toHaveBeenCalled();
    expectCabeceraCompleta(container, ['A', 'C'], 2);
  });

  it('recalcula el span con columnas ocultas y elimina el grupo totalmente oculto', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        showColumnToggle
        extraCabeceros={[{ id: 'datos', titulo: 'Datos', columnas: ['nombre', 'puesto'] }]}
      />
    );

    expect(screen.getByText('Datos').closest('th')).toHaveAttribute('colspan', '2');

    await user.click(screen.getByRole('button', { name: 'Configurar columnas' }));
    await user.click(screen.getByRole('checkbox', { name: 'Puesto' }));
    expect(screen.getByText('Datos').closest('th')).toHaveAttribute('colspan', '1');

    await user.click(screen.getByRole('checkbox', { name: 'Nombre' }));
    expect(screen.queryByText('Datos')).toBeNull();
    expect(headerRows(container)[0].querySelectorAll('th')).toHaveLength(1);
  });

  it('ignora un grupo no contiguo y avisa sin corromper los encabezados', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        extraCabeceros={[{ id: 'invalido', titulo: 'Inválido', columnas: ['nombre', 'acciones'] }]}
      />
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('bloque contiguo'));
    expect(headerRows(container)).toHaveLength(1);
    expect(container.querySelectorAll('thead th')).toHaveLength(COLUMNS.length);
    expect(screen.queryByText('Inválido')).toBeNull();
  });

  it('ignora ids desconocidos y solapamientos conservando las columnas normales', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        extraCabeceros={[
          { id: 'conocido', titulo: 'Conocido', columnas: ['nombre', 'puesto'] },
          { id: 'desconocido', titulo: 'Desconocido', columnas: ['inexistente'] },
          { id: 'solapado', titulo: 'Solapado', columnas: ['puesto', 'acciones'] },
        ]}
      />
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no existe'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('se solapan'));
    expect(screen.getByText('Conocido').closest('th')).toHaveAttribute('colspan', '2');
    expect(screen.getByText('Acciones').closest('th')).toHaveAttribute('scope', 'col');
    expect(screen.queryByText('Desconocido')).toBeNull();
    expect(screen.queryByText('Solapado')).toBeNull();
    expect(headerRows(container)).toHaveLength(2);
  });

  it('ignora columnas repetidas y la columna de selección dentro de un grupo', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        enableRowSelection
        extraCabeceros={[
          { id: 'repetido', titulo: 'Repetido', columnas: ['nombre', 'nombre'] },
          { id: 'seleccion', titulo: 'Selección', columnas: ['select', 'puesto'] },
        ]}
      />
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('repite'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('selección'));
    expect(headerRows(container)).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'Seleccionar todos' })).toBeInTheDocument();
    expect(screen.queryByText('Repetido')).toBeNull();
    expect(screen.queryByText('Selección')).toBeNull();
  });

  it('permite agrupar una columna de datos con id select sin selección activa', () => {
    interface FilaSelect {
      nombre: string;
    }

    const columnas: ColumnDef<FilaSelect, unknown>[] = [
      { id: 'select', header: 'Select', cell: () => <span>dato</span> },
      { accessorKey: 'nombre', header: 'Nombre' },
    ];

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = render(
      <DataTable
        columns={columnas}
        data={[{ nombre: 'Ana' }]}
        extraCabeceros={[{ id: 'datos', titulo: 'Datos', columnas: ['select', 'nombre'] }]}
      />
    );

    expect(warn).not.toHaveBeenCalled();
    expect(screen.getByText('Datos').closest('th')).toHaveAttribute('colspan', '2');
    expectCabeceraCompleta(container, ['Select', 'Nombre'], 2);
  });

  it('conserva el filtro de una hoja dentro de cabeceras agrupadas', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        columns={COLUMNS}
        data={[
          { nombre: 'Ana', puesto: 'RH' },
          { nombre: 'Beto', puesto: 'TI' },
        ]}
        extraCabeceros={[{ id: 'datos', titulo: 'Datos', columnas: ['nombre', 'puesto'] }]}
        filterConfig={{ tableId: 'prueba-grupo-filtro', searchableColumns: ['nombre'] }}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Filtrar Nombre' }));
    await user.click(screen.getByRole('button', { name: 'Texto' }));
    await user.type(screen.getByPlaceholderText('Ingrese valor...'), 'Ana');
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));

    expect(bodyRows(container)).toHaveLength(1);
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.queryByText('Beto')).toBeNull();
  });

  it('mantiene la selección fuera de los grupos', () => {
    const { container } = render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        enableRowSelection
        extraCabeceros={[{ id: 'datos', titulo: 'Datos', columnas: ['nombre', 'puesto'] }]}
      />
    );

    const seleccion = screen.getByRole('checkbox', { name: 'Seleccionar todos' }).closest('th');
    expect(seleccion).toHaveAttribute('scope', 'col');
    expect(seleccion).toHaveAttribute('rowspan', '2');
    expect(screen.getByText('Datos').closest('th')).toHaveAttribute('colspan', '2');
    expect(headerRows(container)).toHaveLength(2);
  });

  it('ignora extraExtracabeceros si falta extraCabeceros y avisa', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        extraExtracabeceros={[{ id: 'resumen', titulo: 'Resumen', columnas: ['nombre', 'puesto'] }]}
      />
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('extraCabeceros'));
    expect(headerRows(container)).toHaveLength(1);
    expect(screen.queryByText('Resumen')).toBeNull();
  });
});

describe('DataTable · cabeceras agrupadas antes de que llegue el esquema', () => {
  interface ValorNombre {
    nombre: string;
    valor: string;
  }

  const COLUMNAS_VALOR: ColumnDef<ValorNombre, unknown>[] = [
    { accessorKey: 'nombre', header: 'Nombre' },
    { accessorKey: 'valor', header: 'Valor' },
  ];

  const GRUPO_DATOS = [{ id: 'datos', titulo: 'Datos', columnas: ['nombre', 'valor'] }];

  const renderTabla = (
    columns: ColumnDef<ValorNombre, unknown>[],
    extraCabeceros: { id: string; titulo: string; columnas: string[] }[]
  ) => <DataTable columns={columns} data={[]} pagination={false} extraCabeceros={extraCabeceros} />;

  it('no advierte con columnas vacías al primer render y pinta el grupo al llegar las columnas', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container, rerender } = render(renderTabla([], GRUPO_DATOS));

    expect(warn).not.toHaveBeenCalled();
    expect(screen.queryByText('Datos')).toBeNull();

    rerender(renderTabla(COLUMNAS_VALOR, GRUPO_DATOS));

    expect(warn).not.toHaveBeenCalled();
    const grupo = screen.getByText('Datos').closest('th');
    expect(grupo).toHaveAttribute('scope', 'colgroup');
    expect(grupo).toHaveAttribute('colspan', '2');
    expect(headerRows(container)).toHaveLength(2);
  });

  it('sí advierte cuando el grupo referencia una columna inexistente', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(
      <DataTable
        columns={COLUMNAS_VALOR}
        data={[]}
        pagination={false}
        extraCabeceros={[
          ...GRUPO_DATOS,
          { id: 'fantasma', titulo: 'Fantasma', columnas: ['inexistente'] },
        ]}
      />
    );

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('la columna "inexistente" no existe')
    );
    expect(screen.queryByText('Fantasma')).toBeNull();
    expect(screen.getByText('Datos').closest('th')).toHaveAttribute('colspan', '2');
  });
});

describe('DataTable · altura redimensionable', () => {
  it('solo muestra la línea de redimensión cuando hay onHeightChange', () => {
    render(<DataTable columns={COLUMNS} data={DATOS} height={400} />);
    expect(screen.queryByRole('separator', { name: 'Cambiar la altura de la tabla' })).toBeNull();
  });

  it('cambia la altura con el teclado y respeta el mínimo', async () => {
    const user = userEvent.setup();
    const onHeightChange = vi.fn();
    render(
      <DataTable columns={COLUMNS} data={DATOS} height={400} onHeightChange={onHeightChange} />
    );

    const linea = screen.getByRole('separator', { name: 'Cambiar la altura de la tabla' });
    linea.focus();
    await user.keyboard('{ArrowDown}');
    expect(onHeightChange).toHaveBeenLastCalledWith(420);
    await user.keyboard('{ArrowUp}');
    expect(onHeightChange).toHaveBeenLastCalledWith(380);
  });
});
describe('DataTable · anchos de columna fijos', () => {
  const anchosCol = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('colgroup col')).map(
      (col) => (col as HTMLElement).style.width
    );

  it('sin columnWidths conserva el ancho automático y no muestra asas', () => {
    const { container } = render(<DataTable columns={COLUMNS} data={DATOS} />);
    expect(container.querySelector('colgroup')).toBeNull();
    expect(container.querySelector('table')).not.toHaveClass('table-fixed');
    expect(screen.queryByRole('separator', { name: /Cambiar el ancho/ })).toBeNull();
  });

  it('mantiene los mismos anchos mientras carga el skeleton y con datos', () => {
    const anchos = { nombre: 260, puesto: 140 };
    const { container, rerender } = render(
      <DataTable columns={COLUMNS} data={[]} loading columnWidths={anchos} />
    );
    expect(container.querySelector('table')).toHaveClass('table-fixed');
    // La última <col> sin ancho absorbe el sobrante; «acciones» usa su size por defecto.
    expect(anchosCol(container)).toEqual(['260px', '140px', '150px', '']);
    const enCarga = anchosCol(container);

    rerender(<DataTable columns={COLUMNS} data={DATOS} columnWidths={anchos} />);
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(anchosCol(container)).toEqual(enCarga);
    // Cada fila lleva la celda de relleno para la última <col>.
    expect(bodyRows(container)[0].querySelectorAll('td')).toHaveLength(4);
  });

  it('cambia el ancho con el teclado sin ordenar la columna', async () => {
    const user = userEvent.setup();
    const onColumnWidthsChange = vi.fn();
    const columnas: ColumnDef<Persona, unknown>[] = [
      { accessorKey: 'nombre', header: 'Nombre', enableSorting: true },
      { accessorKey: 'puesto', header: 'Puesto' },
    ];
    render(
      <DataTable
        columns={columnas}
        data={DATOS}
        columnWidths={{ nombre: 200 }}
        onColumnWidthsChange={onColumnWidthsChange}
      />
    );

    const asa = screen.getByRole('separator', { name: 'Cambiar el ancho de la columna Nombre' });
    await user.click(asa);
    // Sigue el icono de «sin orden»: el clic en el asa no llega al encabezado.
    expect(asa.closest('th')?.querySelector('svg.opacity-40')).not.toBeNull();

    asa.focus();
    await user.keyboard('{ArrowRight}');
    expect(onColumnWidthsChange).toHaveBeenLastCalledWith({ nombre: 216 });
    await user.keyboard('{ArrowLeft}');
    expect(onColumnWidthsChange).toHaveBeenLastCalledWith({ nombre: 184 });
  });

  it('con doble clic la columna ocupa el espacio libre solo si todo cabe sin scroll', async () => {
    const user = userEvent.setup();
    const onColumnWidthsChange = vi.fn();
    const anchoVisible = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockReturnValue(1000);
    const anchos = { nombre: 200, puesto: 150, acciones: 100 };
    const { rerender } = render(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        columnWidths={anchos}
        onColumnWidthsChange={onColumnWidthsChange}
      />
    );

    await user.dblClick(
      screen.getByRole('separator', { name: 'Cambiar el ancho de la columna Acciones' })
    );
    expect(onColumnWidthsChange).toHaveBeenLastCalledWith({ ...anchos, acciones: 650 });

    onColumnWidthsChange.mockClear();
    rerender(
      <DataTable
        columns={COLUMNS}
        data={DATOS}
        columnWidths={{ ...anchos, nombre: 900 }}
        onColumnWidthsChange={onColumnWidthsChange}
      />
    );
    await user.dblClick(
      screen.getByRole('separator', { name: 'Cambiar el ancho de la columna Acciones' })
    );
    expect(onColumnWidthsChange).not.toHaveBeenCalled();
    anchoVisible.mockRestore();
  });
});
describe('DataTable · barra de filtros', () => {
  it('muestra «Limpiar filtros» con icono y lo ejecuta', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(
      <DataTable columns={COLUMNS} data={DATOS} toolbar={{ showClear: true, onClear }} />
    );

    const boton = screen.getByRole('button', { name: 'Limpiar filtros' });
    expect(boton.querySelector('svg')).not.toBeNull();
    await user.click(boton);
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
