import { useState } from 'react';
import { Receipt, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import { TipoImpuesto } from '@/types/catalogo.types';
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
  CABECEROS_MEDIOS_TIPOS_IMPUESTO,
  CABECEROS_SUPERIORES_TIPOS_IMPUESTO,
  DEFINICION_TABLA_TIPOS_IMPUESTO,
  FUENTE_TIPOS_IMPUESTO,
  TIPOS_FILTRO_TIPOS_IMPUESTO,
} from './tiposImpuestoTabla';

const ENDPOINT = '/catalogos/TiposImpuesto';

const tipoImpuestoSchema = z.object({
  nombre: z.string().min(3, 'El nombre debe tener al menos 3 caracteres'),
  clave: z.string().min(1, 'La clave es obligatoria'),
  tasa: z.number().min(0, 'La tasa no puede ser negativa').max(1, 'La tasa no puede ser mayor a 1'),
  descripcion: z.string().optional().or(z.literal('')),
  activo: z.boolean(),
});

type TipoImpuestoFormValues = z.infer<typeof tipoImpuestoSchema>;
type TipoImpuestoRequest = TipoImpuestoFormValues & { idTipoImpuesto: number };

const tipoImpuestoDeFila = filaComo<TipoImpuesto>;

/** La tasa se guarda como fracción (0.16) y se muestra como porcentaje. */
const formatTasa = (tasa: number) =>
  `${(tasa * 100).toLocaleString('es-MX', { maximumFractionDigits: 2 })}%`;

export default function TiposImpuestoList() {
  usePageTitle('Tipos de Impuesto', 'Gestión de tipos de impuesto del catálogo general');
  const [isSaving, setIsSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [tipoImpuestoId, setTipoImpuestoId] = useState(0);

  const [modalStates, setModalStates] = useState({ newTipoImpuesto: false });

  const toggleModal = (modalName: keyof typeof modalStates, state?: boolean) => {
    setModalStates(prev => ({ ...prev, [modalName]: state ?? !prev[modalName] }));
  };

  const formTipoImpuesto = useForm<TipoImpuestoFormValues>({
    resolver: zodResolver(tipoImpuestoSchema),
    defaultValues: {
      nombre: '',
      clave: '',
      tasa: 0,
      descripcion: '',
      activo: true,
    },
  });

  const recargar = () => setRefreshKey((actual) => actual + 1);

  const handleNuevoTipoImpuesto = () => {
    setTipoImpuestoId(0);
    formTipoImpuesto.reset();
    setIsEditing(false);
    toggleModal('newTipoImpuesto', true);
  };

  const handleEditTipoImpuesto = (tipoImpuesto: TipoImpuesto) => {
    setTipoImpuestoId(tipoImpuesto.idTipoImpuesto);
    formTipoImpuesto.reset({
      nombre: tipoImpuesto.nombre,
      clave: tipoImpuesto.clave,
      tasa: tipoImpuesto.tasa,
      descripcion: tipoImpuesto.descripcion || '',
      activo: tipoImpuesto.activo,
    });
    setIsEditing(true);
    toggleModal('newTipoImpuesto', true);
  };

  const handleSaveTipoImpuesto = async (values: TipoImpuestoFormValues) => {
    setIsSaving(true);
    try {
      const payload: TipoImpuestoRequest = { idTipoImpuesto: tipoImpuestoId, ...values };

      const response = isEditing
        ? await API.put(`${ENDPOINT}/${tipoImpuestoId}`, payload)
        : await API.post(ENDPOINT, payload);

      if (response.data.success) {
        toast.success(isEditing ? 'Tipo de impuesto actualizado correctamente.' : 'Tipo de impuesto creado correctamente.');
        toggleModal('newTipoImpuesto', false);
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al guardar el tipo de impuesto');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      const errs: Array<{ description: string }> = err.errors ?? [];
      if (errs.length > 0) {
        errs.forEach((e) => toast.error(err.message, { description: e.description }));
      } else {
        toast.error(err.message ?? 'Error al guardar el tipo de impuesto');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar este tipo de impuesto?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`${ENDPOINT}/${id}`);
      if (response.data.success) {
        toast.success('Tipo de impuesto eliminado correctamente');
        recargar();
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al eliminar el tipo de impuesto');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <PermissionElement require={['tipos-impuesto.crear']}>
          <Button onClick={handleNuevoTipoImpuesto}>
            <Plus className="mr-2 h-4 w-4" /> Nuevo Tipo de Impuesto
          </Button>
        </PermissionElement>
      </div>

      <TablaServidor
        definicion={DEFINICION_TABLA_TIPOS_IMPUESTO}
        fuente={FUENTE_TIPOS_IMPUESTO}
        busqueda={{
          placeholder: 'Buscar por nombre, clave o descripción…',
          ariaLabel: 'Buscar tipos de impuesto',
        }}
        filtrosBarra={[FILTRO_ESTADO]}
        cabecerosSuperiores={CABECEROS_SUPERIORES_TIPOS_IMPUESTO}
        cabecerosMedios={CABECEROS_MEDIOS_TIPOS_IMPUESTO}
        tiposFiltro={TIPOS_FILTRO_TIPOS_IMPUESTO}
        refreshKey={refreshKey}
        renderers={{
          nombre: (fila) => (
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-muted p-1.5">
                <Receipt className="h-3.5 w-3.5 text-foreground" />
              </div>
              <span className="text-sm font-medium">{tipoImpuestoDeFila(fila).nombre}</span>
            </div>
          ),
          clave: (fila) => <span className="font-mono text-sm">{tipoImpuestoDeFila(fila).clave || '—'}</span>,
          tasa: (fila) => (
            <span className="text-sm font-medium tabular-nums">
              {formatTasa(tipoImpuestoDeFila(fila).tasa)}
            </span>
          ),
          activo: (fila) => <BadgeEstado activo={tipoImpuestoDeFila(fila).activo} />,
        }}
        acciones={{
          editar: (fila) => handleEditTipoImpuesto(tipoImpuestoDeFila(fila)),
          eliminar: (fila) => void handleDelete(tipoImpuestoDeFila(fila).idTipoImpuesto),
        }}
        vacio={{
          icono: <Receipt className="h-10 w-10" />,
          titulo: 'No hay tipos de impuesto registrados',
          descripcion: 'Agrega un tipo de impuesto o cambia los filtros.',
        }}
      />

      <Modal
        id="modal-tipo-impuesto"
        open={modalStates.newTipoImpuesto}
        setOpen={(open) => toggleModal('newTipoImpuesto', open)}
        title={isEditing ? 'Editar Tipo de Impuesto' : 'Nuevo Tipo de Impuesto'}
        size="lg"
        footer={
          <div className="flex gap-2 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => toggleModal('newTipoImpuesto', false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={isSaving} onClick={formTipoImpuesto.handleSubmit(handleSaveTipoImpuesto)}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Crear Tipo de Impuesto'}
            </Button>
          </div>
        }
      >
        <Form {...formTipoImpuesto}>
          <form className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                control={formTipoImpuesto.control}
                name="nombre"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Nombre</FormLabel>
                    <FormControl><Input placeholder="Nombre del tipo de impuesto (ej. IVA 16%)" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formTipoImpuesto.control}
                name="clave"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Clave</FormLabel>
                    <FormControl><Input placeholder="Clave interna (ej. T16)" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formTipoImpuesto.control}
                name="tasa"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tasa</FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        step="0.01" 
                        min="0" 
                        max="1" 
                        placeholder="0.16"
                        {...field}
                        onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                      />
                    </FormControl>
                    <FormDescription>Tasa como decimal (0.16 = 16%)</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formTipoImpuesto.control}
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
                control={formTipoImpuesto.control}
                name="activo"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4 md:col-span-2">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Activo</FormLabel>
                      <FormDescription>El tipo de impuesto aparecerá en los catálogos.</FormDescription>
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
