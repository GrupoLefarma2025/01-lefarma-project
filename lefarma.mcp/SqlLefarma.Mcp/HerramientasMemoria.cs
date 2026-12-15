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
    [Description("Busca antes de consultar la base viva: fichas del conocimiento compartido de las bases (tablas, procedimientos, jobs, temas y notas de negocio) y tus consultas aprendidas que ya resolvieron algo parecido. Las fichas vienen en extracto; léelas completas con sql_get_knowledge.")]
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
    [Description("Lee una ficha de conocimiento completa con su historial de versiones (quién la cambió y cuándo).")]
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
    [Description("Tu historial reciente, el más nuevo primero: lecturas, resultados, snapshots, cambios, drift y eventos de la bandeja.")]
    public async Task<string> HistorialReciente(
        [Description("Máximo de eventos, de 1 a 100.")] int limit = 20,
        [Description("Filtra por tipo: lectura, resultado, snapshot, cambio, drift, evento o bandeja (opcional).")] string? type = null,
        [Description("Texto a buscar en título, base, objeto o referencia (opcional).")] string? search = null,
        CancellationToken ct = default)
        => ApiLefarma.Json(await api.GetAsync(ApiLefarma.Ruta("bitacora",
            ("tipo", type), ("buscar", search), ("maximo", Math.Clamp(limit, 1, 100))), ct));

    private async Task<JsonArray> BuscarConsultasAsync(string? buscar, string? baseDatos, int maximo, CancellationToken ct)
        => (await api.GetAsync(ApiLefarma.Ruta("consultas-aprendidas",
            ("buscar", buscar), ("baseDatos", baseDatos), ("maximo", maximo)), ct)) as JsonArray ?? [];
}
