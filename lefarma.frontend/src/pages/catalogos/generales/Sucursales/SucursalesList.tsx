import { useState, useEffect } from 'react';
import { Store, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import { Empresa, Sucursal } from '@/types/catalogo.types';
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
import type { FilaConsulta } from '@/components/ui/data-table-source/types';
import {
  CABECEROS_MEDIOS_SUCURSALES,
  CABECEROS_SUPERIORES_SUCURSALES,
  DEFINICION_TABLA_SUCURSALES,
  FUENTE_SUCURSALES,
  TIPOS_FILTRO_SUCURSALES,
} from './sucursalesTabla';

const ENDPOINT = '/catalogos/Sucursales';
const EMPRESAS_ENDPOINT = '/catalogos/Empresas';

const sucursalSchema = z.object({
  idEmpresa: z.number({ message: 'La empresa es obligatoria' }).min(1, 'Selecciona una empresa'),
  nombre: z.string().min(3, 'El nombre debe tener al menos 3 caracteres'),
  descripcion: z.string().optional().or(z.literal('')),
  clave: z.string().optional().or(z.literal('')),
  claveContable: z.string().optional().or(z.literal('')),
  direccion: z.string().optional().or(z.literal('')),
  codigoPostal: z.string().optional().or(z.literal('')),
  ciudad: z.string().optional().or(z.literal('')),
  estado: z.string().optional().or(z.literal('')),
  telefono: z.string().optional().or(z.literal('')),
  latitud: z.number().optional().or(z.literal(0)),
  longitud: z.number().optional().or(z.literal(0)),
  numeroEmpleados: z.number().optional().or(z.literal(0)),
  activo: z.boolean(),
});

type SucursalFormValues = z.infer<typeof sucursalSchema>;
type SucursalRequest = SucursalFormValues & { idSucursal: number };

/** Fila del motor de consultas: la entidad federativa llega como `entidad` (no choca con el estado activo/inactivo). */
const sucursalDeFila = (fila: FilaConsulta): Sucursal => {
  const sucursal = filaComo<Sucursal & { entidad?: string }>(fila);
  return { ...sucursal, estado: sucursal.entidad };
};

const FILTROS_BARRA_SUCURSALES = [filtroEmpresa(), FILTRO_ESTADO];

export default function SucursalesList() {
  usePageTitle('Sucursales', 'Gestión de sucursales del catálogo general');
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [sucursalId, setSucursalId] = useState(0);

  const [modalStates, setModalStates] = useState({ newSucursal: false });

  const toggleModal = (modalName: keyof typeof modalStates, state?: boolean) => {
    setModalStates(prev => ({ ...prev, [modalName]: state ?? !prev[modalName] }));
  };

  const formSucursal = useForm<SucursalFormValues>({
    resolver: zodResolver(sucursalSchema),
    defaultValues: {
      idEmpresa: 0,
      nombre: '',
      descripcion: '',
      clave: '',
      claveContable: '',
      direccion: '',
      codigoPostal: '',
      ciudad: '',
      estado: '',
      telefono: '',
      latitud: 0,
      longitud: 0,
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

  const handleNuevaSucursal = () => {
    setSucursalId(0);
    formSucursal.reset();
    setIsEditing(false);
    toggleModal('newSucursal', true);
  };

  const handleEditSucursal = (sucursal: Sucursal) => {
    setSucursalId(sucursal.idSucursal);
    formSucursal.reset({
      idEmpresa: sucursal.idEmpresa,
      nombre: sucursal.nombre,
      descripcion: sucursal.descripcion || '',
      clave: sucursal.clave || '',
      claveContable: sucursal.claveContable || '',
      direccion: sucursal.direccion || '',
      codigoPostal: sucursal.codigoPostal || '',
      ciudad: sucursal.ciudad || '',
      estado: sucursal.estado || '',
      telefono: sucursal.telefono || '',
      latitud: sucursal.latitud || 0,
      longitud: sucursal.longitud || 0,
      numeroEmpleados: sucursal.numeroEmpleados || 0,
      activo: sucursal.activo,
    });
    setIsEditing(true);
    toggleModal('newSucursal', true);
  };

  const handleSaveSucursal = async (values: SucursalFormValues) => {
    setIsSaving(true);
    try {
      const payload: SucursalRequest = { idSucursal: sucursalId, ...values };

      const response = isEditing
        ? await API.put(`${ENDPOINT}/${sucursalId}`, payload)
        : await API.post(ENDPOINT, payload);

      if (response.data.success) {
        toast.success(isEditing ? 'Sucursal actualizada correctamente.' : 'Sucursal creada correctamente.');
        toggleModal('newSucursal', false);
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al guardar la sucursal');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      const errs: Array<{ description: string }> = err.errors ?? [];
      if (errs.length > 0) {
        errs.forEach((e) => toast.error(err.message, { description: e.description }));
      } else {
        toast.error(err.message ?? 'Error al guardar la sucursal');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Estas seguro de eliminar esta sucursal?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`${ENDPOINT}/${id}`);
      if (response.data.success) {
        toast.success('Sucursal eliminada correctamente');
        recargar();
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al eliminar la sucursal');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <PermissionElement require={['sucursales.crear']}>
          <Button onClick={handleNuevaSucursal}>
            <Plus className="mr-2 h-4 w-4" /> Nueva Sucursal
          </Button>
        </PermissionElement>
      </div>

      <TablaServidor
        definicion={DEFINICION_TABLA_SUCURSALES}
        fuente={FUENTE_SUCURSALES}
        busqueda={{
          placeholder: 'Buscar por nombre, clave, ciudad o descripción…',
          ariaLabel: 'Buscar sucursales',
        }}
        filtrosBarra={FILTROS_BARRA_SUCURSALES}
        cabecerosSuperiores={CABECEROS_SUPERIORES_SUCURSALES}
        cabecerosMedios={CABECEROS_MEDIOS_SUCURSALES}
        tiposFiltro={TIPOS_FILTRO_SUCURSALES}
        columnasTecnicas={['idEmpresa']}
        refreshKey={refreshKey}
        renderers={{
          nombre: (fila) => (
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-muted p-1.5">
                <Store className="h-3.5 w-3.5 text-foreground" />
              </div>
              <span className="text-sm font-medium">{sucursalDeFila(fila).nombre}</span>
            </div>
          ),
          clave: (fila) => <span className="font-mono text-sm">{sucursalDeFila(fila).clave || '—'}</span>,
          activo: (fila) => <BadgeEstado activo={sucursalDeFila(fila).activo} femenino />,
        }}
        acciones={{
          editar: (fila) => handleEditSucursal(sucursalDeFila(fila)),
          eliminar: (fila) => void handleDelete(sucursalDeFila(fila).idSucursal),
        }}
        vacio={{
          icono: <Store className="h-10 w-10" />,
          titulo: 'No hay sucursales registradas',
          descripcion: 'Agrega una sucursal o cambia los filtros.',
        }}
      />

      <Modal
        id="modal-sucursal"
        open={modalStates.newSucursal}
        setOpen={(open) => toggleModal('newSucursal', open)}
        title={isEditing ? 'Editar Sucursal' : 'Nueva Sucursal'}
        size="xl"
        footer={
          <div className="flex gap-2 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => toggleModal('newSucursal', false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={isSaving} onClick={formSucursal.handleSubmit(handleSaveSucursal)}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Crear Sucursal'}
            </Button>
          </div>
        }
      >
        <Form {...formSucursal}>
          <form className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                control={formSucursal.control}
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
                control={formSucursal.control}
                name="nombre"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre</FormLabel>
                    <FormControl><Input placeholder="Nombre de la sucursal" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formSucursal.control}
                name="descripcion"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descripcion</FormLabel>
                    <FormControl><Input placeholder="Descripcion breve" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formSucursal.control}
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
                control={formSucursal.control}
                name="claveContable"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Clave Contable</FormLabel>
                    <FormControl><Input placeholder="Clave contable" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formSucursal.control}
                name="telefono"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Telefono</FormLabel>
                    <FormControl><Input placeholder="Numero telefonico" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formSucursal.control}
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
                control={formSucursal.control}
                name="activo"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Activo</FormLabel>
                      <FormDescription>La sucursal aparecera en los catalogos.</FormDescription>
                    </div>
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={formSucursal.control}
              name="direccion"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Direccion</FormLabel>
                  <FormControl><Input placeholder="Calle, numero, etc." {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <FormField
                control={formSucursal.control}
                name="ciudad"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Ciudad</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formSucursal.control}
                name="estado"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formSucursal.control}
                name="codigoPostal"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>C.P.</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={formSucursal.control}
                name="latitud"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Latitud</FormLabel>
                    <FormControl>
                      <Input type="number" step="any" {...field}
                        onChange={(e) => field.onChange(e.target.valueAsNumber)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formSucursal.control}
                name="longitud"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Longitud</FormLabel>
                    <FormControl>
                      <Input type="number" step="any" {...field}
                        onChange={(e) => field.onChange(e.target.valueAsNumber)} />
                    </FormControl>
                    <FormMessage />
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
