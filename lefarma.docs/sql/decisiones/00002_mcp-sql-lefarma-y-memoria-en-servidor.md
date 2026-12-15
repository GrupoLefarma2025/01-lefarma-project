---
fecha_creacion: 2026-12-14
fecha_modificacion: 2026-12-15
resumen: MCP sql-lefarma en C# que sustituye a sql-server-local; habla solo con la API de Lefarma (pruebas 5073), guarda la memoria en la base Lefarma y migra, reorganizada y sin repetidos, todo lo aprendido por el MCP anterior.
---

## Status

Proposed

## Índice

1. Decisión
2. Contexto y porqué
3. Arquitectura
4. Modelo de datos de la memoria
5. Herramientas del MCP
6. Migración y reorganización
7. Instrucciones para cualquier agente
8. Validación contra el MCP actual
9. Consequences
10. Anexo de fuentes

## 1. Decisión

Se crea el MCP `sql-lefarma` en C# (.NET 10, paquetes `ModelContextProtocol` y `Microsoft.Extensions.Hosting`, transporte stdio). No abre conexiones a SQL Server: todo pasa por `api/sql-agente/*` de la API de Lefarma con `X-API-Key`. La memoria (conocimiento, consultas aprendidas y bitácora) vive en la base Lefarma, esquema `sql`. Lo aprendido por `sql-server-local` se reorganiza, se deduplica y se sube; las contradicciones no se resuelven solas: las decide la persona. Al terminar, `sql-server-local` se desactiva.

## 2. Contexto y porqué

- `sql-server-local` (Python) se conecta directo con credenciales DPAPI de un solo equipo y guarda su memoria en archivos locales: lo que consulta o deja en su bandeja no se ve en Configuración → SQL, y otro agente u otra máquina no aprovecha lo aprendido.
- La API ya tiene la bandeja, la ejecución humana y la API de agentes (ADR-00001). Pasar el MCP por la API deja una sola bandeja visible en la pantalla, una sola bóveda de credenciales (archivo cifrado de conexiones) y permisos centralizados con API key.
- Destino inicial: pruebas `http://192.168.4.2:5073` (usa la base Lefarma productiva). Cambiar a producción es cambiar `SQL_LEFARMA_API_URL`.

## 3. Arquitectura

```
Agente (OpenCode / Claude Code / otro)
   │ stdio (MCP)
   ▼
sql-lefarma.exe  ──HTTP + X-API-Key──►  API Lefarma /api/sql-agente/*
                                          ├─ conexiones (archivo cifrado)
                                          ├─ consultar-lectura (credencial de lectura)
                                          ├─ bandeja (sql.consultas…)  ◄── la persona ejecuta en la pantalla
                                          └─ conocimiento / consultas aprendidas / bitácora (sql.*)
```

- Código: `lefarma.mcp/SqlLefarma.Mcp/` en este repositorio, publicado como ejecutable autocontenido de un archivo.
- Configuración por variables de entorno del usuario: `SQL_LEFARMA_API_URL` y `SQL_LEFARMA_API_KEY`. La API key no se escribe en archivos del repo.
- La API key es **personal** (sección 3.1): el MCP actúa como el usuario que la creó y con sus permisos `sql.*`. El MCP no expone ejecutar, aunque el usuario tenga `sql.ejecutar`: la ejecución sigue siendo humana desde la pantalla.

### 3.1 API keys personales

- Cada usuario crea, ve una sola vez y revoca sus llaves en Perfil → Configuración (`/perfil/configuracion`). Vigencia: sin expiración o hasta la fecha que elija.
- Tabla `config.api_keys_personales` (base Lefarma): `id_api_key`, `id_usuario`, `nombre`, `prefijo_visible`, `hash_llave` (SHA-256, único), `fecha_expiracion` nula, `fecha_ultimo_uso`, `activo`, `fecha_creacion`, `fecha_revocacion`. La llave en claro no se guarda.
- Autenticación: esquema nuevo junto al JWT. Si la petición trae `X-API-Key` con el prefijo personal, la API valida hash, vigencia y que el usuario siga activo, y arma la identidad del usuario (mismas claims que el login). `PermissionHandler` ya resuelve permisos en vivo por id de usuario, así que la llave sirve en cualquier endpoint con `[HasPermission]` y respeta altas y bajas de permisos sin reemitirse.
- Las llaves de integración (`cfg_`, Configuración → Integraciones) siguen igual para sistemas externos.

### 3.2 Qué es de cada perfil y qué es general

| Dato | Alcance | Cómo |
|---|---|---|
| Bandeja (`sql.consultas` con versiones y mensajes) | Por perfil | Dueño = `id_usuario_creacion` (el de la API key o el de la sesión). Lista, detalle, edición, ejecución y archivo solo sobre lo propio; lo ajeno responde 404. |
| Consultas aprendidas (`sql.consultas_aprendidas`) | Por perfil | Columna `id_usuario`; la unicidad es `id_usuario + base_datos + hash`. |
| Bitácora (`sql.bitacora`) | Por perfil | Columna `id_usuario`. |
| Conocimiento de las bases (`sql.conocimiento` y versiones) | General | Una ficha por objeto para todos; cada versión guarda `id_usuario` de quien la escribió. |
| Conexiones (archivo cifrado) | General | Igual que hoy: las ve quien tenga `sql.ver`. |

- Configuración → SQL y el MCP muestran solo lo propio, aunque el usuario tenga el permiso de supervisión.
- Supervisión aparte: pantalla nueva **Configuración → SQL → Todos los perfiles** (`/configuracion/sql/todos`), solo de consulta, con bandeja, consultas aprendidas e historial de todos y filtro por usuario. Requiere el permiso nuevo `sql.ver_todas`, que el script `sql/0005` (Asokam) crea y asigna directo al usuario 6.
- Lo migrado del MCP viejo (bandeja, consultas y bitácora) queda a nombre del usuario 6.
- Las consultas de bandeja ya existentes sin `id_usuario_creacion` (creadas por la llave de integración) quedan sin dueño y no se muestran; el script 0004 las asigna al usuario 6 con rollback.

## 4. Modelo de datos de la memoria

Script `lefarma.database/sql/0004_20261214-2000_sql_memoria-por-perfil.lefarma.sql`.

| Tabla | Para qué | Unicidad |
|---|---|---|
| `sql.conocimiento` | Ficha vigente por objeto: nota de negocio, tabla, procedimiento, job, tema o referencia | `tipo + base_datos + esquema + objeto` |
| `sql.conocimiento_versiones` | Historial de cada ficha; lo reemplazado o descartado en una contradicción | `id_conocimiento + hash` |
| `sql.consultas_aprendidas` | Biblioteca de consultas de lectura con título, tablas, etiquetas, usos y último resultado | `base_datos + hash del SQL normalizado` |
| `sql.bitacora` | Resultados, snapshots, cambios, drift y eventos | `hash del contenido` |

La API también registra en `sql.consultas_aprendidas` cada lectura que haga el agente, igual que hoy lo hace el MCP en su wiki local.

## 5. Herramientas del MCP

Se conservan los nombres para que las skills y los agentes no cambien de hábito. La conexión se indica por id o por nombre (`connection`) y la consulta de bandeja por id o por código (`ddMMaaaa-NNN`, consecutivo por día, p. ej. `15122026-001`):

| Herramienta | Endpoint |
|---|---|
| `sql_list_environments` | `GET yo` + `GET conexiones` |
| `sql_search_knowledge` | `GET conocimiento?q=` + `GET consultas-aprendidas?buscar=` |
| `sql_get_knowledge` | `GET conocimiento/{id}` (ficha completa con versiones) |
| `sql_describe_table` | dos lecturas de `sys.*` (columnas e índices) por `consultar-lectura` + `GET conocimiento/objeto` |
| `sql_query` | `POST conexiones/{id}/consultar-lectura` (registra la consulta aprendida) |
| `sql_record_knowledge` | `POST conocimiento` |
| `sql_recent_history` | `GET bitacora` |
| `sql_queue_add/list/get/update/set_rollback/message/archive` | `bandeja/*` |

El MCP exige que el SQL y el rollback de la bandeja empiecen con `USE <base>;`: las conexiones ya no fijan una base.

`sql_change` (aplicar/revertir directo) desaparece: toda escritura va a la Bandeja y la ejecuta una persona. `sql_query` valida en el propio MCP que el SQL sea un solo SELECT o WITH sin escrituras y, si no, responde con error y manda al buzón (`sql_queue_add`) sin llamar a la API; la API repite la validación y corre con la credencial de solo lectura en una transacción que se revierte.

## 6. Migración y reorganización

Comando del mismo ejecutable, en dos pasos:

1. `sql-lefarma migrar --ensayo`: lee wiki, bitácora y bandeja local; normaliza; deduplica; detecta contradicciones; escribe un paquete y un reporte local. No sube nada.
2. `sql-lefarma migrar --aplicar`: sube el paquete por lotes a `POST memoria/importar` y `POST bandeja/importar`. Idempotente por hash: repetirlo no duplica.

Reglas de reorganización:

- Alias de base: `ArtricenterDev` y `Artricenter_Produccion_Desarrollo` → `Artricenter_ProduccionDev`; `Artricenter_Produccion_Productivo` → `Artricenter_Produccion`.
- Fichas de tabla y procedimiento identificadas por base + esquema + objeto (hoy solo por nombre).
- Consultas: misma base y mismo SQL normalizado se fusionan (suma de usos, primera y última fecha).
- Snapshots: historial de la ficha de la tabla; idénticos se descartan.
- Contradicciones (descripciones distintas del mismo objeto, mismo título con SQL distinto): reporte lado a lado con sugerencia; nada en conflicto se sube hasta que la persona elige. Lo no elegido queda como versión.
- Bandeja local (169 elementos): entra a la Bandeja de la pantalla con su estado original y sus versiones; nada se ejecuta.

## 7. Instrucciones para cualquier agente

- `AGENTS.md`: sección «MCP sql-lefarma» con cómo registrarlo y las reglas de uso.
- `lefarma.mcp/SqlLefarma.Mcp/README.md`: compilación, variables, registro en OpenCode y Claude Code, y un prompt listo para pegar a un agente que deba instalarlo.

## 8. Validación contra el MCP actual

Lo que existe en `sql-server-local` y cómo queda:

- Lectura con propósito y registro → igual, ahora vía API y visible en la memoria del servidor.
- Bandeja con rollback obligatorio → la del ADR-00001 (exige rollback o motivo).
- Conocimiento por tabla y búsqueda → `sql.conocimiento` con búsqueda en servidor.
- Apply/undo directo en develop → se retira.

## 9. Consequences

Positivas:
- Una sola bandeja y una sola memoria para todos los agentes y equipos; lo ejecutado se ve en la pantalla.
- Sin credenciales SQL en el equipo del agente.

Negativas:
- El agente depende de que la API de pruebas esté arriba.
- Las conexiones que el MCP viejo tenía (10 alias) deben darse de alta en Configuración → SQL → Conexiones antes de consultar o migrar la bandeja.
- Hay que publicar la API en pruebas y aplicar los scripts 0004 y 0005.
- Una llave personal filtrada da acceso con todos los permisos de su dueño hasta que se revoque o expire: se muestra una sola vez, se guarda solo su hash y se registra su último uso.

Neutras:
- Los archivos locales del MCP viejo se conservan como respaldo; no se borran.

## 10. Anexo de fuentes

Sin fuentes externas: decisión interna a partir del MCP `sql-server-local` (`~/.config/opencode/mcp/sql-server-query/README.md`) y del ADR-00001.
