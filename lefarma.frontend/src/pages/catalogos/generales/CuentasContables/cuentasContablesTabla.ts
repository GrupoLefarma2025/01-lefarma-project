import type { GrupoCabeceroDataTable } from '@/components/ui/data-table';
import type { ColumnFilterConfig } from '@/types/table.types';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';

/** Fuente del motor de consultas: `POST /api/consultas/catalogos.cuentas-contables`. */
export const FUENTE_CUENTAS_CONTABLES = 'catalogos.cuentas-contables';

export const CABECEROS_SUPERIORES_CUENTAS_CONTABLES: GrupoCabeceroDataTable[] = [
  { id: 'cuenta', titulo: 'Cuenta contable', columnas: ['idCuentaContable', 'cuenta', 'descripcion', 'nivel1', 'nivel2'], tono: 'indigo' },
  { id: 'asignacion', titulo: 'Asignación', columnas: ['empresa', 'centroCosto'], tono: 'cian' },
  { id: 'registro', titulo: 'Registro', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'ambar' },
];

export const CABECEROS_MEDIOS_CUENTAS_CONTABLES: GrupoCabeceroDataTable[] = [
  { id: 'identificacion', titulo: 'Identificación', columnas: ['idCuentaContable', 'cuenta', 'descripcion'], tono: 'indigo' },
  { id: 'estructura', titulo: 'Estructura AAA-BBB', columnas: ['nivel1', 'nivel2'], tono: 'violeta' },
  { id: 'destino', titulo: 'Empresa y centro', columnas: ['empresa', 'centroCosto'], tono: 'cian' },
  { id: 'vigencia', titulo: 'Vigencia', columnas: ['activo', 'fechaCreacion', 'fechaModificacion'], tono: 'esmeralda' },
];

export const TIPOS_FILTRO_CUENTAS_CONTABLES: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  idCuentaContable: { type: 'number' },
  activo: { type: 'boolean' },
  fechaCreacion: { type: 'date' },
  fechaModificacion: { type: 'date' },
};

export const DEFINICION_TABLA_CUENTAS_CONTABLES: DefinicionTabla = {
  tableId: 'cxp.catalogos.cuentas-contables',
  titulo: 'Cuentas contables',
  columnas: [
    { id: 'idCuentaContable', etiqueta: 'ID', ordenable: true, filtrable: true, extra: true },
    { id: 'cuenta', etiqueta: 'Cuenta', ordenable: true, filtrable: true },
    { id: 'descripcion', etiqueta: 'Descripción', ordenable: true, filtrable: true },
    { id: 'nivel1', etiqueta: 'Cuenta mayor (AAA)', ordenable: true, filtrable: true },
    { id: 'nivel2', etiqueta: 'Subcuenta (BBB)', ordenable: true, filtrable: true, extra: true },
    { id: 'empresa', etiqueta: 'Empresa', ordenable: true, filtrable: true },
    { id: 'centroCosto', etiqueta: 'Centro de costo', ordenable: true, filtrable: true },
    { id: 'activo', etiqueta: 'Estado', ordenable: true, filtrable: true },
    { id: 'fechaCreacion', etiqueta: 'Fecha de alta', ordenable: true, filtrable: true, extra: true },
    { id: 'fechaModificacion', etiqueta: 'Última modificación', ordenable: true, filtrable: true, extra: true },
  ],
  filtros: [
    { id: 'nivel1', etiqueta: 'Cuenta mayor' },
    { id: 'empresa', etiqueta: 'Empresa' },
    { id: 'centroCosto', etiqueta: 'Centro de costo' },
    { id: 'estado', etiqueta: 'Estado' },
  ],
  columnasVisibles: ['cuenta', 'descripcion', 'nivel1', 'empresa', 'centroCosto', 'activo'],
  ordenInicial: { campo: 'cuenta', desc: false },
  anchosColumnas: {
    idCuentaContable: 80,
    cuenta: 190,
    descripcion: 320,
    nivel1: 170,
    nivel2: 160,
    empresa: 220,
    centroCosto: 220,
    activo: 120,
    fechaCreacion: 190,
    fechaModificacion: 190,
    acciones: 104,
  },
};
