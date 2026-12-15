using System.Globalization;
using System.Linq.Expressions;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;

namespace Lefarma.API.Features.Sql;

public static partial class SqlBusqueda
{
    public const string SinAcentos = "Latin1_General_CI_AI";

    private const int MaximoTerminos = 8;

    public static Expression<Func<T, bool>> ParaProveedor<T>(Expression<Func<T, bool>> filtro, bool relacional)
        => relacional ? filtro : (Expression<Func<T, bool>>)new SinCollate().Visit(filtro);

    private sealed class SinCollate : ExpressionVisitor
    {
        private static readonly System.Reflection.MethodInfo Minusculas = typeof(string).GetMethod(nameof(string.ToLower), Type.EmptyTypes)!;

        protected override Expression VisitMethodCall(MethodCallExpression node)
            => node.Method.DeclaringType == typeof(RelationalDbFunctionsExtensions) && node.Method.Name == nameof(RelationalDbFunctionsExtensions.Collate)
                ? Expression.Call(Visit(node.Arguments[1]), Minusculas)
                : base.VisitMethodCall(node);
    }

    private static readonly HashSet<string> Vacias = new(StringComparer.Ordinal)
    {
        "a", "al", "como", "con", "cual", "de", "del", "donde", "el", "en", "es", "la", "las", "le", "les", "lo",
        "los", "mas", "me", "mi", "mis", "muy", "nos", "o", "para", "por", "que", "se", "si", "sin", "su", "sus",
        "u", "un", "una", "unas", "uno", "unos", "y", "ya"
    };

    private static readonly HashSet<string> PalabrasSql = new(StringComparer.Ordinal)
    {
        "all", "and", "as", "asc", "avg", "between", "by", "case", "cast", "coalesce", "convert", "count", "dbo",
        "desc", "distinct", "else", "end", "exists", "from", "full", "group", "having", "in", "inner", "is",
        "isnull", "join", "left", "like", "max", "min", "nolock", "not", "null", "on", "or", "order", "outer",
        "right", "select", "sum", "then", "top", "union", "use", "when", "where", "with"
    };

    public static string Normalizar(string? texto)
    {
        if (string.IsNullOrEmpty(texto))
        {
            return string.Empty;
        }

        var descompuesto = texto.ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var limpio = new StringBuilder(descompuesto.Length);
        foreach (var caracter in descompuesto)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(caracter) != UnicodeCategory.NonSpacingMark)
            {
                limpio.Append(caracter);
            }
        }

        return limpio.ToString().Normalize(NormalizationForm.FormC);
    }

    public static List<string> Terminos(string? texto)
        => Palabra().Matches(Normalizar(texto))
            .Select(m => m.Value.Trim('.', '_'))
            .Where(p => p.Length >= 2 && !Vacias.Contains(p))
            .Select(Raiz)
            .Where(p => p.Length >= 2)
            .Distinct(StringComparer.Ordinal)
            .Take(MaximoTerminos)
            .ToList();

    public static string Raiz(string palabra)
    {
        if (palabra.Contains('.') || palabra.Contains('_') || palabra.Any(char.IsDigit))
        {
            return palabra;
        }

        if (palabra.Length > 4 && palabra.EndsWith("es", StringComparison.Ordinal))
        {
            return palabra[..^2];
        }

        return palabra.Length > 3 && palabra.EndsWith('s') ? palabra[..^1] : palabra;
    }

    public static double Puntaje(IReadOnlyList<string> terminos, params (string? Texto, double Peso)[] campos)
    {
        if (terminos.Count == 0)
        {
            return 0;
        }

        var normalizados = campos.Select(c => (Texto: Normalizar(c.Texto), c.Peso)).ToArray();
        var total = 0d;
        var encontrados = 0;
        foreach (var termino in terminos)
        {
            var mejor = 0d;
            foreach (var (texto, peso) in normalizados)
            {
                if (peso > mejor && texto.Contains(termino, StringComparison.Ordinal))
                {
                    mejor = peso;
                }
            }

            if (mejor > 0)
            {
                total += mejor;
                encontrados++;
            }
        }

        return encontrados == terminos.Count ? total * 1.5 : total;
    }

    public static int PosicionDe(string texto, IReadOnlyList<string> terminos)
    {
        var plano = Normalizar(texto);
        return terminos
            .Select(t => plano.IndexOf(t, StringComparison.Ordinal))
            .Where(i => i >= 0)
            .DefaultIfEmpty(0)
            .Min();
    }

    public static HashSet<string> Identificadores(string? sql)
        => Identificador().Matches(Normalizar(sql))
            .Select(m => m.Value)
            .Where(v => v.Length >= 2 && !PalabrasSql.Contains(v))
            .ToHashSet(StringComparer.Ordinal);

    public static List<string> Nombres(string? texto)
        => NombreCompuesto().Matches(Normalizar((texto ?? string.Empty).Replace("[", string.Empty).Replace("]", string.Empty)))
            .Select(m => m.Value.TrimEnd('.'))
            .Distinct(StringComparer.Ordinal)
            .ToList();

    public static string TablaCorta(string tabla)
    {
        var partes = Normalizar(tabla.Replace("[", string.Empty).Replace("]", string.Empty))
            .Split('.', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var utiles = partes.Length > 2 ? partes[^2..] : partes;
        var nombre = string.Join('.', utiles);
        return nombre.StartsWith("dbo.", StringComparison.Ordinal) ? nombre[4..] : nombre;
    }

    public static double Jaccard(IReadOnlySet<string> a, IReadOnlySet<string> b)
    {
        if (a.Count == 0 || b.Count == 0)
        {
            return 0;
        }

        var comunes = a.Count(b.Contains);
        return (double)comunes / (a.Count + b.Count - comunes);
    }

    [GeneratedRegex(@"[\p{L}\p{N}_.#$]+")]
    private static partial Regex Palabra();

    [GeneratedRegex(@"[a-z_#@][a-z0-9_$#@]*")]
    private static partial Regex Identificador();

    [GeneratedRegex(@"[a-z_#][a-z0-9_$#]*(?:\.[a-z_#][a-z0-9_$#]*){0,3}")]
    private static partial Regex NombreCompuesto();
}
