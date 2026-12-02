import { useState } from 'react';
import { MapPin, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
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
import { BadgeEstado, TablaServidor } from '@/components/table/TablaServidor';
import { FILTRO_ESTADO, filaComo } from '@/components/table/filtrosTablaServidor';
import {
  CABECEROS_MEDIOS_CENTROS_COSTO,
  CABECEROS_SUPERIORES_CENTROS_COSTO,
  DEFINICION_TABLA_CENTROS_COSTO,
  FUENTE_CENTROS_COSTO,
  TIPOS_FILTRO_CENTROS_COSTO,
} from './centrosCostoTabla';

const ENDPOINT = '/catalogos/CentrosCosto';

const centroCostoSchema = z.object({
  nombre: z.string().min(3, 'El nombre debe tener al menos 3 caracteres'),
  descripcion: z.string().optional().or(z.literal('')),
  limitePresupuesto: z.number().nonnegative('El límite no puede ser negativo').optional(),
  activo: z.boolean(),
});

interface CentroCosto {
  idCentroCosto: number;
  nombre: string;
  nombreNormalizado?: string;
  descripcion?: string;
  descripcionNormalizada?: string;
  limitePresupuesto?: number;
  activo: boolean;
  fechaCreacion: string;
  fechaModificacion?: string;
}

type CentroCostoFormValues = z.infer<typeof centroCostoSchema>;
type CentroCostoRequest = CentroCostoFormValues & { idCentroCosto: number };

const centroCostoDeFila = filaComo<CentroCosto>;

export default function CentrosCostoList() {
  usePageTitle('Centros de Costo', 'Catálogo de centros de costo');
  const [isSaving, setIsSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [centroCostoId, setCentroCostoId] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  const form = useForm<CentroCostoFormValues>({
    resolver: zodResolver(centroCostoSchema),
    defaultValues: {
      nombre: '',
      descripcion: '',
      limitePresupuesto: undefined,
      activo: true,
    },
  });

  const recargar = () => setRefreshKey((actual) => actual + 1);

  const handleNuevoCentroCosto = () => {
    setCentroCostoId(0);
    form.reset({ nombre: '', descripcion: '', limitePresupuesto: undefined, activo: true });
    setIsEditing(false);
    setModalOpen(true);
  };

  const handleEditCentroCosto = (centroCosto: CentroCosto) => {
    setCentroCostoId(centroCosto.idCentroCosto);
    form.reset({
      nombre: centroCosto.nombre,
      descripcion: centroCosto.descripcion || '',
      limitePresupuesto: centroCosto.limitePresupuesto ?? undefined,
      activo: centroCosto.activo,
    });
    setIsEditing(true);
    setModalOpen(true);
  };

  const handleSaveCentroCosto = async (values: CentroCostoFormValues) => {
    setIsSaving(true);
    try {
      const payload: CentroCostoRequest = { idCentroCosto: centroCostoId, ...values };

      const response = isEditing
        ? await API.put(`${ENDPOINT}/${centroCostoId}`, payload)
        : await API.post(ENDPOINT, payload);

      if (response.data.success) {
        toast.success(isEditing ? 'Centro de costo actualizado correctamente.' : 'Centro de costo creado correctamente.');
        setModalOpen(false);
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al guardar el centro de costo');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      const errs: Array<{ description: string }> = err.errors ?? [];
      if (errs.length > 0) {
        errs.forEach((e) => toast.error(err.message, { description: e.description }));
      } else {
        toast.error(err.message ?? 'Error al guardar el centro de costo');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCentroCosto = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar este centro de costo?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`${ENDPOINT}/${id}`);
      if (response.data.success) {
        toast.success('Centro de costo eliminado correctamente');
        recargar();
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al eliminar el centro de costo');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <PermissionElement require={['centros-costo.crear']}>
          <Button onClick={handleNuevoCentroCosto}>
            <Plus className="mr-2 h-4 w-4" /> Nuevo Centro de Costo
          </Button>
        </PermissionElement>
      </div>

      <TablaServidor
        definicion={DEFINICION_TABLA_CENTROS_COSTO}
        fuente={FUENTE_CENTROS_COSTO}
        busqueda={{
          placeholder: 'Buscar por nombre o descripción…',
          ariaLabel: 'Buscar centros de costo',
        }}
        filtrosBarra={[FILTRO_ESTADO]}
        cabecerosSuperiores={CABECEROS_SUPERIORES_CENTROS_COSTO}
        cabecerosMedios={CABECEROS_MEDIOS_CENTROS_COSTO}
        tiposFiltro={TIPOS_FILTRO_CENTROS_COSTO}
        refreshKey={refreshKey}
        renderers={{
          nombre: (fila) => (
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-muted p-1.5">
                <MapPin className="h-3.5 w-3.5 text-foreground" />
              </div>
              <span className="text-sm font-medium">{centroCostoDeFila(fila).nombre}</span>
            </div>
          ),
          activo: (fila) => <BadgeEstado activo={centroCostoDeFila(fila).activo} />,
        }}
        acciones={{
          editar: (fila) => handleEditCentroCosto(centroCostoDeFila(fila)),
          eliminar: (fila) => void handleDeleteCentroCosto(centroCostoDeFila(fila).idCentroCosto),
        }}
        vacio={{
          icono: <MapPin className="h-10 w-10" />,
          titulo: 'No hay centros de costo registrados',
          descripcion: 'Agrega un centro de costo o cambia los filtros.',
        }}
      />

      <Modal
        id="modal-centro-costo"
        open={modalOpen}
        setOpen={setModalOpen}
        title={isEditing ? 'Editar Centro de Costo' : 'Nuevo Centro de Costo'}
        size="lg"
        footer={
          <div className="flex gap-2 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={isSaving}
              onClick={form.handleSubmit(handleSaveCentroCosto)}
            >
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Crear Centro de Costo'}
            </Button>
          </div>
        }
      >
        <Form {...form}>
          <form className="space-y-4">
            <div className="grid grid-cols-1 gap-4">
              <FormField
                control={form.control}
                name="nombre"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre *</FormLabel>
                    <FormControl>
                      <Input placeholder="Nombre del centro de costo" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="descripcion"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descripción</FormLabel>
                    <FormControl>
                      <Input placeholder="Descripción breve" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="limitePresupuesto"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Límite de Presupuesto</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="Ej. 50000.00 (opcional)"
                        value={field.value ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          field.onChange(val === '' ? undefined : parseFloat(val));
                        }}
                      />
                    </FormControl>
                    <FormDescription>Monto máximo asignado a este centro de costo.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="activo"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Activo</FormLabel>
                      <FormDescription>El centro de costo aparecerá en los catálogos.</FormDescription>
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
