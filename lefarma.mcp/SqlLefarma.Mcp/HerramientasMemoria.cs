using System.ComponentModel;
using System.Text.Json.Nodes;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace SqlLefarma.Mcp;

[McpServerToolType]
public sealed class HerramientasMemoria(ApiLefarma api)
{
    private static readonly string[] TiposConocimiento = ["tabla", "vista", "procedimiento", "funcion", "job", "tema", "nota", "referencia"];
    private static readonly string[] TiposConEsquema = ["tabla", "vista", "procedimiento", "funcion"];

    [McpServerTool(Name = "sql_search_knowledge", ReadOnly = true, Idempotent = true, OpenWorld = false)]
    [Description("Busca antes de consultar la base viva: fichas del conocimiento compartido de las bases (tablas, procedimientos, jobs, temas y notas de negocio) y tus consultas aprendidas que ya resolvieron algo parecido. Busca por palabras sin importar acentos ni plurales y ordena por relevancia (pesa más el nombre del objeto y el título). Las fichas vienen en extracto; léelas completas con sql_get_knowledge.")]
    public async Task<string> BuscarConocimiento(
        [Description("Tabla, columna, proceso o concepto a buscar.")] string terms,
        [Description("Filtra por base de datos (opcional).")] string? database = null,
        [Description("Filtra por tipo de ficha: tabla, vista, procedimiento, funcion, job, tema, nota o referencia (opcional).")] string? type = null,
        [Description("Máximo de resultados de cada lista, de 1 a 25.")] int max_results = 10,
        CancellationToken ct = default)
    {
        var maximo = Math.Clamp(max_results, 1, 25);
        var conocimiento = await api.GetAsync(ApiLefarma.Ruta("conocimiento",
            ("q", terms), ("baseDatos", database), ("tipo", type), ("maximo", maximo)), ct);

        var consultas = await BuscarConsultasAsync(terms, database, maximo, ct);
        if (consultas.Count == 0)
        {
            var palabra = (terms ?? string.Empty)
                .Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Where(p => p.Length >= 3)
                .OrderByDescending(p => p.Length)
                .FirstOrDefault();
            if (palabra is not null && palabra != terms?.Trim())
            {
                consultas = await BuscarConsultasAsync(palabra, database, maximo, ct);
            }
        }

        return ApiLefarma.Json(new JsonObject
        {
            ["conocimiento"] = conocimiento,
            ["consultasAprendidas"] = consultas
        });
    }

    [McpServerTool(Name = "sql_get_knowledge", ReadOnly = true, Idempotent = true, OpenWorld = false)]
    [Description("Lee una ficha de conocimiento completa con su historial de versiones (quién la cambió y cuándo) y sus conexiones del grafo: manuales (con idRelacion, tipo y motivo) y automáticas (menciona), entrantes y salientes.")]
    public async Task<string> ObtenerConocimiento(
        [Description("Id de la ficha (idConocimiento de sql_search_knowledge).")] long id,
        CancellationToken ct = default)
        => ApiLefarma.Json(await api.GetAsync($"conocimiento/{id}", ct));

    [McpServerTool(Name = "sql_record_knowledge", ReadOnly = false, Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Guarda en el conocimiento compartido qué contiene un objeto y cómo usarlo: para qué sirve, cuándo usarlo, significado de columnas, relaciones y trampas. El contenido reemplaza la versión vigente y la anterior queda en el historial con su autor, así que lee antes la ficha (sql_describe_table o sql_get_knowledge) y envía el texto completo actualizado. Si el contenido no cambia, no se crea versión.")]
    public async Task<string> RegistrarConocimiento(
        [Description("Nombre del objeto: tabla, vista, procedimiento, función, job o el tema de la nota. Acepta esquema.objeto.")] string @object,
        [Description("Contenido completo de la ficha en Markdown.")] string content,
        [Description("Tipo: tabla, vista, procedimiento, funcion, job, tema, nota o referencia.")] string type = "tabla",
        [Description("Base de datos del objeto. Obligatoria para tabla, vista, procedimiento y funcion.")] string? database = null,
        [Description("Esquema (dbo si se omite en tabla, vista, procedimiento y funcion).")] string? schema = null,
        [Description("Título corto de la ficha (opcional).")] string? title = null,
        [Description("Qué cambió en esta versión (opcional).")] string? note = null,
        CancellationToken ct = default)
    {
        var tipo = (type ?? string.Empty).Trim().ToLowerInvariant();
        if (!TiposConocimiento.Contains(tipo))
        {
            throw new McpException($"El tipo debe ser uno de: {string.Join(", ", TiposConocimiento)}.");
        }

        var objeto = (@object ?? string.Empty).Trim();
        var esquema = schema?.Trim();
        if (TiposConEsquema.Contains(tipo))
        {
            if (string.IsNullOrWhiteSpace(database))
            {
                throw new McpException($"Indica la base de datos del objeto de tipo {tipo}.");
            }

            var partes = objeto.Split('.', StringSplitOptions.TrimEntries).Select(p => p.Trim('[', ']')).ToArray();
            objeto = partes[^1];
            esquema = string.IsNullOrWhiteSpace(esquema) ? (partes.Length > 1 ? partes[^2] : "dbo") : esquema;
        }

        var ficha = await api.PostAsync("conocimiento", new
        {
            tipo,
            baseDatos = database,
            esquema,
            objeto,
            titulo = title,
            contenido = content,
            nota = note
        }, ct);

        return ApiLefarma.Json(ficha);
    }

    [McpServerTool(Name = "sql_recent_history", ReadOnly = true, Idempotent = true, OpenWorld = false)]
    [Description("Tu historial: lecturas, resultados, snapshots, cambios, drift y eventos de la bandeja. Sin search, el más nuevo primero; con search, los más relevantes (busca por palabras en título, objeto, referencia, base y contenido, sin importar acentos ni plurales).")]
    public async Task<string> HistorialReciente(
        [Description("Máximo de eventos, de 1 a 100.")] int limit = 20,
        [Description("Filtra por tipo: lectura, resultado, snapshot, cambio, drift, evento o bandeja (opcional).")] string? type = null,
        [Description("Palabras a buscar en título, objeto, referencia, base o contenido (opcional).")] string? search = null,
        CancellationToken ct = default)
        => ApiLefarma.Json(await api.GetAsync(ApiLefarma.Ruta("bitacora",
            ("tipo", type), ("buscar", search), ("maximo", Math.Clamp(limit, 1, 100))), ct));

    [McpServerTool(Name = "sql_search_queries", ReadOnly = true, Idempotent = true, OpenWorld = false)]
    [Description("Busca en TUS consultas aprendidas. Con sql: devuelve las parecidas a ese SQL (mismas tablas e identificadores) con un puntaje de 0 a 1; úsalo antes de escribir una consulta nueva para reutilizar la que ya funcionó. Con terms: busca por palabras en título, propósito, tablas, base y SQL, sin importar acentos ni plurales.")]
    public async Task<string> BuscarConsultas(
        [Description("Palabras a buscar (opcional si mandas sql).")] string? terms = null,
        [Description("SQL del que quieres consultas parecidas (opcional si mandas terms).")] string? sql = null,
        [Description("Base de datos para filtrar (terms) o para preferir (sql). Opcional.")] string? database = null,
        [Description("Máximo de resultados, de 1 a 25.")] int max_results = 10,
        CancellationToken ct = default)
    {
        var maximo = Math.Clamp(max_results, 1, 25);
        if (!string.IsNullOrWhiteSpace(sql))
        {
            return ApiLefarma.Json(await api.PostAsync("consultas-aprendidas/parecidas", new
            {
                sql,
                baseDatos = database,
                maximo
            }, ct));
        }

        if (string.IsNullOrWhiteSpace(terms))
        {
            throw new McpException("Manda terms (palabras) o sql (para buscar parecidas).");
        }

        return ApiLefarma.Json(await BuscarConsultasAsync(terms, database, maximo, ct));
    }

    [McpServerTool(Name = "sql_update_learned_query", ReadOnly = false, Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Corrige el título, el propósito o las etiquetas de una consulta aprendida tuya para que se encuentre mejor. El SQL no cambia: es su identidad. Lo que no mandes se conserva.")]
    public async Task<string> ActualizarConsultaAprendida(
        [Description("idConsultaAprendida (de sql_search_queries o sql_search_knowledge).")] long id,
        [Description("Título nuevo (opcional).")] string? title = null,
        [Description("Para qué sirve la consulta (opcional).")] string? purpose = null,
        [Description("Etiquetas separadas por coma (opcional).")] string? tags = null,
        CancellationToken ct = default)
    {
        if (title is null && purpose is null && tags is null)
        {
            throw new McpException("Manda al menos title, purpose o tags.");
        }

        return ApiLefarma.Json(await api.PutAsync($"consultas-aprendidas/{id}", new
        {
            titulo = title,
            proposito = purpose,
            etiquetas = tags
        }, ct));
    }

    [McpServerTool(Name = "sql_link_knowledge", ReadOnly = false, Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Conecta dos fichas del conocimiento compartido en el grafo (de from_id hacia to_id). Tipos: usa (lee o ejecuta), alimenta (escribe o llena), fk (llave foránea), documenta (una nota o tema que explica la otra ficha) o relacionada. Si ya existe, no se duplica. Usa los ids de sql_search_knowledge.")]
    public async Task<string> Conectar(
        [Description("idConocimiento de la ficha origen.")] long from_id,
        [Description("idConocimiento de la ficha destino.")] long to_id,
        [Description("Por qué están conectadas: queda visible en el grafo.")] string reason,
        [Description("usa, alimenta, fk, documenta o relacionada.")] string type = "relacionada",
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new McpException("Explica en reason por qué están conectadas.");
        }

        return ApiLefarma.Json(await api.PostAsync("conocimiento/relaciones", new
        {
            idOrigen = from_id,
            idDestino = to_id,
            tipo = type,
            motivo = reason
        }, ct));
    }

    [McpServerTool(Name = "sql_unlink_knowledge", ReadOnly = false, Destructive = true, Idempotent = false, OpenWorld = false)]
    [Description("Quita una conexión MANUAL del grafo del conocimiento (las automáticas «menciona» salen del contenido: corrige la ficha). El motivo queda en tu historial. El idRelacion viene en las relaciones de sql_get_knowledge.")]
    public async Task<string> Desconectar(
        [Description("idRelacion de la conexión manual.")] long link_id,
        [Description("Por qué se quita.")] string reason,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new McpException("Explica en reason por qué se quita la conexión.");
        }

        return ApiLefarma.Json(await api.PostAsync($"conocimiento/relaciones/{link_id}/quitar", new { motivo = reason }, ct));
    }

    private async Task<JsonArray> BuscarConsultasAsync(string? buscar, string? baseDatos, int maximo, CancellationToken ct)
        => (await api.GetAsync(ApiLefarma.Ruta("consultas-aprendidas",
            ("buscar", buscar), ("baseDatos", baseDatos), ("maximo", maximo)), ct)) as JsonArray ?? [];
}
