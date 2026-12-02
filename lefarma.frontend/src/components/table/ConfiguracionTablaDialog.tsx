import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Columns3,
  Filter,
  ListFilter,
  RotateCcw,
  Settings,
} from 'lucide-react';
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
import { Input } from '@/components/ui/input';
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
  ALTURA_TABLA_MAXIMA,
  ALTURA_TABLA_MINIMA,
  ALTURA_TABLA_PREDETERMINADA,
  TAMANOS_PAGINA,
  crearConfiguracionInicial,
  limitarAlturaTabla,
  type ConfiguracionTabla,
  type DefinicionTabla,
} from './configuracionTabla';

const ALTURAS_RAPIDAS = [400, 600, 800];

interface ConfiguracionTablaDialogProps {
  definicion: DefinicionTabla;
  initial: ConfiguracionTabla;
  onAplicar: (configuracion: ConfiguracionTabla) => void;
  onCerrar: () => void;
}

function copiarConfiguracion(configuracion: ConfiguracionTabla): ConfiguracionTabla {
  return {
    ...configuracion,
    columnasVisibles: [...configuracion.columnasVisibles],
    columnasOrdenables: [...configuracion.columnasOrdenables],
    columnasFiltrables: [...configuracion.columnasFiltrables],
    filtrosVisibles: [...configuracion.filtrosVisibles],
    ordenInicial: { ...configuracion.ordenInicial },
  };
}

export function ConfiguracionTablaDialog({
  definicion,
  initial,
  onAplicar,
  onCerrar,
}: ConfiguracionTablaDialogProps) {
  const { columnas, filtros } = definicion;
  const [draft, setDraft] = useState(() => copiarConfiguracion(initial));
  const visibles = new Set(draft.columnasVisibles);
  const ordenables = new Set(draft.columnasOrdenables);
  const filtrables = new Set(draft.columnasFiltrables);
  const filtrosVisibles = new Set(draft.filtrosVisibles);
  const columnasOrdenables = columnas.filter((columna) => ordenables.has(columna.id));
  const [alturaTexto, setAlturaTexto] = useState(() =>
    String(initial.alturaTabla ?? ALTURA_TABLA_PREDETERMINADA)
  );

  const fijarAltura = (altura: number | null) => {
    setDraft((anterior) => ({ ...anterior, alturaTabla: altura }));
    if (altura !== null) setAlturaTexto(String(altura));
  };

  const cambiarAlturaTexto = (texto: string) => {
    setAlturaTexto(texto);
    const altura = Number(texto);
    if (texto !== '' && Number.isFinite(altura)) {
      setDraft((anterior) => ({
        ...anterior,
        alturaTabla: limitarAlturaTabla(altura),
      }));
    }
  };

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
        columnasVisibles: columnas
          .filter((columna) => actuales.has(columna.id))
          .map((columna) => columna.id),
      };
    });
  };

  const alternarOrdenable = (id: string) => {
    setDraft((anterior) => {
      const actuales = new Set(anterior.columnasOrdenables);
      if (actuales.has(id)) {
        if (actuales.size === 1) return anterior;
        actuales.delete(id);
      } else {
        actuales.add(id);
      }
      const columnasOrdenables = columnas
        .filter((columna) => actuales.has(columna.id))
        .map((columna) => columna.id);
      return {
        ...anterior,
        columnasOrdenables,
        ordenInicial: actuales.has(anterior.ordenInicial.campo)
          ? anterior.ordenInicial
          : { ...anterior.ordenInicial, campo: columnasOrdenables[0] },
      };
    });
  };

  const alternarFiltrable = (id: string) => {
    setDraft((anterior) => {
      const actuales = new Set(anterior.columnasFiltrables);
      if (actuales.has(id)) actuales.delete(id);
      else actuales.add(id);
      return {
        ...anterior,
        columnasFiltrables: columnas
          .filter((columna) => actuales.has(columna.id))
          .map((columna) => columna.id),
      };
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
            Configurar tabla: {definicion.titulo}
          </DialogTitle>
          <DialogDescription>
            Configura columnas, filtros, orden y cabeceras. Los cambios se guardan al aplicar.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="columnas" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="columnas">Columnas</TabsTrigger>
            <TabsTrigger value="filtros">Filtros</TabsTrigger>
            <TabsTrigger value="orden">Orden</TabsTrigger>
            <TabsTrigger value="vista">Vista</TabsTrigger>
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
                  {columna.sinOrdenNiFiltro ? (
                    <span className="text-[11px] text-muted-foreground" title={columna.sinOrdenNiFiltro}>
                      Sin orden ni filtro
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox
                          checked={ordenables.has(columna.id)}
                          disabled={ordenables.has(columna.id) && ordenables.size === 1}
                          onCheckedChange={() => alternarOrdenable(columna.id)}
                        />
                        Ordenable
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox
                          checked={filtrables.has(columna.id)}
                          onCheckedChange={() => alternarFiltrable(columna.id)}
                        />
                        <Filter className="h-3.5 w-3.5" />
                        Filtrable
                      </label>
                    </div>
                  )}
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

          <TabsContent value="vista" className="mt-4 space-y-4">
            <div className="space-y-1">
              <h3 className="font-medium">Altura de la tabla</h3>
              <p className="text-xs text-muted-foreground">
                Con altura fija, los datos se desplazan dentro de la tabla y el encabezado queda
                visible. En automática, la tabla crece con las filas de la página.
              </p>
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm">
              <Checkbox
                checked={draft.alturaTabla !== null}
                onCheckedChange={(valor) =>
                  fijarAltura(valor === true ? Number(alturaTexto) || ALTURA_TABLA_PREDETERMINADA : null)
                }
              />
              Altura fija con scroll
            </label>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-2">
                <Label htmlFor="altura-tabla">Altura en píxeles</Label>
                <Input
                  id="altura-tabla"
                  type="number"
                  min={ALTURA_TABLA_MINIMA}
                  max={ALTURA_TABLA_MAXIMA}
                  step={20}
                  className="w-32"
                  value={alturaTexto}
                  disabled={draft.alturaTabla === null}
                  onChange={(evento) => cambiarAlturaTexto(evento.target.value)}
                  onBlur={() => draft.alturaTabla !== null && setAlturaTexto(String(draft.alturaTabla))}
                />
              </div>
              {ALTURAS_RAPIDAS.map((altura) => (
                <Button
                  key={altura}
                  type="button"
                  size="sm"
                  variant={draft.alturaTabla === altura ? 'default' : 'outline'}
                  onClick={() => fijarAltura(altura)}
                >
                  {altura} px
                </Button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Entre {ALTURA_TABLA_MINIMA} y {ALTURA_TABLA_MAXIMA} px. También puedes arrastrar la
              línea del borde inferior de la tabla.
            </p>

            <div className="space-y-1 border-t pt-4">
              <h3 className="font-medium">Paginado</h3>
              <p className="text-xs text-muted-foreground">
                Filas por página. Si lo cambias desde el pie de la tabla, también se guarda.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="tamano-pagina">Filas por página</Label>
              <Select
                value={String(draft.tamanoPagina)}
                onValueChange={(valor) =>
                  setDraft((anterior) => ({ ...anterior, tamanoPagina: Number(valor) }))
                }
              >
                <SelectTrigger id="tamano-pagina" className="w-32" aria-label="Filas por página">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TAMANOS_PAGINA.map((tamano) => (
                    <SelectItem key={tamano} value={String(tamano)}>
                      {tamano}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            className="text-destructive hover:text-destructive"
            title="Vuelve a la configuración original de la tabla y la aplica de inmediato"
            onClick={() => onAplicar(crearConfiguracionInicial(definicion))}
          >
            <RotateCcw className="h-4 w-4" />
            Restablecer configuración original
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => onAplicar(copiarConfiguracion(draft))}>
              Aplicar cambios
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
