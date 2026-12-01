import { beforeEach, describe, expect, it } from 'vitest';
import type { ColumnFilter } from '@/types/table.types';
import {
  crearConfiguracionTablaInicial,
  cargarConfiguracionTabla,
  filtrosDeColumnas,
  guardarConfiguracionTabla,
} from '../configuracionTabla';

const STORAGE_KEY = 'configuracion-tabla-servidor-v1';

describe('configuración de tabla del servidor', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('usa por defecto las columnas visibles actuales y todos los filtros', () => {
    const configuracion = crearConfiguracionTablaInicial();

    expect(configuracion.columnasVisibles).toEqual([
      'nombre',
      'modulo',
      'namespace',
      'tipoDato',
      'valor',
      'activo',
      'destinos',
      'version',
      'fechaModificacion',
    ]);
    expect(configuracion.filtrosVisibles).toHaveLength(6);
    expect(configuracion.ordenInicial).toEqual({
      campo: 'fechaModificacion',
      desc: true,
    });
    expect(configuracion.mostrarCabeceras).toBe(true);
  });

  it('guarda y recupera la configuración por tabla', () => {
    const configuracion = {
      ...crearConfiguracionTablaInicial(),
      columnasVisibles: ['nombre', 'clave', 'valor'],
      columnasNoOrdenables: ['clave'],
      filtrosVisibles: ['namespace', 'estado'],
      ordenInicial: { campo: 'nombre', desc: false },
      mostrarCabeceras: false,
    };

    guardarConfiguracionTabla(configuracion);

    expect(cargarConfiguracionTabla()).toEqual(configuracion);
  });

  it('traduce filtros de columna a filtros seguros del servidor', () => {
    const filtros: ColumnFilter[] = [
      {
        columnId: 'nombre',
        type: 'text',
        operator: 'exact',
        value: ['SMTP', 'API'],
        displayLabel: 'SMTP, API',
      },
      {
        columnId: 'version',
        type: 'number',
        operator: 'greaterThan',
        value: 2,
        displayLabel: '> 2',
      },
      {
        columnId: 'fechaModificacion',
        type: 'date',
        operator: 'between',
        value: ['2026-01-01', '2026-12-31'],
        displayLabel: '2026',
      },
      {
        columnId: 'activo',
        type: 'boolean',
        operator: 'true',
        value: true,
        displayLabel: 'Activa',
      },
    ];

    expect(filtrosDeColumnas(filtros)).toEqual([
      { campo: 'nombre', op: 'in', valor: ['SMTP', 'API'] },
      { campo: 'version', op: 'gt', valor: 2 },
      {
        campo: 'fechaModificacion',
        op: 'between',
        valor: ['2026-01-01', '2026-12-31'],
      },
      { campo: 'activo', op: 'eq', valor: true },
    ]);
  });

  it('descarta una configuración corrupta y vuelve a los valores iniciales', () => {
    localStorage.setItem(STORAGE_KEY, '{respuesta inválida');

    expect(cargarConfiguracionTabla()).toEqual(crearConfiguracionTablaInicial());
  });

  it('sanea columnas, filtros, duplicados y un orden inhabilitado', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          tableId: 'configuracion.variables',
          columnasVisibles: ['nombre', 'clave', 'nombre', 'campoInventado'],
          columnasNoOrdenables: ['nombre', 'campoInventado'],
          columnasNoFiltrables: ['clave', 'campoInventado'],
          filtrosVisibles: ['namespace', 'namespace', 'filtroInventado'],
          ordenInicial: { campo: 'nombre', desc: false },
          mostrarCabeceras: false,
        },
      ])
    );

    const configuracion = cargarConfiguracionTabla();

    expect(configuracion.columnasVisibles).toEqual(['nombre', 'clave']);
    expect(configuracion.columnasNoOrdenables).toEqual(['nombre']);
    expect(configuracion.columnasNoFiltrables).toEqual(['clave']);
    expect(configuracion.filtrosVisibles).toEqual(['namespace']);
    expect(configuracion.ordenInicial.campo).not.toBe('nombre');
    expect(configuracion.ordenInicial.desc).toBe(false);
    expect(configuracion.mostrarCabeceras).toBe(false);
  });
});
