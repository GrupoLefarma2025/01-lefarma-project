import { useState, useEffect } from 'react';
import { FileText, Plus, Loader2, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { API } from '@/shared/api/apiClient';
import { ApiResponse } from '@/types/api.types';
import type { Empresa } from '@/types/catalogo.types';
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
import {
  FILTRO_ESTADO,
  SIN_FILTRO,
  cargarOpcionesCatalogo,
  filaComo,
  filtroEmpresa,
  type FiltroBarraServidor,
} from '@/components/table/filtrosTablaServidor';
import {
  CABECEROS_MEDIOS_CUENTAS_CONTABLES,
  CABECEROS_SUPERIORES_CUENTAS_CONTABLES,
  DEFINICION_TABLA_CUENTAS_CONTABLES,
  FUENTE_CUENTAS_CONTABLES,
  TIPOS_FILTRO_CUENTAS_CONTABLES,
} from './cuentasContablesTabla';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';

const ENDPOINT = '/catalogos/CuentasContables';
const CENTROS_COSTO_ENDPOINT = '/catalogos/CentrosCosto';
const EMPRESAS_ENDPOINT = '/catalogos/Empresas';

export const NIVEL1_OPTIONS = [
  { value: '600', label: '600 — Gastos' },
  { value: '601', label: '601 — Gastos Administrativos' },
  { value: '602', label: '602 — Gastos Financieros' },
  { value: '603', label: '603 — Gastos de Producción' },
  { value: '604', label: '604 — Gastos Administrativos (Operativos)' },
];

function parseCuenta(cuenta: string) {
  const parts = (cuenta || '').split('-');
  return {
    nivel1: parts[0] || '',
    nivel2: parts[1] || '',
    nivel3: parts[2] || '',
    nivel4: parts[3] || '',
  };
}

function buildCuenta(nivel1: string, nivel2: string, nivel3: string, nivel4: string): string {
  const n1 = nivel1.padStart(3, '0');
  const n2 = nivel2.padStart(3, '0');
  const n3 = nivel3.padStart(3, '0');
  const n4 = nivel4.padStart(2, '0');
  return `${n1}-${n2}-${n3}-${n4}`;
}

const cuentaContableSchema = z.object({
  nivel1: z.string().min(1, 'El nivel 1 es obligatorio'),
  nivel2: z.string().min(1, 'El nivel 2 es obligatorio'),
  nivel3: z.string().min(1, 'El nivel 3 es obligatorio'),
  nivel4: z.string().min(1, 'El nivel 4 es obligatorio'),
  descripcion: z.string().min(3, 'La descripción debe tener al menos 3 caracteres'),
  idEmpresa: z.number().optional().nullable(),
  centroCostoId: z.number().optional(),
  activo: z.boolean(),
});

interface CuentaContable {
  idCuentaContable: number;
  cuenta: string;
  descripcion: string;
  nivel1: string;
  nivel2: string;
  nivel3?: string;
  nivel4?: string;
  idEmpresa?: number;
  empresaNombre?: string;
  centroCostoId?: number;
  centroCostoNombre?: string;
  centroCosto?: { nombre?: string };
  activo: boolean;
  fechaCreacion: string;
}

interface CentroCosto {
  idCentroCosto: number;
  nombre: string;
  activo: boolean;
}

type CuentaContableFormValues = z.infer<typeof cuentaContableSchema>;
type CuentaContableRequest = Omit<CuentaContableFormValues, 'nivel3' | 'nivel4'> & {
  idCuentaContable: number;
  cuenta: string;
};

const cuentaDeFila = filaComo<CuentaContable>;

const FILTROS_BARRA_CUENTAS: FiltroBarraServidor[] = [
  {
    id: 'nivel1',
    label: 'Filtrar por cuenta mayor',
    placeholder: 'Cuenta mayor (AAA)',
    className: 'w-[230px]',
    opciones: [{ value: SIN_FILTRO, label: 'Todas las cuentas mayores' }, ...NIVEL1_OPTIONS],
    aFiltros: (valor) => [{ campo: 'nivel1', op: 'eq', valor }],
  },
  filtroEmpresa(),
  {
    id: 'centroCosto',
    label: 'Filtrar por centro de costo',
    placeholder: 'Centro de costo',
    className: 'w-[200px]',
    cargarOpciones: cargarOpcionesCatalogo<CentroCosto>(
      CENTROS_COSTO_ENDPOINT,
      'Todos los centros de costo',
      (centro) => ({ value: String(centro.idCentroCosto), label: centro.nombre })
    ),
    aFiltros: (valor) => [{ campo: 'centroCostoId', op: 'eq', valor: Number(valor) }],
  },
  FILTRO_ESTADO,
];

export default function CuentasContablesList() {
  usePageTitle('Cuentas Contables', 'Catálogo contable del sistema');
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [centrosCosto, setCentrosCosto] = useState<CentroCosto[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [cuentaId, setCuentaId] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  const form = useForm<CuentaContableFormValues>({
    resolver: zodResolver(cuentaContableSchema),
    defaultValues: {
      nivel1: '',
      nivel2: '',
      nivel3: '',
      nivel4: '',
      descripcion: '',
      idEmpresa: null,
      centroCostoId: undefined,
      activo: true,
    },
  });

  const recargar = () => setRefreshKey((actual) => actual + 1);

  const fetchCentrosCosto = async () => {
    try {
      const response = await API.get<ApiResponse<CentroCosto[]>>(CENTROS_COSTO_ENDPOINT);
      if (response.data.success) {
        setCentrosCosto(response.data.data || []);
      }
    } catch {
    }
  };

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
    fetchCentrosCosto();
    fetchEmpresas();
  }, []);

  const handleNuevaCuenta = () => {
    setCuentaId(0);
    form.reset({
      nivel1: '',
      nivel2: '',
      nivel3: '',
      nivel4: '',
      descripcion: '',
      idEmpresa: null,
      centroCostoId: undefined,
      activo: true,
    });
    setIsEditing(false);
    setModalOpen(true);
  };

  const handleEditCuenta = (cuenta: CuentaContable) => {
    setCuentaId(cuenta.idCuentaContable);
    const parts = parseCuenta(cuenta.cuenta);
    form.reset({
      nivel1: parts.nivel1,
      nivel2: parts.nivel2,
      nivel3: parts.nivel3,
      nivel4: parts.nivel4,
      descripcion: cuenta.descripcion,
      idEmpresa: cuenta.idEmpresa ?? null,
      centroCostoId: cuenta.centroCostoId,
      activo: cuenta.activo,
    });
    setIsEditing(true);
    setModalOpen(true);
  };

  const handleSaveCuenta = async (values: CuentaContableFormValues) => {
    setIsSaving(true);
    try {
      const cuentaCompleta = buildCuenta(
        values.nivel1,
        values.nivel2,
        values.nivel3,
        values.nivel4,
      );
      const payload: CuentaContableRequest = {
        idCuentaContable: cuentaId,
        cuenta: cuentaCompleta,
        nivel1: values.nivel1,
        nivel2: values.nivel2,
        descripcion: values.descripcion,
        idEmpresa: values.idEmpresa,
        centroCostoId: values.centroCostoId,
        activo: values.activo,
      };

      const response = isEditing
        ? await API.put(`${ENDPOINT}/${cuentaId}`, payload)
        : await API.post(ENDPOINT, payload);

      if (response.data.success) {
        toast.success(
          isEditing
            ? 'Cuenta contable actualizada correctamente.'
            : 'Cuenta contable creada correctamente.',
        );
        setModalOpen(false);
        recargar();
      } else {
        toast.error(response.data.message ?? 'Error al guardar la cuenta contable');
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      const errs: Array<{ description: string }> = err.errors ?? [];
      if (errs.length > 0) {
        errs.forEach((e) => toast.error(err.message, { description: e.description }));
      } else {
        toast.error(err.message ?? 'Error al guardar la cuenta contable');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCuenta = async (id: number) => {
    if (!confirm('¿Estás seguro de eliminar esta cuenta contable?')) return;
    try {
      const response = await API.delete<ApiResponse<void>>(`${ENDPOINT}/${id}`);
      if (response.data.success) {
        toast.success('Cuenta contable eliminada correctamente');
        recargar();
      }
    } catch (error: unknown) {
      const err = toApiError(error);
      toast.error(err.message ?? 'Error al eliminar la cuenta contable');
    }
  };

  return (
    <TooltipProvider>
      <div className="space-y-6">
        <div className="flex items-center justify-end gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Formato de cuenta">
                <HelpCircle className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs">
              <div className="space-y-2">
                <p className="font-semibold text-xs">Formato de Cuenta: AAA-BBB-CCC-DD</p>
                <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-xs">
                  <span className="font-mono font-bold">AAA</span>
                  <span>Cuenta mayor (AAA)</span>
                  <span className="font-mono font-bold">BBB</span>
                  <span>Sub-cuenta</span>
                  <span className="font-mono font-bold">CCC</span>
                  <span>Analítica</span>
                  <span className="font-mono font-bold">DD</span>
                  <span>Auxiliar</span>
                </div>
                <p className="text-xs text-muted-foreground pt-1 border-t">
                  Ejemplo: 601-001-001-01
                </p>
              </div>
            </TooltipContent>
          </Tooltip>
          <PermissionElement require={['cuentas-contables.crear']}>
            <Button onClick={handleNuevaCuenta}>
              <Plus className="mr-2 h-4 w-4" /> Nueva Cuenta Contable
            </Button>
          </PermissionElement>
        </div>

        <TablaServidor
          definicion={DEFINICION_TABLA_CUENTAS_CONTABLES}
          fuente={FUENTE_CUENTAS_CONTABLES}
          busqueda={{
            placeholder: 'Buscar por cuenta o descripción…',
            ariaLabel: 'Buscar cuentas contables',
          }}
          filtrosBarra={FILTROS_BARRA_CUENTAS}
          cabecerosSuperiores={CABECEROS_SUPERIORES_CUENTAS_CONTABLES}
          cabecerosMedios={CABECEROS_MEDIOS_CUENTAS_CONTABLES}
          tiposFiltro={TIPOS_FILTRO_CUENTAS_CONTABLES}
          columnasTecnicas={['idEmpresa', 'centroCostoId']}
          refreshKey={refreshKey}
          renderers={{
            cuenta: (fila) => (
              <div className="flex items-center gap-2">
                <div className="rounded-md bg-muted p-1.5">
                  <FileText className="h-3.5 w-3.5 text-foreground" />
                </div>
                <span className="font-mono text-sm font-medium">{cuentaDeFila(fila).cuenta}</span>
              </div>
            ),
            nivel1: (fila) => <span className="font-mono text-sm">{cuentaDeFila(fila).nivel1}</span>,
            nivel2: (fila) => <span className="font-mono text-sm">{cuentaDeFila(fila).nivel2}</span>,
            activo: (fila) => <BadgeEstado activo={cuentaDeFila(fila).activo} femenino />,
          }}
          acciones={{
            editar: (fila) => handleEditCuenta(cuentaDeFila(fila)),
            eliminar: (fila) => void handleDeleteCuenta(cuentaDeFila(fila).idCuentaContable),
          }}
          vacio={{
            icono: <FileText className="h-10 w-10" />,
            titulo: 'No hay cuentas contables registradas',
            descripcion: 'Catálogo contable del sistema',
          }}
        />

        {}
        <Modal
          id="modal-cuenta-contable"
          open={modalOpen}
          setOpen={setModalOpen}
          title={isEditing ? 'Editar Cuenta Contable' : 'Nueva Cuenta Contable'}
          size="xl"
          footer={
            <div className="flex gap-2 justify-end pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={isSaving}
                onClick={form.handleSubmit(handleSaveCuenta)}
              >
                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isEditing ? 'Guardar Cambios' : 'Crear Cuenta Contable'}
              </Button>
            </div>
          }
        >
          <Form {...form}>
            <form className="space-y-4">
              {}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="nivel1"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <span className="hidden md:inline">Cuenta Mayor (AAA)</span>
                        <span className="md:hidden">AAA</span>
                      </FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecciona..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {NIVEL1_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="nivel2"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <span className="hidden md:inline">Sub-cuenta (BBB)</span>
                        <span className="md:hidden">BBB</span>
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="001" {...field} className="font-mono" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="nivel3"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <span className="hidden md:inline">Analítica (CCC)</span>
                        <span className="md:hidden">CCC</span>
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="001" {...field} className="font-mono" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="nivel4"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <span className="hidden md:inline">Auxiliar (DD)</span>
                        <span className="md:hidden">DD</span>
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="01" {...field} className="font-mono" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <FormField
                  control={form.control}
                  name="idEmpresa"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Empresa</FormLabel>
                      <Select
                        onValueChange={(val) => field.onChange(val === '__none__' ? null : Number(val))}
                        value={field.value ? String(field.value) : ''}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecciona empresa..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="__none__">Ninguna</SelectItem>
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
                  control={form.control}
                  name="centroCostoId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Centro de Costo</FormLabel>
                      <Select
                        onValueChange={(val) => field.onChange(Number(val))}
                        value={field.value ? String(field.value) : ''}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecciona centro..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {centrosCosto.map((c) => (
                            <SelectItem key={c.idCentroCosto} value={String(c.idCentroCosto)}>
                              {c.nombre}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="descripcion"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descripción *</FormLabel>
                    <FormControl>
                      <Input placeholder="Descripción de la cuenta" {...field} />
                    </FormControl>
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
                      <FormDescription>La cuenta contable aparecerá en los catálogos.</FormDescription>
                    </div>
                  </FormItem>
                )}
              />
            </form>
          </Form>
        </Modal>
      </div>
    </TooltipProvider>
  );
}
