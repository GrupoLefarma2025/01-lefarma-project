# Tareas — 00003 Carga progresiva y caché de usuarios

> Vinculada a: [[decisiones/00003_carga-progresiva-y-cache-frontend]]
>
> **Estado (2026-12-14)**: frontend y backend implementados y compilando; carga
> progresiva y precompresión verificadas en navegador y con tests de
> integración. **Falta** aplicar los scripts 0007 y 0008, asignar el permiso y
> probar la limpieza de punta a punta.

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
- [x] Script `lefarma.database/configuracion/0008_20261214-1711_configuracion_permiso-limpiar-cache.asokam.sql`
      (permiso `baseapp.configuracion.limpiar_cache`, sin asignaciones).
- [ ] **Aplicar 0007 en `LefarmaDev`** (cambiar la primera línea a `USE LefarmaDev;`).
- [ ] **Aplicar 0008 en Asokam**.
- [ ] Asignar el permiso (rol o usuario a confirmar con Brandom).
- [ ] Aplicar 0007 en `Lefarma` (productivo) antes de publicar en producción.

## Fase 5 — Backend

- [x] Entidad `CacheLimpieza` + configuración EF + `DbSet`.
- [x] `CacheUsuariosService`: época global con caché de 30 s, época por usuario,
      acuse, limpiar con SSE, estado e historial; tolera la tabla ausente.
- [x] `CacheUsuariosController` en `api/configuracion/cache`.
- [x] `/api/version` devuelve `epocaCache` con `no-store`.
- [x] Constante `Permissions.Configuracion.LimpiarCache`.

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

## Fase 8 — Pruebas pendientes con la tabla aplicada

- [ ] Integración: `limpiar` sin permiso → 403.
- [ ] Integración: con permiso inserta y la época sube.
- [ ] Integración: época por usuario = máx(global, personal).
- [ ] Integración: el acuse solo marca limpiezas del propio usuario.
- [ ] Test adversarial con otro agente en contexto nuevo.
