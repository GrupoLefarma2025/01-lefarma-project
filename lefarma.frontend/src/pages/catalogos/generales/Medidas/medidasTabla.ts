import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.medidas`. */
export const FUENTE_MEDIDAS = 'catalogos.medidas';

export const CABECEROS_SUPERIORES_MEDIDAS: GrupoCabeceroDataTable[] = [
  { id: 'medida', titulo: 'Medida', columnas: ['idMedida', 'nombre', 'descripcion', 'unidades'], tono: 'indigo' },
  { id: 'registro', titulo: 'Registro', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_MEDIDAS: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idMedida', 'nombre', 'descripcion'], tono: 'indigo' },
  { id: 'contenido', titulo: 'Contenido', columnas: ['unidades'], tono: 'violeta' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_MEDIDAS: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idMedida: { type: 'number' },
  unidades: { type: 'number' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_MEDIDAS: DefinicionTabla = {
  tableId: 'cxp.catalogos.medidas',
  titulo: 'Medidas',
  columnas: [
    { id: 'idMedida', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'nombre', etiqueta: 'Medida', ordenable: true, filtrable: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
    { id: 'unidades', etiqueta: 'Unidades', ordenable: true, filtrable: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['nombre', 'descripcion', 'unidades', 'activo'],
  ordenInicial: { campo: 'nombre', desc: false },
  anchosColumnas: {
    idMedida: 80,
    nombre: 240,
    descripcion: 340,
    unidades: 130,
    activo: 120,
    fechaCreacion: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
