namespace Lefarma.API.Features.Profile.ApiKeys;

public sealed class CrearApiKeyPersonalRequest
{
    public string Nombre { get; set; } = string.Empty;

    public DateTime? FechaExpiracion { get; set; }
}

public class ApiKeyPersonalResponse
{
    public int IdApiKey { get; set; }

    public string Nombre { get; set; } = string.Empty;

    public string PrefijoLlave { get; set; } = string.Empty;

    public bool Activo { get; set; }

    public bool Vigente { get; set; }

    public DateTime FechaCreacion { get; set; }

    public DateTime? FechaExpiracion { get; set; }

    public DateTime? FechaUltimoUso { get; set; }

    public DateTime? FechaRevocacion { get; set; }
}

public sealed class ApiKeyPersonalCreadaResponse : ApiKeyPersonalResponse
{
    public string Llave { get; set; } = string.Empty;
}

public sealed record ApiKeyPersonalIdentidad(
    int IdApiKey,
    int IdUsuario,
    string Nombre,
    string? Correo,
    string? Dominio,
    IReadOnlyList<string> Roles);
