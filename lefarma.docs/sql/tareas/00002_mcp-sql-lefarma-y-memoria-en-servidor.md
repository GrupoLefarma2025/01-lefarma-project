---
fecha_creacion: 2026-12-14
fecha_modificacion: 2026-12-15
resumen: Tareas del ADR-00002 (MCP sql-lefarma en C#, memoria en servidor y migración de sql-server-local).
---

# 00002 — MCP sql-lefarma y memoria en el servidor

ADR: `decisiones/00002_mcp-sql-lefarma-y-memoria-en-servidor.md`

## Fase 0 — API keys personales

- [x] Script `lefarma.database/configuracion/0009_20261214-1900_configuracion_api-keys-personales.lefarma.sql` con rollback. Ejecutado por la persona el 2026-12-15.
- [x] Entidad `ApiKeyPersonal`, servicio (listar mías, crear, revocar, autenticar con caché de 1 minuto) y endpoints JWT `api/profile/api-keys`. Una API key no puede crear otras (403).
- [x] Esquema `ApiKeyPersonal` junto al JWT: política `JwtOApiKeyPersonal` que elige por el encabezado `X-API-Key` con prefijo `lfk_`. Las llaves de integración `cfg_` no cambian.
- [x] Tarjeta «Mis API keys» en Perfil → Configuración: crear con nombre y vigencia (no expira / expira el día), copiar una sola vez, revocar.
- [ ] Pruebas de integración `Profile/ApiKeysPersonalesTests` (9): 2 pasan (sin llave y llave desconocida → 401); 7 esperan a que el login `coreapi` de `appsettings.Development.json` vuelva a conectar a AsokamDev.

## Fase 1 — Base y API

- [x] Script `lefarma.database/sql/0004_20261214-2000_sql_memoria-por-perfil.lefarma.sql`: `sql.conocimiento`, `sql.conocimiento_versiones`, `sql.consultas_aprendidas`, `sql.bitacora` y asignación de la bandeja sin dueño al usuario 6, con rollback. Ejecutado por la persona el 2026-12-15: las 4 tablas existen vacías y no quedan consultas de bandeja sin dueño.
- [x] Entidades y configuraciones EF de las 4 tablas.
- [x] `SqlMemoriaService`: buscar, obtener (por id u objeto), registrar con versión, consultas aprendidas, historial e importación por lotes idempotente (máx. 500 por lote; conocimiento por clave + hash, consultas por usuario + base + hash del SQL normalizado, historial por usuario + hash, bandeja por código).
- [x] `api/sql-agente` con `[Authorize]` (API key personal) y `[HasPermission]` (`sql.ver` para leer, `sql.gestionar` para conocimiento, bandeja e importaciones); endpoints `yo`, `conocimiento`, `conocimiento/{id}`, `conocimiento/objeto`, `consultas-aprendidas`, `bitacora`, `memoria/importar`, `bandeja/importar`, `bandeja/{id}/archivar`. Ya no acepta llaves de integración `cfg_`.
- [x] Cada lectura (pantalla o agente) registra la consulta aprendida y un evento `lectura` en el historial del usuario.
- [x] Filtro por perfil en bandeja (listar, ver, editar, rollback, mensajes, ejecutar, archivar, cancelar), consultas aprendidas e historial; el conocimiento queda general con autor por versión.
- [x] Permiso `sql.ver_todas` (script `sql/0005_20261214-2005_permiso_sql_ver_todas_usuario_6.asokam.sql`, solo al usuario 6), `SqlSupervisionController` (`api/sql/todos/*`, solo lectura) y pantalla `/configuracion/sql/todos` con filtro por usuario, enlazada desde SQL y el menú.
- [x] Pestañas «Mi historial» y «Conocimiento» en Configuración → SQL.
- [x] Pruebas de integración `SqlMemoriaPerfilTests` (7) y `SqlBandejaFlowTests` (13) en verde: aislamiento por perfil, duplicado pendiente por perfil, lecturas aprendidas, versiones del conocimiento, importar dos veces sin duplicar, bandeja importada con estado y supervisión.

## Fase 2 — MCP

- [x] Proyecto `lefarma.mcp/SqlLefarma.Mcp` (.NET 10, `ModelContextProtocol` 2.4.1, `Microsoft.Extensions.Hosting`, stdio, logs a stderr). Ejecutable `sql-lefarma`. Lee `SQL_LEFARMA_API_URL` (por defecto pruebas `http://192.168.4.2:5073`; acepta la URL con o sin `/api`) y `SQL_LEFARMA_API_KEY`, del proceso o, en Windows, de las variables del usuario. Manda `X-API-Key` y el cuerpo JSON completo con `Content-Length`.
- [x] 14 herramientas: `sql_list_environments` (perfil + conexiones, sin credenciales), `sql_query`, `sql_describe_table` (columnas, PK, FK, default e índices con filas desde `sys.*` + ficha), `sql_search_knowledge` (fichas + consultas aprendidas), `sql_get_knowledge`, `sql_record_knowledge`, `sql_recent_history` y `sql_queue_add/list/get/update/set_rollback/message/archive`. La conexión va por id o nombre y la consulta de bandeja por id o código `Q-…`. Instrucciones del servidor con el orden de trabajo y las reglas.
- [x] Reglas propias del MCP: el SQL y el rollback de la bandeja empiezan con `USE <base>;`; el propósito de una lectura tiene al menos 5 caracteres; `max_rows` de 1 a 1000 (tope de la API); `risk` acepta `low/medium/high`; `expected_version` se toma de la versión vigente si se omite. Los errores de la API llegan al agente con su texto (401 llave, 403 permiso, ruta inexistente o respuesta que no es JSON).
- [x] Publicación autocontenida de un archivo: `dotnet publish -c Release -o <carpeta>` deja `sql-lefarma.exe` (win-x64, ~73 MB, sin runtime instalado).
- [x] Verificado por stdio: `initialize`, `tools/list` con las 14 herramientas y llamadas a todas contra una API local imitada que registró rutas y cuerpos (coinciden con los DTO de `api/sql-agente`); errores reales contra pruebas 1.31.0-rc.2 (llave inválida → 401 con texto; ruta nueva aún no publicada → aviso de versión).
- [x] Prueba de punta a punta contra pruebas 1.32.0-rc.1 con la API key personal del usuario 6 (IdUsuario 71), 2026-12-15: las 14 herramientas responden. Lectura y `sql_describe_table` de `sql.consultas` (34 columnas, 5 índices); ficha 1 de conocimiento creada, leída y encontrada; historial con las lecturas; bandeja `Q-20261215-160645-2516` creada, duplicado rechazado (409), versión 2 y 3, versión vieja rechazada por concurrencia, rollback sin `USE` rechazado por el MCP, mensaje del agente, archivada y edición posterior rechazada. Hallazgos: el alta daba 500 porque `sql/0002` (quita `FK_sql_consultas_conexion`) no se había ejecutado en Lefarma —ya ejecutado—, y los errores de SQL Server llegaban como 500 genérico (arreglado en `api/sql-agente`: 422 con el mensaje, pendiente de publicar).

## Fase 3 — Migración

- [x] `migrar --ensayo`: paquete y reporte (repetidos fusionados, alias unificados, contradicciones lado a lado). `Migracion*.cs` en el MCP; escribe `paquete.json`, `reporte.md` y `decisiones.json` en `--salida` (por omisión `%LOCALAPPDATA%\sql-lefarma\migracion`). Ensayo del 2026-12-15 sobre la memoria real:
  - Conocimiento general: 1 128 fichas (844 procedimientos y 92 funciones con el tipo corregido por su definición en 434 casos, 132 tablas, 53 jobs, 4 temas, 3 referencias) y 3 contradicciones; sugerida F (fusionar).
  - Consultas aprendidas: 7 038 leídas → 6 233 listas; 68 con el mismo SQL y 409 que solo cambian literales se fusionaron; 129 títulos con SQL distinto por decidir (75 parecen correcciones → sugerida la más reciente; 54 son consultas diferentes → sugerida subir todas).
  - Historial: 10 178 eventos (7 219 resultados, 2 630 snapshots distintos, 104 cambios con 49 rollbacks incluidos, 4 drift, 221 eventos del log que no vienen en otra fuente).
  - Bandeja: 169 elementos con su estado (116 archivadas, 41 canceladas, 10 error, 2 pendientes con aviso de no ejecutarlas dos veces).
  - Mojibake reparado en 1 225 textos; 165 objetos sin esquema conocido quedan en `dbo`.
  - `--aplicar` probado contra una API imitada: 80 peticiones (máx. 500 elementos y 2.5 MB), 0 errores; la segunda pasada omite todo.
- [x] Revisión de contradicciones por la persona: «aceptar sugeridas» (`"*": "sugerida"`).
- [x] `migrar --aplicar` contra pruebas (2026-12-15, usuario 6, IdUsuario 71): 1 131 fichas con 1 138 versiones, 6 465 consultas aprendidas, 10 187 eventos de historial y 169 elementos de bandeja; 0 errores. El primer intento de bandeja dio 500 porque `CK_sql_consultas_tipo_cambio` no acepta `actualizacion`/`otro` de la cola vieja; se mapean a `datos`/`mixta` y la segunda pasada omitió lo ya subido. Conteo en Lefarma por `sql_query`: 1 132 fichas, 1 139 versiones, 6 473 consultas, 10 197 eventos y 170 de bandeja (las diferencias son las pruebas de la fase 2 y las lecturas de verificación).

## Fase 4 — Instrucciones y cambio

- [x] Candado de solo lectura en el MCP: `sql_query` rechaza cualquier escritura con un error que manda al buzón (`SoloLectura.cs`), probado contra pruebas con UPDATE, dos sentencias, WITH…DELETE y SELECT INTO. El validador de la API suma UPDATETEXT, WRITETEXT, DENY, ENABLE/DISABLE, SETUSER y CHECKPOINT (falta publicarlo).
- [x] Sección «MCP sql-lefarma» en `AGENTS.md` y README del MCP con prompt de instalación.
- [x] Publicado en `%LOCALAPPDATA%\Programs\sql-lefarma\sql-lefarma.exe` y registrado en Claude Code (alcance usuario) y OpenCode.
- [ ] Desactivar `sql-server-local`. Claude Code ya usa solo `sql-lefarma` (2026-12-15, a pedido de la persona); OpenCode sigue igual. Para el resto espera a que existan conexiones para 192.168.1.5 (Artricenter_Produccion, Artricenter_ProduccionDev, Asistencias, IOAC) y para LefarmaDev, AsokamDev y AsistenciasDev. La conexión «Lefarma» (192.168.4.6) solo alcanza Lefarma, Asokam, LefarmaDev2 y CoreDB.
- [x] Skill `sql-server-query` y conocimiento global con la regla de transición: `sql-lefarma` para las bases con conexión en la pantalla; `sql-server-local` para el resto mientras tanto.

## Requiere a la persona

- [x] Ejecutar `configuracion/0009` y `sql/0004` en Lefarma, y `sql/0005` en Asokam (2026-12-15; `sql.ver_todas` concedido al usuario 6, IdUsuario 71).
- Autorizar la publicación en pruebas del validador ampliado de la API.
- Dar de alta en Configuración → SQL → Conexiones los servidores que usaba el MCP viejo (192.168.1.5 y el de las bases Dev), con credencial de lectura y de ejecución.
- Revocar la API key usada en las pruebas, crear la definitiva y guardarla con `setx SQL_LEFARMA_API_KEY`.
- [x] Decidir las contradicciones del reporte.
