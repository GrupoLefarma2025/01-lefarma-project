---
fecha_creacion: 2026-12-15
fecha_modificacion: 2026-12-16
resumen: Tareas del ADR-00003 (bandeja por días, búsqueda sin IA, consultas parecidas, grafo del conocimiento, herramientas nuevas del MCP y conexiones solo con sql.ver_todas).
---

# 00003 — Búsqueda sin IA, grafo del conocimiento y bandeja por días

ADR: `decisiones/00003_busqueda-sin-ia-grafo-de-conocimiento-y-bandeja-por-dias.md`

## Pantalla de la bandeja y el editor

- [x] El editor abre con `SELECT TOP (100) *` y sin las dos líneas de ayuda; también se quitan de las pestañas guardadas en el navegador (`lefarma-sql-editor-v1`).
- [x] Acciones de la consulta (Ejecutar, Abrir en editor, Rollback, Archivar, Cancelar) arriba del detalle.
- [x] Sin el cuadro «Notas antes de ejecutar»; las notas aparecen en la confirmación de Ejecutar.
- [x] Tarjeta y encabezado con la base en lugar de «Actualización».
- [x] Ejecutadas, Errores, Archivadas y Canceladas solo con lo de hoy (`fecha_modificacion`); Pendientes con todo; pestaña «Todos» agrupada por día con rango (Hoy por omisión, Ayer, 7 días, 30 días, Todo o fechas propias). Fechas en `sqlFechas.ts`.

## Permisos

- [x] Pestaña «Conexiones y bóveda» solo con `sql.ver_todas`; crear, editar, desactivar, probar, guardar y borrar credenciales de conexiones pasan de `sql.gestionar` a `sql.ver_todas`. Listar conexiones sigue con `sql.ver`.

## Conexiones por proyecto (16-dic-2026)

- [x] Conexiones agrupadas por proyecto, con color por proyecto y sugerencias de proyectos al capturar una conexión.
- [x] `SqlConexionesColorTests` 7/7 sobre el archivo cifrado real y recorrido en navegador con la API local.
- [x] Publicado en pruebas 1.38.0-rc.1 (2026-12-16, run `20261216-234023-12ae95cd`): versión, pantalla y `PUT /api/sql/proyectos/color` (401 sin sesión) verificados.

## Búsqueda sin IA y consultas parecidas

- [x] `SqlBusqueda`: términos sin acentos, sin palabras vacías y con plurales reducidos (máx. 8); puntaje por campo con bono si aparecen todos; `COLLATE Latin1_General_CI_AI` en SQL Server y minúsculas en proveedores no relacionales (pruebas en memoria).
- [x] Conocimiento, consultas aprendidas e historial (ahora también en el contenido) buscan primero con todos los términos y completan con alguno; sin términos devuelven lo más reciente.
- [x] `POST api/sql-agente/consultas-aprendidas/parecidas`: Jaccard de tablas (60 %) e identificadores (40 %), bono por misma base, umbral 0.2, solo del perfil.
- [x] `PUT api/sql-agente/consultas-aprendidas/{id}`: título, propósito y etiquetas de una consulta propia; el SQL no cambia.
- [x] «Mi historial» con el buscador al centro, grande, que busca mientras se escribe.

## Grafo del conocimiento

- [x] Script `lefarma.database/sql/0006_20261215-1700_sql_conocimiento-relaciones.lefarma.sql` con rollback.
- [x] Ejecutar `sql/0006` en Lefarma (persona, coreapi/dbo), 2026-12-15.
- [x] Entidad y configuración EF `SqlConocimientoRelacion`; `GET api/sql/conocimiento/grafo` (`sql.ver`) con nodos activos, conexiones manuales y menciones calculadas, en caché hasta que cambie el conocimiento o una relación. Sin la tabla, el grafo muestra solo menciones.
- [x] `POST api/sql-agente/conocimiento/relaciones` y `POST …/relaciones/{id}/quitar` (`sql.gestionar`); quitar exige motivo, borra la fila y deja un evento en el historial.
- [x] La ficha trae sus relaciones (entrantes, salientes, manuales y menciones).
- [x] Conocimiento con vista Lista | Grafo (`react-force-graph-2d`, cargado solo al abrir el grafo): color por tipo, tamaño por conexiones, fichas sin conexión visibles y contadas, filtro por base, resaltar por texto, clic para abrir la ficha; relaciones navegables en el detalle.

## MCP

- [x] `sql_search_queries`, `sql_update_learned_query`, `sql_link_knowledge`, `sql_unlink_knowledge`; descripciones de `sql_search_knowledge`, `sql_get_knowledge` y `sql_recent_history` e instrucciones del servidor actualizadas.
- [x] README del MCP y sección de `AGENTS.md` con las herramientas nuevas.
- [x] `sql-lefarma.exe` vuelto a publicar en `%LOCALAPPDATA%\Programs\sql-lefarma` (2026-12-15): el anterior, en uso, se renombró a `sql-lefarma.anterior-20261215-162528.exe` y el nuevo responde por stdio con 18 herramientas. Cada cliente lo toma al reconectar el MCP.

## Verificación

- [x] Frontend: `tsc`, `eslint` de los archivos tocados sin errores nuevos y `npm run build`.
- [x] Backend y MCP compilan sin errores.
- [x] `SqlMemoriaPerfilTests` 7/7 (la búsqueda ya no usa `Collate` con el proveedor en memoria).
- [x] Publicado en pruebas 1.33.0-rc.1 (2026-12-15, run `20261215-222115-e75a5670`): versión, frontend y rutas nuevas (401 sin credencial) verificados.
