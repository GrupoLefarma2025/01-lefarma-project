---
fecha_creacion: 2026-12-15
fecha_modificacion: 2026-12-16
resumen: Búsqueda por palabras sin IA (sin acentos ni plurales) en historial, consultas aprendidas y conocimiento; consultas parecidas por tablas y columnas; grafo del conocimiento con conexiones automáticas y manuales que el MCP crea o quita; bandeja por días y conexiones solo con sql.ver_todas.
---

## Status

Proposed

## Índice

1. Decisión
2. Bandeja por días y ajustes de pantalla
3. Búsqueda sin IA
4. Consultas parecidas
5. Grafo del conocimiento
6. Herramientas nuevas del MCP
7. Permisos
8. Validación contra lo que ya existe
9. Consequences
10. Anexo de fuentes

## 1. Decisión

Brandom pidió, el 15 de diciembre de 2026, siete cambios a Configuración → SQL.

**Búsqueda.** Se hace sin IA, por decisión de Brandom («Sin IA»):
- No se usa un modelo de embeddings: ni local ni externo.
- La búsqueda normaliza palabras: minúsculas, sin acentos, sin palabras vacías y con plurales reducidos.
- Ordena por puntaje y pesa más el título que el contenido.
- Las «consultas parecidas» se miden por las tablas y los identificadores que comparten dos SQL.

**Grafo.** El conocimiento se ve como un grafo tipo Obsidian. Hay dos clases de conexiones:
- Automáticas: una ficha menciona el nombre de otra.
- Manuales: las crea o las quita un agente con el MCP. Se guardan en la tabla nueva `sql.conocimiento_relaciones`.

**Bandeja.** Las pestañas de estado muestran solo lo del día y la pestaña «Todos» agrupa por día.

**Conexiones y bóveda.** Solo las ve quien tiene `sql.ver_todas`.

**Conexiones por proyecto** (Brandom, 16-dic-2026). La pestaña agrupa las conexiones por su campo «Proyecto» (p. ej. `Lefarma` y `LefarmaDev`), sin distinguir mayúsculas; las que no lo tienen van al final como «Sin proyecto». Cada proyecto puede llevar un color:
- El color es del proyecto, no de la conexión: se cambia una vez y vale para todas, también para las que se agreguen después.
- Se guarda en el mismo archivo cifrado de conexiones (`ColoresProyecto`), por eso no necesita script SQL.
- `PUT /api/sql/proyectos/color` `{ proyecto, color }` con `sql.ver_todas`; `color: null` lo quita.

## 2. Bandeja por días y ajustes de pantalla

- **Editor.** Sin las dos líneas de ayuda. Se quitan también de las pestañas que el navegador ya tenía guardadas, porque si no seguirían apareciendo.
- **Acciones de la consulta** (Ejecutar, Abrir en editor, Rollback, Archivar, Cancelar) arriba del detalle. Así no hay que desplazarse por el SQL para actuar.
- **Notas antes de ejecutar.** Salen del detalle; el texto lo había generado la migración. Las notas siguen en la base y aparecen en la confirmación de «Ejecutar», que es el momento en que importan.
- **Tarjeta.** Muestra la base en lugar de «Actualización».
- **Pestañas por día.** Ejecutadas, Errores, Archivadas y Canceladas muestran solo lo de hoy, según `fecha_modificacion`. Esa fecha cambia al ejecutar, archivar, cancelar o editar, no al escribir en el hilo.
  - Pendientes conserva todo, porque una pendiente sigue esperando a alguien.
  - «Todos» agrupa por día con filtro de rango: hoy por omisión, más ayer, 7 días, 30 días, todo o un rango propio.
  - El filtrado es en el navegador: la lista ya llega completa y sin el SQL.

## 3. Búsqueda sin IA

**Por qué sin IA.** Fue la opción que eligió Brandom. Tiene tres ventajas:
- No sale texto de la red.
- No hay modelo que desplegar.
- El agente que usa el MCP ya aporta la parte de «entender»: puede buscar con varias palabras y leer los resultados.

**Cómo busca:**
- `SqlBusqueda.Terminos` normaliza el texto: minúsculas y sin acentos. Además:
  - quita palabras vacías (de, la, el, que, para…);
  - reduce plurales: «órdenes» → «orden», «clientes» → «client», que encuentra «cliente»;
  - toma hasta 8 términos.
- La base compara con `COLLATE Latin1_General_CI_AI`, así «facturacion» encuentra «facturación».
- Primero se piden las filas que contienen **todos** los términos. Si no alcanzan, se completan con las que contienen **alguno**, como hace un buscador.
- El orden sale de un puntaje en memoria. Cada término suma el peso del campo más importante donde aparece, y hay un bono si aparecen todos los términos.

| Origen | Campos y pesos |
|---|---|
| Consultas aprendidas | título 3, propósito 2, tablas 2, base 1, SQL 1 |
| Historial | título 3, objeto 2, referencia 1, base 1, contenido 1 |
| Conocimiento | objeto 4, título 3, contenido 1 |

El historial ahora también busca en el contenido, donde están el SQL y los resultados. Antes solo buscaba en título, base, objeto y referencia.

**Pantalla.** En «Mi historial», el buscador queda al centro y grande, como Google, con los resultados debajo.

## 4. Consultas parecidas

`POST api/sql-agente/consultas-aprendidas/parecidas` recibe un SQL y devuelve las consultas aprendidas **del mismo perfil** que más se le parecen. El puntaje combina:
- 60 % el índice de Jaccard de las tablas: `FROM`/`JOIN`, sin base ni corchetes;
- 40 % el índice de Jaccard de los identificadores del SQL normalizado;
- un bono pequeño si es la misma base.

Los candidatos son las consultas del perfil que mencionan alguna de esas tablas. Si el SQL no trae tablas, se toman las 500 más recientes. Solo se devuelven las de puntaje ≥ 0.2.

Sirve para que el agente reutilice lo que ya funcionó antes de escribir una consulta nueva.

## 5. Grafo del conocimiento

**Nodos.** Cada ficha activa de `sql.conocimiento`. El tamaño crece con sus conexiones, el color depende del tipo, y las fichas sin conexiones también se muestran: «qué está conectado y qué no».

**Conexiones automáticas («menciona»).** No se guardan, se calculan:
- Se extraen los identificadores del contenido de cada ficha. Si uno coincide con `esquema.objeto` (o con el `objeto` solo, si tiene 6 o más letras) de una tabla, vista, procedimiento o función, hay conexión.
- Si el nombre existe en varias bases, se toma la de la misma base que la ficha. Si sigue habiendo ambigüedad, no se conecta: mejor una conexión de menos que una falsa.
- El cálculo se guarda en caché. Se invalida cuando cambia el conocimiento o una relación.

**Conexiones manuales.** Las crea un agente con el MCP. Tienen tipo, motivo y autor, en la tabla `sql.conocimiento_relaciones`:
- `id_origen` y `id_destino` apuntan a `sql.conocimiento`.
- Una relación no se repite: `UQ (id_origen, id_destino, tipo)`.
- Ninguna ficha se conecta consigo misma: `CHECK id_origen <> id_destino`.
- Tipos permitidos:
  - `relacionada`
  - `usa`: lee o ejecuta
  - `alimenta`: escribe o llena
  - `fk`
  - `documenta`: una nota o tema que explica la otra ficha
- Solo `id_origen` borra en cascada. SQL Server no admite dos rutas de cascada hacia la misma tabla, y el conocimiento nunca se borra (se desactiva).

**Quitar una conexión** borra la fila (DELETE físico, como manda la regla para tablas hijas). Deja un evento en el historial de quien la quitó, con el motivo.

**Detalle de una ficha.** Ahora trae sus relaciones, entrantes y salientes, manuales y automáticas. En la pantalla son enlaces para navegar.

## 6. Herramientas nuevas del MCP

| Herramienta | Qué hace |
|---|---|
| `sql_search_queries` | Busca en tus consultas aprendidas por palabras o, si mandas `sql`, las parecidas a ese SQL |
| `sql_update_learned_query` | Corrige título, propósito o etiquetas de una consulta aprendida tuya (el SQL no cambia: es su identidad) |
| `sql_link_knowledge` | Conecta dos fichas con tipo y motivo |
| `sql_unlink_knowledge` | Quita una conexión manual con motivo |

Lo que ya existía se aprovecha así:
- **Insight nuevo:** `sql_record_knowledge` con tipo `nota`, y `sql_link_knowledge` hacia las fichas que explica.
- **`sql_recent_history`:** su búsqueda ya usa las reglas del punto 3.
- **`sql_get_knowledge`:** devuelve también las relaciones.

## 7. Permisos

| Acción | Permiso |
|---|---|
| Ver el grafo y las relaciones | `sql.ver`: el conocimiento es general |
| Crear o quitar relaciones, editar consultas aprendidas | `sql.gestionar`, igual que registrar conocimiento |
| Pestaña «Conexiones y bóveda» y endpoints de crear, editar, desactivar, probar y guardar credenciales de conexiones | `sql.ver_todas`, a pedido de Brandom: «conexiones y bóvedas solo lo ve el que ve las consultas de todos» |
| Listar conexiones | `sql.ver`: el editor y la bandeja las necesitan |

## 8. Validación contra lo que ya existe

- `sql_search_knowledge` mantiene su firma; solo mejora el orden y la tolerancia a acentos.
- La consulta aprendida conserva su identidad: usuario + base + hash del SQL normalizado (ADR-00002). Por eso `sql_update_learned_query` no toca el SQL.
- La bandeja no cambia en la API: el agrupado por día es de pantalla.

## 9. Consequences

**Positivas:**
- Se encuentra lo aprendido aunque falten acentos o se escriba en plural.
- El agente puede reutilizar consultas parecidas antes de ir a la base viva.
- El grafo deja ver las fichas aisladas que conviene documentar o conectar.

**Negativas:**
- Sin IA no se entienden sinónimos de negocio («surtido» no encuentra «entrega»). Lo compensa el agente probando varias palabras.
- Las conexiones automáticas pueden faltar cuando un nombre es ambiguo entre bases.
- La pestaña de conexiones desaparece para quien tenía `sql.gestionar` sin `sql.ver_todas`.

**Neutrales:**
- El script `sql/0006` debe ejecutarlo la persona antes de publicar. Sin la tabla, el grafo y el detalle muestran solo las conexiones automáticas y crear o quitar una conexión falla.

Seguimiento posible: si la búsqueda por palabras se queda corta, un ADR nuevo puede evaluar un modelo local de embeddings.

## 10. Anexo de fuentes

No hay documentos en `referencias/`. Las fuentes son la petición de Brandom en la sesión del 15 de diciembre de 2026 y su respuesta «Sin IA» a la pregunta del motor de búsqueda.
