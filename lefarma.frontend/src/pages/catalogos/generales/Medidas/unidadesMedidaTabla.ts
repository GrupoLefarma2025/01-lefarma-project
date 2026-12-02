import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.unidades-medida`. */
export const FUENTE_UNIDADES_MEDIDA = 'catalogos.unidades-medida';

export const CABECEROS_SUPERIORES_UNIDADES_MEDIDA: GrupoCabeceroDataTable[] = [
  { id: 'unidad', titulo: 'Unidad de medida', columnas: ['idUnidadMedida', 'nombre', 'abreviatura', 'medida', 'descripcion'], tono: 'indigo' },
  { id: 'registro', titulo: 'Registro', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_UNIDADES_MEDIDA: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idUnidadMedida', 'nombre', 'abreviatura'], tono: 'indigo' },
  { id: 'clasificacion', titulo: 'Clasificación', columnas: ['medida', 'descripcion'], tono: 'violeta' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_UNIDADES_MEDIDA: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idUnidadMedida: { type: 'number' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_UNIDADES_MEDIDA: DefinicionTabla = {
  tableId: 'cxp.catalogos.unidades-medida',
  titulo: 'Unidades de medida',
  columnas: [
    { id: 'idUnidadMedida', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'nombre', etiqueta: 'Unidad', ordenable: true, filtrable: true },
    { id: 'abreviatura', etiqueta: 'Abreviatura', ordenable: true, filtrable: true },
    { id: 'medida', etiqueta: 'Medida', ordenable: true, filtrable: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'medida', etiqueta: 'Medida' },
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['nombre', 'abreviatura', 'medida', 'descripcion', 'activo'],
  ordenInicial: { campo: 'nombre', desc: false },
  anchosColumnas: {
    idUnidadMedida: 80,
    nombre: 220,
    abreviatura: 130,
    medida: 200,
    descripcion: 300,
    activo: 120,
    fechaCreacion: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
