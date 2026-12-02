import { useState, useEffect } from 'react';
import { Ruler, Plus, Loader2, ArrowRightLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import { Medida, UnidadMedida } from '@/types/catalogo.types';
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
import {
  FILTRO_ESTADO,
  cargarOpcionesCatalogo,
  filaComo,
  type FiltroBarraServidor,
} from '@/components/table/filtrosTablaServidor';
import {
  CABECEROS_MEDIOS_MEDIDAS,
  CABECEROS_SUPERIORES_MEDIDAS,
  DEFINICION_TABLA_MEDIDAS,
  FUENTE_MEDIDAS,
  TIPOS_FILTRO_MEDIDAS,
} from './medidasTabla';
import {
  CABECEROS_MEDIOS_UNIDADES_MEDIDA,
  CABECEROS_SUPERIORES_UNIDADES_MEDIDA,
  DEFINICION_TABLA_UNIDADES_MEDIDA,
  FUENTE_UNIDADES_MEDIDA,
  TIPOS_FILTRO_UNIDADES_MEDIDA,
} from './unidadesMedidaTabla';

const ENDPOINT = '/catalogos/Medidas';
const UNIDADES_ENDPOINT = '/catalogos/UnidadesMedida';

const medidasSchema = z.object({
  nombre: z.string().min(3, 'El nombre debe tener al menos 3 caracteres'),
  descripcion: z.string().optional().or(z.literal('')),
  activo: z.boolean(),
});

const unidadMedidaSchema = z.object({
  idMedida: z.number({ message: 'La medida es obligatoria' }).min(1, 'Selecciona una medida'),
  nombre: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
  abreviatura: z.string().min(1, 'La abreviatura es obligatoria'),
  descripcion: z.string().optional().or(z.literal('')),
  activo: z.boolean(),
});

type MedidaFormValues = z.infer<typeof medidasSchema>;
type MedidaRequest = MedidaFormValues & { idMedida: number };

type UnidadMedidaFormValues = z.infer<typeof unidadMedidaSchema>;
type UnidadMedidaRequest = UnidadMedidaFormValues & { idUnidadMedida: number };

/** Fila de medidas del motor de consultas: trae cuántas unidades tiene. */
type FilaMedida = Medida & { unidades: number };

const medidaDeFila = filaComo<FilaMedida>;
const unidadDeFila = filaComo<UnidadMedida>;

const FILTROS_BARRA_UNIDADES: FiltroBarraServidor[] = [
  {
    id: 'medida',
    label: 'Filtrar por medida',
    placeholder: 'Medida',
    className: 'w-[190px]',
    cargarOpciones: cargarOpcionesCatalogo<Medida>(ENDPOINT, 'Todas las medidas', (medida) => ({
      value: String(medida.idMedida),
      label: medida.nombre,
    })),
    aFiltros: (valor) => [{ campo: 'idMedida', op: 'eq', valor: Number(valor) }],
  },
  FILTRO_ESTADO,
];

export default function MedidasList() {
  usePageTitle('Medidas', 'Gestión de medidas del catálogo general');
  // Las medidas se siguen cargando completas para los selectores de los modales.
  const [medidas, setMedidas] = useState<Medida[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingUnidad, setIsSavingUnidad] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [medidaId, setMedidaId] = useState(0);
  const [isEditingUnidad, setIsEditingUnidad] = useState(false);
  const [unidadMedidaId, setUnidadMedidaId] = useState(0);
  const [modalUnidadOpen, setModalUnidadOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [unidadReasignar, setUnidadReasignar] = useState<UnidadMedida | null>(null);

  const formMedida = useForm<MedidaFormValues>({
    resolver: zodResolver(medidasSchema),
    defaultValues: {
      nombre: '',
      descripcion: '',
      activo: true,
    },
  });

  const formUnidadMedida = useForm<UnidadMedidaFormValues>({
    resolver: zodResolver(unidadMedidaSchema),
    defaultValues: {
      idMedida: 0,
      nombre: '',
      abreviatura: '',
      descripcion: '',
      activo: true,
    },
  });

  const formReasignar = useForm<{ idMedida: number }>({
    defaultValues: { idMedida: 0 },
  });

  useEffect(() => {
    fetchMedidas();
  }, []);

  const fetchMedidas = async () => {
    try {
      const response = await API.get<ApiResponse<Medida[]>>(ENDPOINT);
      if (response.data.success) {
        setMedidas(response.data.data || []);
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al cargar las medidas');
    }
  };

  /** Vuelve a pedir las dos tablas (el conteo de unidades cambia) y las medidas de los selectores. */
  const recargar = () => {
    setRefreshKey((actual) => actual + 1);
    void fetchMedidas();
  };

  const handleNuevaMedida = () => {
    setMedidaId(0);
    formMedida.reset({ nombre: '', descripcion: '', activo: true });
    setIsEditing(false);
    setModalOpen(true);
  };

  const handleEditMedida = (medida: Medida) => {
    setMedidaId(medida.idMedida);
    formMedida.reset({
      nombre: medida.nombre,
      descripcion: medida.descripcion || '',
      activo: medida.activo,
    });
    setIsEditing(true);
    setModalOpen(true);
  };

  const handleSaveMedida = async (values: MedidaFormValues) => {
    setIsSaving(true);
    try {
      const payload: MedidaRequest = { idMedida: medidaId, ...values };
      const response = isEditing
        ? await API.put(`${ENDPOINT}/${medidaId}`, payload)
        : await API.post(ENDPOINT, payload);

      if (response.data.success) {
        toast.success(isEditing ? 'Medida actualizada.' : 'Medida creada.');
        setModalOpen(false);
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al guardar');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al guardar la medida');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteMedida = async (id: number) => {
    if (!confirm('¿Eliminar esta medida?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`${ENDPOINT}/${id}`);
      if (response.data.success) {
        toast.success('Medida eliminada');
        recargar();
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al eliminar');
    }
  };

  const handleNuevaUnidad = () => {
    setUnidadMedidaId(0);
    formUnidadMedida.reset({
      idMedida: 0,
      nombre: '',
      abreviatura: '',
      descripcion: '',
      activo: true,
    });
    setIsEditingUnidad(false);
    setModalUnidadOpen(true);
  };

  const handleEditUnidad = (unidad: UnidadMedida) => {
    setUnidadMedidaId(unidad.idUnidadMedida);
    formUnidadMedida.reset({
      idMedida: unidad.idMedida,
      nombre: unidad.nombre,
      abreviatura: unidad.abreviatura,
      descripcion: unidad.descripcion || '',
      activo: unidad.activo,
    });
    setIsEditingUnidad(true);
    setModalUnidadOpen(true);
  };

  const handleCancelarUnidad = () => {
    setIsEditingUnidad(false);
    setUnidadMedidaId(0);
    formUnidadMedida.reset({
      idMedida: 0,
      nombre: '',
      abreviatura: '',
      descripcion: '',
      activo: true,
    });
    setModalUnidadOpen(false);
  };

  const handleSaveUnidad = async (values: UnidadMedidaFormValues) => {
    setIsSavingUnidad(true);
    try {
      const payload: UnidadMedidaRequest = { idUnidadMedida: unidadMedidaId, ...values };
      const response = isEditingUnidad
        ? await API.put(`${UNIDADES_ENDPOINT}/${unidadMedidaId}`, payload)
        : await API.post(UNIDADES_ENDPOINT, payload);

      if (response.data.success) {
        toast.success(isEditingUnidad ? 'Unidad actualizada.' : 'Unidad creada.');
        handleCancelarUnidad();
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al guardar');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al guardar la unidad');
    } finally {
      setIsSavingUnidad(false);
    }
  };

  const handleDeleteUnidad = async (id: number) => {
    if (!confirm('¿Eliminar esta unidad de medida?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`${UNIDADES_ENDPOINT}/${id}`);
      if (response.data.success) {
        toast.success('Unidad eliminada');
        recargar();
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al eliminar');
    }
  };

  const handleAbrirReasignar = (unidad: UnidadMedida) => {
    setUnidadReasignar(unidad);
    formReasignar.reset({ idMedida: unidad.idMedida || 0 });
  };

  const handleCerrarReasignar = () => {
    setUnidadReasignar(null);
    formReasignar.reset({ idMedida: 0 });
  };

  const handleReasignar = async (values: { idMedida: number }) => {
    const unidad = unidadReasignar;
    if (!unidad || !values.idMedida) return;
    setIsSavingUnidad(true);
    try {
      const payload = {
        idUnidadMedida: unidad.idUnidadMedida,
        idMedida: values.idMedida,
        nombre: unidad.nombre,
        abreviatura: unidad.abreviatura,
        descripcion: unidad.descripcion || '',
        activo: unidad.activo,
      };
      const response = await API.put(`${UNIDADES_ENDPOINT}/${unidad.idUnidadMedida}`, payload);

      if (response.data.success) {
        toast.success('Unidad reasignada correctamente');
        handleCerrarReasignar();
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al reasignar');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al reasignar la unidad');
    } finally {
      setIsSavingUnidad(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">Medidas</h2>
          <PermissionElement require={['medidas.crear']}>
            <Button size="sm" onClick={handleNuevaMedida}>
              <Plus className="mr-1 h-3 w-3" /> Nueva Medida
            </Button>
          </PermissionElement>
        </div>

        <TablaServidor
          definicion={DEFINICION_TABLA_MEDIDAS}
          fuente={FUENTE_MEDIDAS}
          busqueda={{ placeholder: 'Buscar por nombre o descripción…', ariaLabel: 'Buscar medidas' }}
          filtrosBarra={[FILTRO_ESTADO]}
          cabecerosSuperiores={CABECEROS_SUPERIORES_MEDIDAS}
          cabecerosMedios={CABECEROS_MEDIOS_MEDIDAS}
          tiposFiltro={TIPOS_FILTRO_MEDIDAS}
          refreshKey={refreshKey}
          renderers={{
            nombre: (fila) => (
              <div className="flex items-center gap-2">
                <div className="rounded-md bg-muted p-1.5">
                  <Ruler className="h-3.5 w-3.5 text-foreground" />
                </div>
                <span className="text-sm font-medium">{medidaDeFila(fila).nombre}</span>
              </div>
            ),
            unidades: (fila) => {
              const unidades = medidaDeFila(fila).unidades;
              return unidades > 0 ? (
                <Badge variant="outline" className="tabular-nums">
                  {unidades} {unidades === 1 ? 'unidad' : 'unidades'}
                </Badge>
              ) : (
                <span className="text-xs text-muted-foreground">Sin unidades</span>
              );
            },
            activo: (fila) => <BadgeEstado activo={medidaDeFila(fila).activo} femenino />,
          }}
          acciones={{
            editar: (fila) => handleEditMedida(medidaDeFila(fila)),
            eliminar: (fila) => void handleDeleteMedida(medidaDeFila(fila).idMedida),
          }}
          vacio={{
            icono: <Ruler className="h-10 w-10" />,
            titulo: 'No hay medidas registradas',
            descripcion: 'Agrega una medida o cambia los filtros.',
          }}
        />
      </section>

      <div className="border-t" />

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">Unidades de Medida</h2>
          <PermissionElement require={['unidades-medida.crear']}>
            <Button size="sm" onClick={handleNuevaUnidad}>
              <Plus className="mr-1 h-3 w-3" /> Nueva Unidad
            </Button>
          </PermissionElement>
        </div>

        <TablaServidor
          definicion={DEFINICION_TABLA_UNIDADES_MEDIDA}
          fuente={FUENTE_UNIDADES_MEDIDA}
          busqueda={{
            placeholder: 'Buscar por nombre, abreviatura, medida o descripción…',
            ariaLabel: 'Buscar unidades de medida',
          }}
          filtrosBarra={FILTROS_BARRA_UNIDADES}
          cabecerosSuperiores={CABECEROS_SUPERIORES_UNIDADES_MEDIDA}
          cabecerosMedios={CABECEROS_MEDIOS_UNIDADES_MEDIDA}
          tiposFiltro={TIPOS_FILTRO_UNIDADES_MEDIDA}
          columnasTecnicas={['idMedida']}
          refreshKey={refreshKey}
          renderers={{
            nombre: (fila) => <span className="text-sm font-medium">{unidadDeFila(fila).nombre}</span>,
            abreviatura: (fila) => <Badge variant="outline">{unidadDeFila(fila).abreviatura}</Badge>,
            activo: (fila) => <BadgeEstado activo={unidadDeFila(fila).activo} femenino />,
          }}
          acciones={{
            editar: (fila) => handleEditUnidad(unidadDeFila(fila)),
            eliminar: (fila) => void handleDeleteUnidad(unidadDeFila(fila).idUnidadMedida),
          }}
          accionesExtra={(fila) => (
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              onClick={() => handleAbrirReasignar(unidadDeFila(fila))}
              title="Reasignar a otra medida"
              aria-label={`Reasignar ${unidadDeFila(fila).nombre} a otra medida`}
            >
              <ArrowRightLeft className="h-4 w-4" />
            </Button>
          )}
          vacio={{
            icono: <Ruler className="h-10 w-10" />,
            titulo: 'No hay unidades de medida registradas',
            descripcion: 'Agrega una unidad o cambia los filtros.',
          }}
        />
      </section>

      {}
      <Modal
        id="modal-medida"
        open={modalOpen}
        setOpen={(open) => !open && setModalOpen(false)}
        title={isEditing ? 'Editar Medida' : 'Nueva Medida'}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={isSaving} onClick={formMedida.handleSubmit(handleSaveMedida)}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar' : 'Crear'}
            </Button>
          </div>
        }
      >
        <Form {...formMedida}>
          <form className="space-y-4">
            <FormField
              control={formMedida.control}
              name="nombre"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre</FormLabel>
                  <FormControl>
                    <Input placeholder="Nombre de la medida" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={formMedida.control}
              name="descripcion"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descripción</FormLabel>
                  <FormControl>
                    <Input placeholder="Breve descripción" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={formMedida.control}
              name="activo"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-3">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel>Activo</FormLabel>
                </FormItem>
              )}
            />
          </form>
        </Form>
      </Modal>

      {}
      <Modal
        id="modal-unidad"
        open={modalUnidadOpen}
        setOpen={(open) => !open && handleCancelarUnidad()}
        title={isEditingUnidad ? 'Editar Unidad' : 'Nueva Unidad de Medida'}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={handleCancelarUnidad}>
              Cancelar
            </Button>
            <Button disabled={isSavingUnidad} onClick={formUnidadMedida.handleSubmit(handleSaveUnidad)}>
              {isSavingUnidad && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditingUnidad ? 'Guardar' : 'Crear'}
            </Button>
          </div>
        }
      >
        <Form {...formUnidadMedida}>
          <form className="space-y-4">
            <FormField
              control={formUnidadMedida.control}
              name="idMedida"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Medida</FormLabel>
                  <Select
                    value={field.value ? String(field.value) : ''}
                    onValueChange={(val) => field.onChange(val ? Number(val) : 0)}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona una medida..." />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {medidas.map((m) => (
                        <SelectItem key={m.idMedida} value={String(m.idMedida)}>
                          {m.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={formUnidadMedida.control}
              name="nombre"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre</FormLabel>
                  <FormControl>
                    <Input placeholder="Kilogramo" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={formUnidadMedida.control}
              name="abreviatura"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Abreviatura</FormLabel>
                  <FormControl>
                    <Input placeholder="kg" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={formUnidadMedida.control}
              name="descripcion"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descripción</FormLabel>
                  <FormControl>
                    <Input placeholder="Opcional" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={formUnidadMedida.control}
              name="activo"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-3">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel>Activo</FormLabel>
                </FormItem>
              )}
            />
          </form>
        </Form>
      </Modal>

      {}
      <Modal
        id="modal-reasignar-unidad"
        open={unidadReasignar !== null}
        setOpen={(open) => !open && handleCerrarReasignar()}
        title="Reasignar Unidad de Medida"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={handleCerrarReasignar}>
              Cancelar
            </Button>
            <Button disabled={isSavingUnidad} onClick={formReasignar.handleSubmit(handleReasignar)}>
              {isSavingUnidad && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Reasignar
            </Button>
          </div>
        }
      >
        <Form {...formReasignar}>
          <form className="space-y-4">
            <FormField
              control={formReasignar.control}
              name="idMedida"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nueva Medida</FormLabel>
                  <FormControl>
                    <Select
                      value={field.value ? String(field.value) : ''}
                      onValueChange={(val) => field.onChange(val ? Number(val) : 0)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona una medida..." />
                      </SelectTrigger>
                      <SelectContent>
                        {medidas.map((m) => (
                          <SelectItem key={m.idMedida} value={String(m.idMedida)}>
                            {m.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </form>
        </Form>
      </Modal>
    </div>
  );
}
