using System.Text.RegularExpressions;
using ModelContextProtocol;

namespace SqlLefarma.Mcp;

public static partial class SoloLectura
{
    private const string AlBuzon = "Toda modificación a la base pasa por el buzón: déjala con sql_queue_add (USE <base>;, idempotente, con rollback) y una persona la ejecuta en Configuración → SQL. sql_query solo lee, con la credencial de solo lectura.";

    private static readonly string[] Prohibidas =
    [
        "INSERT", "UPDATE", "DELETE", "MERGE", "EXEC", "EXECUTE", "CREATE", "ALTER", "DROP",
        "TRUNCATE", "GRANT", "REVOKE", "DENY", "INTO", "OPENROWSET", "OPENDATASOURCE", "OPENQUERY",
        "BULK", "BACKUP", "RESTORE", "SHUTDOWN", "KILL", "DBCC", "RECONFIGURE", "USE",
        "UPDATETEXT", "WRITETEXT", "ENABLE", "DISABLE", "SETUSER", "CHECKPOINT"
    ];

    public static void Exigir(string? sql)
    {
        var limpio = Literal().Replace(ComentarioBloque().Replace(ComentarioLinea().Replace(sql ?? string.Empty, " "), " "), "''")
            .Trim().TrimEnd(';').Trim();
        if (limpio.Length == 0)
        {
            throw new McpException("La consulta está vacía.");
        }

        if (limpio.Contains(';'))
        {
            throw new McpException($"sql_query admite una sola sentencia. {AlBuzon}");
        }

        var primera = PrimeraPalabra().Match(limpio).Value;
        if (!primera.Equals("SELECT", StringComparison.OrdinalIgnoreCase) && !primera.Equals("WITH", StringComparison.OrdinalIgnoreCase))
        {
            var inicio = primera.Length > 0 ? primera : limpio[..Math.Min(20, limpio.Length)];
            throw new McpException($"Prohibido: sql_query solo acepta SELECT o WITH y la consulta empieza con «{inicio}». {AlBuzon}");
        }

        var palabra = Prohibidas.FirstOrDefault(p => Regex.IsMatch(limpio, $@"\b{p}\b", RegexOptions.IgnoreCase));
        if (palabra is not null)
        {
            throw new McpException(palabra == "INTO"
                ? $"Prohibido: SELECT INTO crea o llena una tabla. {AlBuzon}"
                : $"Prohibido: la consulta trae {palabra}, que modifica la base o el servidor. {AlBuzon}");
        }
    }

    [GeneratedRegex(@"--[^\r\n]*")]
    private static partial Regex ComentarioLinea();

    [GeneratedRegex(@"/\*.*?\*/", RegexOptions.Singleline)]
    private static partial Regex ComentarioBloque();

    [GeneratedRegex(@"'(?:[^']|'')*'")]
    private static partial Regex Literal();

    [GeneratedRegex(@"^[A-Za-z]*")]
    private static partial Regex PrimeraPalabra();
}
