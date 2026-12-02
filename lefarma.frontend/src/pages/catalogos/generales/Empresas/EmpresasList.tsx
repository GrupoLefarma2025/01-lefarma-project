import { useState } from 'react';
import { Building2, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import { Empresa } from '@/types/catalogo.types';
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
import { FILTRO_ESTADO, filaComo } from '@/components/table/filtrosTablaServidor';
import type { FilaConsulta } from '@/components/ui/data-table-source/types';
import {
  CABECEROS_MEDIOS_EMPRESAS,
  CABECEROS_SUPERIORES_EMPRESAS,
  DEFINICION_TABLA_EMPRESAS,
  FUENTE_EMPRESAS,
  TIPOS_FILTRO_EMPRESAS,
} from './empresasTabla';

const empresaSchema = z.object({
  nombre: z.string().min(3, 'El nombre debe tener al menos 3 caracteres'),
  descripcion: z.string().optional().or(z.literal('')),
  clave: z.string().optional().or(z.literal('')),
  razonSocial: z.string().optional().or(z.literal('')),
  rfc: z.string().optional().or(z.literal('')),
  direccion: z.string().optional().or(z.literal('')),
  colonia: z.string().optional().or(z.literal('')),
  ciudad: z.string().optional().or(z.literal('')),
  estado: z.string().optional().or(z.literal('')),
  codigoPostal: z.string().optional().or(z.literal('')),
  telefono: z.string().optional().or(z.literal('')),
  email: z.string().email('Email invalido').optional().or(z.literal('')),
  paginaWeb: z.string().url('URL invalida').optional().or(z.literal('')),
  numeroEmpleados: z.number().optional().or(z.literal(0)),
  activo: z.boolean(),
  puedeSeleccionarEmpresas: z.boolean(),
});

type EmpresaFormValues = z.infer<typeof empresaSchema>;
type EmpresaRequest = Omit<EmpresaFormValues, 'puedeSeleccionarEmpresas'> & {
  idEmpresa: number;
  puedeSeleccionarEmpresas: boolean;
};

/** Fila del motor de consultas: la entidad federativa llega como `entidad` (no choca con el estado activo/inactivo). */
const empresaDeFila = (fila: FilaConsulta): Empresa => {
  const empresa = filaComo<Empresa & { entidad?: string }>(fila);
  return { ...empresa, estado: empresa.entidad };
};

export default function EmpresasList() {
  usePageTitle('Empresas', 'Gestión de empresas del catálogo general');
  const [isSaving, setIsSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);

  const [modalStates, setModalStates] = useState({
    newEmpresa: false,
  });

  const toggleModal = (modalName: keyof typeof modalStates, state?: boolean) => {
    setModalStates(prev => ({
      ...prev,
      [modalName]: state ?? !prev[modalName],
    }));
  };

  const [empresaId, setEmpresaId] = useState(0);

  const formEmpresa = useForm<EmpresaFormValues>({
    resolver: zodResolver(empresaSchema),
    defaultValues: {
      nombre: '',
      descripcion: '',
      clave: '',
      razonSocial: '',
      rfc: '',
      direccion: '',
      colonia: '',
      ciudad: '',
      estado: '',
      codigoPostal: '',
      telefono: '',
      email: '',
      paginaWeb: '',
      numeroEmpleados: 0,
      activo: true,
      puedeSeleccionarEmpresas: false,
    },
  });

  const recargar = () => setRefreshKey((actual) => actual + 1);

  const handleNuevaEmpresa = () => {
    setEmpresaId(0);
    formEmpresa.reset();
    setIsEditing(false);
    toggleModal("newEmpresa", true);
  };

  const handleEditEmpresa = (empresa: Empresa) => {
    setEmpresaId(empresa.idEmpresa);
    formEmpresa.reset({
      nombre: empresa.nombre,
      descripcion: empresa.descripcion || '',
      clave: empresa.clave || '',
      razonSocial: empresa.razonSocial || '',
      rfc: empresa.rfc || '',
      direccion: empresa.direccion || '',
      colonia: empresa.colonia || '',
      ciudad: empresa.ciudad || '',
      estado: empresa.estado || '',
      codigoPostal: empresa.codigoPostal || '',
      telefono: empresa.telefono || '',
      email: empresa.email || '',
      paginaWeb: empresa.paginaWeb || '',
      numeroEmpleados: empresa.numeroEmpleados || 0,
      activo: empresa.activo,
      puedeSeleccionarEmpresas: empresa.puedeSeleccionarEmpresas ?? false,
    });
    setIsEditing(true);
    toggleModal("newEmpresa", true);
  };

  const handleSaveEmpresa = async (values: EmpresaFormValues) => {
    setIsSaving(true);
    try {
      const payload: EmpresaRequest = { idEmpresa: empresaId, ...values };

      const response = isEditing
        ? await API.put(`catalogos/Empresas/${empresaId}`, payload)
        : await API.post(`catalogos/Empresas`, payload);

      if (response.data.success) {
        toast.success(isEditing ? "Empresa actualizada correctamente." : "Empresa creada correctamente.");
        toggleModal("newEmpresa", false);
        recargar();
      } else {
        toast.error(response.data.message ?? "Error al guardar la empresa");
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      const errs: Array<{ description: string }> = err.errors ?? [];
      if (errs.length > 0) {
        errs.forEach((e) => toast.error(err.message, { description: e.description }));
      } else {
        toast.error(err.message ?? "Error al guardar la empresa");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Estas seguro de eliminar esta empresa?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`/catalogos/Empresas/${id}`);
      if (response.data.success) {
        toast.success('Empresa eliminada correctamente');
        recargar();
      }
    } catch (error) {
      toast.error('Error al eliminar la empresa');
      console.error(error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <PermissionElement require={['empresas.crear']}>
          <Button onClick={handleNuevaEmpresa}>
            <Plus className="mr-2 h-4 w-4" /> Nueva Empresa
          </Button>
        </PermissionElement>
      </div>

      <TablaServidor
        definicion={DEFINICION_TABLA_EMPRESAS}
        fuente={FUENTE_EMPRESAS}
        busqueda={{
          placeholder: 'Buscar por nombre, clave, razón social, RFC, ciudad o correo…',
          ariaLabel: 'Buscar empresas',
        }}
        filtrosBarra={[FILTRO_ESTADO]}
        cabecerosSuperiores={CABECEROS_SUPERIORES_EMPRESAS}
        cabecerosMedios={CABECEROS_MEDIOS_EMPRESAS}
        tiposFiltro={TIPOS_FILTRO_EMPRESAS}
        refreshKey={refreshKey}
        renderers={{
          nombre: (fila) => (
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-muted p-1.5">
                <Building2 className="h-3.5 w-3.5 text-foreground" />
              </div>
              <span className="text-sm font-medium">{empresaDeFila(fila).nombre}</span>
            </div>
          ),
          clave: (fila) => <span className="font-mono text-sm">{empresaDeFila(fila).clave || '—'}</span>,
          rfc: (fila) => <span className="font-mono text-sm">{empresaDeFila(fila).rfc || '—'}</span>,
          puedeSeleccionarEmpresas: (fila) => (
            <BadgeSiNo valor={empresaDeFila(fila).puedeSeleccionarEmpresas ?? false} />
          ),
          activo: (fila) => <BadgeEstado activo={empresaDeFila(fila).activo} femenino />,
        }}
        acciones={{
          editar: (fila) => handleEditEmpresa(empresaDeFila(fila)),
          eliminar: (fila) => void handleDelete(empresaDeFila(fila).idEmpresa),
        }}
        vacio={{
          icono: <Building2 className="h-10 w-10" />,
          titulo: 'No hay empresas registradas',
          descripcion: 'Agrega una empresa o cambia los filtros.',
        }}
      />

      <Modal
        id="modal-empresa"
        open={modalStates.newEmpresa}
        setOpen={(open) => toggleModal("newEmpresa", open)}
        title={isEditing ? 'Editar Empresa' : 'Nueva Empresa'}
        size="xl"
        footer={
          <div className="flex gap-2 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => toggleModal("newEmpresa", false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={isSaving} onClick={formEmpresa.handleSubmit(handleSaveEmpresa)}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Crear Empresa'}
            </Button>
          </div>
        }
      >
        <Form {...formEmpresa}>
          <form className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                control={formEmpresa.control}
                name="nombre"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre</FormLabel>
                    <FormControl>
                      <Input placeholder="Nombre comercial" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formEmpresa.control}
                name="razonSocial"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Razon Social</FormLabel>
                    <FormControl>
                      <Input placeholder="Razon social legal" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formEmpresa.control}
                name="descripcion"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Descripcion</FormLabel>
                    <FormControl>
                      <Input placeholder="Descripcion breve de la empresa" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formEmpresa.control}
                name="rfc"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>RFC</FormLabel>
                    <FormControl>
                      <Input placeholder="Registro Federal" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formEmpresa.control}
                name="clave"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Clave</FormLabel>
                    <FormControl>
                      <Input placeholder="Clave interna" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formEmpresa.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="contacto@empresa.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formEmpresa.control}
                name="telefono"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Telefono</FormLabel>
                    <FormControl>
                      <Input placeholder="Numero telefonico" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formEmpresa.control}
                name="paginaWeb"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pagina Web</FormLabel>
                    <FormControl>
                      <Input placeholder="https://..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            <FormField
              control={formEmpresa.control}
              name="activo"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel>Activo</FormLabel>
                    <FormDescription>La empresa aparecera en los catalogos.</FormDescription>
                  </div>
                </FormItem>
              )}
            />
            <FormField
              control={formEmpresa.control}
              name="puedeSeleccionarEmpresas"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel>Restringir empresa</FormLabel>
                    <FormDescription>Los usuarios asignados a esta empresa no podran cambiar a otra empresa o sucursal.</FormDescription>
                  </div>
                </FormItem>
              )}
            />
            </div>

            <FormField
              control={formEmpresa.control}
              name="direccion"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Direccion</FormLabel>
                  <FormControl>
                    <Input placeholder="Calle, numero, etc." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <FormField
                control={formEmpresa.control}
                name="colonia"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Colonia</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formEmpresa.control}
                name="ciudad"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Ciudad</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formEmpresa.control}
                name="estado"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formEmpresa.control}
                name="codigoPostal"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>C.P.</FormLabel>
                    <FormControl>
                      <Input {...field} />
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