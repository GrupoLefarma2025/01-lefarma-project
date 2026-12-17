using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.Json;
using Lefarma.API.Features.Viaticos;
using Lefarma.API.Shared.Constants;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Lefarma.Tests.Viaticos;

public sealed class DeteccionPrecioSinFrontendTests : IClassFixture<DeteccionPrecioSinFrontendTests.ServidorPublicado>
{
    private sealed class SolicitanteAuthHandler(
        IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        public const string Esquema = "SolicitanteViaticos";

        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            var identidad = new ClaimsIdentity(
                [
                    new Claim(ClaimTypes.NameIdentifier, "9001"),
                    new Claim("permission", Permissions.Viaticos.Solicitar),
                ],
                Esquema);
            return Task.FromResult(AuthenticateResult.Success(
                new AuthenticationTicket(new ClaimsPrincipal(identidad), Esquema)));
        }
    }

    public class ServidorPublicado : WebApplicationFactory<Program>
    {
        public string Raiz { get; } = Path.Combine(Path.GetTempPath(), $"lefarma-publicado-{Guid.NewGuid():N}");

        protected virtual bool ConFirecrawl => false;

        public ServidorPublicado()
        {
            Directory.CreateDirectory(Path.Combine(Raiz, "wwwroot", "media", "help"));
            foreach (var archivo in Directory.GetFiles(CarpetaApi(), "appsettings*.json"))
                File.Copy(archivo, Path.Combine(Raiz, Path.GetFileName(archivo)));
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseContentRoot(Raiz);
            builder.UseWebRoot(Path.Combine(Raiz, "wwwroot"));
            builder.ConfigureTestServices(servicios =>
            {
                servicios.RemoveAll<IHostedService>();
                servicios.AddAuthentication(o =>
                    {
                        o.DefaultScheme = SolicitanteAuthHandler.Esquema;
                        o.DefaultChallengeScheme = SolicitanteAuthHandler.Esquema;
                    })
                    .AddScheme<AuthenticationSchemeOptions, SolicitanteAuthHandler>(
                        SolicitanteAuthHandler.Esquema, _ => { });
                if (!ConFirecrawl)
                {
                    servicios.PostConfigure<DeteccionPrecioSettings>(o =>
                    {
                        o.ScriptPath = "";
                        o.FirecrawlBaseUrl = "";
                    });
                }
            });
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            try { Directory.Delete(Raiz, recursive: true); } catch (IOException) { }
        }

        private static string CarpetaApi()
        {
            var carpeta = new DirectoryInfo(AppContext.BaseDirectory);
            while (carpeta is not null)
            {
                var candidata = Path.Combine(carpeta.FullName, "src", "Lefarma.API");
                if (Directory.Exists(candidata)) return candidata;
                carpeta = carpeta.Parent;
            }
            throw new DirectoryNotFoundException("No se encontró src/Lefarma.API.");
        }
    }

    private readonly HttpClient _client;

    public DeteccionPrecioSinFrontendTests(ServidorPublicado servidor) => _client = servidor.CreateClient();

    [Theory]
    [InlineData("vuelo", "Vuelo (estimado)", "https://www.kayak.com.mx/flights/MEX-REX/2026-12-18")]
    [InlineData("vuelo", "Aeroméxico", "https://www.kayak.com.mx/flights/MEX-REX/2026-12-18")]
    [InlineData("autobus", "ADO", "https://www.clickbus.com.mx/es/buscar/mexico/reynosa")]
    public async Task Vista_previa_responde_200_con_aviso_claro_cuando_el_servidor_no_tiene_lefarma_frontend(
        string tipo, string linea, string url)
    {
        var respuesta = await _client.PostAsJsonAsync("/api/viaticos/opciones/detectar-precio", new
        {
            tipo,
            linea,
            url_compra = url,
            salida = "06:00",
            llegada = "07:30",
            capturar = false,
        });

        Assert.Equal(HttpStatusCode.OK, respuesta.StatusCode);
        using var cuerpo = await JsonDocument.ParseAsync(await respuesta.Content.ReadAsStreamAsync());
        var data = cuerpo.RootElement.GetProperty("data");
        Assert.False(data.GetProperty("detectado").GetBoolean());
        var motivo = data.GetProperty("motivo").GetString();
        Assert.Contains("precio estimado", motivo);
        Assert.DoesNotContain("Playwright", motivo);
        Assert.DoesNotContain("Firecrawl", motivo);
    }

    [Fact]
    public async Task Vista_previa_avisa_que_la_fecha_del_viaje_ya_paso()
    {
        var respuesta = await _client.PostAsJsonAsync("/api/viaticos/opciones/detectar-precio", new
        {
            tipo = "vuelo",
            linea = "Vuelo (estimado)",
            url_compra = "https://www.kayak.com.mx/flights/MEX-MTY/2026-11-11?sort=bestflight_a&fs=cabin=e",
            capturar = false,
        });

        Assert.Equal(HttpStatusCode.OK, respuesta.StatusCode);
        using var cuerpo = await JsonDocument.ParseAsync(await respuesta.Content.ReadAsStreamAsync());
        var data = cuerpo.RootElement.GetProperty("data");
        Assert.False(data.GetProperty("detectado").GetBoolean());
        Assert.Contains("11/11/2026", data.GetProperty("motivo").GetString());
        Assert.Contains("ya pasó", data.GetProperty("motivo").GetString());
    }

    [Fact]
    public async Task Consultar_una_captura_inexistente_no_devuelve_500()
    {
        var respuesta = await _client.GetAsync("/api/viaticos/capturas/no-existe.png");

        Assert.Equal(HttpStatusCode.NotFound, respuesta.StatusCode);
    }
}
