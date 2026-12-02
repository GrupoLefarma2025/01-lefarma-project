import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.formas-pago`. */
export const FUENTE_FORMAS_PAGO = 'catalogos.formas-pago';

export const CABECEROS_SUPERIORES_FORMAS_PAGO: GrupoCabeceroDataTable[] = [
  {
    id: 'formaPago',
    titulo: 'Forma de pago',
    columnas: ['idFormaPago', 'nombre', 'clave', 'descripcion', 'requiereCuenta'],
    tono: 'indigo',
  },
  { id: 'registro', titulo: 'Registro', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_FORMAS_PAGO: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idFormaPago', 'nombre', 'clave', 'descripcion'], tono: 'indigo' },
  { id: 'reglas', titulo: 'Reglas', columnas: ['requiereCuenta'], tono: 'violeta' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_FORMAS_PAGO: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idFormaPago: { type: 'number' },
  requiereCuenta: { type: 'boolean' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_FORMAS_PAGO: DefinicionTabla = {
  tableId: 'cxp.catalogos.formas-pago',
  titulo: 'Formas de pago',
  columnas: [
    { id: 'idFormaPago', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'nombre', etiqueta: 'Forma de pago', ordenable: true, filtrable: true },
    { id: 'clave', etiqueta: 'Clave', ordenable: true, filtrable: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
    { id: 'requiereCuenta', etiqueta: 'Requiere cuenta', ordenable: true, filtrable: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'requiereCuenta', etiqueta: 'Requiere cuenta' },
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['nombre', 'clave', 'descripcion', 'requiereCuenta', 'activo'],
  ordenInicial: { campo: 'nombre', desc: false },
  anchosColumnas: {
    idFormaPago: 80,
    nombre: 260,
    clave: 120,
    descripcion: 360,
    requiereCuenta: 160,
    activo: 120,
    fechaCreacion: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
