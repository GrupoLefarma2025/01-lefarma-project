using System.IO.Compression;
using System.Net;
using System.Text;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Lefarma.Tests.Infraestructura;

/// <summary>
/// Pipeline real de Program.cs (UseResponseCompression + UseArchivosPrecomprimidos +
/// UseStaticFiles) sobre un webroot temporal con archivos reales.
/// </summary>
public sealed class ArchivosPrecomprimidosTests : IClassFixture<ArchivosPrecomprimidosTests.WebRootTemporal>
{
    public sealed class WebRootTemporal : WebApplicationFactory<Program>
    {
        public string Ruta { get; } = Path.Combine(Path.GetTempPath(), $"lefarma-webroot-{Guid.NewGuid():N}");

        public byte[] Js { get; } = Encoding.UTF8.GetBytes(
            string.Concat(Enumerable.Range(0, 300).Select(i => $"export const valor{i} = 'contenido de prueba {i}';\n")));

        public WebRootTemporal()
        {
            Directory.CreateDirectory(Path.Combine(Ruta, "assets"));
            // Program.cs exige esta carpeta al arrancar.
            Directory.CreateDirectory(Path.Combine(Ruta, "media", "help"));

            File.WriteAllBytes(Path.Combine(Ruta, "assets", "app-prueba.js"), Js);
            using (var salida = File.Create(Path.Combine(Ruta, "assets", "app-prueba.js.gz")))
            using (var gzip = new GZipStream(salida, CompressionLevel.SmallestSize))
            {
                gzip.Write(Js);
            }

            File.WriteAllBytes(Path.Combine(Ruta, "assets", "sin-precomprimir.js"), Js);
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseWebRoot(Ruta);

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            try { Directory.Delete(Ruta, recursive: true); } catch (IOException) { }
        }
    }

    private readonly WebRootTemporal _factory;
    private readonly HttpClient _client;

    public ArchivosPrecomprimidosTests(WebRootTemporal factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private Task<HttpResponseMessage> Pedir(string ruta, string? acceptEncoding, HttpMethod? metodo = null)
    {
        var peticion = new HttpRequestMessage(metodo ?? HttpMethod.Get, ruta);
        if (acceptEncoding is not null)
            peticion.Headers.TryAddWithoutValidation("Accept-Encoding", acceptEncoding);
        return _client.SendAsync(peticion);
    }

    private static byte[] Descomprimir(byte[] datos)
    {
        using var entrada = new GZipStream(new MemoryStream(datos), CompressionMode.Decompress);
        using var salida = new MemoryStream();
        entrada.CopyTo(salida);
        return salida.ToArray();
    }

    [Fact]
    public async Task Con_gzip_sirve_el_gz_del_build_con_tipo_original_y_cache_inmutable()
    {
        var respuesta = await Pedir("/assets/app-prueba.js", "gzip, deflate");

        Assert.Equal(HttpStatusCode.OK, respuesta.StatusCode);
        Assert.Equal(["gzip"], respuesta.Content.Headers.ContentEncoding);
        Assert.Equal("text/javascript", respuesta.Content.Headers.ContentType?.MediaType);
        Assert.Contains("Accept-Encoding", respuesta.Headers.Vary);
        Assert.Contains("immutable", respuesta.Headers.CacheControl?.ToString());

        var cuerpo = await respuesta.Content.ReadAsByteArrayAsync();
        var gzEnDisco = await File.ReadAllBytesAsync(Path.Combine(_factory.Ruta, "assets", "app-prueba.js.gz"));
        Assert.Equal(gzEnDisco, cuerpo);
        Assert.Equal(_factory.Js, Descomprimir(cuerpo));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("identity")]
    [InlineData("gzip;q=0")]
    [InlineData("gzip;q=0, *")]
    [InlineData("br")]
    public async Task Sin_aceptar_gzip_sirve_el_original_sin_comprimir(string? acceptEncoding)
    {
        var respuesta = await Pedir("/assets/app-prueba.js", acceptEncoding);

        Assert.Equal(HttpStatusCode.OK, respuesta.StatusCode);
        Assert.DoesNotContain("gzip", respuesta.Content.Headers.ContentEncoding);
        Assert.Equal("text/javascript", respuesta.Content.Headers.ContentType?.MediaType);
        // También la versión sin comprimir varía por Accept-Encoding: un proxy no debe
        // guardarla y servírsela a quien sí acepta gzip.
        Assert.Contains("Accept-Encoding", respuesta.Headers.Vary);

        var cuerpo = await respuesta.Content.ReadAsByteArrayAsync();
        if (respuesta.Content.Headers.ContentEncoding.Count == 0)
            Assert.Equal(_factory.Js, cuerpo);
    }

    [Fact]
    public async Task Comodin_sin_gzip_explicito_recibe_el_gz()
    {
        var respuesta = await Pedir("/assets/app-prueba.js", "*");

        Assert.Equal(["gzip"], respuesta.Content.Headers.ContentEncoding);
        Assert.Equal(_factory.Js, Descomprimir(await respuesta.Content.ReadAsByteArrayAsync()));
    }

    [Fact]
    public async Task Head_con_gzip_responde_las_cabeceras_del_gz_sin_cuerpo()
    {
        var respuesta = await Pedir("/assets/app-prueba.js", "gzip", HttpMethod.Head);

        Assert.Equal(HttpStatusCode.OK, respuesta.StatusCode);
        Assert.Equal(["gzip"], respuesta.Content.Headers.ContentEncoding);
        Assert.Empty(await respuesta.Content.ReadAsByteArrayAsync());
    }

    [Theory]
    [InlineData("/assets/app-prueba.js.gz")]
    [InlineData("/assets/APP-PRUEBA.JS.GZ")]
    // URI absoluta: con "//assets/..." relativa, HttpClient tomaría "assets" como host.
    [InlineData("http://localhost//assets/app-prueba.js.gz")]
    [InlineData("http://localhost///ASSETS/app-prueba.js.gz")]
    public async Task El_gz_no_se_puede_pedir_directo(string ruta)
    {
        var respuesta = await Pedir(ruta, "gzip");

        Assert.Equal(HttpStatusCode.NotFound, respuesta.StatusCode);
    }

    [Fact]
    public async Task Con_diagonal_doble_sirve_el_gz_con_el_tipo_original()
    {
        var respuesta = await Pedir("http://localhost//assets/app-prueba.js", "gzip");

        Assert.Equal(HttpStatusCode.OK, respuesta.StatusCode);
        Assert.Equal(["gzip"], respuesta.Content.Headers.ContentEncoding);
        Assert.Equal("text/javascript", respuesta.Content.Headers.ContentType?.MediaType);
        Assert.Equal(_factory.Js, Descomprimir(await respuesta.Content.ReadAsByteArrayAsync()));
    }

    [Fact]
    public async Task Un_asset_sin_gz_sigue_llegando_integro()
    {
        var respuesta = await Pedir("/assets/sin-precomprimir.js", "gzip");

        Assert.Equal(HttpStatusCode.OK, respuesta.StatusCode);
        var cuerpo = await respuesta.Content.ReadAsByteArrayAsync();
        var original = respuesta.Content.Headers.ContentEncoding.Contains("gzip") ? Descomprimir(cuerpo) : cuerpo;
        Assert.Equal(_factory.Js, original);
    }

    [Fact]
    public async Task Un_asset_inexistente_responde_404_aunque_acepte_gzip()
    {
        var respuesta = await Pedir("/assets/no-existe.js", "gzip");

        Assert.NotEqual(HttpStatusCode.OK, respuesta.StatusCode);
        Assert.DoesNotContain("gzip", respuesta.Content.Headers.ContentEncoding);
    }
}
