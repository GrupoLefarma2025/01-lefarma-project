import { useState } from 'react';
import { UserCircle, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import { BadgeEstado, TablaServidor } from '@/components/table/TablaServidor';
import { FILTRO_ESTADO, SIN_FILTRO, filaComo } from '@/components/table/filtrosTablaServidor';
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
import {
  CABECEROS_MEDIOS_REGIMENES,
  CABECEROS_SUPERIORES_REGIMENES,
  DEFINICION_TABLA_REGIMENES,
  FUENTE_REGIMENES_FISCALES,
  TIPOS_FILTRO_REGIMENES,
  TIPOS_PERSONA,
} from './regimenesFiscalesTabla';

const ENDPOINT = '/catalogos/RegimenesFiscales';

const regimenFiscalSchema = z.object({
  clave: z.string().min(1, 'La clave es obligatoria'),
  descripcion: z.string().min(3, 'La descripción debe tener al menos 3 caracteres'),
  tipoPersona: z.enum(['Moral', 'Física'], { message: 'El tipo de persona es obligatorio' }),
  activo: z.boolean(),
});

type RegimenFiscalFormValues = z.infer<typeof regimenFiscalSchema>;
type RegimenFiscalRequest = RegimenFiscalFormValues & { idRegimenFiscal: number };

/** Fila tal como la entrega el motor de consultas. */
interface FilaRegimen {
  idRegimenFiscal: number;
  clave: string;
  descripcion: string;
  tipoPersona: string;
  activo: boolean;
}

const regimenDeFila = filaComo<FilaRegimen>;

export default function RegimenesFiscalesList() {
  usePageTitle('Regímenes Fiscales', 'Catálogo SAT CFDI 4.0');
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [regimenId, setRegimenId] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const form = useForm<RegimenFiscalFormValues>({
    resolver: zodResolver(regimenFiscalSchema),
    defaultValues: {
      clave: '',
      descripcion: '',
      tipoPersona: 'Moral',
      activo: true,
    },
  });

  const recargar = () => setRefreshKey((actual) => actual + 1);

  const handleNuevoRegimen = () => {
    setRegimenId(0);
    form.reset({ clave: '', descripcion: '', tipoPersona: 'Moral', activo: true });
    setIsEditing(false);
    setModalOpen(true);
  };

  const handleEditRegimen = (regimen: FilaRegimen) => {
    setRegimenId(regimen.idRegimenFiscal);
    form.reset({
      clave: regimen.clave,
      descripcion: regimen.descripcion,
      tipoPersona: regimen.tipoPersona as 'Moral' | 'Física',
      activo: regimen.activo,
    });
    setIsEditing(true);
    setModalOpen(true);
  };

  const handleSaveRegimen = async (values: RegimenFiscalFormValues) => {
    setIsSaving(true);
    try {
      const payload: RegimenFiscalRequest = { idRegimenFiscal: regimenId, ...values };

      const response = isEditing
        ? await API.put(`${ENDPOINT}/${regimenId}`, payload)
        : await API.post(ENDPOINT, payload);

      if (response.data.success) {
        toast.success(isEditing ? 'Régimen fiscal actualizado correctamente.' : 'Régimen fiscal creado correctamente.');
        setModalOpen(false);
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al guardar el régimen fiscal');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      const errs: Array<{ description: string }> = err.errors ?? [];
      if (errs.length > 0) {
        errs.forEach((e) => toast.error(err.message, { description: e.description }));
      } else {
        toast.error(err.message ?? 'Error al guardar el régimen fiscal');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteRegimen = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar este régimen fiscal?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`${ENDPOINT}/${id}`);
      if (response.data.success) {
        toast.success('Régimen fiscal eliminado correctamente');
        recargar();
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al eliminar el régimen fiscal');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <PermissionElement require={['regimenes-fiscales.crear']}>
          <Button onClick={handleNuevoRegimen}>
            <Plus className="mr-2 h-4 w-4" /> Nuevo Régimen Fiscal
          </Button>
        </PermissionElement>
      </div>

      <TablaServidor
        definicion={DEFINICION_TABLA_REGIMENES}
        fuente={FUENTE_REGIMENES_FISCALES}
        busqueda={{
          placeholder: 'Buscar por clave o descripción…',
          ariaLabel: 'Buscar regímenes fiscales',
        }}
        filtrosBarra={[
          {
            id: 'tipoPersona',
            label: 'Filtrar por tipo de persona',
            placeholder: 'Tipo de persona',
            className: 'w-[180px]',
            opciones: [{ value: SIN_FILTRO, label: 'Todo tipo de persona' }, ...TIPOS_PERSONA],
            aFiltros: (valor) => [{ campo: 'tipoPersona', op: 'eq', valor }],
          },
          FILTRO_ESTADO,
        ]}
        cabecerosSuperiores={CABECEROS_SUPERIORES_REGIMENES}
        cabecerosMedios={CABECEROS_MEDIOS_REGIMENES}
        tiposFiltro={TIPOS_FILTRO_REGIMENES}
        refreshKey={refreshKey}
        renderers={{
          clave: (fila) => (
            <div className="flex items-center gap-2">
              <div className="rounded-md bg-muted p-1.5">
                <UserCircle className="h-3.5 w-3.5 text-foreground" />
              </div>
              <span className="font-mono text-sm font-medium">{regimenDeFila(fila).clave}</span>
            </div>
          ),
          descripcion: (fila) => <span className="text-sm">{regimenDeFila(fila).descripcion}</span>,
          tipoPersona: (fila) => {
            const tipo = regimenDeFila(fila).tipoPersona;
            return (
              <Badge variant={tipo === 'Moral' ? 'default' : 'secondary'} className="h-5">
                {tipo === 'Moral' ? 'Persona moral' : 'Persona física'}
              </Badge>
            );
          },
          activo: (fila) => <BadgeEstado activo={regimenDeFila(fila).activo} />,
        }}
        acciones={{
          editar: (fila) => handleEditRegimen(regimenDeFila(fila)),
          eliminar: (fila) => void handleDeleteRegimen(regimenDeFila(fila).idRegimenFiscal),
        }}
        vacio={{
          icono: <UserCircle className="h-10 w-10" />,
          titulo: 'No hay regímenes fiscales registrados',
          descripcion: 'Catálogo SAT CFDI 4.0',
        }}
      />

      <Modal
        id="modal-regimen-fiscal"
        open={modalOpen}
        setOpen={setModalOpen}
        title={isEditing ? 'Editar Régimen Fiscal' : 'Nuevo Régimen Fiscal'}
        size="lg"
        footer={
          <div className="flex gap-2 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={isSaving}
              onClick={form.handleSubmit(handleSaveRegimen)}
            >
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Crear Régimen Fiscal'}
            </Button>
          </div>
        }
      >
        <Form {...form}>
          <form className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="clave"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Clave SAT *</FormLabel>
                    <FormControl>
                      <Input placeholder="Ej. 601" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="tipoPersona"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tipo de Persona *</FormLabel>
                    <Select
                      onValueChange={(val) => field.onChange(val as 'Moral' | 'Física')}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecciona tipo..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Moral">Persona Moral</SelectItem>
                        <SelectItem value="Física">Persona Física</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="descripcion"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Descripción *</FormLabel>
                    <FormControl>
                      <Input placeholder="Descripción del régimen fiscal" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="activo"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4 md:col-span-2">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Activo</FormLabel>
                      <FormDescription>El régimen fiscal aparecerá en los catálogos.</FormDescription>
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
