﻿import { List, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { usePageTitle } from '@/hooks/usePageTitle';
import { BadgeEstado, TablaServidor } from '@/components/table/TablaServidor';
import { FILTRO_ESTADO, filaComo, filtroSiNo } from '@/components/table/filtrosTablaServidor';
import {
  CABECEROS_MEDIOS_ESTATUS_ORDEN,
  CABECEROS_SUPERIORES_ESTATUS_ORDEN,
  DEFINICION_TABLA_ESTATUS_ORDEN,
  FUENTE_ESTATUS_ORDEN,
  TIPOS_FILTRO_ESTATUS_ORDEN,
} from './estatusOrdenTabla';

/** Fila tal como la entrega el motor de consultas. */
interface FilaEstatusOrden {
  idEstatusOrden: number;
  nombre: string;
  descripcion?: string;
  siguienteEstatus?: string;
  requiereAccion: boolean;
  activo: boolean;
}

const estatusDeFila = filaComo<FilaEstatusOrden>;

export default function EstatusOrdenList() {
  usePageTitle('Estatus de Orden', 'Flujo de autorizaciones - READ ONLY');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <Badge variant="secondary" className="gap-1">
          <Lock className="h-3 w-3" />
          Solo lectura
        </Badge>
      </div>

      <TablaServidor
        definicion={DEFINICION_TABLA_ESTATUS_ORDEN}
        fuente={FUENTE_ESTATUS_ORDEN}
        busqueda={{
          placeholder: 'Buscar por nombre o descripción…',
          ariaLabel: 'Buscar estatus de orden',
        }}
        filtrosBarra={[
          filtroSiNo('requiereAccion', 'Requiere acción', {
            todos: 'Con y sin acción',
            si: 'Requiere acción',
            no: 'Sin acción',
          }),
          FILTRO_ESTADO,
        ]}
        cabecerosSuperiores={CABECEROS_SUPERIORES_ESTATUS_ORDEN}
        cabecerosMedios={CABECEROS_MEDIOS_ESTATUS_ORDEN}
        tiposFiltro={TIPOS_FILTRO_ESTATUS_ORDEN}
        columnasTecnicas={['siguienteEstatusId']}
        renderers={{
          idEstatusOrden: (fila) => (
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-muted p-1.5">
                <List className="h-3.5 w-3.5 text-foreground" />
              </div>
              <span className="font-mono text-sm font-medium">{estatusDeFila(fila).idEstatusOrden}</span>
            </div>
          ),
          nombre: (fila) => <span className="text-sm font-medium">{estatusDeFila(fila).nombre}</span>,
          requiereAccion: (fila) => {
            const requiere = estatusDeFila(fila).requiereAccion;
            return (
              <Badge
                variant="outline"
                className={
                  requiere
                    ? 'border-orange-500/40 text-orange-600 dark:text-orange-400'
                    : 'border-border text-muted-foreground'
                }
              >
                {requiere ? 'Sí' : 'No'}
              </Badge>
            );
          },
          activo: (fila) => <BadgeEstado activo={estatusDeFila(fila).activo} />,
        }}
        vacio={{
          icono: <List className="h-10 w-10" />,
          titulo: 'No hay estatus registrados',
          descripcion: 'Flujo de autorizaciones del sistema',
        }}
      />
    </div>
  );
}
