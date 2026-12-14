---
fecha_creacion: 2026-12-10
fecha_modificacion: 2026-12-10
resumen: Tareas del módulo SQL (bandeja del agente + bóveda de conexiones cifrada) del ADR-00001.
---

# 00001 — Bandeja SQL del agente y bóveda de conexiones

ADR: `decisiones/00001_bandeja-sql-agente.md`

## Hecho en código (2026-12-10, sin aplicar a ninguna base)

- [x] Entidades EF: `SqlConexion`, `SqlAcceso`, `SqlConsulta`, `SqlConsultaVersion`, `SqlConsultaMensaje` + configuraciones en `Infrastructure/Data/Configurations/Sql/` y `DbSet` en `ApplicationDbContext`.
- [x] Permisos `sql.ver`, `sql.gestionar`, `sql.ejecutar` en `AuthorizationConstants`.
- [x] Bóveda AES-GCM (`ISqlBovedaService`): cifra/descifra usuario y contraseña; clave `SqlBoveda__Clave`; falla cerrada sin clave fuera de Desarrollo; usuario enmascarado.
- [x] Servicio de conexiones: CRUD de catálogo, activar/desactivar, guardar/borrar credencial (lectura/ejecucion), probar conexión.
- [x] Servicio de ejecución: lote con credencial de ejecución (multi-sentencia simple, sin `GO`), lectura SELECT validada (solo SELECT/WITH, una sentencia, sin palabras de escritura, transacción revertida, tope 1000 filas, propósito obligatorio) con credencial de lectura.
- [x] Servicio de bandeja: listar (filtros de la imagen 3), detalle con versiones y mensajes, crear (exige rollback o motivo; rechaza duplicado pendiente exacto), nueva versión de SQL, establecer rollback, restaurar versión, hilo, ejecutar (registra estado/resultado/filas y mensaje de sistema), ejecutar rollback, archivar, cancelar.
- [x] Controlador JWT `api/sql` con `HasPermission` por acción; ejecutar solo con `sql.ejecutar`.
- [x] Controlador agente `api/sql-agente` con `X-API-Key` y alcances `sql.bandeja` / `sql.lectura`: listar conexiones sin secretos, lecturas, crear/listar/obtener bandeja, nuevas versiones, rollback y mensajes. Sin ejecutar, sin credenciales.
- [x] DI de los 4 servicios en `Program.cs`.
- [x] Frontend `apps/baseapp/sql/`: página con pestañas «Bandeja del agente» y «Conexiones y bóveda», ítem «SQL» en `configuracionMenuItems`, ruta `/configuracion/sql` con `PermissionGuard sql.ver`.
- [x] Script `lefarma.database/sql/0001_20261210-1200_sql_bandeja.lefarma.sql`: esquema `sql`, tablas, índices, módulo de configuración `sql` y permisos `sql.*` sembrados sin asignar.

## Pendiente (fuera de este cambio, requiere a la persona)

- [ ] Aplicar el script 0001 en LefarmaDev (y después en Lefarma) desde la bandeja del panel SQL. **No se aplicó** por regla del proyecto.
- [ ] Configurar `SqlBoveda__Clave` (32 bytes en base64) en el ambiente antes de capturar credenciales.
- [ ] Asignar `sql.ver`, `sql.gestionar`, `sql.ejecutar` a los roles que verán el módulo (el script no asigna permisos).
- [ ] Capturar el catálogo de conexiones y sus 2 credenciales por base en Configuración → SQL → Conexiones; probar ambas.
- [ ] Crear el cliente de integración para agentes (Configuración → Integraciones) con alcances `sql.bandeja*` / `sql.lectura*` y apuntar el harness/MCP a `api/sql-agente/*` (fase siguiente, fuera de este módulo).
- [ ] Fase 2 posible: explorador de objetos + editor libre de la imagen 3 sobre este mismo catálogo.

## Verificación

- Backend: `dotnet build` del proyecto API.
- Frontend: `npm run build` (tsc + vite).
- Sin pruebas unitarias nuevas (decisión del proyecto 2026-12-02): la verificación de integración contra la base real se hace cuando el script se aplique en Desarrollo.
