using System.Text.RegularExpressions;

namespace Lefarma.API.Features.Sql;

public static partial class SqlLecturaValidador
{
    private static readonly string[] PalabrasProhibidas =
    [
        "INSERT", "UPDATE", "DELETE", "MERGE", "EXEC", "EXECUTE", "CREATE", "ALTER", "DROP",
        "TRUNCATE", "GRANT", "REVOKE", "DENY", "INTO", "OPENROWSET", "OPENDATASOURCE", "OPENQUERY",
        "BULK", "BACKUP", "RESTORE", "SHUTDOWN", "KILL", "DBCC", "RECONFIGURE", "USE",
        "UPDATETEXT", "WRITETEXT", "ENABLE", "DISABLE", "SETUSER", "CHECKPOINT"
    ];

    public static string? Validar(string? sql)
    {
        if (string.IsNullOrWhiteSpace(sql))
        {
            return "La consulta de lectura es obligatoria.";
        }

        var limpio = QuitarComentariosYLiterales(sql).Trim().TrimEnd(';').Trim();
        if (limpio.Length == 0)
        {
            return "La consulta de lectura quedó vacía después de quitar comentarios y literales.";
        }

        if (limpio.Contains(';'))
        {
            return "La consulta de lectura solo admite una sentencia.";
        }

        var primeraPalabra = PrimeraPalabra(limpio);
        if (!primeraPalabra.Equals("SELECT", StringComparison.OrdinalIgnoreCase)
            && !primeraPalabra.Equals("WITH", StringComparison.OrdinalIgnoreCase))
        {
            return "La consulta de lectura debe iniciar con SELECT o WITH.";
        }

        foreach (var palabra in PalabrasProhibidas)
        {
            if (Regex.IsMatch(limpio, $@"\b{Regex.Escape(palabra)}\b", RegexOptions.IgnoreCase))
            {
                if (palabra.Equals("INTO", StringComparison.OrdinalIgnoreCase))
                {
                    return "La consulta de lectura no admite SELECT INTO.";
                }

                return $"La consulta de lectura no admite la palabra {palabra}. Las modificaciones van por la bandeja.";
            }
        }

        if (primeraPalabra.Equals("WITH", StringComparison.OrdinalIgnoreCase)
            && Regex.IsMatch(limpio, @"\b(INSERT|UPDATE|DELETE|MERGE)\b", RegexOptions.IgnoreCase))
        {
            return "La consulta WITH contiene una sentencia de escritura.";
        }

        return null;
    }

    private static string PrimeraPalabra(string texto)
    {
        var coincidencia = Regex.Match(texto, @"^[A-Za-z]+");
        return coincidencia.Success ? coincidencia.Value : string.Empty;
    }

    private static string QuitarComentariosYLiterales(string sql)
    {
        var sinLineas = Regex.Replace(sql, @"--[^\r\n]*", " ");
        var sinBloques = Regex.Replace(sinLineas, @"/\*.*?\*/", " ", RegexOptions.Singleline);
        return Regex.Replace(sinBloques, @"'(?:[^']|'')*'", "'?'");
    }
}
