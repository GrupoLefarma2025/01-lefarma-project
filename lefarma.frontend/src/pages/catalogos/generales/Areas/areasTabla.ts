import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.areas`. */
export const FUENTE_AREAS = 'catalogos.areas';

export const CABECEROS_SUPERIORES_AREAS: GrupoCabeceroDataTable[] = [
  { id: 'area', titulo: 'Área', columnas: ['idArea', 'nombre', 'clave', 'descripcion', 'empresa'], tono: 'indigo' },
  { id: 'organizacion', titulo: 'Organización', columnas: ['idSupervisorResponsable', 'numeroEmpleados'], tono: 'cian' },
  { id: 'registro', titulo: 'Registro', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_AREAS: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idArea', 'nombre', 'clave', 'descripcion'], tono: 'indigo' },
  { id: 'empresa', titulo: 'Empresa', columnas: ['empresa'], tono: 'violeta' },
  { id: 'personal', titulo: 'Personal', columnas: ['idSupervisorResponsable', 'numeroEmpleados'], tono: 'cian' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_AREAS: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idArea: { type: 'number' },
  idSupervisorResponsable: { type: 'number' },
  numeroEmpleados: { type: 'number' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_AREAS: DefinicionTabla = {
  tableId: 'cxp.catalogos.areas',
  titulo: 'Áreas',
  columnas: [
    { id: 'idArea', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'nombre', etiqueta: 'Área', ordenable: true, filtrable: true },
    { id: 'clave', etiqueta: 'Clave', ordenable: true, filtrable: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
    { id: 'empresa', etiqueta: 'Empresa', ordenable: true, filtrable: true },
    { id: 'idSupervisorResponsable', etiqueta: 'Supervisor (ID)', ordenable: true, filtrable: true, extra: true },
    { id: 'numeroEmpleados', etiqueta: 'Empleados', ordenable: true, filtrable: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'empresa', etiqueta: 'Empresa' },
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['nombre', 'clave', 'descripcion', 'empresa', 'numeroEmpleados', 'activo'],
  ordenInicial: { campo: 'nombre', desc: false },
  anchosColumnas: {
    idArea: 80,
    nombre: 240,
    clave: 120,
    descripcion: 300,
    empresa: 220,
    idSupervisorResponsable: 150,
    numeroEmpleados: 130,
    activo: 120,
    fechaCreacion: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
