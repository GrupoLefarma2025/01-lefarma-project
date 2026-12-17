using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Lefarma.API.Features.Viaticos;

public static class HotelesGoogleService
{
    private const string Fuente = "Google Hotels";
    private const int MaximoHoteles = 12;

    private static readonly Regex EnlaceDetalle = new(
        @"^\[Ver detalles\]\((https://www\.google\.com/travel/hotels/entity/[^)]+)\)",
        RegexOptions.Compiled);

    private static readonly Regex Calificacion = new(
        @"^(\d(?:\.\d)?)\s*\((\d[\d,]*)\)$",
        RegexOptions.Compiled);

    private static readonly Regex CoordenadaHotel = new(
        @"\[null,""([^""]{2,160})"",\[\[(-?\d{1,3}\.\d{4,}),(-?\d{1,3}\.\d{4,})\]",
        RegexOptions.Compiled);

    public static async Task<List<HotelCercano>> BuscarAsync(
        HttpClient http,
        DeteccionPrecioSettings? settings,
        string ciudad,
        string checkIn,
        string checkOut,
        double lat,
        double lon,
        CancellationToken ct)
    {
        if (settings is null
            || string.IsNullOrWhiteSpace(settings.FirecrawlBaseUrl)
            || string.IsNullOrWhiteSpace(settings.FirecrawlApiKey)
            || string.IsNullOrWhiteSpace(ciudad))
            return [];

        try
        {
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(TimeSpan.FromSeconds(Math.Clamp(settings.FirecrawlTimeoutSeconds, 8, 25)));
            var url = $"https://www.google.com/travel/search?q={Uri.EscapeDataString($"hoteles en {ciudad}")}"
                + $"&checkin={checkIn}&checkout={checkOut}&hl=es-MX&gl=MX&curr=MXN";
            using var request = new HttpRequestMessage(
                HttpMethod.Post, $"{settings.FirecrawlBaseUrl.TrimEnd('/')}/v2/scrape");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.FirecrawlApiKey.Trim());
            request.Content = JsonContent.Create(new
            {
                url,
                formats = new[] { "markdown", "rawHtml" },
                onlyMainContent = false,
            });

            using var respuesta = await http.SendAsync(request, cts.Token);
            if (!respuesta.IsSuccessStatusCode)
            {
                Serilog.Log.Warning("Google Hotels vía Firecrawl: {Status} para {Ciudad}",
                    (int)respuesta.StatusCode, ciudad);
                return [];
            }

            using var doc = await JsonDocument.ParseAsync(
                await respuesta.Content.ReadAsStreamAsync(cts.Token), cancellationToken: cts.Token);
            var raiz = doc.RootElement;
            if (!raiz.TryGetProperty("success", out var success) || success.ValueKind != JsonValueKind.True
                || !raiz.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Object
                || !data.TryGetProperty("markdown", out var md) || md.ValueKind != JsonValueKind.String)
                return [];

            var rawHtml = data.TryGetProperty("rawHtml", out var html) && html.ValueKind == JsonValueKind.String
                ? html.GetString()
                : null;
            return Parsear(md.GetString() ?? string.Empty, rawHtml, lat, lon);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            Serilog.Log.Warning("Google Hotels vía Firecrawl excedió el tiempo para {Ciudad}", ciudad);
            return [];
        }
        catch (Exception ex)
        {
            Serilog.Log.Warning("Google Hotels vía Firecrawl falló para {Ciudad}: {Error}", ciudad, ex.Message);
            return [];
        }
    }

    internal static List<HotelCercano> Parsear(string markdown, string? rawHtml = null, double lat = 0, double lon = 0)
    {
        var hoteles = new List<HotelCercano>();
        var nombres = new HashSet<string>(StringComparer.Ordinal);
        var coordenadas = ParsearCoordenadas(rawHtml);
        string? nombre = null;
        string? enlace = null;
        double? rating = null;
        int? ratingCount = null;

        void Agregar()
        {
            if (nombre is null || enlace is null) return;
            var clave = ClaveNombre(nombre);
            if (clave.Length < 3 || !nombres.Add(clave)) return;
            var tieneCoordenadas = coordenadas.TryGetValue(clave, out var punto);
            var distancia = tieneCoordenadas && (lat != 0 || lon != 0)
                ? CalculoCostosRuta.HaversineKm(lat, lon, punto.Lat, punto.Lng)
                : 0;
            hoteles.Add(new HotelCercano(nombre, distancia, Fuente, enlace, rating, ratingCount,
                null, tieneCoordenadas ? punto.Lat : 0, tieneCoordenadas ? punto.Lng : 0));
        }

        foreach (var linea in markdown.Split('\n', StringSplitOptions.TrimEntries))
        {
            if (linea.StartsWith("## ", StringComparison.Ordinal))
            {
                Agregar();
                nombre = linea[3..].Trim();
                enlace = null;
                rating = null;
                ratingCount = null;
                if (EsTituloNoHotel(nombre)) nombre = null;
                continue;
            }
            if (nombre is null) continue;
            if (enlace is null)
            {
                var coincidencia = EnlaceDetalle.Match(linea);
                if (coincidencia.Success) enlace = coincidencia.Groups[1].Value;
            }
            if (rating is null)
            {
                var coincidencia = Calificacion.Match(linea);
                if (coincidencia.Success
                    && double.TryParse(coincidencia.Groups[1].Value, NumberStyles.Float,
                        CultureInfo.InvariantCulture, out var valor)
                    && int.TryParse(coincidencia.Groups[2].Value.Replace(",", string.Empty,
                        StringComparison.Ordinal), out var conteo))
                {
                    rating = valor;
                    ratingCount = conteo;
                }
            }
        }
        Agregar();
        return hoteles.Take(MaximoHoteles).ToList();
    }

    private static Dictionary<string, (double Lat, double Lng)> ParsearCoordenadas(string? rawHtml)
    {
        var resultado = new Dictionary<string, (double Lat, double Lng)>(StringComparer.Ordinal);
        if (string.IsNullOrWhiteSpace(rawHtml)) return resultado;
        foreach (Match coincidencia in CoordenadaHotel.Matches(rawHtml))
        {
            if (!double.TryParse(coincidencia.Groups[2].Value, NumberStyles.Float,
                    CultureInfo.InvariantCulture, out var lat)
                || !double.TryParse(coincidencia.Groups[3].Value, NumberStyles.Float,
                    CultureInfo.InvariantCulture, out var lng)
                || lat is < -90 or > 90 || lng is < -180 or > 180 || (lat == 0 && lng == 0))
                continue;
            var nombre = WebUtility.HtmlDecode(coincidencia.Groups[1].Value);
            var clave = ClaveNombre(nombre);
            if (clave.Length < 3) continue;
            resultado.TryAdd(clave, (lat, lng));
        }
        return resultado;
    }

    private static bool EsTituloNoHotel(string titulo) =>
        titulo.StartsWith("Fija tus fechas", StringComparison.OrdinalIgnoreCase)
        || titulo.StartsWith("Dónde hospedarse", StringComparison.OrdinalIgnoreCase)
        || titulo.Equals("Hotel", StringComparison.OrdinalIgnoreCase)
        || titulo.Equals("Hoteles", StringComparison.OrdinalIgnoreCase)
        || titulo.Contains("resultados", StringComparison.OrdinalIgnoreCase);

    internal static string ClaveNombre(string texto)
    {
        var descompuesto = texto.Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(descompuesto.Length);
        foreach (var caracter in descompuesto)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(caracter) != UnicodeCategory.NonSpacingMark)
                builder.Append(char.ToLowerInvariant(caracter));
        }
        return Regex.Replace(builder.ToString(), @"[^a-z0-9 ]", " ").Trim();
    }
}
