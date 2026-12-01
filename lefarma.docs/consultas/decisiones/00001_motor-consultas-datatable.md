---
fecha_creacion: 2026-12-01
fecha_modificacion: 2026-12-01
resumen: Endpoint único de consultas para que el DataTable pida al backend fuente, columnas, filtros, orden, página, agregados y acciones por fila.
---

# ADR 00001 — Motor de consultas para DataTable (`source`)

## Status
Proposed

## Índice
1. Decisión
2. Contrato HTTP
3. Backend
4. Frontend
5. Piloto: /configuracion
6. Consequences
7. Anexo: fuentes

## 1. Decisión
Se crea un endpoint propio `POST /api/consultas/{fuente}` en lugar de GraphQL (HotChocolate).
**Por qué:** genera un solo SQL proyectado con EF Core (Select solo de columnas pedidas + Skip/Take + COUNT), no agrega dependencias, reutiliza `ErrorOr`, `ApiResponse`, `[HasPermission]` y los permisos de Asokam, y una fuente nueva es una clase declarativa pequeña. GraphQL añadiría un segundo esquema de autorización y no resuelve botones ni celdas calculadas.

El DataTable recibe una prop **opcional** `source`. Sin ella el componente se comporta exactamente igual que hoy (91 usos, 5 con paginación manual).

## 2. Contrato HTTP

### `GET /api/consultas/{fuente}/esquema`
Devuelve `ApiResponse<ConsultaEsquema>`:
```jsonc
{
  "fuente": "configuracion.variables",
  "rowKey": "idVariable",
  "columnas": [
    { "id": "nombre", "etiqueta": "Variable", "tipo": "texto",
      "ordenable": true, "filtrable": true, "buscable": true,
      "opciones": null }            // opciones: [{valor, etiqueta}] para filtros de lista
  ],
  "acciones": [
    { "id": "editar", "etiqueta": "Editar", "icono": "pencil",
      "variante": "default", "confirmar": null }  // variante: default | destructive
  ],
  "ordenDefault": [{ "campo": "clave", "desc": false }],
  "tamanoDefault": 20
}
```
Tipos de columna: `texto | numero | moneda | fecha | fechaHora | booleano | badge | codigo | json`.

### `POST /api/consultas/{fuente}`
Request (`ConsultaRequest`):
```jsonc
{
  "columnas": ["nombre", "clave", "activo"],   // opcional; vacío = todas
  "buscar": "smtp",                              // opcional; OR sobre columnas buscable
  "filtros": [{ "campo": "activo", "op": "eq", "valor": true }],
  "orden": [{ "campo": "fechaModificacion", "desc": true }],
  "pagina": 1,                                   // base 1
  "tamano": 20,                                  // 1..500
  "agregados": [{ "campo": "version", "fn": "max" }]
}
```
Operadores: `eq | ne | contains | startsWith | in | gt | gte | lt | lte | between | isNull | notNull`.
`in` y `between` reciben arreglo en `valor`.

Response `ApiResponse<ConsultaResultado>`:
```jsonc
{
  "filas": [{ "idVariable": 5, "nombre": "...", "activo": true }],  // camelCase, siempre incluye rowKey
  "totalCount": 132,
  "pagina": 1,
  "tamano": 20,
  "totalPages": 7,
  "agregados": { "version:max": 14 },
  "accionesPorFila": { "5": ["editar", "historial", "desactivar"] }
}
```

### Errores
- Fuente no registrada → 404.
- Sin permiso de lectura de la fuente → 403.
- Columna, campo de filtro/orden/agregado no declarado, operador no permitido para el tipo, `tamano` fuera de rango → 400 (`CommonErrors.Validation`).

### Seguridad
- Lista blanca: solo fuentes registradas en DI; cada una declara `PermisoLectura`.
- Nunca se recibe SQL, nombres de tabla ni expresiones: solo ids de columnas declaradas.
- Las acciones por fila se calculan en el servidor con los permisos del usuario **y** el estado de la fila. El backend de cada acción (p. ej. `POST /configuracion/variables/{id}/desactivar`) sigue validando por su cuenta.

## 3. Backend
Carpeta `lefarma.backend/src/Lefarma.API/Shared/Consultas/`:
- `ConsultaDtos.cs`: `ConsultaRequest`, `FiltroConsulta`, `OrdenConsulta`, `AgregadoConsulta`, `ConsultaEsquema`, `ColumnaEsquema`, `AccionEsquema`, `ConsultaResultado`.
- `IFuenteConsulta`: contrato no genérico que usa el controller (Clave, PermisoLectura, Esquema, `EjecutarAsync(request, permisosUsuario, ct)`).
- `FuenteConsulta<T>`: base declarativa. La subclase implementa `Query()` → `IQueryable<T>` y registra en el constructor:
  - `Columna(id, etiqueta, tipo, Expression<Func<T, object?>> expr, ordenable, filtrable, buscable, opciones)`;
  - `Accion(id, etiqueta, icono, permiso?, Expression<Func<T,bool>>? visible, variante, confirmar)` — expresión para que la visibilidad se calcule en SQL dentro de la misma proyección;
  - `RowKey(id, Expression)`: el id es el de la columna que identifica la fila.
- Motor (dentro de `FuenteConsulta<T>`): arma Where (filtros + buscar), OrderBy/ThenBy con **desempate final por rowKey**, Skip/Take y después un `Select` a `object?[]` con rowKey + columnas pedidas + booleanos de visibilidad de acciones (EF genera solo esas columnas y los joins de navegación necesarios); CountAsync; todos los agregados validados antes de consultar y resueltos en una sola consulta `GroupBy(_ => 1)`. `valor: null` sobre tipo no anulable → 400. Columnas calculadas no traducibles a SQL se marcan `ordenable/filtrable=false`.
- `ConsultasController`: `[Route("api/consultas")]`, `[Authorize]`, `GET {fuente}/esquema`, `POST {fuente}`. Verifica `PermisoLectura` con el mismo servicio de permisos que usa `HasPermission`.
- Registro: `services.AddScoped<IFuenteConsulta, ConfigVariablesFuente>()` donde se registran los demás servicios de Configuración.
- Pruebas en `Lefarma.Tests` (EF InMemory o Sqlite in-memory, según el patrón existente): columna no declarada → error; filtro y orden; paginación/totalCount; agregados; acciones por estado y por permiso.

## 4. Frontend
- Archivos nuevos en `lefarma.frontend/src/components/ui/data-table-source/`:
  - `types.ts`: tipos TS espejo del contrato + `DataTableSource<TFila>` = `{ fuente; columnas?; columnasOcultas?; columnasExtra?; filtros?; buscar?; orden?; renderers?; acciones?; refreshKey?; tamano? }`.
    - `columnas`: columnas visibles y su orden (también se piden al servidor).
    - `columnasOcultas`: se piden al servidor para los renderers, pero no se pintan.
    - `columnasExtra`: `ColumnDef` propios del frontend; `meta.despuesDe` indica tras qué columna van.
    - `orden` es reactivo; cambiar filtros, búsqueda o columnas regresa a la página 1.
  - `consultasApi.ts`: `obtenerEsquema(fuente, signal)`, `consultar(fuente, request, signal)` con `apiClient`.
  - `useServerSource.ts`: carga esquema una vez, consulta con AbortController al cambiar página/orden/filtros/buscar/refreshKey; expone `{ esquema, filas, totalCount, loading, error, pagination, setPagination, sorting, setSorting }`.
  - `columnasDesdeEsquema.tsx`: convierte `ColumnaEsquema[]` en `ColumnDef[]` con renderer por `tipo` (fecha con `formatearFecha` si existe utilidad compartida, booleano Sí/No, badge, codigo monoespaciado), override con `renderers[id]`, y agrega la columna `acciones` (DropdownMenu) con los ids de `accionesPorFila[rowKey]` mapeados a `acciones[id]`.
  - Pruebas vitest de `columnasDesdeEsquema` y `useServerSource` (API mockeada).
- Integración en `data-table.tsx`: la implementación existente pasa a `DataTableBase` y `DataTable` se declara con **sobrecargas** (`DataTableProps<TData>` o `DataTableConFuenteProps`) para no perder la inferencia de tipos en los usos actuales. Con `source` se usa `DataTableConFuente`, que llama a `useServerSource` y fuerza el modo manual. Sin `source` no cambia nada. Las cabeceras agrupadas (`extraCabeceros`) funcionan en ambos modos.

## 5. Piloto: /configuracion
Fuente `configuracion.variables` (`Features/Configuracion/Consultas/ConfigVariablesFuente.cs`), permiso `configuracion.view`, rowKey `idVariable`.
Columnas: `nombre`, `clave` (codigo), `descripcion`, `modulo` (clave del ConfigModulo, null = global; incluir `moduloNombre`, `moduloColor` como columnas auxiliares), `namespace` (segmento 2 de la clave si tiene ≥3 segmentos, si no el 1; calculado — ver `namespaceDeClave` en `apps/baseapp/configuracion/utils.ts`), `tipoDato`, `valor` (JSON resumido), `disponibleBackend/Frontend/Sql/Integraciones` (booleano), `activo`, `version`, `fechaModificacion` (fechaHora), más los campos que la página necesita para sus diálogos (`esquema`, `valorJson`).
Filtros que hoy son del cliente pasan al servidor: namespace, idModulo, fechaModificacion ≥ fecha.
Acciones: `editar` (configuracion.update), `historial` (configuracion.history), `desactivar` (configuracion.update, visible si activo), `reactivar` (configuracion.update, visible si !activo). "Copiar código" sigue siendo solo del frontend (renderer).
`ConfiguracionVariablesPage.tsx` conserva sus diálogos y su apariencia; `listarVariables` se mantiene porque lo usan `IntegracionesPanel` y `VariableEditorDialog`.

## 6. Consequences
- Positivas: una sola forma de paginar/filtrar/ordenar en servidor; permisos de botones centralizados; menos código por pantalla.
- Negativas: celdas muy personalizadas siguen necesitando `renderers` en la página; columnas calculadas no traducibles a SQL no se pueden ordenar/filtrar.
- Neutras: las pantallas actuales con `manualPagination` siguen igual; migrarlas es opcional y por ADR de seguimiento.

## 7. Anexo: fuentes
Sin referencias externas (decisión de arquitectura interna). Código base revisado: `components/ui/data-table.tsx`, `Shared/Models/PagedResult.cs`, `Features/Configuracion/ConfiguracionService.cs`, `apps/baseapp/configuracion/pages/ConfiguracionVariablesPage.tsx`.
