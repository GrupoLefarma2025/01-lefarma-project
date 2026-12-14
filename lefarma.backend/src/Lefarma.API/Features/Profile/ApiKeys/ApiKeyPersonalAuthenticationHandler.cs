using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Lefarma.API.Features.Profile.ApiKeys;

public sealed class ApiKeyPersonalAuthenticationHandler : AuthenticationHandler<AuthenticationSchemeOptions>
{
    public const string Esquema = "ApiKeyPersonal";

    public const string EsquemaSeleccion = "JwtOApiKeyPersonal";

    public ApiKeyPersonalAuthenticationHandler(
        IOptionsMonitor<AuthenticationSchemeOptions> options,
        ILoggerFactory logger,
        UrlEncoder encoder)
        : base(options, logger, encoder)
    {
    }

    public static string ElegirEsquema(HttpContext context, string esquemaPorDefecto)
        => ApiKeysPersonalesLlaves.EsPersonal(context.Request.Headers[ApiKeysPersonalesLlaves.Encabezado].FirstOrDefault())
            ? Esquema
            : esquemaPorDefecto;

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var llave = Request.Headers[ApiKeysPersonalesLlaves.Encabezado].FirstOrDefault();
        if (!ApiKeysPersonalesLlaves.EsPersonal(llave))
        {
            return AuthenticateResult.NoResult();
        }

        var servicio = Context.RequestServices.GetRequiredService<IApiKeysPersonalesService>();
        var identidad = await servicio.AutenticarAsync(llave!.Trim(), Context.RequestAborted);
        if (identidad is null)
        {
            return AuthenticateResult.Fail("La API key no es válida, expiró o fue revocada.");
        }

        var idUsuario = identidad.IdUsuario.ToString();
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, idUsuario),
            new("sub", idUsuario),
            new(ClaimTypes.Name, identidad.Nombre),
            new(ApiKeysPersonalesLlaves.ClaimIdApiKey, identidad.IdApiKey.ToString())
        };

        if (!string.IsNullOrWhiteSpace(identidad.Correo))
        {
            claims.Add(new Claim(ClaimTypes.Email, identidad.Correo));
        }

        if (!string.IsNullOrWhiteSpace(identidad.Dominio))
        {
            claims.Add(new Claim("domain", identidad.Dominio));
        }

        claims.AddRange(identidad.Roles.Select(rol => new Claim(ClaimTypes.Role, rol)));

        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, Esquema));
        return AuthenticateResult.Success(new AuthenticationTicket(principal, Esquema));
    }
}
