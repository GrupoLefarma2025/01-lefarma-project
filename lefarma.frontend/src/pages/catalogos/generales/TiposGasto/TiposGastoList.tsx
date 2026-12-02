import { useState } from 'react';
import { Wallet, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import { TipoGasto } from '@/types/catalogo.types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { usePageTitle } from '@/hooks/usePageTitle';
import { toApiError } from '@/utils/errors';
import { PermissionElement } from '@/components/permissions/PermissionElement';
import { BadgeEstado, BadgeSiNo, TablaServidor } from '@/components/table/TablaServidor';
import { FILTRO_ESTADO, filaComo, filtroSiNo } from '@/components/table/filtrosTablaServidor';
import {
  CABECEROS_MEDIOS_TIPOS_GASTO,
  CABECEROS_SUPERIORES_TIPOS_GASTO,
  DEFINICION_TABLA_TIPOS_GASTO,
  FUENTE_TIPOS_GASTO,
  TIPOS_FILTRO_TIPOS_GASTO,
} from './tiposGastoTabla';

const ENDPOINT = '/catalogos/TiposGasto';

const tipoGastoSchema = z.object({
  nombre: z.string().trim().min(3, 'El nombre debe tener al menos 3 caracteres'),
  descripcion: z.string().trim().optional().or(z.literal('')),
  clave: z.string().trim().optional().or(z.literal('')),
  requiereComprobacionPago: z.boolean(),
  requiereComprobacionGasto: z.boolean(),
  activo: z.boolean(),
});

type TipoGastoFormValues = z.infer<typeof tipoGastoSchema>;
type TipoGastoRequest = TipoGastoFormValues & { idTipoGasto: number };

const tipoGastoDeFila = filaComo<TipoGasto>;

export default function TiposGastoList() {
  usePageTitle('Tipos de Gasto', 'Gestión de tipos de gasto del catálogo general');
  const [isSaving, setIsSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [tipoGastoId, setTipoGastoId] = useState(0);

  const [modalStates, setModalStates] = useState({ newTipoGasto: false });

  const toggleModal = (modalName: keyof typeof modalStates, state?: boolean) => {
    setModalStates(prev => ({ ...prev, [modalName]: state ?? !prev[modalName] }));
  };

  const formTipoGasto = useForm<TipoGastoFormValues>({
    resolver: zodResolver(tipoGastoSchema),
    defaultValues: {
      nombre: '',
      descripcion: '',
      clave: '',
      requiereComprobacionPago: true,
      requiereComprobacionGasto: true,
      activo: true,
    },
  });

  const recargar = () => setRefreshKey((actual) => actual + 1);

  const handleNuevoTipoGasto = () => {
    setTipoGastoId(0);
    formTipoGasto.reset({
      nombre: '',
      descripcion: '',
      clave: '',
      requiereComprobacionPago: true,
      requiereComprobacionGasto: true,
      activo: true,
    });
    setIsEditing(false);
    toggleModal('newTipoGasto', true);
  };

  const handleEditTipoGasto = (item: TipoGasto) => {
    setTipoGastoId(item.idTipoGasto);
    formTipoGasto.reset({
      nombre: item.nombre,
      descripcion: item.descripcion || '',
      clave: item.clave || '',
      requiereComprobacionPago: item.requiereComprobacionPago,
      requiereComprobacionGasto: item.requiereComprobacionGasto,
      activo: item.activo,
    });
    setIsEditing(true);
    toggleModal('newTipoGasto', true);
  };

  const handleSaveTipoGasto = async (values: TipoGastoFormValues) => {
    setIsSaving(true);
    try {
      const payload: TipoGastoRequest = { idTipoGasto: tipoGastoId, ...values };

      const response = isEditing
        ? await API.put(`${ENDPOINT}/${tipoGastoId}`, payload)
        : await API.post(ENDPOINT, payload);

      if (response.data.success) {
        toast.success(isEditing ? 'Tipo de gasto actualizado correctamente.' : 'Tipo de gasto creado correctamente.');
        toggleModal('newTipoGasto', false);
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al guardar el tipo de gasto');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      const errs: Array<{ description: string }> = err.errors ?? [];
      if (errs.length > 0) {
        errs.forEach((e) => toast.error(err.message, { description: e.description }));
      } else {
        toast.error(err.message ?? 'Error al guardar el tipo de gasto');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar este tipo de gasto?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`${ENDPOINT}/${id}`);
      if (response.data.success) {
        toast.success('Tipo de gasto eliminado correctamente');
        recargar();
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al eliminar el tipo de gasto');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <PermissionElement require={['tipos-gasto.crear']}>
          <Button onClick={handleNuevoTipoGasto}>
            <Plus className="mr-2 h-4 w-4" /> Nuevo Tipo de Gasto
          </Button>
        </PermissionElement>
      </div>

      <TablaServidor
        definicion={DEFINICION_TABLA_TIPOS_GASTO}
        fuente={FUENTE_TIPOS_GASTO}
        busqueda={{
          placeholder: 'Buscar por nombre, clave o descripción…',
          ariaLabel: 'Buscar tipos de gasto',
        }}
        filtrosBarra={[
          filtroSiNo('requiereComprobacionPago', 'Comprobación de pago', {
            todos: 'Pago: todos',
            si: 'Pide comprobante de pago',
            no: 'Sin comprobante de pago',
          }),
          filtroSiNo('requiereComprobacionGasto', 'Comprobación de gasto', {
            todos: 'Gasto: todos',
            si: 'Pide comprobante de gasto',
            no: 'Sin comprobante de gasto',
          }),
          FILTRO_ESTADO,
        ]}
        cabecerosSuperiores={CABECEROS_SUPERIORES_TIPOS_GASTO}
        cabecerosMedios={CABECEROS_MEDIOS_TIPOS_GASTO}
        tiposFiltro={TIPOS_FILTRO_TIPOS_GASTO}
        refreshKey={refreshKey}
        renderers={{
          nombre: (fila) => (
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-muted p-1.5">
                <Wallet className="h-3.5 w-3.5 text-foreground" />
              </div>
              <span className="text-sm font-medium">{tipoGastoDeFila(fila).nombre}</span>
            </div>
          ),
          clave: (fila) => <span className="font-mono text-sm">{tipoGastoDeFila(fila).clave || '—'}</span>,
          requiereComprobacionPago: (fila) => (
            <BadgeSiNo valor={tipoGastoDeFila(fila).requiereComprobacionPago} />
          ),
          requiereComprobacionGasto: (fila) => (
            <BadgeSiNo valor={tipoGastoDeFila(fila).requiereComprobacionGasto} />
          ),
          activo: (fila) => <BadgeEstado activo={tipoGastoDeFila(fila).activo} />,
        }}
        acciones={{
          editar: (fila) => handleEditTipoGasto(tipoGastoDeFila(fila)),
          eliminar: (fila) => void handleDelete(tipoGastoDeFila(fila).idTipoGasto),
        }}
        vacio={{
          icono: <Wallet className="h-10 w-10" />,
          titulo: 'No hay tipos de gasto registrados',
          descripcion: 'Agrega un tipo de gasto o cambia los filtros.',
        }}
      />

      <Modal
        id="modal-tipo-gasto"
        open={modalStates.newTipoGasto}
        setOpen={(open) => toggleModal('newTipoGasto', open)}
        title={isEditing ? 'Editar Tipo de Gasto' : 'Nuevo Tipo de Gasto'}
        size="lg"
        footer={
          <div className="flex gap-2 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => toggleModal('newTipoGasto', false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={isSaving} onClick={formTipoGasto.handleSubmit(handleSaveTipoGasto)}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Crear Tipo de Gasto'}
            </Button>
          </div>
        }
      >
        <Form {...formTipoGasto}>
          <form className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                control={formTipoGasto.control}
                name="nombre"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Nombre *</FormLabel>
                    <FormControl><Input placeholder="Nombre del tipo de gasto" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formTipoGasto.control}
                name="clave"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Clave</FormLabel>
                    <FormControl><Input placeholder="Clave interna" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formTipoGasto.control}
                name="descripcion"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Descripción</FormLabel>
                    <FormControl><Input placeholder="Descripción breve" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {(
                [
                  { name: 'requiereComprobacionPago' as const, label: 'Requiere comprobación de pago', description: undefined },
                  { name: 'requiereComprobacionGasto' as const, label: 'Requiere comprobación de gasto', description: undefined },
                  { name: 'activo' as const, label: 'Activo', description: 'El tipo de gasto aparecerá en los catálogos.' },
                ] as Array<{ name: 'requiereComprobacionPago' | 'requiereComprobacionGasto' | 'activo'; label: string; description: string | undefined }>
              ).map(({ name, label, description }) => (
                <FormField key={name} control={formTipoGasto.control} name={name}
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                      <FormControl>
                        <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>{label}</FormLabel>
                        {description && <FormDescription>{description}</FormDescription>}
                      </div>
                    </FormItem>
                  )}
                />
              ))}
            </div>
          </form>
        </Form>
      </Modal>
    </div>
  );
}
