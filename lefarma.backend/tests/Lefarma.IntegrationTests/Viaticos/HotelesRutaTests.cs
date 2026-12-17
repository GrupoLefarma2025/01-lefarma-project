using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;

namespace Lefarma.Tests.Viaticos;

public sealed class HotelesRutaTests : IClassFixture<HotelesRutaTests.ServidorConFirecrawl>
{
    public sealed class ServidorConFirecrawl : DeteccionPrecioSinFrontendTests.ServidorPublicado
    {
        protected override bool ConFirecrawl => true;

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Development");
            base.ConfigureWebHost(builder);
        }
    }

    private readonly HttpClient _client;

    public HotelesRutaTests(ServidorConFirecrawl servidor)
    {
        _client = servidor.CreateClient();
        _client.Timeout = TimeSpan.FromMinutes(3);
    }

    [Theory]
    [InlineData("San Felipe", "Guanajuato", 21.4775, -101.2153, 8)]
    [InlineData("Cuernavaca", "Morelos", 18.9242, -99.2216, 8)]
    [InlineData("Aguascalientes", "Aguascalientes", 21.8853, -102.2916, 8)]
    public async Task El_destino_trae_varios_hoteles_reales_ademas_de_la_referencia(
        string municipio, string estado, double latitud, double longitud, int minimo)
    {
        var dia = DateTime.Today.AddDays(14);
        var respuesta = await _client.PostAsJsonAsync("/api/viaticos/costos-ruta/calcular", new
        {
            opciones = new
            {
                respetarHorarioLaboral = true, calcularHoteles = true,
                calcularViajesIntermedios = false, compartirViaje = false, modos = new[] { "auto" },
            },
            personas = new[]
            {
                new
                {
                    nombre = "Prueba", carro_propio = true, gasolina = "magna", draft = false,
                    lugares = new object[]
                    {
                        new
                        {
                            orden = 1, tipo = "salida", nombre = "Origen",
                            latitud = 19.4326, longitud = -99.1332,
                            fecha_salida = dia.AddDays(-1).ToString("yyyy-MM-dd"), hora_salida = "14:00",
                        },
                        new
                        {
                            orden = 2, tipo = "hotel", nombre = $"Hotel cerca de {municipio}",
                            latitud, longitud,
                            municipio, estado,
                            fecha_llegada = dia.AddDays(-1).ToString("yyyy-MM-dd"), hora_llegada = "20:00",
                            fecha_salida = dia.ToString("yyyy-MM-dd"), hora_salida = "08:00",
                        },
                        new
                        {
                            orden = 3, tipo = "taller", nombre = municipio,
                            latitud, longitud,
                            municipio, estado,
                            fecha_inicio_actividad = dia.ToString("yyyy-MM-dd"), hora_inicio_actividad = "09:00",
                        },
                    },
                },
            },
        });
        Assert.Equal(HttpStatusCode.OK, respuesta.StatusCode);
        using var doc = await JsonDocument.ParseAsync(await respuesta.Content.ReadAsStreamAsync());
        var hoteles = doc.RootElement.GetProperty("data").GetProperty("resultados")[0]
            .GetProperty("hotelesPropuestos").EnumerateArray().ToList();
        var reales = hoteles
            .Where(h => h.GetProperty("fuente").GetString() != "seed tabulador SHCP")
            .ToList();

        Assert.True(reales.Count >= minimo,
            $"Se esperaban al menos {minimo} hoteles reales; llegaron {reales.Count}: "
            + string.Join(", ", hoteles.Select(h => h.GetProperty("nombre").GetString())));
        var deGoogleConCoordenadas = reales
            .Where(h => h.GetProperty("fuente").GetString() == "Google Hotels"
                && (Math.Abs(h.GetProperty("latitud").GetDouble()) > 1
                    || Math.Abs(h.GetProperty("longitud").GetDouble()) > 1))
            .ToList();
        Assert.True(deGoogleConCoordenadas.Count >= 3,
            "Los hoteles de Google deben traer coordenadas para dibujarse en el mapa; "
            + $"solo {deGoogleConCoordenadas.Count} de {reales.Count} las tienen.");
        Assert.Contains(reales, h =>
            (h.GetProperty("nombre").GetString() ?? string.Empty).Contains("Hotel", StringComparison.OrdinalIgnoreCase));
    }
}
