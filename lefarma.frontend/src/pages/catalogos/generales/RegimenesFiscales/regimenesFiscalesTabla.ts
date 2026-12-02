import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type {
  ColumnaConfigurable,
  DefinicionTabla,
  FiltroConfigurable,
} from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.regimenes-fiscales`. */
export const FUENTE_REGIMENES_FISCALES = 'catalogos.regimenes-fiscales';

export const TIPOS_PERSONA = [
  { value: 'Moral', label: 'Persona moral' },
  { value: 'Física', label: 'Persona física' },
];

export const COLUMNAS_REGIMENES: ColumnaConfigurable[] = [
  { id: 'idRegimenFiscal', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
  { id: 'clave', etiqueta: 'Clave SAT', ordenable: true, filtrable: true },
  { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
  { id: 'tipoPersona', etiqueta: 'Tipo de persona', ordenable: true, filtrable: true },
  { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
  { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true },
];

export const FILTROS_REGIMENES: FiltroConfigurable[] = [
  { id: 'tipoPersona', etiqueta: 'Tipo de persona' },
  { id: 'estado', etiqueta: 'Estado' },
];

export const CABECEROS_SUPERIORES_REGIMENES: GrupoCabeceroDataTable[] = [
  {
    id: 'regimen',
    titulo: 'Régimen fiscal SAT',
    columnas: ['idRegimenFiscal', 'clave', 'descripcion', 'tipoPersona'],
    tono: 'indigo',
  },
  { id: 'registro', titulo: 'Registro', columnas: ['activo', 'fechaCreacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_REGIMENES: GrupoCabeceroDataTable[] = [
  {
    id: 'identificacion',
    titulo: 'Identificación',
    columnas: ['idRegimenFiscal', 'clave', 'descripcion'],
    tono: 'indigo',
  },
  { id: 'contribuyente', titulo: 'Contribuyente', columnas: ['tipoPersona'], tono: 'violeta' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion'], tono: 'esmeralda' },
];

/** Tipo de filtro del encabezado para las columnas que no son texto libre. */
export const TIPOS_FILTRO_REGIMENES: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idRegimenFiscal: { type: 'number' },
  tipoPersona: { type: 'select', options: TIPOS_PERSONA },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
};

export const DEFINICION_TABLA_REGIMENES: DefinicionTabla = {
  tableId: 'cxp.catalogos.regimenes-fiscales',
  titulo: 'Regímenes fiscales',
  columnas: COLUMNAS_REGIMENES,
  filtros: FILTROS_REGIMENES,
  columnasVisibles: ['clave', 'descripcion', 'tipoPersona', 'activo', 'fechaCreacion'],
  ordenInicial: { campo: 'clave', desc: false },
  anchosColumnas: {
    idRegimenFiscal: 80,
    clave: 150,
    descripcion: 460,
    tipoPersona: 170,
    activo: 120,
    fechaCreacion: 190,
    acciones: 104,
  },
};
