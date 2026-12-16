# sql-lefarma

MCP (stdio, C# .NET 10) para que cualquier agente consulte SQL Server de Grupo Lefarma a través de la API de Lefarma (`api/sql-agente`). No guarda credenciales de SQL ni se conecta directo a ninguna base: la API decide con qué credencial corre cada cosa.

- **Solo lee.** `sql_query` y `sql_describe_table` usan la credencial de solo lectura de la conexión, dentro de una transacción que se revierte. Si el SQL trae INSERT, UPDATE, DELETE, MERGE, DDL, EXEC, SELECT INTO u otra escritura, el MCP responde con error y no llama a la API.
- **Toda modificación pasa por el buzón.** El agente la deja con `sql_queue_add` en la Bandeja de Configuración → SQL y una persona la revisa y la ejecuta ahí. El MCP no tiene herramienta para ejecutar.
- **Memoria en el servidor.** El conocimiento de las bases es general (lo ven todos). La bandeja, las consultas aprendidas y el historial son del perfil dueño de la API key.

Decisión y diseño: [`lefarma.docs/sql/decisiones/00002_mcp-sql-lefarma-y-memoria-en-servidor.md`](../../lefarma.docs/sql/decisiones/00002_mcp-sql-lefarma-y-memoria-en-servidor.md).

## Requisitos

| Qué | Dónde |
|---|---|
| API key personal (`lfk_…`) | Lefarma → Perfil → Configuración → API keys. Se ve una sola vez al crearla. |
| Permiso `sql.ver` | Para leer (conexiones, consultas, conocimiento, historial). |
| Permiso `sql.gestionar` | Para la bandeja, registrar conocimiento e importar. |
| Conexión con credencial de lectura | Configuración → SQL → Conexiones, botón «Lectura» de cada conexión. |
| Red | Acceso a `192.168.4.2` (pruebas en el puerto 5073). |

## Variables de entorno

| Variable | Obligatoria | Valor |
|---|---|---|
| `SQL_LEFARMA_API_KEY` | Sí | La API key personal. Guárdala como variable de usuario, no en archivos de configuración. |
| `SQL_LEFARMA_API_URL` | No | Por omisión `http://192.168.4.2:5073` (pruebas). Acepta la URL con o sin `/api` al final. |

En Windows el MCP también lee la variable de usuario aunque el cliente se haya abierto antes de crearla:

```powershell
setx SQL_LEFARMA_API_KEY "lfk_..."
```

## Compilar e instalar

Desde la raíz del repo (necesita el SDK de .NET 10 solo para compilar):

```powershell
dotnet publish lefarma.mcp/SqlLefarma.Mcp -c Release -o "$env:LOCALAPPDATA\Programs\sql-lefarma"
```

Queda `sql-lefarma.exe` autocontenido (unos 75 MB): no necesita .NET instalado. Para actualizarlo, cierra el cliente que lo tenga abierto y vuelve a publicar.

## Registrar en el cliente

Claude Code (todas las carpetas del usuario):

```powershell
claude mcp add sql-lefarma --scope user -- "$env:LOCALAPPDATA\Programs\sql-lefarma\sql-lefarma.exe"
```

OpenCode (`~/.config/opencode/opencode.jsonc`, dentro de `"mcp"`):

```jsonc
"sql-lefarma": {
  "type": "local",
  "command": ["C:\\Users\\<usuario>\\AppData\\Local\\Programs\\sql-lefarma\\sql-lefarma.exe"],
  "enabled": true,
  "timeout": 120000
}
```

Otros clientes con `mcpServers` (Cursor, VS Code, Claude Desktop):

```json
{
  "mcpServers": {
    "sql-lefarma": {
      "command": "C:\\Users\\<usuario>\\AppData\\Local\\Programs\\sql-lefarma\\sql-lefarma.exe"
    }
  }
}
```

Verifica pidiéndole al agente `sql_list_environments`: debe responder tu usuario y las conexiones activas.

## Prompt para instalarlo con cualquier agente

Copia y pega (en Configuración → SQL, el botón «Ayuda» trae este mismo prompt con la URL de la API donde lo abres):

```text
Instala el MCP sql-lefarma de Grupo Lefarma en este equipo:
1. Desde el clon del repo Lefarma (P:\Trabajo\01-lefarma-project) ejecuta:
   dotnet publish lefarma.mcp/SqlLefarma.Mcp -c Release -o "$env:LOCALAPPDATA\Programs\sql-lefarma"
   Si sql-lefarma.exe ya existe y está en uso, renombra el viejo antes de publicar en lugar de cerrar otros clientes.
2. Regístralo en este cliente como servidor MCP stdio llamado sql-lefarma con el comando
   %LOCALAPPDATA%\Programs\sql-lefarma\sql-lefarma.exe, sin argumentos y sin poner la API key en el archivo de configuración.
   En Claude Code: claude mcp add sql-lefarma --scope user -- "%LOCALAPPDATA%\Programs\sql-lefarma\sql-lefarma.exe"
3. La API es http://192.168.4.2:5073/api. Si la variable de usuario SQL_LEFARMA_API_URL no tiene ese valor, pídeme que la cree yo con
   setx SQL_LEFARMA_API_URL "http://192.168.4.2:5073/api"
4. Si la variable de usuario SQL_LEFARMA_API_KEY no existe, pídeme que la cree yo con
   setx SQL_LEFARMA_API_KEY "lfk_..." (la API key sale de Lefarma → Perfil → Configuración → Mis API keys). No me pidas la llave en el chat.
5. Reinicia o reconecta el MCP y comprueba con sql_list_environments que responde mi usuario y las conexiones.
6. Lee las instrucciones del servidor: solo lectura; toda modificación va a la bandeja con sql_queue_add; sql_queue_get muestra estado, resultado, versiones y mensajes; sql_queue_update crea una versión nueva (v+1) para iterar.
```

## Herramientas

| Herramienta | Para qué |
|---|---|
| `sql_list_environments` | Quién eres y qué conexiones hay, con su base de datos principal. Primer paso. |
| `sql_search_knowledge` | Busca en el conocimiento general y en tus consultas aprendidas (sin acentos ni plurales, del más parecido al menos). |
| `sql_get_knowledge` | Ficha completa de conocimiento, con versiones y conexiones. |
| `sql_search_queries` | Busca en tus consultas aprendidas por palabras o, con `sql`, las parecidas a ese SQL (tablas y columnas en común). |
| `sql_update_learned_query` | Corrige título, propósito o etiquetas de una consulta aprendida tuya. |
| `sql_link_knowledge`, `sql_unlink_knowledge` | Conecta dos fichas (relacionada, usa, alimenta, fk, documenta) o quita una conexión, siempre con motivo. |
| `sql_describe_table` | Columnas, llaves, índices y filas de una tabla viva, más su ficha. |
| `sql_query` | Un SELECT o WITH de solo lectura (base indicada o la principal de la conexión); se aprende y queda en tu historial. |
| `sql_record_knowledge` | Guarda lo descubierto de una tabla, rutina, job o tema. |
| `sql_recent_history` | Tu historial: lecturas, resultados, snapshots, cambios; buscable por palabras. |
| `sql_queue_add` | Deja una modificación en el buzón (empieza con `USE <base>;`, idempotente, con rollback). |
| `sql_queue_list` | Lista tu bandeja con estado y versión por consulta. |
| `sql_queue_get` | Lee estado, resultado, resultados, mensajesEjecucion, versiones y el hilo de mensajes (SQL con `include_sql=true`). |
| `sql_queue_update`, `sql_queue_set_rollback` | Iteran una consulta pendiente o su rollback: cada edición crea una versión nueva (v+1). |
| `sql_queue_message` | Responde en el hilo de una consulta. |
| `sql_queue_archive` | Archiva una consulta ya revisada. |

## Migrar la memoria de sql-server-local

El mismo ejecutable migra la memoria del MCP anterior (wiki, `.logbook` y la cola del Explorador SQL):

```powershell
sql-lefarma migrar --ensayo    # lee, reorganiza y deja paquete.json, reporte.md y decisiones.json; no sube nada
sql-lefarma migrar --aplicar   # sube el paquete del último ensayo con tu API key; repetirlo no duplica
```

Por omisión lee `%USERPROFILE%\.config\opencode\mcp\sql-server-query` y `%LOCALAPPDATA%\dsh-sql-explorer\queue`, y escribe en `%LOCALAPPDATA%\sql-lefarma\migracion` (`--origen`, `--cola` y `--salida` lo cambian). Las contradicciones se deciden en `decisiones.json`: la letra de una opción, `F` (fusionar conocimiento), `T` (subir todas las consultas) o `sugerida`; `"*": "sugerida"` acepta todas las sugeridas.
