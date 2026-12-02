import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.sucursales`. */
export const FUENTE_SUCURSALES = 'catalogos.sucursales';

export const CABECEROS_SUPERIORES_SUCURSALES: GrupoCabeceroDataTable[] = [
  { id: 'sucursal', titulo: 'Sucursal', columnas: ['idSucursal', 'nombre', 'clave', 'claveContable', 'descripcion', 'empresa'], tono: 'indigo' },
  { id: 'ubicacion', titulo: 'Ubicación y contacto', columnas: ['direccion', 'ciudad', 'entidad', 'codigoPostal', 'latitud', 'longitud', 'telefono'], tono: 'cian' },
  { id: 'registro', titulo: 'Registro', columnas: ['numeroEmpleados', 'activo', 'fechaCreacion', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_SUCURSALES: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idSucursal', 'nombre', 'clave', 'claveContable', 'descripcion'], tono: 'indigo' },
  { id: 'empresa', titulo: 'Empresa', columnas: ['empresa'], tono: 'violeta' },
  { id: 'domicilio', titulo: 'Domicilio', columnas: ['direccion', 'ciudad', 'entidad', 'codigoPostal'], tono: 'cian' },
  { id: 'geolocalizacion', titulo: 'Geolocalización', columnas: ['latitud', 'longitud'], tono: 'rosa' },
  { id: 'contacto', titulo: 'Contacto', columnas: ['telefono'], tono: 'ambar' },
  { id: 'vigencia', titulo: 'Operación y vigencia', columnas: ['numeroEmpleados', 'activo', 'fechaCreacion', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_SUCURSALES: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idSucursal: { type: 'number' },
  numeroEmpleados: { type: 'number' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_SUCURSALES: DefinicionTabla = {
  tableId: 'cxp.catalogos.sucursales',
  titulo: 'Sucursales',
  columnas: [
    { id: 'idSucursal', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'nombre', etiqueta: 'Sucursal', ordenable: true, filtrable: true },
    { id: 'clave', etiqueta: 'Clave', ordenable: true, filtrable: true },
    { id: 'claveContable', etiqueta: 'Clave contable', ordenable: true, filtrable: true, extra: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true, extra: true },
    { id: 'empresa', etiqueta: 'Empresa', ordenable: true, filtrable: true },
    { id: 'direccion', etiqueta: 'Dirección', ordenable: true, filtrable: true, extra: true },
    { id: 'ciudad', etiqueta: 'Ciudad', ordenable: true, filtrable: true },
    { id: 'entidad', etiqueta: 'Entidad', ordenable: true, filtrable: true },
    { id: 'codigoPostal', etiqueta: 'Código postal', ordenable: true, filtrable: true, extra: true },
    { id: 'latitud', etiqueta: 'Latitud', ordenable: true, filtrable: false, extra: true },
    { id: 'longitud', etiqueta: 'Longitud', ordenable: true, filtrable: false, extra: true },
    { id: 'telefono', etiqueta: 'Teléfono', ordenable: true, filtrable: true },
    { id: 'numeroEmpleados', etiqueta: 'Empleados', ordenable: true, filtrable: true, extra: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'empresa', etiqueta: 'Empresa' },
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['nombre', 'clave', 'empresa', 'ciudad', 'entidad', 'telefono', 'activo'],
  ordenInicial: { campo: 'nombre', desc: false },
  anchosColumnas: {
    idSucursal: 80,
    nombre: 240,
    clave: 110,
    claveContable: 140,
    descripcion: 260,
    empresa: 220,
    direccion: 280,
    ciudad: 160,
    entidad: 160,
    codigoPostal: 130,
    latitud: 120,
    longitud: 120,
    telefono: 150,
    numeroEmpleados: 130,
    activo: 120,
    fechaCreacion: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
