import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.tipos-gasto`. */
export const FUENTE_TIPOS_GASTO = 'catalogos.tipos-gasto';

export const CABECEROS_SUPERIORES_TIPOS_GASTO: GrupoCabeceroDataTable[] = [
  { id: 'gasto', titulo: 'Tipo de gasto', columnas: ['idTipoGasto', 'nombre', 'clave', 'descripcion', 'requiereComprobacionPago', 'requiereComprobacionGasto'], tono: 'indigo' },
  { id: 'registro', titulo: 'Registro', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_TIPOS_GASTO: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idTipoGasto', 'nombre', 'clave', 'descripcion'], tono: 'indigo' },
  { id: 'comprobacion', titulo: 'Comprobación', columnas: ['requiereComprobacionPago', 'requiereComprobacionGasto'], tono: 'violeta' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_TIPOS_GASTO: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idTipoGasto: { type: 'number' },
  requiereComprobacionPago: { type: 'boolean' },
  requiereComprobacionGasto: { type: 'boolean' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_TIPOS_GASTO: DefinicionTabla = {
  tableId: 'cxp.catalogos.tipos-gasto',
  titulo: 'Tipos de gasto',
  columnas: [
    { id: 'idTipoGasto', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'nombre', etiqueta: 'Tipo de gasto', ordenable: true, filtrable: true },
    { id: 'clave', etiqueta: 'Clave', ordenable: true, filtrable: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
    { id: 'requiereComprobacionPago', etiqueta: 'Comprobación de pago', ordenable: true, filtrable: true },
    { id: 'requiereComprobacionGasto', etiqueta: 'Comprobación de gasto', ordenable: true, filtrable: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'requiereComprobacionPago', etiqueta: 'Comprobación de pago' },
    { id: 'requiereComprobacionGasto', etiqueta: 'Comprobación de gasto' },
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['nombre', 'clave', 'descripcion', 'requiereComprobacionPago', 'requiereComprobacionGasto', 'activo'],
  ordenInicial: { campo: 'nombre', desc: false },
  anchosColumnas: {
    idTipoGasto: 80,
    nombre: 260,
    clave: 120,
    descripcion: 320,
    requiereComprobacionPago: 180,
    requiereComprobacionGasto: 190,
    activo: 120,
    fechaCreacion: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
