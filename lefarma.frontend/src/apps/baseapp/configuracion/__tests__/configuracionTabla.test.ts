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
    expect(configuracion.alturaTabla).toBe(600);
    // Destinos y Valor no se ordenan ni filtran por defecto.
    expect(configuracion.columnasOrdenables).not.toContain('destinos');
    expect(configuracion.columnasFiltrables).not.toContain('destinos');
    expect(configuracion.columnasOrdenables).not.toContain('valor');
  });

  it('guarda y recupera la configuración por tabla', () => {
    const configuracion = {
      ...crearConfiguracionTablaInicial(),
      columnasVisibles: ['nombre', 'clave', 'valor'],
      columnasOrdenables: ['nombre', 'destinos'],
      columnasFiltrables: ['destinos'],
      filtrosVisibles: ['namespace', 'estado'],
      ordenInicial: { campo: 'nombre', desc: false },
      mostrarCabeceras: false,
      alturaTabla: null,
      tamanoPagina: 50,
      anchosColumnas: { ...crearConfiguracionTablaInicial().anchosColumnas, nombre: 420 },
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

  it('traduce el filtro de destinos a las banderas del servidor', () => {
    expect(
      filtrosDeColumnas([
        {
          columnId: 'destinos',
          type: 'select',
          operator: 'contains',
          value: ['backend', 'sql'],
          displayLabel: 'Backend, SQL',
        },
      ])
    ).toEqual([
      { campo: 'disponibleBackend', op: 'eq', valor: true },
      { campo: 'disponibleSql', op: 'eq', valor: true },
    ]);
  });

  it('descarta una configuración corrupta y vuelve a los valores iniciales', () => {
    localStorage.setItem(STORAGE_KEY, '{respuesta inválida');

    expect(cargarConfiguracionTabla()).toEqual(crearConfiguracionTablaInicial());
  });

  it('sanea ids sin soporte del servidor y alturas fuera de rango', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          ...crearConfiguracionTablaInicial(),
          tableId: 'configuracion.variables',
          columnasOrdenables: ['nombre', 'valor', 'campoInventado'],
          columnasFiltrables: ['valor', 'destinos'],
          alturaTabla: 50,
          tamanoPagina: 37,
        },
      ])
    );

    const configuracion = cargarConfiguracionTabla();
    expect(configuracion.tamanoPagina).toBe(20);

    expect(configuracion.columnasOrdenables).toEqual(['nombre']);
    expect(configuracion.columnasFiltrables).toEqual(['destinos']);
    expect(configuracion.alturaTabla).toBe(240);
  });

  it('completa los anchos guardados con los iniciales y los limita', () => {
    const inicial = crearConfiguracionTablaInicial();
    expect(inicial.anchosColumnas.nombre).toBe(340);

    const guardados: Record<string, unknown> = { ...inicial.anchosColumnas };
    delete guardados.nombre;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          ...inicial,
          tableId: 'configuracion.variables',
          anchosColumnas: { ...guardados, valor: 10, version: 'ancho', modulo: 5000 },
        },
      ])
    );

    const { anchosColumnas } = cargarConfiguracionTabla();
    expect(anchosColumnas.nombre).toBe(340);
    expect(anchosColumnas.valor).toBe(48);
    expect(anchosColumnas.modulo).toBe(1200);
    expect(anchosColumnas.version).toBe(inicial.anchosColumnas.version);
  });

  it('migra la configuración v1 (listas de desactivados, sin altura)', () => {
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
    expect(configuracion.columnasOrdenables).not.toContain('nombre');
    expect(configuracion.columnasOrdenables).toContain('clave');
    expect(configuracion.columnasFiltrables).not.toContain('clave');
    expect(configuracion.columnasFiltrables).toContain('nombre');
    expect(configuracion.columnasFiltrables).not.toContain('destinos');
    expect(configuracion.filtrosVisibles).toEqual(['namespace']);
    expect(configuracion.ordenInicial.campo).not.toBe('nombre');
    expect(configuracion.ordenInicial.desc).toBe(false);
    expect(configuracion.mostrarCabeceras).toBe(false);
    expect(configuracion.alturaTabla).toBe(600);
    expect(configuracion.anchosColumnas).toEqual(crearConfiguracionTablaInicial().anchosColumnas);
  });
});
