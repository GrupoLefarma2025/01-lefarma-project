using System.Security.Cryptography;

namespace Lefarma.API.Features.Profile.ApiKeys;

public static class ApiKeysPersonalesLlaves
{
    public const string Prefijo = "lfk_";

    public const string Encabezado = "X-API-Key";

    public const string ClaimIdApiKey = "api_key_id";

    public static string Generar()
    {
        var base64Url = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');

        return $"{Prefijo}{base64Url}";
    }

    public static bool EsPersonal(string? llave)
        => !string.IsNullOrWhiteSpace(llave) && llave.Trim().StartsWith(Prefijo, StringComparison.Ordinal);
}
