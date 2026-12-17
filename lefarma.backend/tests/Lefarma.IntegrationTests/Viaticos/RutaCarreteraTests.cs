using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Lefarma.Tests.Viaticos;

public sealed class RutaCarreteraTests : IClassFixture<DeteccionPrecioSinFrontendTests.ServidorPublicado>
{
    private static readonly object Cdmx = new { lat = 19.4326, lng = -99.1332 };
    private static readonly object Cuernavaca = new { lat = 18.9242, lng = -99.2216 };
    private static readonly object Acapulco = new { lat = 16.8531, lng = -99.8237 };

    private readonly HttpClient _client;

    public RutaCarreteraTests(DeteccionPrecioSinFrontendTests.ServidorPublicado servidor)
    {
        _client = servidor.CreateClient();
        _client.Timeout = TimeSpan.FromMinutes(3);
    }

    private async Task<JsonElement> DatosAsync(string ruta, object cuerpo)
    {
        var respuesta = await _client.PostAsJsonAsync(ruta, cuerpo);
        Assert.Equal(HttpStatusCode.OK, respuesta.StatusCode);
        using var doc = await JsonDocument.ParseAsync(await respuesta.Content.ReadAsStreamAsync());
        return doc.RootElement.GetProperty("data").Clone();
    }

    [Fact]
    public async Task El_trazo_sigue_la_carretera_y_pasa_por_todos_los_puntos_de_ida_y_vuelta()
    {
        var datos = await DatosAsync("/api/viaticos/costos-ruta/trazo",
            new { puntos = new[] { Cdmx, Cuernavaca, Acapulco, Cdmx } });

        var tramos = datos.GetProperty("tramos").EnumerateArray().ToList();
        Assert.Equal(3, tramos.Count);
        Assert.All(tramos, t =>
        {
            Assert.False(t.GetProperty("estimado").GetBoolean());
            Assert.InRange(t.GetProperty("puntos").GetArrayLength(), 100, 1200);
        });
        for (var i = 1; i < tramos.Count; i++)
        {
            var fin = tramos[i - 1].GetProperty("puntos").EnumerateArray().Last();
            var inicio = tramos[i].GetProperty("puntos").EnumerateArray().First();
            Assert.Equal(fin[0].GetDouble(), inicio[0].GetDouble(), 2);
            Assert.Equal(fin[1].GetDouble(), inicio[1].GetDouble(), 2);
        }
    }

    [Theory]
    [InlineData("""{"puntos":[{"lat":19.4,"lng":-99.1}]}""")]
    [InlineData("""{"puntos":[{"lat":19.4,"lng":-99.1},{"lat":0,"lng":0}]}""")]
    [InlineData("""{"puntos":[{"lat":19.4,"lng":-99.1},{"lat":190,"lng":-99}]}""")]
    [InlineData("""{"puntos":[]}""")]
    public async Task El_trazo_rechaza_puntos_invalidos(string cuerpo)
    {
        var respuesta = await _client.PostAsync("/api/viaticos/costos-ruta/trazo",
            new StringContent(cuerpo, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, respuesta.StatusCode);
    }

    [Theory]
    [InlineData("Palo Blanco", 17.4238, -99.4669)]
    [InlineData("Tlalpan", 19.2425, -99.1488)]
    public async Task La_caseta_se_ubica_por_nombre_en_su_lugar_real(string nombre, double lat, double lng)
    {
        var datos = await DatosAsync("/api/viaticos/costos-ruta/casetas/ubicacion",
            new { nombre, km = nombre == "Tlalpan" ? 25 : 290, kmTotal = 380, origen = Cdmx, destino = Acapulco });

        Assert.False(datos.GetProperty("aproximada").GetBoolean());
        Assert.Equal(lat, datos.GetProperty("lat").GetDouble(), 1);
        Assert.Equal(lng, datos.GetProperty("lng").GetDouble(), 1);
    }

    [Fact]
    public async Task Una_caseta_que_no_existe_se_marca_como_aproximada()
    {
        var datos = await DatosAsync("/api/viaticos/costos-ruta/casetas/ubicacion",
            new { nombre = "Zzyzx inventada", km = 200, kmTotal = 380, origen = Cdmx, destino = Acapulco });

        Assert.True(datos.GetProperty("aproximada").GetBoolean());
        Assert.InRange(datos.GetProperty("lat").GetDouble(), 16.8, 19.5);
    }

    [Theory]
    [InlineData("Benito Juárez", "Ciudad de México", "Acapulco de Juárez", "Guerrero")]
    [InlineData("Cuauhtémoc", "Ciudad de México", "Querétaro", "Querétaro")]
    public async Task Carro_propio_trae_casetas_con_su_costo_aunque_la_alcaldia_no_este_en_la_sct(
        string municipio, string estado, string municipioDestino, string estadoDestino)
    {
        var acapulco = estadoDestino == "Guerrero";
        var fecha = DateTime.Today.AddDays(14).ToString("yyyy-MM-dd");
        var datos = await DatosAsync("/api/viaticos/costos-ruta/calcular", new
        {
            opciones = new
            {
                respetarHorarioLaboral = true, calcularHoteles = false,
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
                            latitud = 19.4326, longitud = -99.1332, municipio, estado,
                        },
                        new
                        {
                            orden = 2, tipo = "taller", nombre = "Destino",
                            latitud = acapulco ? 16.8531 : 20.5888, longitud = acapulco ? -99.8237 : -100.3899,
                            municipio = municipioDestino, estado = estadoDestino,
                            fecha_inicio_actividad = fecha, hora_inicio_actividad = "16:00",
                        },
                    },
                },
            },
        });

        var resultado = datos.GetProperty("resultados")[0];
        var disponibilidad = resultado.GetProperty("casetasDisponibilidad")[0];
        var casetas = resultado.GetProperty("casetas").EnumerateArray().ToList();
        Assert.Equal("disponible", disponibilidad.GetProperty("estado").GetString());
        Assert.NotEmpty(casetas);
        Assert.Equal(disponibilidad.GetProperty("peajeTotal").GetDouble(),
            casetas.Sum(c => c.GetProperty("tarifa").GetDouble()), 1);
        Assert.False(resultado.GetProperty("rutaArmada").GetProperty("tramos")[0].GetProperty("estimado").GetBoolean());
    }

    [Fact]
    public async Task Un_pueblo_sin_hoteles_cerca_propone_los_de_los_alrededores()
    {
        var dia = DateTime.Today.AddDays(14);
        var datos = await DatosAsync("/api/viaticos/costos-ruta/calcular", new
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
                            orden = 2, tipo = "hotel", nombre = "Hotel cerca de Santa Rosa 30",
                            latitud = 18.7247, longitud = -99.1876, municipio = "Santa Rosa 30", estado = "Morelos",
                            fecha_llegada = dia.AddDays(-1).ToString("yyyy-MM-dd"), hora_llegada = "20:00",
                            fecha_salida = dia.ToString("yyyy-MM-dd"), hora_salida = "08:00",
                        },
                        new
                        {
                            orden = 3, tipo = "taller", nombre = "Santa Rosa 30",
                            latitud = 18.7247, longitud = -99.1876, municipio = "Santa Rosa 30", estado = "Morelos",
                            fecha_inicio_actividad = dia.ToString("yyyy-MM-dd"), hora_inicio_actividad = "09:00",
                        },
                    },
                },
            },
        });

        var hoteles = datos.GetProperty("resultados")[0].GetProperty("hotelesPropuestos").EnumerateArray()
            .Where(h => h.GetProperty("latitud").GetDouble() != 0).ToList();
        Assert.NotEmpty(hoteles);
        Assert.All(hoteles, h => Assert.InRange(h.GetProperty("distanciaKm").GetDouble(), 0, 35));
    }

    [Fact]
    public async Task Ver_todos_los_viajes_exige_su_permiso()
    {
        var respuesta = await _client.GetAsync("/api/viaticos/solicitudes/todas?pagina=1&tamano=10");

        Assert.Equal(HttpStatusCode.Forbidden, respuesta.StatusCode);
    }
}
