using System.Reflection;
using Lefarma.API.Shared.Consultas;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Lefarma.IntegrationTests.Consultas;

/// <summary>
/// Ejecuta cada fuente de catálogo contra la base real del ambiente (solo lectura): consulta,
/// búsqueda, orden por cada columna ordenable y un filtro por cada columna filtrable. Así se
/// detecta cualquier columna que EF no pueda traducir a SQL antes de que la vea una persona.
/// </summary>
public sealed class CatalogosFuentesTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public CatalogosFuentesTests(WebApplicationFactory<Program> factory) => _factory = factory;

    public static TheoryData<string> Fuentes =>
    [
        "catalogos.empresas",
        "catalogos.sucursales",
        "catalogos.areas",
        "catalogos.tipos-gasto",
        "catalogos.medidas",
        "catalogos.unidades-medida",
        "catalogos.formas-pago",
        "catalogos.tipos-impuesto",
        "catalogos.centros-costo",
        "catalogos.cuentas-contables",
        "catalogos.estatus-orden",
        "catalogos.proveedores",
        "catalogos.regimenes-fiscales",
        "configuracion.cache-usuarios",
    ];

    [Theory]
    [MemberData(nameof(Fuentes))]
    public async Task Fuente_ConsultaBuscaOrdenaYFiltraContraLaBaseReal(string clave)
    {
        using var scope = _factory.Services.CreateScope();
        var fuente = scope.ServiceProvider.GetServices<IFuenteConsulta>().Single(f => f.Clave == clave);
        var permisos = PermisosDe(fuente);

        Assert.Contains(fuente.PermisoLectura, permisos);
        await Ejecutar(fuente, permisos, new ConsultaRequest { Pagina = 1, Tamano = 5 }, "consulta inicial");
        await Ejecutar(fuente, permisos, new ConsultaRequest { Buscar = "a", Tamano = 5 }, "búsqueda");

        foreach (var columna in fuente.Esquema.Columnas.Where(c => c.Ordenable))
        {
            await Ejecutar(fuente, permisos, new ConsultaRequest
            {
                Orden = [new OrdenConsulta { Campo = columna.Id, Desc = true }],
                Tamano = 1
            }, $"orden por {columna.Id}");
        }

        foreach (var columna in fuente.Esquema.Columnas.Where(c => c.Filtrable))
        {
            await Ejecutar(fuente, permisos, new ConsultaRequest
            {
                Filtros = [FiltroDePrueba(columna)],
                Tamano = 1
            }, $"filtro por {columna.Id}");
        }
    }

    private static async Task Ejecutar(
        IFuenteConsulta fuente,
        IReadOnlySet<string> permisos,
        ConsultaRequest request,
        string caso)
    {
        ErrorOr.ErrorOr<ConsultaResultado> resultado;
        try
        {
            resultado = await fuente.EjecutarAsync(request, permisos);
        }
        catch (Exception ex)
        {
            throw new Xunit.Sdk.XunitException($"{fuente.Clave} · {caso}: {ex.Message}");
        }

        Assert.False(
            resultado.IsError,
            $"{fuente.Clave} · {caso}: {(resultado.IsError ? resultado.FirstError.Description : string.Empty)}");
    }

    private static FiltroConsulta FiltroDePrueba(ColumnaEsquema columna) => columna.Tipo switch
    {
        TiposColumnaConsulta.Booleano => new FiltroConsulta { Campo = columna.Id, Op = "eq", Valor = true },
        TiposColumnaConsulta.Numero or TiposColumnaConsulta.Moneda =>
            new FiltroConsulta { Campo = columna.Id, Op = "gte", Valor = 0 },
        TiposColumnaConsulta.Fecha or TiposColumnaConsulta.FechaHora =>
            new FiltroConsulta { Campo = columna.Id, Op = "gte", Valor = "2000-01-01" },
        _ => new FiltroConsulta { Campo = columna.Id, Op = "contains", Valor = "a" }
    };

    /// <summary>Lectura y todas las acciones: las constantes <c>Permiso*</c> de la fuente.</summary>
    private static HashSet<string> PermisosDe(IFuenteConsulta fuente)
    {
        var permisos = fuente.GetType()
            .GetFields(BindingFlags.Public | BindingFlags.Static | BindingFlags.FlattenHierarchy)
            .Where(f => f.IsLiteral && f.FieldType == typeof(string) && f.Name.StartsWith("Permiso", StringComparison.Ordinal))
            .Select(f => (string)f.GetRawConstantValue()!)
            .ToHashSet(StringComparer.Ordinal);
        permisos.Add(fuente.PermisoLectura);
        return permisos;
    }
}
