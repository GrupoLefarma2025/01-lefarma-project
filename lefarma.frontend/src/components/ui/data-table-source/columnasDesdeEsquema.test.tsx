import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ColumnDef } from '@tanstack/react-table';
import { columnasDesdeEsquema } from './columnasDesdeEsquema';
import type { AccionEsquema, ColumnaEsquema, FilaConsulta } from './types';

type CeldaRenderizable = (contexto: { row: { original: FilaConsulta } }) => ReactNode;

function renderizarCelda(columna: ColumnDef<FilaConsulta, unknown>, fila: FilaConsulta): ReactNode {
  const celda = columna.cell as unknown as CeldaRenderizable | undefined;
  return celda ? celda({ row: { original: fila } }) : null;
}

function Tabla({
  columnas,
  filas,
}: {
  columnas: ColumnDef<FilaConsulta, unknown>[];
  filas: FilaConsulta[];
}) {
  return (
    <table>
      <tbody>
        {filas.map((fila, indice) => (
          <tr key={indice}>
            {columnas.map((columna) => (
              <td key={columna.id}>{renderizarCelda(columna, fila)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const COLUMNAS: ColumnaEsquema[] = [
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
    id: 'fecha',
    etiqueta: 'Fecha',
    tipo: 'fecha',
    ordenable: false,
    filtrable: true,
    buscable: false,
    opciones: null,
  },
  {
    id: 'fechaHora',
    etiqueta: 'Actualizada',
    tipo: 'fechaHora',
    ordenable: true,
    filtrable: true,
    buscable: false,
    opciones: null,
  },
  {
    id: 'monto',
    etiqueta: 'Monto',
    tipo: 'moneda',
    ordenable: true,
    filtrable: true,
    buscable: false,
    opciones: null,
  },
  {
    id: 'cantidad',
    etiqueta: 'Cantidad',
    tipo: 'numero',
    ordenable: true,
    filtrable: true,
    buscable: false,
    opciones: null,
  },
  {
    id: 'estado',
    etiqueta: 'Estado',
    tipo: 'badge',
    ordenable: true,
    filtrable: true,
    buscable: false,
    opciones: null,
  },
  {
    id: 'payload',
    etiqueta: 'Payload',
    tipo: 'json',
    ordenable: false,
    filtrable: false,
    buscable: false,
    opciones: null,
  },
];

const COLUMNAS_SIMPLES: ColumnaEsquema[] = [
  {
    id: 'nombre',
    etiqueta: 'Variable',
    tipo: 'texto',
    ordenable: true,
    filtrable: true,
    buscable: true,
    opciones: null,
  },
];

const FILA: FilaConsulta = {
  id: 7,
  nombre: 'SMTP',
  clave: 'smtp.host',
  activo: true,
  fecha: '2026-03-05',
  fechaHora: '2026-03-05T14:30:00',
  monto: 1234,
  cantidad: 1234567.5,
  estado: 'vigente',
  payload: { a: 1 },
};

const ACCIONES: AccionEsquema[] = [
  { id: 'editar', etiqueta: 'Editar', icono: 'pencil', variante: 'default', confirmar: null },
  {
    id: 'desactivar',
    etiqueta: 'Desactivar',
    icono: 'ban',
    variante: 'destructive',
    confirmar: '¿Desactivar la variable?',
  },
  {
    id: 'historial',
    etiqueta: 'Historial',
    icono: 'history',
    variante: 'default',
    confirmar: null,
  },
];

describe('columnasDesdeEsquema', () => {
  it('pinta cada tipo con su formato', () => {
    render(<Tabla columnas={columnasDesdeEsquema(COLUMNAS, { rowKey: 'id' })} filas={[FILA]} />);

    expect(screen.getByText('SMTP')).toBeInTheDocument();
    expect(screen.getByText('smtp.host')).toHaveClass('font-mono');
    expect(screen.getByText('Sí')).toBeInTheDocument();
    expect(screen.getByText('05 mar 2026')).toBeInTheDocument();
    expect(screen.getByText(/05 mar 2026, 02:30/)).toBeInTheDocument();
    expect(screen.getByText('$1,234')).toBeInTheDocument();
    expect(screen.getByText('1,234,567.5')).toBeInTheDocument();
    expect(screen.getByText('vigente')).toBeInTheDocument();
    expect(screen.getByText('{"a":1}')).toBeInTheDocument();
  });

  it('pinta un guion cuando el valor viene vacío o no existe', () => {
    render(
      <Tabla
        columnas={columnasDesdeEsquema(COLUMNAS_SIMPLES, { rowKey: 'id' })}
        filas={[{ id: 1 }]}
      />
    );

    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('usa el renderer personalizado y cae al formato del tipo cuando no hay', () => {
    const renderizar = vi.fn((idColumna: string, fila: FilaConsulta) =>
      idColumna === 'nombre' ? <strong>{`Personal ${String(fila.nombre)}`}</strong> : undefined
    );

    render(
      <Tabla
        columnas={columnasDesdeEsquema(COLUMNAS_SIMPLES, { rowKey: 'id', renderizar })}
        filas={[FILA]}
      />
    );

    expect(screen.getByText('Personal SMTP')).toBeInTheDocument();
  });

  it('respeta la marca de ordenable del esquema', () => {
    const columnas = columnasDesdeEsquema(COLUMNAS, { rowKey: 'id' });

    expect(columnas.find((columna) => columna.id === 'nombre')?.header).toBe('Variable');
    expect(columnas.find((columna) => columna.id === 'nombre')?.enableSorting).toBe(true);
    expect(columnas.find((columna) => columna.id === 'fecha')?.enableSorting).toBe(false);
  });

  it('no agrega la columna de acciones cuando no hay manejador', () => {
    const columnas = columnasDesdeEsquema(COLUMNAS, { rowKey: 'id' });

    expect(columnas.some((columna) => columna.id === 'acciones')).toBe(false);
  });

  it('inserta las columnas extra después de su ancla y deja las demás antes de acciones', () => {
    const columnas = columnasDesdeEsquema<FilaConsulta>(COLUMNAS_SIMPLES, {
      rowKey: 'id',
      accionesEsquema: ACCIONES,
      accionesPorFila: {},
      ejecutarAccion: vi.fn(),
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
        {
          id: 'huerfana',
          header: '',
          cell: () => <span>huerfana</span>,
          meta: { despuesDe: 'no-existe' },
        },
      ],
    });

    expect(columnas.map((columna) => columna.id)).toEqual([
      'nombre',
      'destinos',
      'huerfana',
      'copiar',
      'acciones',
    ]);
  });

  it('inserta una columna extra encadenada después de otra columna extra', () => {
    const columnas = columnasDesdeEsquema<FilaConsulta>(COLUMNAS_SIMPLES, {
      rowKey: 'id',
      columnasExtra: [
        {
          id: 'destinos',
          header: 'Destinos',
          cell: () => <span>destinos</span>,
          meta: { despuesDe: 'activo' },
        },
        {
          id: 'activo',
          header: 'Estado',
          cell: () => <span>activo</span>,
          meta: { despuesDe: 'nombre' },
        },
      ],
    });

    expect(columnas.map((columna) => columna.id)).toEqual(['nombre', 'activo', 'destinos']);
  });

  it('muestra solo las acciones habilitadas por fila y las ejecuta', async () => {
    const usuario = userEvent.setup();
    const ejecutarAccion = vi.fn();

    render(
      <Tabla
        columnas={columnasDesdeEsquema<FilaConsulta>(COLUMNAS_SIMPLES, {
          rowKey: 'id',
          accionesEsquema: ACCIONES,
          accionesPorFila: { '7': ['editar', 'desactivar'] },
          ejecutarAccion,
        })}
        filas={[{ id: 7, nombre: 'SMTP' }]}
      />
    );

    await usuario.click(screen.getByRole('button', { name: 'Acciones' }));

    expect(await screen.findByText('Editar')).toBeInTheDocument();
    expect(screen.getByText('Desactivar')).toBeInTheDocument();
    expect(screen.queryByText('Historial')).toBeNull();

    await usuario.click(screen.getByText('Editar'));

    expect(ejecutarAccion).toHaveBeenCalledWith('editar', { id: 7, nombre: 'SMTP' });
  });

  it('pinta un guion cuando la fila no tiene acciones disponibles', () => {
    render(
      <Tabla
        columnas={columnasDesdeEsquema<FilaConsulta>(COLUMNAS_SIMPLES, {
          rowKey: 'id',
          accionesEsquema: ACCIONES,
          accionesPorFila: {},
          ejecutarAccion: vi.fn(),
        })}
        filas={[{ id: 7, nombre: 'SMTP' }]}
      />
    );

    expect(screen.queryByRole('button', { name: 'Acciones' })).toBeNull();
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
