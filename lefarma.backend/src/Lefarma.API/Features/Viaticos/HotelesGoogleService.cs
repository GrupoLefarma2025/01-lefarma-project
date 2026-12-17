using System.Globalization;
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

    public static async Task<List<HotelCercano>> BuscarAsync(
        HttpClient http,
        DeteccionPrecioSettings? settings,
        string ciudad,
        string checkIn,
        string checkOut,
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
                formats = new[] { "markdown" },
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

            return Parsear(md.GetString() ?? string.Empty);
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

    internal static List<HotelCercano> Parsear(string markdown)
    {
        var hoteles = new List<HotelCercano>();
        var nombres = new HashSet<string>(StringComparer.Ordinal);
        string? nombre = null;
        string? enlace = null;
        double? rating = null;
        int? ratingCount = null;

        void Agregar()
        {
            if (nombre is null || enlace is null) return;
            var clave = ClaveNombre(nombre);
            if (clave.Length < 3 || !nombres.Add(clave)) return;
            hoteles.Add(new HotelCercano(nombre, 0, Fuente, enlace, rating, ratingCount));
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
