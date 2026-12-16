using ErrorOr;
using FluentAssertions;
using Lefarma.API.Features.Archivos.Settings;
using Lefarma.API.Features.Sql;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Infrastructure.Files;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Lefarma.IntegrationTests;

public sealed class SqlConexionesColorTests : IDisposable
{
    private sealed class Entorno : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;

        public string ApplicationName { get; set; } = "Lefarma.IntegrationTests";

        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;

        public IFileProvider ContentRootFileProvider { get; set; } = null!;
    }

    private readonly string _carpeta = Path.Combine(Path.GetTempPath(), $"sql-color-{Guid.NewGuid():N}");

    public void Dispose()
    {
        if (Directory.Exists(_carpeta))
        {
            Directory.Delete(_carpeta, recursive: true);
        }
    }

    private SqlConexionesService AbrirDesdeDisco()
    {
        var settings = Options.Create(new ArchivosSettings
        {
            PrivatePath = _carpeta,
            EncryptionKey = Convert.ToBase64String(Enumerable.Range(1, 32).Select(i => (byte)i).ToArray())
        });
        var entorno = new Entorno();
        var configuracion = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["SqlBoveda:Clave"] = Convert.ToBase64String(new byte[32]) })
            .Build();

        return new SqlConexionesService(
            new SqlConexionesArchivo(settings, entorno, new AesFileCipher(settings)),
            new SqlBovedaService(configuracion, entorno, NullLogger<SqlBovedaService>.Instance),
            NullLogger<SqlConexionesService>.Instance);
    }

    private static async Task<SqlConexionResponse> CrearAsync(SqlConexionesService servicio, string nombre, string? proyecto)
    {
        var resultado = await servicio.CrearAsync(new CrearConexionRequest
        {
            Nombre = nombre,
            Servidor = "servidor",
            BaseDatos = nombre,
            Ambiente = "Pruebas",
            Proyecto = proyecto
        }, idUsuario: 7);

        resultado.IsError.Should().BeFalse();
        return resultado.Value;
    }

    private async Task<Dictionary<string, string?>> ColoresEnDiscoAsync()
        => (await AbrirDesdeDisco().ListarAsync(activo: null)).Value.ToDictionary(c => c.Nombre, c => c.ColorProyecto);

    [Fact]
    public async Task Color_EsDeTodoElProyecto_YQuedaGuardadoEnDisco()
    {
        var servicio = AbrirDesdeDisco();
        await CrearAsync(servicio, "Lefarma", "01-lefarma-project");
        await CrearAsync(servicio, "LefarmaDev", " 01-LEFARMA-project ");
        await CrearAsync(servicio, "Artricenter", "core-manager");
        await CrearAsync(servicio, "Suelta", null);

        (await servicio.CambiarColorProyectoAsync(new() { Proyecto = "01-lefarma-project", Color = "#EB6C36" }))
            .IsError.Should().BeFalse();

        (await ColoresEnDiscoAsync()).Should().BeEquivalentTo(new Dictionary<string, string?>
        {
            ["Lefarma"] = "#eb6c36",
            ["LefarmaDev"] = "#eb6c36",
            ["Artricenter"] = null,
            ["Suelta"] = null
        });
        (await CrearAsync(servicio, "LefarmaDev2", "01-lefarma-project")).ColorProyecto.Should().Be("#eb6c36");
    }

    [Fact]
    public async Task Color_SinValor_QuitaElQueTenia()
    {
        var servicio = AbrirDesdeDisco();
        await CrearAsync(servicio, "Lefarma", "lefarma");
        await servicio.CambiarColorProyectoAsync(new() { Proyecto = "lefarma", Color = "#0ea5e9" });

        (await servicio.CambiarColorProyectoAsync(new() { Proyecto = "lefarma", Color = null })).IsError.Should().BeFalse();

        (await ColoresEnDiscoAsync())["Lefarma"].Should().BeNull();
    }

    [Theory]
    [InlineData("lefarma", "rojo", ErrorType.Validation)]
    [InlineData("lefarma", "#12345", ErrorType.Validation)]
    [InlineData("lefarma", "#0ea5e9;x", ErrorType.Validation)]
    [InlineData("  ", "#0ea5e9", ErrorType.Validation)]
    [InlineData("no-existe", "#0ea5e9", ErrorType.NotFound)]
    public async Task Color_DatosInvalidos_NoCambiaNada(string proyecto, string color, ErrorType esperado)
    {
        var servicio = AbrirDesdeDisco();
        await CrearAsync(servicio, "Lefarma", "lefarma");
        await servicio.CambiarColorProyectoAsync(new() { Proyecto = "lefarma", Color = "#10b981" });

        var resultado = await servicio.CambiarColorProyectoAsync(new() { Proyecto = proyecto, Color = color });

        resultado.IsError.Should().BeTrue();
        resultado.FirstError.Type.Should().Be(esperado);
        (await ColoresEnDiscoAsync())["Lefarma"].Should().Be("#10b981");
    }
}
