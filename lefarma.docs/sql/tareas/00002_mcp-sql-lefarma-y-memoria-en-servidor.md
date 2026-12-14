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

- [ ] Script `lefarma.database/sql/0004_*_memoria_sql.lefarma.sql`: `sql.conocimiento`, `sql.conocimiento_versiones`, `sql.consultas_aprendidas`, `sql.bitacora`, con rollback. Lo ejecuta la persona.
- [ ] Entidades y configuraciones EF de las 4 tablas.
- [ ] Servicio de memoria: buscar, obtener, registrar (con versión), historial, importar por lotes idempotente.
- [ ] `api/sql-agente` autenticado con la API key personal y `[HasPermission]` (`sql.ver` para leer, `sql.gestionar` para escribir memoria y bandeja); endpoints `conocimiento/*`, `bitacora`, `bandeja/importar`, `bandeja/{id}/archivar`.
- [ ] La lectura del agente registra la consulta aprendida.
- [ ] Filtro por perfil en bandeja, consultas aprendidas y bitácora (pantalla y API de agente); el conocimiento queda general con autor por versión.
- [ ] Permiso `sql.ver_todas` (asignado al usuario 6 en el script 0004), endpoints de supervisión de solo lectura y pantalla `/configuracion/sql/todos` con filtro por usuario.
- [ ] Pruebas de integración de la memoria (registrar, versionar, importar dos veces sin duplicar).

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

- Ejecutar los scripts 0004 y 0005 en Lefarma.
- Autorizar la publicación de la API en pruebas.
- Dar de alta en Configuración → SQL → Conexiones los servidores que usaba el MCP viejo.
- Crear su API key personal en Perfil → Configuración y guardarla en `SQL_LEFARMA_API_KEY`.
- Decidir las contradicciones del reporte.
