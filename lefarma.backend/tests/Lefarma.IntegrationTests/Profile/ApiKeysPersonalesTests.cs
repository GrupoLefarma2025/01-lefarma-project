using System.Net;
using System.Net.Http.Json;
using FluentAssertions;
using Lefarma.API.Domain.Entities.Configuracion;
using Lefarma.API.Features.Configuracion;
using Lefarma.API.Features.Profile.ApiKeys;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Services.Identity;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Lefarma.IntegrationTests.Profile;

public sealed class ApiKeysPersonalesTests : IClassFixture<ApiKeysPersonalesTests.Fabrica>
{
    public sealed class Fabrica : WebApplicationFactory<Program>
    {
        private readonly string _baseMemoria = $"api-keys-{Guid.NewGuid():N}";

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.ConfigureTestServices(services =>
            {
                var sobrantes = services
                    .Where(d => d.ServiceType == typeof(ApplicationDbContext)
                                || d.ServiceType == typeof(IHostedService)
                                || (d.ServiceType.IsGenericType
                                    && d.ServiceType.GetGenericArguments().Contains(typeof(ApplicationDbContext))))
                    .ToList();
                foreach (var descriptor in sobrantes)
                {
                    services.Remove(descriptor);
                }

                services.AddDbContext<ApplicationDbContext>(o => o.UseInMemoryDatabase(_baseMemoria));
            });
        }
    }

    private readonly Fabrica _fabrica;

    public ApiKeysPersonalesTests(Fabrica fabrica) => _fabrica = fabrica;

    private async Task<int> IdUsuario6Async()
    {
        using var scope = _fabrica.Services.CreateScope();
        var asokam = scope.ServiceProvider.GetRequiredService<AsokamDbContext>();
        return await asokam.Usuarios.Where(u => u.SamAccountName == "6").Select(u => u.IdUsuario).SingleAsync();
    }

    private async Task<(string Llave, int IdApiKey)> CrearLlaveAsync(int idUsuario, DateTime? expiracion = null)
    {
        using var scope = _fabrica.Services.CreateScope();
        var servicio = scope.ServiceProvider.GetRequiredService<IApiKeysPersonalesService>();
        var creada = await servicio.CrearAsync(idUsuario, new CrearApiKeyPersonalRequest
        {
            Nombre = $"prueba {Guid.NewGuid():N}",
            FechaExpiracion = expiracion
        });
        creada.IsError.Should().BeFalse(creada.IsError ? creada.FirstError.Description : "");
        creada.Value.Llave.Should().StartWith(ApiKeysPersonalesLlaves.Prefijo);
        return (creada.Value.Llave, creada.Value.IdApiKey);
    }

    private HttpClient ClienteCon(string? llave)
    {
        var cliente = _fabrica.CreateClient();
        if (llave is not null)
        {
            cliente.DefaultRequestHeaders.Add(ApiKeysPersonalesLlaves.Encabezado, llave);
        }

        return cliente;
    }

    [Fact]
    public async Task SinLlave_Responde401()
    {
        var respuesta = await ClienteCon(null).GetAsync("/api/profile/api-keys");

        respuesta.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task LlaveValida_EntraComoSuDueno_YNoGuardaLaLlaveEnClaro()
    {
        var idUsuario = await IdUsuario6Async();
        var (llave, idApiKey) = await CrearLlaveAsync(idUsuario);

        var respuesta = await ClienteCon(llave).GetAsync("/api/profile/api-keys");

        respuesta.StatusCode.Should().Be(HttpStatusCode.OK);
        var cuerpo = await respuesta.Content.ReadAsStringAsync();
        cuerpo.Should().Contain($"\"idApiKey\":{idApiKey}");
        cuerpo.Should().NotContain(llave);

        using var scope = _fabrica.Services.CreateScope();
        var guardada = await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>()
            .ApiKeysPersonales.SingleAsync(k => k.IdApiKey == idApiKey);
        guardada.IdUsuario.Should().Be(idUsuario);
        guardada.HashLlave.Should().Be(IntegracionLlaves.CalcularHash(llave));
        guardada.FechaUltimoUso.Should().NotBeNull();
    }

    [Fact]
    public async Task LlaveValida_RespetaLosPermisosRealesDelUsuario()
    {
        var idUsuario = await IdUsuario6Async();
        var (llave, _) = await CrearLlaveAsync(idUsuario);
        using var scope = _fabrica.Services.CreateScope();
        var permisos = await scope.ServiceProvider.GetRequiredService<UserPermissionService>().GetPermissionsAsync(idUsuario);

        var respuesta = await ClienteCon(llave).GetAsync("/api/sql/conexiones");

        respuesta.StatusCode.Should().Be(permisos.Contains("sql.ver") ? HttpStatusCode.OK : HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task UnaLlave_NoPuedeCrearOtraLlave()
    {
        var (llave, _) = await CrearLlaveAsync(await IdUsuario6Async());

        var respuesta = await ClienteCon(llave).PostAsJsonAsync("/api/profile/api-keys", new { nombre = "otra" });

        respuesta.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task LlaveRevocada_Responde401_AunqueYaSeHayaUsado()
    {
        var idUsuario = await IdUsuario6Async();
        var (llave, idApiKey) = await CrearLlaveAsync(idUsuario);
        (await ClienteCon(llave).GetAsync("/api/profile/api-keys")).StatusCode.Should().Be(HttpStatusCode.OK);

        using (var scope = _fabrica.Services.CreateScope())
        {
            var revocada = await scope.ServiceProvider.GetRequiredService<IApiKeysPersonalesService>()
                .RevocarAsync(idUsuario, idApiKey);
            revocada.IsError.Should().BeFalse();
        }

        (await ClienteCon(llave).GetAsync("/api/profile/api-keys")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task OtroUsuario_NoPuedeRevocarLaLlaveAjena()
    {
        var idUsuario = await IdUsuario6Async();
        var (llave, idApiKey) = await CrearLlaveAsync(idUsuario);

        using (var scope = _fabrica.Services.CreateScope())
        {
            var intento = await scope.ServiceProvider.GetRequiredService<IApiKeysPersonalesService>()
                .RevocarAsync(idUsuario + 100000, idApiKey);
            intento.IsError.Should().BeTrue();
        }

        (await ClienteCon(llave).GetAsync("/api/profile/api-keys")).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task LlaveExpirada_Responde401()
    {
        var idUsuario = await IdUsuario6Async();
        var llave = ApiKeysPersonalesLlaves.Generar();
        using (var scope = _fabrica.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            db.ApiKeysPersonales.Add(new ApiKeyPersonal
            {
                IdUsuario = idUsuario,
                Nombre = "expirada",
                PrefijoLlave = IntegracionLlaves.ObtenerPrefijoVisible(llave),
                HashLlave = IntegracionLlaves.CalcularHash(llave),
                Activo = true,
                FechaCreacion = DateTime.UtcNow.AddDays(-2),
                FechaExpiracion = DateTime.UtcNow.AddMinutes(-1)
            });
            await db.SaveChangesAsync();
        }

        (await ClienteCon(llave).GetAsync("/api/profile/api-keys")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task LlaveDesconocida_Responde401()
    {
        var respuesta = await ClienteCon(ApiKeysPersonalesLlaves.Generar()).GetAsync("/api/profile/api-keys");

        respuesta.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task ExpiracionEnElPasado_EsErrorDeValidacion()
    {
        using var scope = _fabrica.Services.CreateScope();
        var resultado = await scope.ServiceProvider.GetRequiredService<IApiKeysPersonalesService>()
            .CrearAsync(await IdUsuario6Async(), new CrearApiKeyPersonalRequest
            {
                Nombre = "pasada",
                FechaExpiracion = DateTime.UtcNow.AddHours(-1)
            });

        resultado.IsError.Should().BeTrue();
    }
}
