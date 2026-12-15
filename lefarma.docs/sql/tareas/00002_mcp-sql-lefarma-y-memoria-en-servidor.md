---
fecha_creacion: 2026-12-14
fecha_modificacion: 2026-12-14
resumen: Tareas del ADR-00002 (MCP sql-lefarma en C#, memoria en servidor y migración de sql-server-local).
---

# 00002 — MCP sql-lefarma y memoria en el servidor

ADR: `decisiones/00002_mcp-sql-lefarma-y-memoria-en-servidor.md`

## Fase 0 — API keys personales

- [x] Script `lefarma.database/configuracion/0009_20261214-1900_configuracion_api-keys-personales.lefarma.sql` con rollback (pendiente de ejecutar por la persona).
- [x] Entidad `ApiKeyPersonal`, servicio (listar mías, crear, revocar, autenticar con caché de 1 minuto) y endpoints JWT `api/profile/api-keys`. Una API key no puede crear otras (403).
- [x] Esquema `ApiKeyPersonal` junto al JWT: política `JwtOApiKeyPersonal` que elige por el encabezado `X-API-Key` con prefijo `lfk_`. Las llaves de integración `cfg_` no cambian.
- [x] Tarjeta «Mis API keys» en Perfil → Configuración: crear con nombre y vigencia (no expira / expira el día), copiar una sola vez, revocar.
- [ ] Pruebas de integración `Profile/ApiKeysPersonalesTests` (9): 2 pasan (sin llave y llave desconocida → 401); 7 esperan a que el login `coreapi` de `appsettings.Development.json` vuelva a conectar a AsokamDev.

## Fase 1 — Base y API

- [x] Script `lefarma.database/sql/0004_20261214-2000_sql_memoria-por-perfil.lefarma.sql`: `sql.conocimiento`, `sql.conocimiento_versiones`, `sql.consultas_aprendidas`, `sql.bitacora` y asignación de la bandeja sin dueño al usuario 6, con rollback. Lo ejecuta la persona.
- [x] Entidades y configuraciones EF de las 4 tablas.
- [x] `SqlMemoriaService`: buscar, obtener (por id u objeto), registrar con versión, consultas aprendidas, historial e importación por lotes idempotente (máx. 500 por lote; conocimiento por clave + hash, consultas por usuario + base + hash del SQL normalizado, historial por usuario + hash, bandeja por código).
- [x] `api/sql-agente` con `[Authorize]` (API key personal) y `[HasPermission]` (`sql.ver` para leer, `sql.gestionar` para conocimiento, bandeja e importaciones); endpoints `yo`, `conocimiento`, `conocimiento/{id}`, `conocimiento/objeto`, `consultas-aprendidas`, `bitacora`, `memoria/importar`, `bandeja/importar`, `bandeja/{id}/archivar`. Ya no acepta llaves de integración `cfg_`.
- [x] Cada lectura (pantalla o agente) registra la consulta aprendida y un evento `lectura` en el historial del usuario.
- [x] Filtro por perfil en bandeja (listar, ver, editar, rollback, mensajes, ejecutar, archivar, cancelar), consultas aprendidas e historial; el conocimiento queda general con autor por versión.
- [x] Permiso `sql.ver_todas` (script `sql/0005_20261214-2005_permiso_sql_ver_todas_usuario_6.asokam.sql`, solo al usuario 6), `SqlSupervisionController` (`api/sql/todos/*`, solo lectura) y pantalla `/configuracion/sql/todos` con filtro por usuario, enlazada desde SQL y el menú.
- [x] Pestañas «Mi historial» y «Conocimiento» en Configuración → SQL.
- [x] Pruebas de integración `SqlMemoriaPerfilTests` (7) y `SqlBandejaFlowTests` (13) en verde: aislamiento por perfil, duplicado pendiente por perfil, lecturas aprendidas, versiones del conocimiento, importar dos veces sin duplicar, bandeja importada con estado y supervisión.

## Fase 2 — MCP

- [ ] Proyecto `lefarma.mcp/SqlLefarma.Mcp` (.NET 10, `ModelContextProtocol`, `Microsoft.Extensions.Hosting`), cliente HTTP con `SQL_LEFARMA_API_URL` y `SQL_LEFARMA_API_KEY`.
- [ ] Herramientas de la sección 5 del ADR.
- [ ] Publicación autocontenida de un archivo.

## Fase 3 — Migración

- [ ] `migrar --ensayo`: paquete y reporte (repetidos fusionados, alias unificados, contradicciones lado a lado).
- [ ] Revisión de contradicciones por la persona.
- [ ] `migrar --aplicar` contra pruebas y verificación de conteos.

## Fase 4 — Instrucciones y cambio

- [ ] Sección «MCP sql-lefarma» en `AGENTS.md` y README del MCP con prompt de instalación.
- [ ] Registrar `sql-lefarma` en OpenCode y Claude Code; desactivar `sql-server-local` cuando la migración esté verificada.
- [ ] Skill `sql-server-query` apuntando a `sql-lefarma`.

## Requiere a la persona

- Ejecutar `configuracion/0009` y `sql/0004` en Lefarma, y `sql/0005` en Asokam.
- Autorizar la publicación de la API en pruebas.
- Dar de alta en Configuración → SQL → Conexiones los servidores que usaba el MCP viejo.
- Crear su API key personal en Perfil → Configuración y guardarla en `SQL_LEFARMA_API_KEY`.
- Decidir las contradicciones del reporte.
