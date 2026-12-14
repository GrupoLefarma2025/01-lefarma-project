---
fecha_creacion: 2026-12-10
fecha_modificacion: 2026-12-10
resumen: Módulo SQL en Configuración con bandeja del agente (igual que el MCP sql-server-local) y bóveda de conexiones con 2 usuarios cifrados (lectura IA y ejecución humana), estilo Tensoma.
---

## Status

Accepted

## Índice

1. Decisión
2. Contexto y porqué
3. Modelo de datos
4. Seguridad: bóveda cifrada
5. Quién hace qué (agente vs persona)
6. Validación contra los sistemas actuales
7. Consequences
8. Anexo de fuentes

## 1. Decisión

Se crea el módulo **SQL** dentro de Configuración, con entrada en el menú lateral («SQL», junto a Configuración y Telemetría) y ruta `/configuracion/sql`. La pantalla tiene dos pestañas:

- **Bandeja del agente**: réplica de la bandeja del MCP `sql-server-local` (imagen 3 del usuario): pestañas Pendientes/Ejecutadas/Errores/Archivadas/Canceladas con conteos, filtros (proyecto, tipo de cambio, base, entorno, riesgo, solo actualizaciones, búsqueda), detalle con SQL, rollback o motivo sin rollback, notas de ejecución, resultado, hilo de mensajes («preguntar al agente»), versiones con restauración, y acciones Ejecutar / Ejecutar rollback / Archivar / Cancelar. Ejecutar exige confirmación y avisa en rojo cuando la base es productiva.
- **Conexiones y bóveda**: catálogo de conexiones (servidor, puerto, base, ambiente, productivo, proyecto) y, por conexión, **2 credenciales** estilo Tensoma: `lectura` (agente/IA) y `ejecucion` (persona). Usuario y contraseña se guardan **cifrados con AES-GCM** en `sql.accesos.usuario_cifrado` / `contrasena_cifrada`; la API solo devuelve «tiene credencial» y el usuario enmascarado.

Los agentes dejan y siguen consultas por REST autenticado con las API keys de integraciones que ya existen en Configuración (`X-API-Key: cfg_...`), con alcances `sql.bandeja` y `sql.lectura`. El agente **nunca ejecuta** la bandeja, nunca ejecuta rollbacks y nunca recibe credenciales. La persona ejecuta desde la pantalla con el permiso `sql.ejecutar`, usando la credencial de ejecución descifrada solo en memoria del servidor.

El módulo de configuración con clave `sql` también se siembra en `config.modulos` para poder agrupar variables de configuración bajo ese módulo.

## 2. Contexto y porqué

Hoy el trabajo SQL con agentes vive en dos sitios externos a la aplicación:

1. El MCP local de SQL Server, cuya bandeja (`sql_queue_*`) ya es el flujo conocido: el agente deja la consulta con nombre, resumen, base, entorno, riesgo, proyecto, SQL completo y rollback; una persona la revisa y la ejecuta desde el panel «Explorador SQL»; el agente nunca la corre.
2. Tensoma, que separa por base dos credenciales: la de ejecución (persona) y la de solo lectura de la IA, y guarda los accesos de la bóveda cifrados (el secreto «se abre solo en el servidor»; el agente nunca recibe usuario ni contraseña).

El porqué de meterlo en la app: la bandeja y las credenciales quedan bajo los permisos, la auditoría y el respaldo normales de Lefarma, visibles en el navegador sin depender del harness local, y con el mismo ritual de revisión humana antes de tocar una base productiva.

## 3. Modelo de datos

Esquema `sql` (script `lefarma.database/sql/0001_20261210-1200_sql_bandeja.lefarma.sql`, idempotente, **no aplicado** todavía):

| Tabla | Rol |
|---|---|
| `sql.conexiones` | Catálogo (maestra, con auditoría). Nombre único. |
| `sql.accesos` | Bóveda hija de la conexión: una fila por tipo (`lectura`, `ejecucion`), único `(id_conexion, tipo)`. Usuario y contraseña cifrados. |
| `sql.consultas` | Bandeja (maestra, con auditoría y `version` para concurrencia optimista). Guarda *snapshot* de la conexión al crearla (servidor, puerto, base, ambiente, productivo) para que la ejecución sea contra lo que se revisó, aunque después el catálogo cambie. |
| `sql.consulta_versiones` | Hija: cada versión del SQL/rollback con su mensaje. |
| `sql.consulta_mensajes` | Hija: hilo persona ↔ agente. |

Estados de la bandeja: `pendiente`, `ejecutada`, `error`, `archivada`, `cancelada` (las mismas pestañas de la imagen 3). Reglas duras en el servicio: solo se edita/restaura el SQL de una pendiente; se ejecuta una pendiente o una en error; el rollback solo sobre una ejecutada; toda consulta nace con rollback o con el motivo de no tenerlo; un duplicado exacto (conexión + nombre + SQL) pendiente se rechaza con conflicto.

## 4. Seguridad: bóveda cifrada

- Cifrado **AES-GCM** (nonce aleatorio por valor, etiqueta de 16 bytes, datos asociados fijos `lefarma-sql-boveda-v1`), formato `v1.<nonce>.<tag>.<cipher>` en base64, en `ISqlBovedaService` (`Features/Sql/SqlBovedaService.cs`).
- La clave (32 bytes en base64, o frase que se deriva con SHA-256) se configura como `SqlBoveda__Clave`. Sin clave y fuera de Desarrollo, la bóveda **falla cerrada**: no cifra ni descifra. En Desarrollo se deriva una clave fija de desarrollo con advertencia en el log (mismo criterio que los secretos locales ya versionados).
- Ni el usuario ni la contraseña se devuelven jamás por API (ni con JWT ni con API key): solo `tieneCredencial` y el usuario enmascarado (`ab***`). Las contraseñas solo se descifran en el momento de abrir la conexión destino.
- Permisos nuevos: `sql.ver` (ver bandeja/conexiones y correr lecturas SELECT), `sql.gestionar` (conexiones, credenciales, crear/editar/archivar/cancelar), `sql.ejecutar` (ejecutar bandeja y rollbacks). El script los siembra en la base hermana de permisos **sin asignarlos a ningún rol**, igual que el script de permisos de Configuración (0002): la asignación la hace un administrador.
- Lecturas del agente y de la pantalla: solo `SELECT`/`WITH`, sin palabras de escritura (`INSERT/UPDATE/DELETE/MERGE/EXEC/CREATE/ALTER/DROP/…`, ni `SELECT INTO`), una sola sentencia, dentro de transacción revertida, tope de 1000 filas y propósito obligatorio (mínimo 3 caracteres), igual que Tensoma.
- La ejecución de la bandeja usa `SqlCommand.ExecuteNonQuery` con la credencial de ejecución; los lotes son T-SQL simple (sin separador `GO`, que `SqlClient` no entiende). El resultado (o el error) queda en la consulta y como mensaje del hilo.

## 5. Quién hace qué (agente vs persona)

| Acción | Persona (JWT) | Agente (`X-API-Key`) |
|---|---|---|
| Ver conexiones (sin secretos) | `sql.ver` | alcance `sql.bandeja` o `sql.lectura` |
| Crear/editar conexión y credenciales | `sql.gestionar` | nunca |
| Probar conexión | `sql.gestionar` | nunca |
| Consulta de lectura SELECT | `sql.ver` | alcance `sql.lectura` |
| Crear consulta en bandeja | `sql.gestionar` | alcance `sql.bandeja` |
| Nueva versión de SQL / rollback / restaurar | `sql.gestionar` (solo pendiente) | alcance `sql.bandeja` (solo pendiente) |
| Mensajes del hilo | `sql.ver` | alcance `sql.bandeja` (autor = nombre de la integración) |
| Ejecutar / ejecutar rollback | `sql.ejecutar` | **nunca** |
| Archivar / cancelar | `sql.gestionar` | nunca |

Para que un agente opere se crea un cliente de integración en Configuración → Integraciones con alcance `sql.bandeja*` y/o `sql.lectura*` (los patrones con `*` ya los soporta `IntegracionLlaves.ClavePermitida`).

## 6. Validación contra los sistemas actuales

- **Bandeja**: campos y estados calcados de la bandeja del MCP `sql-server-local` vista en la imagen 3 (pendiente/ejecutada/error/archivada/cancelada, riesgo, proyecto, tipo de cambio, actualización, notas, rollback obligatorio, versiones con `versionEsperada`, hilo).
- **Credenciales**: las 2 de Tensoma (ejecución de la persona + lectura de la IA) con bóveda cifrada y usuario enmascarado, como `tensoma_vault_*`.
- **API keys de agentes**: se reutiliza `IIntegracionApiKeyService` y el patrón de endpoints externos de Configuración (`[AllowAnonymous]` + `X-API-Key` + alcance por clave), sin tocar ese módulo.
- **Configuración**: el ítem de menú y la ruta siguen el patrón de Telemetría (`configuracionMenuItems`, `PermissionGuard`, layout compartido); el módulo `sql` se siembra en `config.modulos` como cualquier módulo de variables.

## 7. Consequences

Positivas:

- La bandeja y las credenciales viven en la app, con permisos y respaldo normales; el ritual agente-deja/persona-ejecuta se conserva.
- Las contraseñas SQL salen de archivos y chats: quedan cifradas en BD, con clave solo en el servidor.
- Los agentes ya tienen API (sin MCP nuevo): el harness puede apuntar después a `api/sql-agente/*` con una API key `cfg_...`.

Negativas / costos:

- Hay que configurar `SqlBoveda__Clave` en cada ambiente **antes** de capturar credenciales; si la clave se pierde o cambia, las credenciales guardadas dejan de descifrarse (se detecta y se avisa; toca recapturar).
- Ejecutar desde el navegador amplía la superficie: se mitiga con `sql.ejecutar` separado, confirmación explícita y aviso rojo en productivo. Aun así, quien tenga ese permiso puede ejecutar T-SQL arbitrario contra las bases del catálogo.
- Doble casa temporal: mientras el harness siga usando el MCP local, puede haber bandejas en los dos sitios. La migración de bandeja histórica no está en este ADR.

Neutrales:

- El explorador de objetos y el editor libre de consultas de la imagen 3 quedan fuera de esta primera versión (solo bandeja + bóveda + lectura SELECT). Se pueden agregar después sobre el mismo catálogo de conexiones.
- No se siembran conexiones en el script: el catálogo real (servidores/bases) se captura en pantalla, sin inventar datos.

## 8. Anexo de fuentes

- Imagen 1 entregada por el usuario (2026-12-10): pantalla `/configuracion` con pestañas Variables, Módulos e Integraciones.
- Imagen 2 entregada por el usuario (2026-12-10): menú lateral con Inicio, Configuración y Telemetría.
- Imagen 3 entregada por el usuario (2026-12-10): «Bandeja del agente» del Explorador SQL Server, con pestañas Pendientes/Ejecutadas/Errores/Archivadas/Canceladas, filtros por proyecto, cambio, base, entorno y riesgo, detalle con SQL, «Preguntar al agente», Ejecutar/Archivar/Cancelar y aviso de PRODUCTIVO.
- Instrucciones del MCP local de SQL Server disponibles en la sesión: flujo de bandeja con `sql_queue_add/list/get/update/set_rollback`, revisión por la persona antes de ejecutar, y rollback obligatorio en cambios DDL/DML.
- Instrucciones del MCP de Tensoma disponibles en la sesión: credencial de solo lectura para la IA y credencial de ejecución por base; bóveda con secreto cifrado que nunca se devuelve (`tensoma_vault_create/use/list`), y consultas de lectura con propósito, expectativa, transacción revertida y tope de filas.
