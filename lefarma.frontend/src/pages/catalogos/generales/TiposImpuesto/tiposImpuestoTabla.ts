import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.tipos-impuesto`. */
export const FUENTE_TIPOS_IMPUESTO = 'catalogos.tipos-impuesto';

export const CABECEROS_SUPERIORES_TIPOS_IMPUESTO: GrupoCabeceroDataTable[] = [
  { id: 'impuesto', titulo: 'Tipo de impuesto', columnas: ['idTipoImpuesto', 'nombre', 'clave', 'tasa', 'descripcion'], tono: 'indigo' },
  { id: 'registro', titulo: 'Registro', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_TIPOS_IMPUESTO: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idTipoImpuesto', 'nombre', 'clave'], tono: 'indigo' },
  { id: 'calculo', titulo: 'Cálculo', columnas: ['tasa', 'descripcion'], tono: 'violeta' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_TIPOS_IMPUESTO: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idTipoImpuesto: { type: 'number' },
  tasa: { type: 'number' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_TIPOS_IMPUESTO: DefinicionTabla = {
  tableId: 'cxp.catalogos.tipos-impuesto',
  titulo: 'Tipos de impuesto',
  columnas: [
    { id: 'idTipoImpuesto', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'nombre', etiqueta: 'Tipo de impuesto', ordenable: true, filtrable: true },
    { id: 'clave', etiqueta: 'Clave', ordenable: true, filtrable: true },
    { id: 'tasa', etiqueta: 'Tasa', ordenable: true, filtrable: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['nombre', 'clave', 'tasa', 'descripcion', 'activo'],
  ordenInicial: { campo: 'nombre', desc: false },
  anchosColumnas: {
    idTipoImpuesto: 80,
    nombre: 260,
    clave: 120,
    tasa: 110,
    descripcion: 340,
    activo: 120,
    fechaCreacion: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
