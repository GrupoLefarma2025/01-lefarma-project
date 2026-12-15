using System.ComponentModel;
using System.Text.Json.Nodes;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace SqlLefarma.Mcp;

[McpServerToolType]
public sealed class HerramientasConsulta(ApiLefarma api)
{
    [McpServerTool(Name = "sql_list_environments", ReadOnly = true, Idempotent = true, OpenWorld = false)]
    [Description("Primer paso. Devuelve a quién pertenece la API key (tu perfil) y las conexiones SQL activas: id, nombre, base de datos principal, ambiente, si es productiva, proyecto y si tiene credencial de lectura. Nunca devuelve credenciales. Las demás herramientas piden la conexión por id o por nombre.")]
    public async Task<string> ListarAmbientes(CancellationToken ct = default)
    {
        var yo = await api.GetAsync("yo", ct);
        var conexiones = new JsonArray();
        foreach (var c in (await api.GetAsync("conexiones", ct))?.AsArray().OfType<JsonObject>() ?? [])
        {
            conexiones.Add(new JsonObject
            {
                ["id"] = c["idConexion"]?.DeepClone(),
                ["nombre"] = c["nombre"]?.DeepClone(),
                ["baseDatos"] = c["baseDatos"]?.DeepClone(),
                ["ambiente"] = c["ambiente"]?.DeepClone(),
                ["esProductivo"] = c["esProductivo"]?.DeepClone(),
                ["proyecto"] = c["proyecto"]?.DeepClone(),
                ["lectura"] = c["accesoLectura"]?["tieneCredencial"]?.DeepClone() ?? false
            });
        }

        return ApiLefarma.Json(new JsonObject
        {
            ["api"] = api.Url,
            ["usuario"] = yo?.DeepClone(),
            ["conexiones"] = conexiones
        });
    }

    [McpServerTool(Name = "sql_query", ReadOnly = true, Idempotent = false, OpenWorld = true)]
    [Description("Consulta de solo lectura en la base viva: un solo SELECT o WITH, sin USE ni SELECT INTO. Corre con la credencial de solo lectura de la conexión, dentro de una transacción que se revierte y con tope de filas. Queda guardada en tus consultas aprendidas y en tu historial. Prohibido modificar: si el SQL trae INSERT, UPDATE, DELETE, MERGE, DDL, EXEC u otra escritura, devuelve error sin tocar la base; toda modificación pasa por el buzón con sql_queue_add.")]
    public async Task<string> Consultar(
        [Description("Conexión: id o nombre exacto (sql_list_environments).")] string connection,
        [Description("Un solo SELECT o WITH.")] string query,
        [Description("Qué se busca y para qué servirá; se guarda en la memoria. Mínimo 5 caracteres.")] string purpose,
        [Description("Base de datos donde corre la consulta. Si se omite, usa la base principal de la conexión.")] string? database = null,
        [Description("Qué esperas encontrar (opcional).")] string? expectation = null,
        [Description("Máximo de filas, de 1 a 1000.")] int max_rows = 200,
        CancellationToken ct = default)
    {
        SoloLectura.Exigir(query);
        if ((purpose ?? string.Empty).Trim().Length < 5)
        {
            throw new McpException("El propósito debe decir, en al menos 5 caracteres, qué se busca y para qué.");
        }

        var id = await api.ResolverConexionAsync(connection, ct);
        var resultado = await api.PostAsync($"conexiones/{id}/consultar-lectura", new
        {
            sql = query,
            maxFilas = Math.Clamp(max_rows, 1, 1000),
            proposito = purpose!.Trim(),
            expectativa = expectation,
            baseDatos = database
        }, ct);

        return ApiLefarma.Json(resultado);
    }

    [McpServerTool(Name = "sql_describe_table", ReadOnly = true, Idempotent = false, OpenWorld = true)]
    [Description("Describe una tabla o vista desde la base viva: columnas (tipo, nulos, identidad, PK, FK y valor por defecto) e índices con sus filas, junto con su ficha de conocimiento si ya existe. Si no hay ficha y descubres para qué sirve, guárdala con sql_record_knowledge.")]
    public async Task<string> DescribirTabla(
        [Description("Conexión: id o nombre exacto (sql_list_environments).")] string connection,
        [Description("Tabla o vista: esquema.tabla, o solo tabla para dbo.")] string table,
        [Description("Base de datos de la tabla. Si se omite, usa la base principal de la conexión.")] string? database = null,
        CancellationToken ct = default)
    {
        var (esquema, objeto) = SepararNombre(table);
        var conexion = await api.ResolverConexionConBaseAsync(connection, ct);
        var id = conexion.Id;
        var baseDatos = string.IsNullOrWhiteSpace(database) ? conexion.BaseDatos : database.Trim();
        if (baseDatos.Length == 0)
        {
            throw new McpException("La conexión no tiene base de datos principal; indica database.");
        }

        var referencia = $"N'{$"[{esquema.Replace("]", "]]")}].[{objeto.Replace("]", "]]")}]".Replace("'", "''")}'";
        var nombre = $"{baseDatos}.{esquema}.{objeto}";

        var columnas = await LeerAsync(id, baseDatos, $"""
            SELECT c.column_id AS orden, c.name AS columna, TYPE_NAME(c.user_type_id) AS tipo,
                   c.max_length AS bytes, c.precision AS digitos, c.scale AS decimales,
                   c.is_nullable AS nulos, c.is_identity AS identidad,
                   CAST(CASE WHEN pk.column_id IS NULL THEN 0 ELSE 1 END AS bit) AS pk,
                   OBJECT_SCHEMA_NAME(fk.referenced_object_id) + '.' + OBJECT_NAME(fk.referenced_object_id) + '.'
                     + COL_NAME(fk.referenced_object_id, fk.referenced_column_id) AS fk,
                   dc.definition AS valor_defecto
            FROM sys.columns c
            LEFT JOIN (SELECT ic.object_id, ic.column_id
                       FROM sys.indexes i
                       JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
                       WHERE i.is_primary_key = 1) pk ON pk.object_id = c.object_id AND pk.column_id = c.column_id
            LEFT JOIN sys.foreign_key_columns fk ON fk.parent_object_id = c.object_id AND fk.parent_column_id = c.column_id
            LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
            WHERE c.object_id = OBJECT_ID({referencia})
            ORDER BY c.column_id
            """, $"Describir las columnas de {nombre} (sql_describe_table)", ct);

        var indices = columnas.Count == 0 ? new JsonArray() : await LeerAsync(id, baseDatos, $"""
            SELECT i.name AS indice, i.type_desc AS tipo, i.is_unique AS unico, i.is_primary_key AS pk,
                   STUFF((SELECT ', ' + c.name
                          FROM sys.index_columns ic
                          JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
                          WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 0
                          ORDER BY ic.key_ordinal
                          FOR XML PATH('')), 1, 2, '') AS columnas,
                   STUFF((SELECT ', ' + c.name
                          FROM sys.index_columns ic
                          JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
                          WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 1
                          FOR XML PATH('')), 1, 2, '') AS incluidas,
                   (SELECT SUM(p.rows) FROM sys.partitions p WHERE p.object_id = i.object_id AND p.index_id = i.index_id) AS filas
            FROM sys.indexes i
            WHERE i.object_id = OBJECT_ID({referencia}) AND i.index_id > 0
            ORDER BY i.index_id
            """, $"Describir los índices de {nombre} (sql_describe_table)", ct);

        var ficha = await api.GetOpcionalAsync(ApiLefarma.Ruta("conocimiento/objeto",
            ("tipo", "tabla"), ("baseDatos", baseDatos), ("esquema", esquema), ("objeto", objeto)), ct);

        return ApiLefarma.Json(new JsonObject
        {
            ["conexion"] = id,
            ["baseDatos"] = baseDatos,
            ["esquema"] = esquema,
            ["objeto"] = objeto,
            ["existe"] = columnas.Count > 0,
            ["columnas"] = columnas,
            ["indices"] = indices,
            ["ficha"] = ficha,
            ["sugerencia"] = ficha is null && columnas.Count > 0
                ? "Sin ficha de conocimiento: si descubres para qué sirve, guárdala con sql_record_knowledge (type tabla)."
                : null
        });
    }

    private async Task<JsonArray> LeerAsync(long idConexion, string baseDatos, string sql, string proposito, CancellationToken ct)
    {
        var resultado = await api.PostAsync($"conexiones/{idConexion}/consultar-lectura", new
        {
            sql,
            maxFilas = 1000,
            proposito,
            baseDatos
        }, ct);

        return resultado?["filas"]?.DeepClone() as JsonArray ?? [];
    }

    private static (string Esquema, string Objeto) SepararNombre(string? tabla)
    {
        var partes = (tabla ?? string.Empty)
            .Split('.', StringSplitOptions.TrimEntries)
            .Select(p => p.Trim('[', ']', '"', '`').Trim())
            .ToArray();

        var objeto = partes.Length > 0 ? partes[^1] : string.Empty;
        var esquema = partes.Length > 1 ? partes[^2] : "dbo";
        if (objeto.Length == 0 || esquema.Length == 0 || objeto.Length > 128 || esquema.Length > 128
            || objeto.Any(char.IsControl) || esquema.Any(char.IsControl))
        {
            throw new McpException("Indica la tabla como esquema.tabla o solo tabla (máximo 128 caracteres por parte).");
        }

        return (esquema, objeto);
    }
}
