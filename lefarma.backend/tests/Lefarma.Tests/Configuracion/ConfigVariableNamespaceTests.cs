using Lefarma.API.Domain.Entities.Configuracion;
using Lefarma.API.Features.Auth;
using Lefarma.API.Features.Configuracion;
using Lefarma.API.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace Lefarma.Tests.Configuracion;

public sealed class ConfigVariableNamespaceTests
{
    [Theory]
    [InlineData("global", "global")]
    [InlineData("smtp.host", "smtp")]
    [InlineData("configuracion.smtp.host", "smtp")]
    [InlineData("a.b.c.d", "b")]
    public void DeClave_DevuelveElSegmentoEsperado(string clave, string esperado)
    {
        var variable = new ConfigVariable { Clave = clave };

        var namespaceVariable = ConfigVariableNamespace.DeClave.Compile()(variable);

        Assert.Equal(esperado, namespaceVariable);
    }

    [Fact]
    public async Task ListarNamespacesAsync_DevuelveValoresDistintosOrdenados()
    {
        using var contexto = new ApplicationDbContext(
            new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseInMemoryDatabase($"namespaces-{Guid.NewGuid()}")
                .Options);

        contexto.ConfigVariables.AddRange(
            Variable(1, "global"),
            Variable(2, "smtp.host"),
            Variable(3, "smtp.puerto"),
            Variable(4, "configuracion.correo.host"),
            Variable(5, "configuracion.correo.puerto"));
        await contexto.SaveChangesAsync();

        var servicio = new ConfiguracionService(
            contexto,
            Mock.Of<IConfiguracionRuntimeService>(),
            Mock.Of<ISseService>(),
            NullLogger<ConfiguracionService>.Instance);

        var resultado = await servicio.ListarNamespacesAsync();

        Assert.False(resultado.IsError);
        Assert.Equal(["correo", "global", "smtp"], resultado.Value.ToArray());
    }

    private static ConfigVariable Variable(long id, string clave) => new()
    {
        IdVariable = id,
        Clave = clave,
        Nombre = clave,
        TipoDato = "string",
        ValorJson = "\"valor\"",
        DisponibleBackend = true,
        DisponibleFrontend = true,
        DisponibleSql = false,
        DisponibleIntegraciones = false,
        Activo = true,
        Version = 1,
        FechaCreacion = new DateTime(2026, 1, 1, 8, 0, 0, DateTimeKind.Utc),
        FechaModificacion = new DateTime(2026, 1, 1, 8, 0, 0, DateTimeKind.Utc)
    };
}
