import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.proveedores`. */
export const FUENTE_PROVEEDORES = 'catalogos.proveedores';

/** Estatus del proveedor; el valor es el número que guarda la base. */
export const ESTATUS_PROVEEDOR = [
  { value: '1', label: 'Nuevo' },
  { value: '2', label: 'Aprobado' },
  { value: '3', label: 'Rechazado' },
  { value: '4', label: 'Edición pendiente' },
];

export const CABECEROS_SUPERIORES_PROVEEDORES: GrupoCabeceroDataTable[] = [
  { id: 'proveedor', titulo: 'Proveedor', columnas: ['idProveedor', 'razonSocial', 'rfc', 'codigoPostal', 'regimenFiscal', 'usoCfdi', 'sinDatosFiscales'], tono: 'indigo' },
  { id: 'pago', titulo: 'Pago y contacto', columnas: ['cuentas', 'caratulas', 'contacto', 'contactoTelefono', 'contactoEmail'], tono: 'cian' },
  { id: 'autorizacion', titulo: 'Autorización', columnas: ['estatus', 'comentario', 'fechaRegistro', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_PROVEEDORES: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idProveedor', 'razonSocial', 'rfc'], tono: 'indigo' },
  { id: 'fiscal', titulo: 'Datos fiscales', columnas: ['codigoPostal', 'regimenFiscal', 'usoCfdi', 'sinDatosFiscales'], tono: 'violeta' },
  { id: 'cuentas', titulo: 'Cuentas bancarias', columnas: ['cuentas', 'caratulas'], tono: 'cian' },
  { id: 'contacto', titulo: 'Contacto', columnas: ['contacto', 'contactoTelefono', 'contactoEmail'], tono: 'rosa' },
  { id: 'estatus', titulo: 'Estatus', columnas: ['estatus', 'comentario'], tono: 'ambar' },
  { id: 'registro', titulo: 'Registro', columnas: ['fechaRegistro', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_PROVEEDORES: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idProveedor: { type: 'number' },
  sinDatosFiscales: { type: 'boolean' },
  cuentas: { type: 'number' },
  caratulas: { type: 'number' },
  estatus: { type: 'select', options: ESTATUS_PROVEEDOR },
  fechaRegistro: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_PROVEEDORES: DefinicionTabla = {
  tableId: 'cxp.catalogos.proveedores',
  titulo: 'Proveedores',
  columnas: [
    { id: 'idProveedor', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'razonSocial', etiqueta: 'Razón social', ordenable: true, filtrable: true },
    { id: 'rfc', etiqueta: 'RFC', ordenable: true, filtrable: true },
    { id: 'codigoPostal', etiqueta: 'C.P.', ordenable: true, filtrable: true, extra: true },
    { id: 'regimenFiscal', etiqueta: 'Régimen fiscal', ordenable: true, filtrable: true },
    { id: 'usoCfdi', etiqueta: 'Uso de CFDI', ordenable: true, filtrable: true, extra: true },
    { id: 'sinDatosFiscales', etiqueta: 'Sin datos fiscales', ordenable: true, filtrable: true, extra: true },
    { id: 'cuentas', etiqueta: 'Cuentas', ordenable: true, filtrable: true },
    { id: 'caratulas', etiqueta: 'Carátulas', ordenable: true, filtrable: true, extra: true },
    { id: 'contacto', etiqueta: 'Contacto', ordenable: true, filtrable: true },
    { id: 'contactoTelefono', etiqueta: 'Teléfono', ordenable: true, filtrable: true, extra: true },
    { id: 'contactoEmail', etiqueta: 'Correo', ordenable: true, filtrable: true, extra: true },
    { id: 'estatus', etiqueta: 'Estatus', ordenable: true, filtrable: true },
    { id: 'comentario', etiqueta: 'Comentario', ordenable: false, filtrable: true },
    { id: 'fechaRegistro', etiqueta: 'Fecha de registro', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'estatus', etiqueta: 'Estatus' },
    { id: 'regimenFiscal', etiqueta: 'Régimen fiscal' },
  ],
  columnasVisibles: ['razonSocial', 'rfc', 'regimenFiscal', 'cuentas', 'contacto', 'estatus', 'comentario'],
  ordenInicial: { campo: 'razonSocial', desc: false },
  anchosColumnas: {
    idProveedor: 80,
    razonSocial: 300,
    rfc: 150,
    codigoPostal: 100,
    regimenFiscal: 280,
    usoCfdi: 120,
    sinDatosFiscales: 160,
    cuentas: 110,
    caratulas: 120,
    contacto: 220,
    contactoTelefono: 150,
    contactoEmail: 220,
    estatus: 160,
    comentario: 280,
    fechaRegistro: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
