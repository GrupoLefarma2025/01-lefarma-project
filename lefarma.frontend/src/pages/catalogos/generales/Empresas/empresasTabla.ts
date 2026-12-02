import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.empresas`. */
export const FUENTE_EMPRESAS = 'catalogos.empresas';

export const CABECEROS_SUPERIORES_EMPRESAS: GrupoCabeceroDataTable[] = [
  { id: 'empresa', titulo: 'Empresa', columnas: ['idEmpresa', 'nombre', 'clave', 'descripcion', 'razonSocial', 'rfc'], tono: 'indigo' },
  { id: 'ubicacion', titulo: 'Ubicación y contacto', columnas: ['direccion', 'colonia', 'ciudad', 'entidad', 'codigoPostal', 'telefono', 'email', 'paginaWeb'], tono: 'cian' },
  { id: 'registro', titulo: 'Operación y registro', columnas: ['numeroEmpleados', 'puedeSeleccionarEmpresas', 'activo', 'fechaCreacion', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_EMPRESAS: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idEmpresa', 'nombre', 'clave', 'descripcion'], tono: 'indigo' },
  { id: 'fiscal', titulo: 'Datos fiscales', columnas: ['razonSocial', 'rfc'], tono: 'violeta' },
  { id: 'domicilio', titulo: 'Domicilio', columnas: ['direccion', 'colonia', 'ciudad', 'entidad', 'codigoPostal'], tono: 'cian' },
  { id: 'contacto', titulo: 'Contacto', columnas: ['telefono', 'email', 'paginaWeb'], tono: 'rosa' },
  { id: 'operacion', titulo: 'Operación', columnas: ['numeroEmpleados', 'puedeSeleccionarEmpresas'], tono: 'ambar' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_EMPRESAS: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idEmpresa: { type: 'number' },
  numeroEmpleados: { type: 'number' },
  puedeSeleccionarEmpresas: { type: 'boolean' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_EMPRESAS: DefinicionTabla = {
  tableId: 'cxp.catalogos.empresas',
  titulo: 'Empresas',
  columnas: [
    { id: 'idEmpresa', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'nombre', etiqueta: 'Empresa', ordenable: true, filtrable: true },
    { id: 'clave', etiqueta: 'Clave', ordenable: true, filtrable: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true, extra: true },
    { id: 'razonSocial', etiqueta: 'Razón social', ordenable: true, filtrable: true },
    { id: 'rfc', etiqueta: 'RFC', ordenable: true, filtrable: true },
    { id: 'direccion', etiqueta: 'Dirección', ordenable: true, filtrable: true, extra: true },
    { id: 'colonia', etiqueta: 'Colonia', ordenable: true, filtrable: true, extra: true },
    { id: 'ciudad', etiqueta: 'Ciudad', ordenable: true, filtrable: true },
    { id: 'entidad', etiqueta: 'Entidad', ordenable: true, filtrable: true },
    { id: 'codigoPostal', etiqueta: 'Código postal', ordenable: true, filtrable: true, extra: true },
    { id: 'telefono', etiqueta: 'Teléfono', ordenable: true, filtrable: true },
    { id: 'email', etiqueta: 'Correo', ordenable: true, filtrable: true },
    { id: 'paginaWeb', etiqueta: 'Página web', ordenable: true, filtrable: true, extra: true },
    { id: 'numeroEmpleados', etiqueta: 'Empleados', ordenable: true, filtrable: true, extra: true },
    { id: 'puedeSeleccionarEmpresas', etiqueta: 'Selecciona empresas', ordenable: true, filtrable: true, extra: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['nombre', 'clave', 'razonSocial', 'rfc', 'ciudad', 'entidad', 'telefono', 'email', 'activo'],
  ordenInicial: { campo: 'nombre', desc: false },
  anchosColumnas: {
    idEmpresa: 80,
    nombre: 220,
    clave: 110,
    descripcion: 260,
    razonSocial: 300,
    rfc: 150,
    direccion: 280,
    colonia: 180,
    ciudad: 160,
    entidad: 160,
    codigoPostal: 130,
    telefono: 150,
    email: 220,
    paginaWeb: 220,
    numeroEmpleados: 130,
    puedeSeleccionarEmpresas: 180,
    activo: 120,
    fechaCreacion: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
