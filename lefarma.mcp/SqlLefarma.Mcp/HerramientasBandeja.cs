using System.ComponentModel;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace SqlLefarma.Mcp;

[McpServerToolType]
public sealed partial class HerramientasBandeja(ApiLefarma api)
{
    private static readonly Dictionary<string, string> Riesgos = new(StringComparer.OrdinalIgnoreCase)
    {
        ["bajo"] = "bajo", ["low"] = "bajo",
        ["medio"] = "medio", ["medium"] = "medio",
        ["alto"] = "alto", ["high"] = "alto",
        ["critico"] = "critico", ["crítico"] = "critico", ["critical"] = "critico"
    };

    private static readonly Dictionary<string, string?> Estados = new(StringComparer.OrdinalIgnoreCase)
    {
        ["pendiente"] = "pendiente", ["pending"] = "pendiente",
        ["ejecutada"] = "ejecutada", ["executed"] = "ejecutada",
        ["error"] = "error",
        ["archivada"] = "archivada", ["archived"] = "archivada",
        ["cancelada"] = "cancelada", ["cancelled"] = "cancelada",
        ["todas"] = null, ["all"] = null
    };

    private static readonly string[] CamposResumen =
    [
        "idConsulta", "codigo", "nombre", "resumen", "estado", "riesgo", "tipoCambio", "esActualizacion",
        "proyecto", "nombreConexion", "ambiente", "esProductivo", "version", "fechaCreacion", "fechaModificacion", "fechaEjecucion"
    ];

    [McpServerTool(Name = "sql_queue_add", ReadOnly = false, Destructive = false, Idempotent = false, OpenWorld = false)]
    [Description("Deja SQL que modifica datos o esquema en tu bandeja para que una PERSONA lo revise y ejecute en Lefarma → Configuración → SQL. No ejecuta nada. Devuelve la consulta con su código, versión inicial (v1), estado y el hilo. El SQL y el rollback empiezan con USE <base>;. Reglas: idempotente (IF NOT EXISTS / WHERE que no repita), con el SELECT de ensayo, y con rollback_sql completo o no_rollback_reason. Revisa antes sql_queue_list para no duplicar.")]
    public async Task<string> Agregar(
        [Description("Título corto para la persona (3 a 200 caracteres).")] string name,
        [Description("SQL completo que ejecutará la persona; empieza con USE <base>;.")] string sql,
        [Description("Qué hace y qué se espera (filas, efectos).")] string summary,
        [Description("Conexión: id o nombre exacto (sql_list_environments).")] string connection,
        [Description("SQL que restaura el estado anterior; empieza con USE <base>;.")] string? rollback_sql = null,
        [Description("Por qué no hay rollback, si de verdad no aplica.")] string? no_rollback_reason = null,
        [Description("Riesgo: bajo, medio, alto o critico.")] string risk = "medio",
        [Description("Tipo de cambio: datos, esquema, procedimiento, consulta o mixta.")] string change_type = "datos",
        [Description("¿Modifica datos o esquema? Si se omite se deduce del SQL.")] bool? is_update = null,
        [Description("Proyecto (si se omite, el de la conexión).")] string? project = null,
        [Description("Notas para quien la ejecute (orden, ventanas, respaldos).")] string? notes = null,
        [Description("Id de tu sesión de agente, si lo conoces.")] string? session_id = null,
        CancellationToken ct = default)
    {
        ExigirUse(sql, "El SQL");
        if (!string.IsNullOrWhiteSpace(rollback_sql))
        {
            ExigirUse(rollback_sql, "El rollback");
        }

        if (!Riesgos.TryGetValue((risk ?? string.Empty).Trim(), out var riesgo))
        {
            throw new McpException("El riesgo debe ser bajo, medio, alto o critico.");
        }

        var id = await api.ResolverConexionAsync(connection, ct);
        var detalle = await api.PostAsync("bandeja", new
        {
            nombre = name,
            resumen = summary,
            sql,
            rollbackSql = rollback_sql,
            sinRollbackMotivo = no_rollback_reason,
            idConexion = id,
            proyecto = project,
            tipoCambio = (change_type ?? "datos").Trim().ToLowerInvariant(),
            esActualizacion = is_update ?? EsEscritura(sql),
            riesgo,
            notasEjecucion = notes,
            sesionId = session_id
        }, ct);

        return ApiLefarma.Json(SinSql(detalle));
    }

    [McpServerTool(Name = "sql_queue_list", ReadOnly = true, Idempotent = true, OpenWorld = false)]
    [Description("Lista tu bandeja, solo cabeceras (sin SQL), la más reciente primero; cada consulta trae estado, versión actual, fechas y riesgo, más el conteo por estado.")]
    public async Task<string> Listar(
        [Description("Estado: pendiente, ejecutada, error, archivada, cancelada o todas.")] string status = "pendiente",
        [Description("Texto a buscar en nombre, resumen o código (opcional).")] string? search = null,
        [Description("Máximo de consultas, de 1 a 200.")] int limit = 50,
        CancellationToken ct = default)
    {
        if (!Estados.TryGetValue((status ?? string.Empty).Trim(), out var estado))
        {
            throw new McpException("El estado debe ser pendiente, ejecutada, error, archivada, cancelada o todas.");
        }

        var todas = (await api.GetAsync(ApiLefarma.Ruta("bandeja", ("buscar", search)), ct))?.AsArray().OfType<JsonObject>().ToList() ?? [];
        var conteo = new JsonObject();
        foreach (var grupo in todas.GroupBy(c => c["estado"]?.GetValue<string>() ?? "?"))
        {
            conteo[grupo.Key] = grupo.Count();
        }

        var consultas = new JsonArray();
        foreach (var c in todas.Where(c => estado is null || c["estado"]?.GetValue<string>() == estado).Take(Math.Clamp(limit, 1, 200)))
        {
            var cabecera = new JsonObject();
            foreach (var campo in CamposResumen)
            {
                cabecera[campo] = c[campo]?.DeepClone();
            }

            consultas.Add(cabecera);
        }

        return ApiLefarma.Json(new JsonObject { ["conteo"] = conteo, ["consultas"] = consultas });
    }

    [McpServerTool(Name = "sql_queue_get", ReadOnly = true, Idempotent = true, OpenWorld = false)]
    [Description("Lee una consulta de tu bandeja: estado, versión, resultado y resultados si ya se ejecutó, mensajesEjecucion (PRINT y mensajes de SQL Server), filas afectadas, versiones y el hilo completo de mensajes con la persona. Úsalo para ver el estatus y lo que la persona preguntó antes de responder o iterar. El SQL y el rollback solo vienen con include_sql=true.")]
    public async Task<string> Obtener(
        [Description("Id o código (p. ej. 15122026-001) de la consulta.")] string id,
        [Description("Incluye el SQL y el rollback de la consulta y de cada versión.")] bool include_sql = false,
        CancellationToken ct = default)
    {
        var detalle = await api.GetAsync($"bandeja/{await api.ResolverConsultaAsync(id, ct)}", ct);
        return ApiLefarma.Json(include_sql ? detalle : SinSql(detalle));
    }

    [McpServerTool(Name = "sql_queue_update", ReadOnly = false, Destructive = false, Idempotent = false, OpenWorld = false)]
    [Description("Itera: guarda una versión nueva (v+1) del SQL de una consulta PENDIENTE de tu bandeja; la anterior queda en el historial. Si no mandas rollback se conserva el actual. No ejecuta nada. Lee antes sql_queue_get para revisar estado, mensajes y versión vigente.")]
    public async Task<string> Actualizar(
        [Description("Id o código (p. ej. 15122026-001) de la consulta.")] string id,
        [Description("SQL completo nuevo; empieza con USE <base>;.")] string sql,
        [Description("Qué cambió y por qué (queda en la versión).")] string? message = null,
        [Description("Rollback nuevo; empieza con USE <base>;.")] string? rollback_sql = null,
        [Description("Por qué no hay rollback, si de verdad no aplica.")] string? no_rollback_reason = null,
        [Description("Versión que leíste; si cambió desde entonces la API rechaza la edición. Si se omite se usa la vigente.")] int? expected_version = null,
        CancellationToken ct = default)
    {
        ExigirUse(sql, "El SQL");
        if (!string.IsNullOrWhiteSpace(rollback_sql))
        {
            ExigirUse(rollback_sql, "El rollback");
        }

        var idConsulta = await api.ResolverConsultaAsync(id, ct);
        var detalle = await api.PutAsync($"bandeja/{idConsulta}/sql", new
        {
            sql,
            mensaje = message,
            rollbackSql = rollback_sql,
            sinRollbackMotivo = no_rollback_reason,
            versionEsperada = expected_version ?? await VersionVigenteAsync(idConsulta, ct)
        }, ct);

        return ApiLefarma.Json(SinSql(detalle));
    }

    [McpServerTool(Name = "sql_queue_set_rollback", ReadOnly = false, Destructive = false, Idempotent = false, OpenWorld = false)]
    [Description("Pone o reemplaza el rollback de una consulta PENDIENTE sin tocar su SQL (o registra por qué no hay rollback). Crea una versión nueva (v+1). No ejecuta nada.")]
    public async Task<string> EstablecerRollback(
        [Description("Id o código (p. ej. 15122026-001) de la consulta.")] string id,
        [Description("SQL que restaura el estado anterior; empieza con USE <base>;.")] string? rollback_sql = null,
        [Description("Por qué no hay rollback, si de verdad no aplica.")] string? no_rollback_reason = null,
        [Description("Qué cambió (queda en la versión).")] string? message = null,
        [Description("Versión que leíste; si se omite se usa la vigente.")] int? expected_version = null,
        CancellationToken ct = default)
    {
        if (!string.IsNullOrWhiteSpace(rollback_sql))
        {
            ExigirUse(rollback_sql, "El rollback");
        }

        var idConsulta = await api.ResolverConsultaAsync(id, ct);
        var detalle = await api.PutAsync($"bandeja/{idConsulta}/rollback", new
        {
            rollbackSql = rollback_sql,
            sinRollbackMotivo = no_rollback_reason,
            mensaje = message,
            versionEsperada = expected_version ?? await VersionVigenteAsync(idConsulta, ct)
        }, ct);

        return ApiLefarma.Json(SinSql(detalle));
    }

    [McpServerTool(Name = "sql_queue_message", ReadOnly = false, Destructive = false, Idempotent = false, OpenWorld = false)]
    [Description("Responde en el hilo de una consulta de tu bandeja; la persona lo ve en la pantalla junto a la consulta. Lee antes los mensajes con sql_queue_get para no perder el contexto.")]
    public async Task<string> Mensaje(
        [Description("Id o código (p. ej. 15122026-001) de la consulta.")] string id,
        [Description("Texto del mensaje.")] string text,
        CancellationToken ct = default)
        => ApiLefarma.Json(await api.PostAsync($"bandeja/{await api.ResolverConsultaAsync(id, ct)}/mensajes", new { texto = text }, ct));

    [McpServerTool(Name = "sql_queue_archive", ReadOnly = false, Destructive = false, Idempotent = false, OpenWorld = false)]
    [Description("Archiva una consulta de tu bandeja: una pendiente que ya no se necesita o una ejecutada cuyo resultado ya revisaste. No ejecuta nada.")]
    public async Task<string> Archivar(
        [Description("Id o código (p. ej. 15122026-001) de la consulta.")] string id,
        [Description("Nota de archivo (opcional).")] string? note = null,
        CancellationToken ct = default)
    {
        var detalle = await api.PostAsync($"bandeja/{await api.ResolverConsultaAsync(id, ct)}/archivar", new { nota = note }, ct);
        return ApiLefarma.Json(SinSql(detalle));
    }

    private async Task<int> VersionVigenteAsync(long idConsulta, CancellationToken ct)
        => (await api.GetAsync($"bandeja/{idConsulta}", ct))?["version"]?.GetValue<int>()
           ?? throw new McpException("La API no devolvió la versión vigente de la consulta.");

    private static JsonNode? SinSql(JsonNode? detalle)
    {
        if (detalle is not JsonObject objeto)
        {
            return detalle;
        }

        var tieneRollback = !string.IsNullOrWhiteSpace(objeto["rollbackSql"]?.GetValue<string>());
        objeto.Remove("sql");
        objeto.Remove("rollbackSql");
        objeto.Remove("servidor");
        objeto.Remove("puerto");
        objeto["tieneRollback"] = tieneRollback;
        foreach (var version in objeto["versiones"]?.AsArray().OfType<JsonObject>() ?? [])
        {
            version.Remove("sql");
            version.Remove("rollbackSql");
        }

        return objeto;
    }

    private static void ExigirUse(string? sql, string que)
    {
        if (!InicioConUse().IsMatch(SinComentarios(sql ?? string.Empty)))
        {
            throw new McpException($"{que} debe empezar con USE <base>; para que no corra en la base equivocada.");
        }
    }

    private static bool EsEscritura(string sql)
        => Escritura().IsMatch(SinLiterales().Replace(SinComentarios(sql), "''"));

    private static string SinComentarios(string sql)
        => ComentarioBloque().Replace(ComentarioLinea().Replace(sql, " "), " ");

    [GeneratedRegex(@"^\s*USE\s+\S+", RegexOptions.IgnoreCase)]
    private static partial Regex InicioConUse();

    [GeneratedRegex(@"\b(INSERT|UPDATE|DELETE|MERGE|CREATE|ALTER|DROP|TRUNCATE|EXEC|EXECUTE|GRANT|REVOKE|DENY)\b", RegexOptions.IgnoreCase)]
    private static partial Regex Escritura();

    [GeneratedRegex(@"'(?:[^']|'')*'")]
    private static partial Regex SinLiterales();

    [GeneratedRegex(@"--[^\r\n]*")]
    private static partial Regex ComentarioLinea();

    [GeneratedRegex(@"/\*.*?\*/", RegexOptions.Singleline)]
    private static partial Regex ComentarioBloque();
}
