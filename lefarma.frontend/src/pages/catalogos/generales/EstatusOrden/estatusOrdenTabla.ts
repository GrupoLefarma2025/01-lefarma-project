import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.estatus-orden`. */
export const FUENTE_ESTATUS_ORDEN = 'catalogos.estatus-orden';

export const CABECEROS_SUPERIORES_ESTATUS_ORDEN: GrupoCabeceroDataTable[] = [
  { id: 'estatus', titulo: 'Estatus de orden', columnas: ['idEstatusOrden', 'nombre', 'descripcion'], tono: 'indigo' },
  { id: 'flujo', titulo: 'Flujo de autorización', columnas: ['siguienteEstatus', 'requiereAccion', 'activo', 'fechaCreacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_ESTATUS_ORDEN: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idEstatusOrden', 'nombre', 'descripcion'], tono: 'indigo' },
  { id: 'transicion', titulo: 'Transición', columnas: ['siguienteEstatus', 'requiereAccion'], tono: 'violeta' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_ESTATUS_ORDEN: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idEstatusOrden: { type: 'number' },
  requiereAccion: { type: 'boolean' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
};

export const DEFINICION_TABLA_ESTATUS_ORDEN: DefinicionTabla = {
  tableId: 'cxp.catalogos.estatus-orden',
  titulo: 'Estatus de orden',
  columnas: [
    { id: 'idEstatusOrden', etiqueta: 'ID', ordenable: true, filtrable: true },
    { id: 'nombre', etiqueta: 'Estatus', ordenable: true, filtrable: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
    { id: 'siguienteEstatus', etiqueta: 'Siguiente estatus', ordenable: true, filtrable: true },
    { id: 'requiereAccion', etiqueta: 'Requiere acción', ordenable: true, filtrable: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'requiereAccion', etiqueta: 'Requiere acción' },
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['idEstatusOrden', 'nombre', 'descripcion', 'siguienteEstatus', 'requiereAccion', 'activo'],
  ordenInicial: { campo: 'idEstatusOrden', desc: false },
  anchosColumnas: {
    idEstatusOrden: 80,
    nombre: 240,
    descripcion: 360,
    siguienteEstatus: 220,
    requiereAccion: 160,
    activo: 120,
    fechaCreacion: 190,
  },
};
