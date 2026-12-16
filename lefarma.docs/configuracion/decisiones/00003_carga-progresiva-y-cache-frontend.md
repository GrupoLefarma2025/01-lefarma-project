---
fecha_creacion: 2026-12-14 17:11
fecha_modificacion: 2026-12-16 13:12
resumen: Carga progresiva del frontend (login ligero con 3 archivos, precarga en segundo plano del armazón y de las apps permitidas mientras se escribe la contraseña, sin Service Worker por ser HTTP sin TLS), assets precomprimidos con gzip 9 en el build y servidos por un middleware, y pantalla Configuración → Caché de usuarios con limpieza global o por usuario: el servidor numera cada limpieza (época) en config.cache_limpiezas, la avisa por SSE (cache.limpiar) y el navegador borra sus datos temporales, conserva sesión y preferencias, confirma y recarga. Quien la ordena elige: inmediata, con aviso (la persona decide cuándo) o programada (config.cache_limpiezas_programadas).
---

# 00003 — Carga progresiva del frontend y limpieza de caché de usuarios

## Status

Proposed

> Decisión propia del módulo Configuración. No cambia los ADR
> [[00001_esquema-variables-configuracion|00001]] ni
> [[00002_modulos-variables-configuracion|00002]]: añade una tabla de bitácora
> (`config.cache_limpiezas`) y una pantalla; reutiliza el permiso
> `configuracion.update`.

## Índice

- [[#Status|Status]]
- [[#Decisión|Decisión]]
- [[#Fase 1 — Login ligero|Fase 1 — Login ligero]]
- [[#Fase 2 — Precarga progresiva|Fase 2 — Precarga progresiva]]
- [[#Fase 3 — Assets precomprimidos|Fase 3 — Assets precomprimidos]]
- [[#Fase 4 — Época de limpieza en la base|Fase 4 — Época de limpieza]]
- [[#Fase 5 — API y aviso por SSE|Fase 5 — API y aviso por SSE]]
- [[#Fase 6 — Limpieza en el navegador|Fase 6 — Limpieza en el navegador]]
- [[#Fase 7 — Pantalla Caché de usuarios|Fase 7 — Pantalla]]
- [[#Validación|Validación]]
- [[#Consequences|Consequences]]
- [[#Glosario|Glosario]]
- [[#Anexo — Fuentes|Anexo — Fuentes]]

## Decisión

1. **El login baja solo lo que usa.** El archivo de entrada ya no contiene el
   armazón (MainLayout, barra lateral, encabezado) ni las rutas de las apps; el
   login descarga 3 archivos (entrada, `react-vendor` y CSS).
2. **El resto se descarga mientras la persona escribe.** Desde el login se
   precarga en segundo plano el armazón y las apps de la última sesión; al
   entrar, las apps que su perfil le permite ver. Una pantalla a la vez, en
   tiempo ocioso, con la pestaña visible y sin ahorro de datos.
3. **La caché es la del navegador, no un Service Worker.** El sitio va por HTTP
   sin TLS; los assets con hash ya llevan `immutable` por un año, así que lo
   precargado no se vuelve a pedir y tras publicar solo baja lo que cambió.
4. **Los assets salen comprimidos del build.** Vite genera `.gz` con gzip nivel 9
   y un middleware los sirve tal cual cuando el navegador acepta gzip.
5. **Limpiar caché es una orden numerada del servidor.** Cada limpieza (global o
   de un usuario) es una fila de `config.cache_limpiezas`; su id es la «época».
   El servidor la avisa al instante por SSE y la deja persistida para quien no
   está conectado.
6. **El navegador borra lo temporal y conserva lo de la persona.** Se borra todo
   `localStorage` salvo una lista blanca (sesión, tema, preferencias y trabajo
   local); después confirma al servidor y recarga la versión publicada.
7. **Quien ordena la limpieza elige cómo llega** (Brandom, 16-dic-2026; antes
   siempre esperaba al siguiente cambio de pantalla):
   - **Limpiar ahora**: la página se recarga en ese momento, aunque la persona
     esté capturando; el diálogo lo advierte.
   - **Enviar aviso**: la persona ve una franja y elige «Actualizar ahora» o
     «Esperar a que yo actualice». Sin respuesta, se aplica en su siguiente
     cambio de pantalla, igual que la recarga por versión nueva.
   - **Programar**: la franja anuncia la fecha y hora desde que se programa, y a
     la hora se aplica sola. Quien se adelanta con «Actualizar ahora» ya no se
     recarga a la hora.
8. **Sin permiso nuevo y en una sola base.** La pantalla y los endpoints de
   administración usan `configuracion.update` (ya existe en Asokam). Así toda la
   funcionalidad se instala con un solo script en Lefarma; decisión de Brandom
   (14-dic-2026) para no tocar Asokam.

## Fase 1 — Login ligero

**Qué.** `MainLayout` se carga con `lazy()` desde `MainLayoutDiferido.tsx`; los
árboles de rutas de cada app usan `crearLazyDeGrupo(<app>)`; `manualChunks`
queda solo con `react-vendor` (React, React DOM y React Router).

**Por qué.** Antes el entry de 611 KB incluía todo el armazón y el `modulepreload`
de `radix-ui` y `shiki` (resaltado del editor SQL), que el login no usa. Al
quitar grupos manuales, Rollup reparte las dependencias en los chunks de las
pantallas que las usan. `react-vendor` se deja fijo porque casi nunca cambia: tras
una publicación el navegador lo conserva y solo vuelve a bajar el entry y el CSS.

| Build | Archivos en /login | Comprimido como llega al navegador |
|---|---|---|
| Antes (producción 14-dic-2026) | 4 | 309 KB (gzip dinámico nivel Fastest) |
| Después | 3 (entry 124 KB, `react-vendor` 83 KB, CSS 38 KB) | 242 KB (gzip 9), −22 % |
| Después, segunda visita tras publicar | 2 (entry y CSS) | ≈158 KB |

## Fase 2 — Precarga progresiva

**Qué.** `src/shared/precarga/precarga.ts` registra el importador de cada
`lazy()` en un grupo (`armazon`, `cxp`, `rh`, `educacion-medica`, `viaticos`,
`sigma`, `configuracion`). `PrecargaProgresiva.tsx` (solo en producción) encola:

- **Sin sesión**, a los 800 ms: `armazon`, la app de la URL actual y los grupos
  recordados de la última sesión (`lefarma:precarga-grupos`).
- **Con sesión**, a los 2.5 s y con permisos cargados: `armazon` y las apps que
  el perfil puede ver (`checkPermission` con `PERMISO_POR_APP` de
  `_accesoApps.ts`), la app actual primero; se recuerdan para el próximo login.

La cola procesa un importador a la vez con `requestIdleCallback` (máx. 3 s), se
pausa con la pestaña oculta y no corre con `saveData` ni en `2g`/`slow-2g`.

**Por qué así.**
- Un solo registro: el mismo importador que usa la ruta es el que se precarga,
  así nunca se precarga algo que la ruta no use ni se duplica la descarga.
- Uno a la vez y en tiempo ocioso para no competir con el login ni con la
  primera pantalla.
- El editor SQL (Monaco, 4.5 MB) se declara con el `lazy` de React y **nunca** se
  precarga.
- Si una descarga de precarga falla (lo normal es que haya habido despliegue y
  el chunk viejo ya no exista), la precarga se detiene y **no** recarga a la
  persona mientras escribe; la detección de versión se encarga después.

**Límite conocido.** `xlsx`, `html2canvas` y `leaflet` son importaciones
estáticas de pantallas de CxP y Viáticos; al precargar esas pantallas (solo para
quien tiene permiso) también bajan. Convertirlas en importación al momento de
exportar es un cambio aparte en ~10 pantallas.

## Fase 3 — Assets precomprimidos

**Qué.** El plugin `precomprimirAssets` de `vite.config.ts` escribe `x.js.gz`
(gzip nivel 9) junto a cada asset de texto ≥1 KB cuando resulta más chico (258
archivos). `UseArchivosPrecomprimidos` (`Infrastructure/Middleware/
ArchivosPrecomprimidos.cs`) reescribe `/assets/x.js` a `/assets/x.js.gz` cuando
la petición acepta gzip y el `.gz` existe; pone `Content-Encoding: gzip` y
`Vary: Accept-Encoding`. `ProveedorTiposPrecomprimidos` conserva el tipo del
original (`text/javascript`, `text/css`).

**Por qué.** Por HTTP sin TLS los navegadores solo anuncian `gzip, deflate`
(Brotli exige HTTPS), así que el `.gz` es lo que de verdad se usa. Comprimir una
vez en el build con nivel 9 da archivos más chicos que el nivel Fastest dinámico
y quita ese trabajo al IIS en cada petición.

**Reglas de seguridad.**
- El `.gz` no se puede pedir directo (404): son copias internas. `//assets/…`
  se normaliza a `/assets/…` antes de aplicar la regla.
- `gzip;q=0` gana sobre `*` (RFC 9110 §12.5.3).
- `Vary: Accept-Encoding` va también en la respuesta sin comprimir, para que un
  proxy no sirva a todos la variante que guardó primero.
- La existencia se consulta en `WebRootFileProvider`, que no permite salir de
  `wwwroot` con `..`.

## Fase 4 — Época de limpieza en la base

**Qué.** `config.cache_limpiezas` (script
`lefarma.database/configuracion/0007_20261214-1711_configuracion_cache-limpiezas.lefarma.sql`):

| Columna | Tipo | Regla |
|---|---|---|
| `id_cache_limpieza` | `BIGINT IDENTITY` PK | Es la época |
| `alcance` | `VARCHAR(10)` | CHECK `global` \| `usuario` |
| `id_usuario_objetivo` | `INT NULL` | Obligatorio solo si `alcance = 'usuario'` |
| `motivo` | `NVARCHAR(300) NULL` | Texto libre opcional |
| `fecha_aplicacion` | `DATETIME2 NULL` | Acuse del navegador; solo alcance usuario |
| `fecha_creacion` | `DATETIME2` | DEFAULT `SYSUTCDATETIME()` |
| `id_usuario_creacion` | `INT` | Quién ordenó la limpieza |

Índice filtrado `IX_cache_limpiezas_usuario (id_usuario_objetivo, id_cache_limpieza)`
para alcance usuario.

**Por qué en base y no solo por SSE.** Las conexiones SSE viven en la memoria del
proceso de IIS: se pierden si el pool recicla o si el usuario no tiene red. La
época persistida garantiza que la orden llegue tarde o temprano. Es una bitácora
de solo inserción (no maestra): sin `activo` ni columnas de modificación.

**Programadas.** `config.cache_limpiezas_programadas` (script
`lefarma.database/configuracion/0010_20261216-1300_configuracion_cache-limpiezas-programadas.lefarma.sql`):
destino y motivo iguales, más `fecha_programada`, `fecha_cancelacion`,
`id_usuario_cancelacion` e `id_cache_limpieza` (la limpieza en la que se
convirtió). Va en tabla aparte porque el id de `cache_limpiezas` es la época y se
aplica en orden: una programada a las 18:00 con id 10 se perdería si a las 17:00
alguien enviara la 11. Al llegar la hora se inserta la limpieza real y recibe su
época en ese momento. Vigente = sin `id_cache_limpieza` y sin `fecha_cancelacion`.

**Época de un usuario** = máx(última global, última personal). La global se
guarda 30 s en `IMemoryCache` porque `/api/version` la consulta todo navegador
abierto cada minuto.

## Fase 5 — API y aviso por SSE

| Método | Ruta | Permiso | Qué hace |
|---|---|---|---|
| GET | `/api/version` | anónimo | `{ version, epocaCache }` (época global), `no-store` |
| POST | `/api/configuracion/cache/sincronizar` | sesión | Recibe `epocaLocal`; marca `fecha_aplicacion` de las limpiezas propias ≤ esa época; devuelve la época vigente de la persona. Si `epocaLocal` es mayor que cualquier limpieza registrada (tabla recreada, base restaurada) no confirma nada y responde `reiniciar: true`. Incluye `programada` (la próxima que le toca) o `null` |
| GET | `/api/configuracion/cache/estado` | `configuracion.update` | Versión, época global, última limpieza global, conexiones activas y cuántos usuarios están conectados |
| POST | `/api/consultas/configuracion.cache-usuarios` | `configuracion.update` | Usuarios activos por página (motor de consultas): búsqueda, filtros, orden y total en el servidor; la última limpieza personal se agrega solo a la página pedida |
| GET | `/api/configuracion/cache/historial?maximo=100` | `configuracion.update` | Últimas limpiezas (1–500) |
| POST | `/api/configuracion/cache/limpiar` | `configuracion.update` | `{ alcance, idUsuario?, motivo?, modo? }`: inserta y avisa por SSE. `modo`: `aviso` (por omisión) o `inmediata` |
| GET | `/api/configuracion/cache/programadas` | `configuracion.update` | Programadas vigentes, la más próxima primero |
| POST | `/api/configuracion/cache/programadas` | `configuracion.update` | `{ alcance, idUsuario?, motivo?, fechaProgramada }`; la fecha debe ser futura |
| DELETE | `/api/configuracion/cache/programadas/{id}` | `configuracion.update` | Cancela; 409 si ya se ejecutó o ya estaba cancelada |

- Global → `BroadcastAsync("cache.limpiar", { epoca, alcance, modo, idProgramada })`
  a todas las conexiones.
- `cache.programada` (sin datos) avisa que se programó o canceló algo; el
  navegador vuelve a pedir `sincronizar`.
- `EjecutorLimpiezasProgramadas` revisa cada 5 s (1 min después de una falla).
  Inserta la limpieza y toma la programada en la misma transacción; si otro
  proceso ya la tomó, revierte, así se ejecuta una sola vez. Después, cada
  proceso avisa con modo `inmediata` a sus propias conexiones todas las
  programadas ejecutadas desde su última revisión, las haya ejecutado él o no.
- **Pruebas y producción comparten la base `Lefarma`** (comprobado el
  16-dic-2026: `telemetria.evento_error` recibe la 1.34.0 de producción y la
  1.35.0-rc.4 de pruebas, y ahí están las limpiezas 1–8 ordenadas desde pruebas).
  Por eso una limpieza ordenada en un sitio también vale en el otro, y por eso
  cada proceso avisa a los suyos. «Limpiar ahora» solo es inmediata para quien
  está conectado al sitio desde el que se ordena; en el otro llega como
  pendiente normal.
- El modo solo viaja por SSE y no se guarda: quien estaba desconectado en ese
  momento la recibe como pendiente normal al volver (se aplica al entrar, o con
  la franja si ya está usando la página).
- Usuario → `NotifyAsync(idUsuario, …)` a todas sus pestañas y equipos; la
  respuesta dice si estaba conectado para que la pantalla muestre «Enviada» o
  «Pendiente: se aplicará al entrar».
- `sincronizar` sirve a la vez de consulta y de acuse: un solo endpoint para el
  navegador.
- Mientras el script 0007 no se aplique, la API tolera la tabla ausente:
  `/api/version` responde `epocaCache: 0` y `sincronizar` la época global (0).
- Usuarios: activos de Asokam, sin anónimos ni robots.

## Fase 6 — Limpieza en el navegador

**Qué.** `src/shared/version/limpiezaCache.ts` y `limpiezaAlArrancar.ts`:

1. La época llega por `/api/version` (sin sesión), por `sincronizar` (con sesión)
   o por el evento SSE `cache.limpiar` (al instante).
2. Un navegador sin `lefarma:cache-epoca` cuenta como época 0: puede traer datos
   de antes de que existiera la limpieza (todos, el día que se publique).
3. Si la época del servidor es mayor que la local, queda **pendiente**.
4. Se aplica al arrancar o al entrar si la persona todavía no tocó ninguna tecla
   ni hizo clic en esa pantalla (así llega aunque un dato dañado impida navegar),
   en el momento si el modo es `inmediata` y, si no, desde la franja
   `AvisoLimpieza` o en el siguiente cambio de pantalla
   (`recargarSiHayVersionNueva`). «Esperar a que yo actualice» suspende las
   recargas automáticas de esa pestaña, también la de versión nueva, hasta que la
   persona recargue. La franja sale en `MainLayout` y en la barra de Sigma:
   - si otra pestaña ya la aplicó (comparten `localStorage`), no hace nada;
   - si no hay claves temporales (navegador nuevo), solo guarda la época;
   - si no, guarda la época, deja una marca en `sessionStorage` y recarga. Si no
     puede guardar la época no recarga, para evitar recargas en bucle.
5. Al arrancar la página nueva, `limpiezaAlArrancar.ts` (primera importación de
   `main.tsx`) borra `localStorage` salvo la lista blanca y las cookies salvo
   `sidebar_state` **antes** de que los stores lo lean; así ninguno vuelve a
   escribir su copia vieja. Un navegador que solo tenga cookies también limpia y
   recarga.
6. El acuse lo hace el siguiente `sincronizar` (al entrar), con la época ya
   guardada: el servidor solo confirma lo que este navegador aplicó.

**Inventario de `localStorage` (14-dic-2026).**

| Clave | Dónde | Se conserva | Por qué |
|---|---|---|---|
| `accessToken`, `refreshToken`, `token`, `user` | `authStore`, `apiClient` | Sí | Sesión |
| `empresa`, `sucursal`, `area` | `authStore` | Sí | Contexto de la sesión |
| `theme`, `app-theme-preference` | tema general y Sigma | Sí | Preferencia |
| `config-storage` | `store/configStore.ts` (zustand) | Sí | Preferencias de interfaz |
| `hub-pinned-apps`, `hub-app-order` | `Home.tsx` | Sí | Orden y fijados del hub |
| `table-configs`, `configuracion-tabla-servidor-v1` | tablas | Sí | Columnas y filtros elegidos |
| `bandeja.allowApproveWithoutComment` | bandeja de CxP | Sí | Preferencia |
| `telemetria:off` | telemetría | Sí | Preferencia |
| `viaticos.config` | Viáticos | Sí | Configuración local de la persona |
| `lefarma-sql-editor-v1` | editor SQL | Sí | Trabajo sin guardar |
| `lefarma:cache-epoca` | limpieza | Sí | Época aplicada |
| `lefarma:cache-programada-adelantada` | limpieza | Sí | Programada a la que la persona se adelantó |
| `lefarma.configuracion.v1` | `configuracionStore` | **No** | Copia de variables del servidor; se vuelve a pedir |
| `lefarma:precarga-grupos` | precarga | **No** | Se recalcula al entrar |
| `notification-store` | `store/notificationStore.ts` (zustand) | **No** | Copia de notificaciones; se vuelve a pedir |
| `documents` | `apps/sigma/lib/documents.ts` | **No** | Sin uso en el código |
| Cualquier clave nueva | — | **No** | Temporal por omisión |

`sessionStorage` no se toca: solo guarda marcas anti-bucle de recarga y la
sesión de visitante de Sigma, y muere al cerrar la pestaña.

**Cookies (16-dic-2026).** La única cookie del frontend es `sidebar_state`
(barra lateral abierta o cerrada, `components/ui/sidebar.tsx`): es configuración
de la interfaz y se conserva. Cualquier otra cookie visible para JavaScript se
expira en `/` y en cada carpeta de la ruta actual. Las `HttpOnly` (hoy el
servidor no pone ninguna) no las puede borrar JavaScript.

**Ver la versión publicada sin `?v=`.** `index.html` sale con `no-cache` en
todas las rutas (verificado en pruebas: `/`, `/login`, `/hub`, `/index.html`) y
los assets cambian de nombre en cada build; cualquier recarga trae la versión
nueva. Lo que se acortó es cuánto tarda una pestaña abierta en enterarse:
revisa `/api/version` cada minuto (antes 5) y en cuanto el canal SSE se
reconecta, que es lo que pasa al publicar porque el sitio se reinicia. La
recarga sigue siendo al arrancar o en el siguiente cambio de pantalla.

**Por qué lista blanca y no lista negra.** Una clave nueva que alguien agregue
mañana queda como temporal sin tocar este archivo; si guarda algo de la persona,
se agrega a la lista blanca de forma explícita.

## Fase 7 — Pantalla Caché de usuarios

`/configuracion/cache` (menú Configuración → «Caché de usuarios», protegido con
`PermissionGuard` y `configuracion.update`):

- Tarjetas: versión publicada, última limpieza global (quién y motivo), usuarios
  conectados ahora y conexiones abiertas.
- Botón **Limpiar caché de todos**. Abre el mismo diálogo que el de cada usuario:
  motivo opcional y tres botones, **Limpiar ahora**, **Enviar aviso** y
  **Programar** (pide fecha y hora).
- Pestaña **Usuarios**: la misma `TablaServidor` de Configuración, con 20 filas
  por página pedidas al servidor, buscador (nombre, cuenta, correo), filtro y
  orden por conexión, última limpieza personal con estado *Aplicada* /
  *Enviada* / *Pendiente* y botón **Limpiar caché** por fila.
- Pestaña **Programadas**: las vigentes, con **Cancelar**.
- Pestaña **Historial** (se carga al abrirla).
- Las tarjetas se refrescan solas cada 30 s mientras la pestaña está visible. La
  tabla no, porque al recargar muestra el esqueleto de carga e interrumpiría a
  quien la usa: se actualiza al buscar, filtrar, cambiar de página, limpiar o con
  **Actualizar**. Tras **Limpiar ahora** se vuelve a pedir una vez a los 5 s para
  que se vea el acuse.

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrador
    participant P as Pantalla Caché
    participant API as API Lefarma
    participant BD as config.cache_limpiezas
    participant N as Navegador del usuario
    A->>P: Limpiar caché (usuario X)
    P->>API: POST /configuracion/cache/limpiar { modo }
    API->>BD: INSERT (época = id)
    API-->>N: SSE cache.limpiar { epoca, modo }
    API-->>P: Enviada / Pendiente
    Note over N: época > local → pendiente
    N->>N: inmediata: guarda la época y recarga<br/>aviso: cuando la persona acepta, recarga o cambia de pantalla
    N->>N: al arrancar, antes de los stores: borra temporales
    N->>API: POST /sincronizar { epocaLocal }
    API->>BD: fecha_aplicacion = ahora
    Note over N,API: Si X no estaba conectado, al entrar<br/>/sincronizar devuelve la época y se aplica igual
```

## Validación

- Build: `npm run build` (tsc + vite) correcto; `dotnet build` 0 errores.
- Lint: sin errores nuevos en los archivos del cambio.
- Navegador (build de producción, API temporal): en `/login` bajan 3 archivos
  (242 KB) y a los 917 ms empieza la precarga del armazón (48 chunks, 174 KB);
  sin errores en consola. Con una época pendiente simulada, al cambiar de pantalla
  recarga, borra la clave temporal, conserva `viaticos.config` y guarda la época.
- HTTP: con gzip el entry sale de 124 KB (`text/javascript`, `immutable`,
  `Vary`); sin gzip, el original de 380 KB; `..` y `.gz` directo → 404.
- Integración: `Lefarma.IntegrationTests/Infraestructura/ArchivosPrecomprimidosTests.cs`
  (12 casos sobre el pipeline real de `Program.cs`).
- Integración: `Lefarma.IntegrationTests/Configuracion/CacheUsuariosTests.cs`
  (API y bases reales; cubre 401/403, validaciones, época por usuario, acuse
  solo del propio usuario, aviso SSE al conectado y época global en
  `/api/version`). Los casos que tocan la base esperan a que el login de
  `appsettings.Development.json` vuelva a conectar.
- Navegador: `lefarma.frontend/tests/cache-limpieza.spec.ts` (Playwright sobre el
  build de producción con `vite preview`, 3 casos: limpia al arrancar y conserva
  la lista blanca, no repite una época ya aplicada, espera el cambio de pantalla
  si la persona ya escribe). Pasan los 3.
- Tres formas de envío (16-dic-2026): integración en `CacheUsuariosTests` (20
  casos, incluye seis ejecuciones simultáneas de la misma programada → una sola
  limpieza, avisada por las seis y sin repetirse) sobre una base local creada con
  los scripts 0007 y 0010;
  `cache-limpieza.spec.ts` sube a 9 casos. Ocho alteraciones del código a
  propósito, todas detectadas. Recorrido en navegador con dos sesiones reales y
  el build de producción: aviso, esperar, adelantarse, programada a la hora,
  cancelar, desconectado, global y Sigma.
- Prueba adversarial (15-dic-2026, otro agente sin el contexto del autor): 12
  hallazgos. Corregidos: navegador sin época que se saltaba la limpieza y daba
  un acuse falso; pantalla en blanco si fallaba un chunk durante la precarga
  (`EVENTO_PANTALLA_NO_CARGO`); limpieza que solo llegaba al navegar y stores
  que reescribían lo borrado (borrado al arrancar); época local mayor que la
  tabla (`reiniciar`); `//assets/x.gz`; `Vary` sin comprimir; doble limpieza con
  dos pestañas; `/api/version` con error que omitía `sincronizar`; recarga 1.5 s
  después de pintar; pruebas que alteraban limpiezas reales. Sin cambio:
  `estado` lee toda la tabla de limpiezas personales (es chica) y el ETag de la
  respuesta `br` dinámica (previo a este cambio).
- Pruebas (`http://200.94.77.190:5073/`, 15-dic-2026, Playwright, medianas hasta
  que el login se puede usar):

  | Escenario | 1.31.0-rc.2 | 1.32.0-rc.1 |
  |---|---|---|
  | Navegador vacío, red real (7 y 11 corridas) | 168 ms | 175 ms |
  | Navegador con caché | 31 ms | 32 ms |
  | Red lenta simulada (5 Mbps, 100 ms) | 950 ms | 726 ms (−24 %) |
  | Datos del login | 410 KB | 271 KB (−34 %) |

  En la red de la oficina la diferencia (+7 ms) cae dentro de la variación entre
  corridas; la mejora se nota en conexiones lentas.
- Pendiente con sesión autorizada: limpiar global y por usuario desde la
  pantalla (SSE, acuse, «Pendiente» → «Aplicada»).

## Consequences

**Positivas**
- El login pesa 22 % menos y tras publicar baja ≈158 KB en lugar de todo.
- Las pantallas que la persona usa ya están en caché cuando hace clic.
- Tras publicar, administración puede forzar la actualización de todos o de una
  persona sin pedirle que borre nada.
- Menos CPU en IIS: los assets no se comprimen en cada petición.

**Negativas**
- Más tráfico total por sesión: se descargan pantallas que quizá no se abran
  (incluye `xlsx`, `html2canvas`, `leaflet` para quien tiene CxP o Viáticos).
- La lista blanca hay que mantenerla cuando se agregue una preferencia nueva en
  `localStorage`.
- El build tarda unos segundos más por la compresión nivel 9.
- «Limpiar ahora» y la hora programada sí interrumpen: quien esté capturando
  pierde lo que no haya guardado.
- Mientras pruebas y producción compartan base, «Limpiar caché de todos» desde
  pruebas también limpia a las personas de producción.

**Neutrales**
- Al limpiar se pierde el estado temporal (filtros no guardados, copias de
  datos); se vuelve a pedir al servidor.
- Si en el futuro el sitio pasa a HTTPS, conviene un ADR nuevo: Brotli
  precomprimido, `Clear-Site-Data` y, si se justifica, Service Worker.

## Glosario

| Término | Significado |
|---|---|
| ADR | *Architecture Decision Record*, registro de decisión de arquitectura |
| API | *Application Programming Interface*, interfaz de programación |
| Asset | Archivo estático del frontend (JS, CSS, fuente, imagen) |
| Chunk | Fragmento de JavaScript que Vite separa para cargarlo por demanda |
| CSS | *Cascading Style Sheets*, hojas de estilo |
| Entry | Archivo JavaScript de entrada que carga `index.html` |
| Época | Número de la última limpieza de caché (id de `config.cache_limpiezas`) |
| gzip | Formato de compresión que todos los navegadores aceptan por HTTP |
| HTTP / HTTPS | Protocolo web sin cifrado / con cifrado TLS |
| IIS | *Internet Information Services*, servidor web de Windows |
| JS | JavaScript |
| SSE | *Server-Sent Events*, avisos del servidor al navegador por una conexión abierta |
| TLS | *Transport Layer Security*, cifrado de la conexión |

## Anexo — Fuentes

Sin fuentes documentales en `referencias/`: es una decisión técnica propia.
Evidencia usada (interpretación propia, no documentos de negocio):

- Medición de producción `http://200.94.77.190:5074/login` del 14-dic-2026
  (cabeceras `Content-Encoding`, tamaños de transferencia).
- Build local de producción comparado antes/después
  (`vite build`, tamaños gzip por archivo).
- Código existente reutilizado: `shared/version/deteccionVersion.ts`,
  `Features/Auth/SseService.cs`, `Program.cs` (caché de `/assets/*` y
  `UseResponseCompression`).
