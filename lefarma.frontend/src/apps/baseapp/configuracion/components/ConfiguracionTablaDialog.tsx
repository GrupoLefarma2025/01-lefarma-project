import { useState } from 'react';
import { ArrowDown, ArrowUp, Columns3, Filter, ListFilter, Settings } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  COLUMNAS_CONFIGURABLES,
  crearConfiguracionTablaInicial,
  type ColumnaConfigurable,
  type ConfiguracionTablaServidor,
  type FiltroConfigurable,
} from '../configuracionTabla';

interface ConfiguracionTablaDialogProps {
  initial: ConfiguracionTablaServidor;
  columnas: ColumnaConfigurable[];
  filtros: FiltroConfigurable[];
  onAplicar: (configuracion: ConfiguracionTablaServidor) => void;
  onCerrar: () => void;
}

function copiarConfiguracion(
  configuracion: ConfiguracionTablaServidor
): ConfiguracionTablaServidor {
  return {
    ...configuracion,
    columnasVisibles: [...configuracion.columnasVisibles],
    columnasNoOrdenables: [...configuracion.columnasNoOrdenables],
    columnasNoFiltrables: [...configuracion.columnasNoFiltrables],
    filtrosVisibles: [...configuracion.filtrosVisibles],
    ordenInicial: { ...configuracion.ordenInicial },
  };
}

export function ConfiguracionTablaDialog({
  initial,
  columnas,
  filtros,
  onAplicar,
  onCerrar,
}: ConfiguracionTablaDialogProps) {
  const [draft, setDraft] = useState(() => copiarConfiguracion(initial));
  const visibles = new Set(draft.columnasVisibles);
  const noOrdenables = new Set(draft.columnasNoOrdenables);
  const noFiltrables = new Set(draft.columnasNoFiltrables);
  const filtrosVisibles = new Set(draft.filtrosVisibles);
  const columnasOrdenables = columnas.filter(
    (columna) => columna.ordenable && !noOrdenables.has(columna.id)
  );

  const alternarColumna = (id: string) => {
    setDraft((anterior) => {
      const actuales = new Set(anterior.columnasVisibles);
      if (actuales.has(id)) {
        if (actuales.size === 1) return anterior;
        actuales.delete(id);
      } else {
        actuales.add(id);
      }
      return {
        ...anterior,
        columnasVisibles: COLUMNAS_CONFIGURABLES.filter((columna) => actuales.has(columna.id)).map(
          (columna) => columna.id
        ),
      };
    });
  };

  const alternarOrdenable = (id: string) => {
    setDraft((anterior) => {
      const actuales = new Set(anterior.columnasNoOrdenables);
      if (actuales.has(id)) {
        actuales.delete(id);
        return { ...anterior, columnasNoOrdenables: [...actuales] };
      }
      actuales.add(id);
      const siguiente = columnas.find((columna) => columna.ordenable && !actuales.has(columna.id));
      return {
        ...anterior,
        columnasNoOrdenables: [...actuales],
        ordenInicial:
          anterior.ordenInicial.campo === id && siguiente
            ? { ...anterior.ordenInicial, campo: siguiente.id }
            : anterior.ordenInicial,
      };
    });
  };

  const alternarFiltrable = (id: string) => {
    setDraft((anterior) => {
      const actuales = new Set(anterior.columnasNoFiltrables);
      if (actuales.has(id)) actuales.delete(id);
      else actuales.add(id);
      return { ...anterior, columnasNoFiltrables: [...actuales] };
    });
  };

  const alternarFiltro = (id: string) => {
    setDraft((anterior) => {
      const actuales = new Set(anterior.filtrosVisibles);
      if (actuales.has(id)) actuales.delete(id);
      else actuales.add(id);
      return {
        ...anterior,
        filtrosVisibles: filtros
          .filter((filtro) => actuales.has(filtro.id))
          .map((filtro) => filtro.id),
      };
    });
  };

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            Configurar tabla: configuración.variables
          </DialogTitle>
          <DialogDescription>
            Configura columnas, filtros, orden y cabeceras. Los cambios se guardan al aplicar.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="columnas" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="columnas">Columnas</TabsTrigger>
            <TabsTrigger value="filtros">Filtros</TabsTrigger>
            <TabsTrigger value="orden">Orden</TabsTrigger>
          </TabsList>

          <TabsContent value="columnas" className="mt-4 space-y-4">
            <div className="flex items-center gap-2">
              <Columns3 className="h-4 w-4 text-muted-foreground" />
              <h3 className="font-medium">Columnas visibles</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Agrega o quita columnas y decide cuáles pueden ordenarse o filtrarse desde el
              encabezado.
            </p>
            <div className="space-y-2">
              {columnas.map((columna) => (
                <div
                  key={columna.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2"
                >
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={visibles.has(columna.id)}
                      disabled={visibles.has(columna.id) && visibles.size === 1}
                      onCheckedChange={() => alternarColumna(columna.id)}
                    />
                    <span>{columna.etiqueta}</span>
                    {columna.extra && (
                      <Badge variant="outline" className="text-[10px]">
                        Extra
                      </Badge>
                    )}
                  </label>
                  <div className="flex flex-wrap items-center gap-4">
                    {columna.ordenable ? (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox
                          checked={!noOrdenables.has(columna.id)}
                          onCheckedChange={() => alternarOrdenable(columna.id)}
                        />
                        Ordenable
                      </label>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">Sin orden</span>
                    )}
                    {columna.filtrable ? (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox
                          checked={!noFiltrables.has(columna.id)}
                          onCheckedChange={() => alternarFiltrable(columna.id)}
                        />
                        <Filter className="h-3.5 w-3.5" />
                        Filtrable
                      </label>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">Sin filtro</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <label className="bg-muted/20 flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm">
              <Checkbox
                checked={draft.mostrarCabeceras}
                onCheckedChange={(valor) =>
                  setDraft((anterior) => ({
                    ...anterior,
                    mostrarCabeceras: valor === true,
                  }))
                }
              />
              Mostrar grupos de cabecera
            </label>
          </TabsContent>

          <TabsContent value="filtros" className="mt-4 space-y-4">
            <div className="flex items-center gap-2">
              <ListFilter className="h-4 w-4 text-muted-foreground" />
              <h3 className="font-medium">Filtros de la barra</h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Elige qué filtros aparecen. Los valores de cada filtro se editan directamente en la
              barra superior.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {filtros.map((filtro) => (
                <label
                  key={filtro.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm"
                >
                  <Checkbox
                    checked={filtrosVisibles.has(filtro.id)}
                    onCheckedChange={() => alternarFiltro(filtro.id)}
                  />
                  {filtro.etiqueta}
                </label>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="orden" className="mt-4 space-y-5">
            <div className="space-y-1">
              <h3 className="font-medium">Orden inicial</h3>
              <p className="text-xs text-muted-foreground">
                Se aplica al abrir la tabla. Después puedes ordenar haciendo clic en los encabezados
                habilitados.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Columna</Label>
                <Select
                  value={draft.ordenInicial.campo}
                  onValueChange={(campo) =>
                    setDraft((anterior) => ({
                      ...anterior,
                      ordenInicial: { ...anterior.ordenInicial, campo },
                    }))
                  }
                >
                  <SelectTrigger aria-label="Columna de orden inicial">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {columnasOrdenables.map((columna) => (
                      <SelectItem key={columna.id} value={columna.id}>
                        {columna.etiqueta}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Dirección</Label>
                <Select
                  value={draft.ordenInicial.desc ? 'desc' : 'asc'}
                  onValueChange={(direccion) =>
                    setDraft((anterior) => ({
                      ...anterior,
                      ordenInicial: {
                        ...anterior.ordenInicial,
                        desc: direccion === 'desc',
                      },
                    }))
                  }
                >
                  <SelectTrigger aria-label="Dirección del orden inicial">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="asc">
                      <span className="flex items-center gap-2">
                        <ArrowUp className="h-3.5 w-3.5" />
                        Ascendente
                      </span>
                    </SelectItem>
                    <SelectItem value="desc">
                      <span className="flex items-center gap-2">
                        <ArrowDown className="h-3.5 w-3.5" />
                        Descendente
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setDraft(crearConfiguracionTablaInicial())}
          >
            Restaurar defaults
          </Button>
          <Button type="button" variant="outline" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => onAplicar(copiarConfiguracion(draft))}>
            Aplicar cambios
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
