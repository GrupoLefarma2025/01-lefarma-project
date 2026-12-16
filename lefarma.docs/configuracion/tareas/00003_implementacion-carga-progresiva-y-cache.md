# Tareas — 00003 Carga progresiva y caché de usuarios

> Vinculada a: [[decisiones/00003_carga-progresiva-y-cache-frontend]]
>
> **Estado (2026-12-15)**: publicado en pruebas (1.32.0-rc.1, hoy 1.32.0-rc.2) con
> el script 0007 aplicado en su base Lefarma. En pruebas el login carga igual
> en red rápida y 24 % más rápido en red lenta. **Falta**: probar la pantalla con
> una sesión autorizada y correr los casos de integración que tocan la base
> cuando vuelva a conectar el login de `appsettings.Development.json`.
> Desde el 14-dic-2026 todo queda en una sola base (Lefarma): se reutiliza el
> permiso `configuracion.update` y se retiró el script 0008 de Asokam.

## Fase 0 — Medición y alcance

- [x] Línea base de producción: `/login` = 4 archivos, 309 KB comprimidos.
- [x] Restricción: HTTP sin TLS → sin Service Worker, Cache Storage,
      `Clear-Site-Data`, HTTP/2 ni Brotli en el navegador.
- [x] Decisiones con Brandom: recargar + borrar temporales; global + por
      usuario; pantalla nueva `/configuracion/cache`; orden enviada por el
      servidor; recarga en el siguiente cambio de pantalla.

## Fase 1 — Login ligero

- [x] `MainLayoutDiferido.tsx` (MainLayout perezoso).
- [x] `crearLazyDeGrupo` en `CxpRoutes`, `RhRoutes`, `EducacionMedicaRoutes`,
      `ViaticosRoutes`, `SigmaRoutes` y `BaseAppRoutes`.
- [x] `manualChunks` solo con `react-vendor`; fuera `shiki` y `radix-ui`.
- [x] Resultado: 3 archivos, 242 KB (−22 %).

## Fase 2 — Precarga progresiva

- [x] `shared/precarga/precarga.ts`: registro por grupo, cola secuencial,
      `requestIdleCallback`, pausa con pestaña oculta, `saveData`/`2g`.
- [x] `PrecargaProgresiva.tsx`: login (armazón + app actual + recordadas) y
      sesión (apps permitidas).
- [x] `_accesoApps.ts`: permiso por app compartido con `_registry.ts`.
- [x] Editor SQL excluido (`lazy` de React).
- [x] Fallo de precarga no recarga a mitad del login.
- [ ] (Opcional, ADR aparte) `xlsx`/`html2canvas`/`leaflet` como importación al
      momento de exportar o abrir el mapa.

## Fase 3 — Assets precomprimidos

- [x] Plugin `precomprimirAssets` en `vite.config.ts` (gzip 9, 258 `.gz`).
- [x] Middleware `UseArchivosPrecomprimidos` + `ProveedorTiposPrecomprimidos`.
- [x] `.gz` directo → 404; `gzip;q=0` gana sobre `*`.
- [x] Tests de integración `ArchivosPrecomprimidosTests` (12 casos, pasan).

## Fase 4 — Base de datos

- [x] Script `lefarma.database/configuracion/0007_20261214-1711_configuracion_cache-limpiezas.lefarma.sql`
      (idempotente, CHECKs, índice filtrado, rollback comentado).
- [x] Sin script de Asokam: se reutiliza `configuracion.update` (se retiró 0008).
- [x] Aplicar 0007 en `Lefarma` del servidor de pruebas (5073) — lo ejecutó
      Brandom el 15-dic-2026; `/api/version` responde `epocaCache: 0`.
- [ ] Aplicar 0007 en `Lefarma` del servidor productivo antes de publicar en producción.

## Fase 5 — Backend

- [x] Entidad `CacheLimpieza` + configuración EF + `DbSet`.
- [x] `CacheUsuariosService`: época global con caché de 30 s, época por usuario,
      acuse, limpiar con SSE, estado e historial; tolera la tabla ausente.
- [x] `CacheUsuariosController` en `api/configuracion/cache`.
- [x] `/api/version` devuelve `epocaCache` con `no-store`.
- [x] Endpoints de administración con `Permissions.Configuracion.Update`.

## Fase 6 — Frontend: limpieza

- [x] `limpiezaCache.ts`: época local, pendiente, lista blanca, acuse, sin bucle.
- [x] `deteccionVersion.ts` y `RecargaPorVersionNueva.tsx`: época por
      `/api/version`, `sincronizar` y SSE `cache.limpiar`.
- [x] Tipos SSE y `SSE_EVENT_TYPES`.
- [x] Verificado en navegador: borra la clave temporal, conserva la lista blanca
      y recarga en el cambio de pantalla.

## Fase 7 — Pantalla

- [x] `CachePage.tsx` + `cacheUsuariosApi.ts`.
- [x] Ruta `/configuracion/cache` con `PermissionGuard` y entrada de menú.
- [ ] Probar con sesión autorizada: limpiar global, limpiar usuario conectado
      (Enviada → Aplicada) y desconectado (Pendiente → Aplicada al entrar).

## Fase 8 — Publicación en pruebas y pruebas

- [x] Publicado en pruebas: 1.32.0-rc.1 (15-dic-2026); gzip servido, `.gz`
      directo → 404, `/api/version` con `epocaCache`.
- [x] Medición antes/después en pruebas con Playwright (frío, caliente, red
      lenta): ver Validación del ADR.
- [x] `Configuracion/CacheUsuariosTests.cs` escrito (10 casos, API y bases
      reales): 401 sin sesión, 403 sin `configuracion.update`, validaciones,
      época por usuario = máx(global, personal), acuse solo del propio usuario,
      aviso SSE al conectado, época global en `/api/version`.
- [ ] Correr los 5 casos que tocan la base: hoy fallan con «Login failed for
      user 'coreapi'» (mismo bloqueo que `ApiKeysPersonalesTests`); los 5 sin base
      pasan.
- [x] Test adversarial con otro agente en contexto nuevo (15-dic-2026): 12
      hallazgos; 10 corregidos (ver Validación del ADR), 2 aceptados sin cambio.
- [x] Correcciones con prueba: `ArchivosPrecomprimidosTests` (15 casos, pasan;
      `//assets/x.gz` → 404 y `Vary` sin comprimir), `CacheUsuariosTests`
      (`reiniciar` y restauración de pendientes reales) y
      `tests/cache-limpieza.spec.ts` (Playwright, 3 casos, pasan).
- [ ] Probar la pantalla con sesión autorizada en pruebas tras publicar las
      correcciones.

## Fase 9 — Tres formas de enviar la limpieza (16-dic-2026)

- [x] Script `lefarma.database/configuracion/0010_20261216-1300_configuracion_cache-limpiezas-programadas.lefarma.sql`.
- [x] `modo` en `limpiar`, alta, lista y cancelación de programadas, y `EjecutorLimpiezasProgramadas`.
- [x] Franja `AvisoLimpieza` en `MainLayout` y en la barra de Sigma.
- [x] Diálogo con **Limpiar ahora**, **Enviar aviso** y **Programar**; pestaña **Programadas**.
- [x] Pruebas de integración y de navegador.
- [x] Cada proceso avisa a sus conexiones las programadas ejecutadas por cualquiera.
- [x] Aplicar 0010 en `Lefarma` (Brandom, 16-dic-2026, buzón `16122026-001`). Es
      una sola vez: pruebas y producción comparten esa base.

## Fase 10 — Cerrar sesión y borrar todo (16-dic-2026)

- [x] Script `lefarma.database/configuracion/0011_20261216-1650_configuracion_cache-limpiezas-cierre-sesion.lefarma.sql`.
- [x] Modo `sesion` en `limpiar`: revoca refresh tokens y sesiones de Lefarma y
      rechaza los tokens anteriores al cierre (`X-Cierre-Sesion`).
- [x] El navegador borra sesión, preferencias, `sessionStorage`, cookies e IndexedDB.
- [x] Cuarto botón con confirmación, para una persona y para todos; *Sesión
      cerrada* en la tabla y el historial.
- [x] Pruebas de integración (22) y de navegador (13).
- [x] Aplicar 0011 en `Lefarma` (Brandom, 16-dic-2026, buzón `16122026-002`), antes de publicar.
- [x] Publicado en pruebas: 1.37.0-rc.1 (16-dic-2026).
