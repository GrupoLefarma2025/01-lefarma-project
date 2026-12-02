import { useState, useEffect } from 'react';
import { LayoutGrid, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import { Empresa, Area } from '@/types/catalogo.types';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { usePageTitle } from '@/hooks/usePageTitle';
import { toApiError } from '@/utils/errors';
import { PermissionElement } from '@/components/permissions/PermissionElement';
import { BadgeEstado, TablaServidor } from '@/components/table/TablaServidor';
import { FILTRO_ESTADO, filaComo, filtroEmpresa } from '@/components/table/filtrosTablaServidor';
import {
  CABECEROS_MEDIOS_AREAS,
  CABECEROS_SUPERIORES_AREAS,
  DEFINICION_TABLA_AREAS,
  FUENTE_AREAS,
  TIPOS_FILTRO_AREAS,
} from './areasTabla';

const ENDPOINT = '/catalogos/Areas';
const EMPRESAS_ENDPOINT = '/catalogos/Empresas';

const areaSchema = z.object({
  idEmpresa: z.number({ message: 'La empresa es obligatoria' }).min(1, 'Selecciona una empresa'),
  nombre: z.string().min(3, 'El nombre debe tener al menos 3 caracteres'),
  descripcion: z.string().optional().or(z.literal('')),
  clave: z.string().optional().or(z.literal('')),
  numeroEmpleados: z.number().optional().or(z.literal(0)),
  activo: z.boolean(),
});

type AreaFormValues = z.infer<typeof areaSchema>;
type AreaRequest = AreaFormValues & { idArea: number };

const areaDeFila = filaComo<Area>;

const FILTROS_BARRA_AREAS = [filtroEmpresa(), FILTRO_ESTADO];

export default function AreasList() {
  usePageTitle('Áreas', 'Gestión de áreas del catálogo general');
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [areaId, setAreaId] = useState(0);

  const [modalStates, setModalStates] = useState({ newArea: false });

  const toggleModal = (modalName: keyof typeof modalStates, state?: boolean) => {
    setModalStates(prev => ({ ...prev, [modalName]: state ?? !prev[modalName] }));
  };

  const formArea = useForm<AreaFormValues>({
    resolver: zodResolver(areaSchema),
    defaultValues: {
      idEmpresa: 0,
      nombre: '',
      descripcion: '',
      clave: '',
      numeroEmpleados: 0,
      activo: true,
    },
  });

  const recargar = () => setRefreshKey((actual) => actual + 1);

  const fetchEmpresas = async () => {
    try {
      const response = await API.get<ApiResponse<Empresa[]>>(EMPRESAS_ENDPOINT);
      if (response.data.success) {
        setEmpresas(response.data.data || []);
      }
    } catch {
    }
  };

  useEffect(() => {
    fetchEmpresas();
  }, []);

  const handleNuevaArea = () => {
    setAreaId(0);
    formArea.reset();
    setIsEditing(false);
    toggleModal('newArea', true);
  };

  const handleEditArea = (area: Area) => {
    setAreaId(area.idArea);
    formArea.reset({
      idEmpresa: area.idEmpresa,
      nombre: area.nombre,
      descripcion: area.descripcion || '',
      clave: area.clave || '',
      numeroEmpleados: area.numeroEmpleados || 0,
      activo: area.activo,
    });
    setIsEditing(true);
    toggleModal('newArea', true);
  };

  const handleSaveArea = async (values: AreaFormValues) => {
    setIsSaving(true);
    try {
      const payload: AreaRequest = { idArea: areaId, ...values };

      const response = isEditing
        ? await API.put(`${ENDPOINT}/${areaId}`, payload)
        : await API.post(ENDPOINT, payload);

      if (response.data.success) {
        toast.success(isEditing ? 'Área actualizada correctamente.' : 'Área creada correctamente.');
        toggleModal('newArea', false);
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al guardar el área');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      const errs: Array<{ description: string }> = err.errors ?? [];
      if (errs.length > 0) {
        errs.forEach((e) => toast.error(err.message, { description: e.description }));
      } else {
        toast.error(err.message ?? 'Error al guardar el área');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar esta área?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`${ENDPOINT}/${id}`);
      if (response.data.success) {
        toast.success('Área eliminada correctamente');
        recargar();
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al eliminar el área');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <PermissionElement require={['areas.crear']}>
          <Button onClick={handleNuevaArea}>
            <Plus className="mr-2 h-4 w-4" /> Nueva Área
          </Button>
        </PermissionElement>
      </div>

      <TablaServidor
        definicion={DEFINICION_TABLA_AREAS}
        fuente={FUENTE_AREAS}
        busqueda={{
          placeholder: 'Buscar por nombre, clave o descripción…',
          ariaLabel: 'Buscar áreas',
        }}
        filtrosBarra={FILTROS_BARRA_AREAS}
        cabecerosSuperiores={CABECEROS_SUPERIORES_AREAS}
        cabecerosMedios={CABECEROS_MEDIOS_AREAS}
        tiposFiltro={TIPOS_FILTRO_AREAS}
        columnasTecnicas={['idEmpresa']}
        refreshKey={refreshKey}
        renderers={{
          nombre: (fila) => (
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-muted p-1.5">
                <LayoutGrid className="h-3.5 w-3.5 text-foreground" />
              </div>
              <span className="text-sm font-medium">{areaDeFila(fila).nombre}</span>
            </div>
          ),
          clave: (fila) => <span className="font-mono text-sm">{areaDeFila(fila).clave || '—'}</span>,
          activo: (fila) => <BadgeEstado activo={areaDeFila(fila).activo} femenino />,
        }}
        acciones={{
          editar: (fila) => handleEditArea(areaDeFila(fila)),
          eliminar: (fila) => void handleDelete(areaDeFila(fila).idArea),
        }}
        vacio={{
          icono: <LayoutGrid className="h-10 w-10" />,
          titulo: 'No hay áreas registradas',
          descripcion: 'Crea la primera área o cambia los filtros.',
        }}
      />

      <Modal
        id="modal-area"
        open={modalStates.newArea}
        setOpen={(open) => toggleModal('newArea', open)}
        title={isEditing ? 'Editar Área' : 'Nueva Área'}
        size="lg"
        footer={
          <div className="flex gap-2 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => toggleModal('newArea', false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={isSaving} onClick={formArea.handleSubmit(handleSaveArea)}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Crear Área'}
            </Button>
          </div>
        }
      >
        <Form {...formArea}>
          <form className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                control={formArea.control}
                name="idEmpresa"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Empresa</FormLabel>
                    <Select
                      onValueChange={(val) => field.onChange(Number(val))}
                      value={field.value ? String(field.value) : ''}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecciona una empresa..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {empresas.map((e) => (
                          <SelectItem key={e.idEmpresa} value={String(e.idEmpresa)}>
                            {e.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formArea.control}
                name="nombre"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre</FormLabel>
                    <FormControl><Input placeholder="Nombre del área" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formArea.control}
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
                control={formArea.control}
                name="descripcion"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Descripcion</FormLabel>
                    <FormControl><Input placeholder="Descripcion breve del área" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formArea.control}
                name="numeroEmpleados"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Numero de Empleados</FormLabel>
                    <FormControl>
                      <Input type="number" min={0} {...field}
                        onChange={(e) => field.onChange(e.target.valueAsNumber)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formArea.control}
                name="activo"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Activo</FormLabel>
                      <FormDescription>El área aparecerá en los catálogos.</FormDescription>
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
