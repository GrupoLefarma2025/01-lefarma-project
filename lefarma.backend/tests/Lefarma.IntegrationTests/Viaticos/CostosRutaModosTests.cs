using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Lefarma.Tests.Viaticos;

public sealed class CostosRutaModosTests : IClassFixture<DeteccionPrecioSinFrontendTests.ServidorPublicado>
{
    private readonly HttpClient _client;

    public CostosRutaModosTests(DeteccionPrecioSinFrontendTests.ServidorPublicado servidor)
    {
        _client = servidor.CreateClient();
        _client.Timeout = TimeSpan.FromMinutes(3);
    }

    private async Task<string[]> ModosCalculadosAsync(string[]? modos, bool local = false)
    {
        var fecha = DateTime.Today.AddDays(14).ToString("yyyy-MM-dd");
        var respuesta = await _client.PostAsJsonAsync("/api/viaticos/costos-ruta/calcular", new
        {
            opciones = new
            {
                respetarHorarioLaboral = true,
                calcularHoteles = false,
                calcularViajesIntermedios = false,
                compartirViaje = false,
                modos,
            },
            personas = new[]
            {
                new
                {
                    nombre = "Prueba",
                    carro_propio = false,
                    gasolina = "magna",
                    draft = false,
                    lugares = new object[]
                    {
                        new
                        {
                            orden = 1, tipo = "salida", nombre = "Ciudad de México",
                            latitud = 19.4326, longitud = -99.1332,
                            municipio = "Cuauhtémoc", estado = "Ciudad de México",
                        },
                        new
                        {
                            orden = 2, tipo = "taller", nombre = local ? "Coyoacán" : "Monterrey",
                            latitud = local ? 19.3467 : 25.6866, longitud = local ? -99.1617 : -100.3161,
                            municipio = local ? "Coyoacán" : "Monterrey",
                            estado = local ? "Ciudad de México" : "Nuevo León",
                            fecha_inicio_actividad = fecha, hora_inicio_actividad = "16:00",
                        },
                    },
                },
            },
        });

        Assert.Equal(HttpStatusCode.OK, respuesta.StatusCode);
        using var cuerpo = await JsonDocument.ParseAsync(await respuesta.Content.ReadAsStreamAsync());
        return cuerpo.RootElement.GetProperty("data").GetProperty("resultados")[0]
            .GetProperty("tramos")[0].GetProperty("opciones").EnumerateArray()
            .Select(o => o.GetProperty("modo").GetString()!)
            .Distinct()
            .Order()
            .ToArray();
    }

    [Theory]
    [InlineData("avion")]
    [InlineData("bus")]
    [InlineData("renta")]
    public async Task Solo_devuelve_el_tipo_pedido(string modo)
        => Assert.Equal([modo], await ModosCalculadosAsync([modo]));

    [Fact]
    public async Task Combina_los_tipos_pedidos()
        => Assert.Equal(["avion", "renta"], await ModosCalculadosAsync(["avion", "renta"]));

    [Fact]
    public async Task Otros_devuelve_taxi_y_transporte_publico_en_un_tramo_local()
        => Assert.Equal(["publico", "uber"], await ModosCalculadosAsync(["otros"], local: true));

    [Fact]
    public async Task Un_tipo_sin_opciones_en_el_tramo_responde_vacio_sin_error()
        => Assert.Empty(await ModosCalculadosAsync(["otros"]));

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Sin_tipos_calcula_todos_como_antes(bool omitido)
        => Assert.Equal(["avion", "bus", "renta"], await ModosCalculadosAsync(omitido ? null : []));
}
