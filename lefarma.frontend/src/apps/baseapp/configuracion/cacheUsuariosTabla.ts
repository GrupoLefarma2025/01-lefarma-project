import { filtroSiNo } from '@/components/table/filtrosTablaServidor';
import type { DefinicionTabla } from '@/components/table/configuracionTabla';
import type { ColumnFilterConfig } from '@/types/table.types';

export const FUENTE_CACHE_USUARIOS = 'configuracion.cache-usuarios';

export const COLUMNAS_TECNICAS_CACHE = ['idUsuario'];

export const FILTROS_BARRA_CACHE = [
  filtroSiNo('conectado', 'Conexión', {
    todos: 'Con y sin conexión',
    si: 'Conectados',
    no: 'Sin conexión',
  }),
];

export const TIPOS_FILTRO_CACHE: Record<string, Pick<ColumnFilterConfig, 'type' | 'options'>> = {
  conectado: { type: 'boolean' },
};

export const DEFINICION_TABLA_CACHE: DefinicionTabla = {
  tableId: 'configuracion.cache-usuarios',
  titulo: 'Caché de usuarios',
  columnas: [
    { id: 'nombreCompleto', etiqueta: 'Usuario', ordenable: true, filtrable: true },
    { id: 'samAccountName', etiqueta: 'Cuenta', ordenable: true, filtrable: true, extra: true },
    { id: 'correo', etiqueta: 'Correo', ordenable: true, filtrable: true, extra: true },
    { id: 'conectado', etiqueta: 'Conexión', ordenable: true, filtrable: false },
    {
      id: 'ultimaLimpieza',
      etiqueta: 'Última limpieza personal',
      ordenable: false,
      filtrable: false,
      sinOrdenNiFiltro: 'El servidor la agrega a cada página y no puede ordenarla ni filtrarla.',
    },
  ],
  filtros: [{ id: 'conectado', etiqueta: 'Conexión' }],
  columnasVisibles: ['nombreCompleto', 'conectado', 'ultimaLimpieza'],
  ordenInicial: { campo: 'nombreCompleto', desc: false },
  anchosColumnas: {
    nombreCompleto: 360,
    samAccountName: 130,
    correo: 260,
    conectado: 160,
    ultimaLimpieza: 320,
    acciones: 170,
  },
};
