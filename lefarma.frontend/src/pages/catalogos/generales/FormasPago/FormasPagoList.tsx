import { useState } from 'react';
import { CreditCard, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import { FormaPago } from '@/types/catalogo.types';
import { BadgeEstado, BadgeSiNo, TablaServidor } from '@/components/table/TablaServidor';
import { FILTRO_ESTADO, filaComo, filtroSiNo } from '@/components/table/filtrosTablaServidor';
import {
  CABECEROS_MEDIOS_FORMAS_PAGO,
  CABECEROS_SUPERIORES_FORMAS_PAGO,
  DEFINICION_TABLA_FORMAS_PAGO,
  FUENTE_FORMAS_PAGO,
  TIPOS_FILTRO_FORMAS_PAGO,
} from './formasPagoTabla';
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

const ENDPOINT = '/catalogos/FormasPago';

const formaPagoSchema = z.object({
  nombre: z.string().min(3, 'El nombre debe tener al menos 3 caracteres'),
  descripcion: z.string().optional().or(z.literal('')),
  clave: z.string().optional().or(z.literal('')),
  activo: z.boolean(),
});

type FormaPagoFormValues = z.infer<typeof formaPagoSchema>;
type FormaPagoRequest = FormaPagoFormValues & { idFormaPago: number };

/** Fila del motor de consultas: trae además si la forma de pago exige cuenta. */
type FilaFormaPago = FormaPago & { requiereCuenta: boolean };

const formaPagoDeFila = filaComo<FilaFormaPago>;

export default function FormasPagoList() {
  usePageTitle('Formas de Pago', 'Gestión de formas de pago del catálogo general');
  const [isSaving, setIsSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [formaPagoId, setFormaPagoId] = useState(0);

  const [modalStates, setModalStates] = useState({ newFormaPago: false });

  const toggleModal = (modalName: keyof typeof modalStates, state?: boolean) => {
    setModalStates(prev => ({ ...prev, [modalName]: state ?? !prev[modalName] }));
  };

  const formFormaPago = useForm<FormaPagoFormValues>({
    resolver: zodResolver(formaPagoSchema),
    defaultValues: {
      nombre: '',
      descripcion: '',
      clave: '',
      activo: true,
    },
  });

  const recargar = () => setRefreshKey((actual) => actual + 1);

  const handleNuevaFormaPago = () => {
    setFormaPagoId(0);
    formFormaPago.reset();
    setIsEditing(false);
    toggleModal('newFormaPago', true);
  };

  const handleEditFormaPago = (formaPago: FormaPago) => {
    setFormaPagoId(formaPago.idFormaPago);
    formFormaPago.reset({
      nombre: formaPago.nombre,
      descripcion: formaPago.descripcion || '',
      clave: formaPago.clave || '',
      activo: formaPago.activo,
    });
    setIsEditing(true);
    toggleModal('newFormaPago', true);
  };

  const handleSaveFormaPago = async (values: FormaPagoFormValues) => {
    setIsSaving(true);
    try {
      const payload: FormaPagoRequest = { idFormaPago: formaPagoId, ...values };

      const response = isEditing
        ? await API.put(`${ENDPOINT}/${formaPagoId}`, payload)
        : await API.post(ENDPOINT, payload);

      if (response.data.success) {
        toast.success(isEditing ? 'Forma de pago actualizada correctamente.' : 'Forma de pago creada correctamente.');
        toggleModal('newFormaPago', false);
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al guardar la forma de pago');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      const errs: Array<{ description: string }> = err.errors ?? [];
      if (errs.length > 0) {
        errs.forEach((e) => toast.error(err.message, { description: e.description }));
      } else {
        toast.error(err.message ?? 'Error al guardar la forma de pago');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar esta forma de pago?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`${ENDPOINT}/${id}`);
      if (response.data.success) {
        toast.success('Forma de pago eliminada correctamente');
        recargar();
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al eliminar la forma de pago');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <PermissionElement require={['formas-pago.crear']}>
          <Button onClick={handleNuevaFormaPago}>
            <Plus className="mr-2 h-4 w-4" /> Nueva Forma de Pago
          </Button>
        </PermissionElement>
      </div>

      <TablaServidor
        definicion={DEFINICION_TABLA_FORMAS_PAGO}
        fuente={FUENTE_FORMAS_PAGO}
        busqueda={{
          placeholder: 'Buscar por nombre, clave o descripción…',
          ariaLabel: 'Buscar formas de pago',
        }}
        filtrosBarra={[
          filtroSiNo('requiereCuenta', 'Requiere cuenta', {
            todos: 'Con y sin cuenta',
            si: 'Requiere cuenta',
            no: 'Sin cuenta',
          }),
          FILTRO_ESTADO,
        ]}
        cabecerosSuperiores={CABECEROS_SUPERIORES_FORMAS_PAGO}
        cabecerosMedios={CABECEROS_MEDIOS_FORMAS_PAGO}
        tiposFiltro={TIPOS_FILTRO_FORMAS_PAGO}
        refreshKey={refreshKey}
        renderers={{
          nombre: (fila) => (
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-muted p-1.5">
                <CreditCard className="h-3.5 w-3.5 text-foreground" />
              </div>
              <span className="text-sm font-medium">{formaPagoDeFila(fila).nombre}</span>
            </div>
          ),
          clave: (fila) => (
            <span className="font-mono text-sm">{formaPagoDeFila(fila).clave || '—'}</span>
          ),
          requiereCuenta: (fila) => <BadgeSiNo valor={formaPagoDeFila(fila).requiereCuenta} />,
          activo: (fila) => <BadgeEstado activo={formaPagoDeFila(fila).activo} femenino />,
        }}
        acciones={{
          editar: (fila) => handleEditFormaPago(formaPagoDeFila(fila)),
          eliminar: (fila) => void handleDelete(formaPagoDeFila(fila).idFormaPago),
        }}
        vacio={{
          icono: <CreditCard className="h-10 w-10" />,
          titulo: 'No hay formas de pago registradas',
          descripcion: 'Agrega una forma de pago o cambia los filtros.',
        }}
      />

      <Modal
        id="modal-forma-pago"
        open={modalStates.newFormaPago}
        setOpen={(open) => toggleModal('newFormaPago', open)}
        title={isEditing ? 'Editar Forma de Pago' : 'Nueva Forma de Pago'}
        size="lg"
        footer={
          <div className="flex gap-2 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => toggleModal('newFormaPago', false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={isSaving} onClick={formFormaPago.handleSubmit(handleSaveFormaPago)}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Crear Forma de Pago'}
            </Button>
          </div>
        }
      >
        <Form {...formFormaPago}>
          <form className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                control={formFormaPago.control}
                name="nombre"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Nombre</FormLabel>
                    <FormControl><Input placeholder="Nombre de la forma de pago" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formFormaPago.control}
                name="clave"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Clave</FormLabel>
                    <FormControl><Input placeholder="Clave interna (ej. EFO)" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formFormaPago.control}
                name="descripcion"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Descripción</FormLabel>
                    <FormControl><Input placeholder="Descripción breve" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formFormaPago.control}
                name="activo"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Activo</FormLabel>
                      <FormDescription>La forma de pago aparecerá en los catálogos.</FormDescription>
                    </div>
                  </FormItem>
                )}
              />
            </div>
          </form>
        </Form>
      </Modal>
    </div>
  );
}
