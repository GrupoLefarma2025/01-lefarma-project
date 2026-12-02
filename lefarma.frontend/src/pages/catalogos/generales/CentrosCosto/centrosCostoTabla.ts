import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.centros-costo`. */
export const FUENTE_CENTROS_COSTO = 'catalogos.centros-costo';

export const CABECEROS_SUPERIORES_CENTROS_COSTO: GrupoCabeceroDataTable[] = [
  { id: 'centro', titulo: 'Centro de costo', columnas: ['idCentroCosto', 'nombre', 'descripcion', 'limitePresupuesto'], tono: 'indigo' },
  { id: 'registro', titulo: 'Registro', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_CENTROS_COSTO: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idCentroCosto', 'nombre', 'descripcion'], tono: 'indigo' },
  { id: 'presupuesto', titulo: 'Presupuesto', columnas: ['limitePresupuesto'], tono: 'cian' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_CENTROS_COSTO: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idCentroCosto: { type: 'number' },
  limitePresupuesto: { type: 'number' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_CENTROS_COSTO: DefinicionTabla = {
  tableId: 'cxp.catalogos.centros-costo',
  titulo: 'Centros de costo',
  columnas: [
    { id: 'idCentroCosto', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'nombre', etiqueta: 'Centro de costo', ordenable: true, filtrable: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
    { id: 'limitePresupuesto', etiqueta: 'Límite de presupuesto', ordenable: true, filtrable: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['nombre', 'descripcion', 'limitePresupuesto', 'activo'],
  ordenInicial: { campo: 'nombre', desc: false },
  anchosColumnas: {
    idCentroCosto: 80,
    nombre: 260,
    descripcion: 340,
    limitePresupuesto: 200,
    activo: 120,
    fechaCreacion: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
