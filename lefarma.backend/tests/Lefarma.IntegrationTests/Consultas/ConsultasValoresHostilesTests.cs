using ErrorOr;
using Lefarma.API.Shared.Consultas;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Lefarma.IntegrationTests.Consultas;

/// <summary>
/// Valores hostiles contra el motor de consultas y la base real (solo lectura). Salen de la
/// revisión adversarial del 02-dic-2026: textos enormes, números y páginas que desbordan daban
/// excepción (HTTP 500) en vez de un error de validación, y la búsqueda con emoji o caracteres
/// de control devolvía todos los registros y distinguía acentos.
/// </summary>
public sealed class ConsultasValoresHostilesTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public ConsultasValoresHostilesTests(WebApplicationFactory<Program> factory) => _factory = factory;

    [Fact]
    public async Task BusquedaDeMilesDeCaracteres_EsErrorDeValidacion()
    {
        var resultado = await Ejecutar("catalogos.proveedores", new ConsultaRequest { Buscar = new string('a', 5000) });

        AssertValidacion(resultado, "buscar");
    }

    [Fact]
    public async Task FiltroContainsDeMilesDeCaracteres_EsErrorDeValidacion()
    {
        var resultado = await Ejecutar("catalogos.proveedores", new ConsultaRequest
        {
            Filtros = [new FiltroConsulta { Campo = "razonSocial", Op = "contains", Valor = new string('a', 5000) }]
        });

        AssertValidacion(resultado, "filtros");
    }

    [Fact]
    public async Task PaginaQueDesbordaElDesplazamiento_EsErrorDeValidacion()
    {
        var resultado = await Ejecutar("catalogos.proveedores", new ConsultaRequest { Pagina = int.MaxValue, Tamano = 500 });

        AssertValidacion(resultado, "pagina");
    }

    [Theory]
    [InlineData("catalogos.centros-costo", "limitePresupuesto", 1e17)]
    [InlineData("catalogos.tipos-impuesto", "tasa", 1e20)]
    public async Task NumeroFueraDeRangoDeLaColumna_EsErrorDeValidacion(string fuente, string campo, double valor)
    {
        var resultado = await Ejecutar(fuente, new ConsultaRequest
        {
            Filtros = [new FiltroConsulta { Campo = campo, Op = "gte", Valor = valor }]
        });

        AssertValidacion(resultado, "filtros");
    }

    [Theory]
    [InlineData("😀")]
    [InlineData("\u0000")]
    [InlineData("�")]
    public async Task BusquedaSinTextoBuscable_NoDevuelveTodosLosRegistros(string texto)
    {
        var resultado = await Ejecutar("catalogos.proveedores", new ConsultaRequest { Buscar = texto });

        Assert.False(resultado.IsError, resultado.IsError ? resultado.FirstError.Description : string.Empty);
        Assert.Equal(0, resultado.Value.TotalCount);
    }

    [Theory]
    [InlineData("catalogos.proveedores")]
    [InlineData("catalogos.sucursales")]
    public async Task Busqueda_NoDistingueAcentos(string fuente)
    {
        var sinAcento = await Ejecutar(fuente, new ConsultaRequest { Buscar = "Mexico" });
        var conAcento = await Ejecutar(fuente, new ConsultaRequest { Buscar = "México" });

        Assert.False(sinAcento.IsError || conAcento.IsError);
        Assert.Equal(sinAcento.Value.TotalCount, conAcento.Value.TotalCount);
    }

    [Fact]
    public async Task FiltroInConMilesDeValores_RespondeSinTumbarElProceso()
    {
        var resultado = await Ejecutar("catalogos.proveedores", new ConsultaRequest
        {
            Filtros = [new FiltroConsulta { Campo = "idProveedor", Op = "in", Valor = Enumerable.Range(1, 3000).Cast<object?>().ToList() }]
        });

        Assert.False(resultado.IsError, resultado.IsError ? resultado.FirstError.Description : string.Empty);
    }

    [Fact]
    public async Task FiltrosInQueSuperanElLimiteDeParametrosDeSqlServer_Responden()
    {
        var valores = Enumerable.Range(1, 1100).Cast<object?>().ToList();
        var resultado = await Ejecutar("catalogos.proveedores", new ConsultaRequest
        {
            Filtros =
            [
                new FiltroConsulta { Campo = "idProveedor", Op = "in", Valor = valores },
                new FiltroConsulta { Campo = "estatus", Op = "in", Valor = valores }
            ]
        });

        Assert.False(resultado.IsError, resultado.IsError ? resultado.FirstError.Description : string.Empty);
    }

    [Theory]
    [InlineData("in")]
    [InlineData("eq")]
    public async Task DecimalQueNoCabeEnLaColumna_EsErrorDeValidacion(string op)
    {
        const string decimalMaximo = "79228162514264337593543950335";
        var resultado = await Ejecutar("catalogos.centros-costo", new ConsultaRequest
        {
            Filtros = [new FiltroConsulta { Campo = "limitePresupuesto", Op = op, Valor = op == "in" ? new List<object?> { decimalMaximo } : decimalMaximo }]
        });

        AssertValidacion(resultado, "filtros");
    }

    private async Task<ErrorOr<ConsultaResultado>> Ejecutar(string clave, ConsultaRequest request)
    {
        using var scope = _factory.Services.CreateScope();
        var fuente = scope.ServiceProvider.GetServices<IFuenteConsulta>().Single(f => f.Clave == clave);
        var permisos = new HashSet<string>(StringComparer.Ordinal) { fuente.PermisoLectura };
        try
        {
            return await fuente.EjecutarAsync(request, permisos);
        }
        catch (Exception ex)
        {
            // Una excepción aquí es un HTTP 500 para la persona: siempre es fallo.
            throw new Xunit.Sdk.XunitException($"{clave}: excepción {ex.GetType().Name}: {ex.Message}");
        }
    }

    private static void AssertValidacion(ErrorOr<ConsultaResultado> resultado, string campo)
    {
        Assert.True(resultado.IsError, "Se esperaba un error de validación y la consulta respondió datos.");
        Assert.Equal(ErrorType.Validation, resultado.FirstError.Type);
        Assert.Contains(campo, resultado.FirstError.Code, StringComparison.OrdinalIgnoreCase);
    }
}
