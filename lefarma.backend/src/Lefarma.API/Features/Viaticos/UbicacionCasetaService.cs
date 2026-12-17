using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;

namespace Lefarma.API.Features.Viaticos;

public sealed record UbicacionCaseta(double Lat, double Lon, bool Aproximada, string Fuente);

public static class UbicacionCasetaService
{
    private const string Recurso = "Lefarma.API.Features.Viaticos.Datos.casetas-osm.csv";
    private const double RadioPorNombreKm = 120;
    private const double RadioSinNombreKm = 25;
    private const double DesvioPorNombreKm = 15;
    private const double DesvioSinRutaKm = 40;
    private const double DistanciaMaximaARutaKm = 0.5;

    private sealed record PlazaOsm(string Nombre, double Lat, double Lon);

    private static readonly Lazy<List<PlazaOsm>> Catalogo = new(LeerCatalogo);

    public static async Task<UbicacionCaseta?> UbicarAsync(HttpClient http, IMemoryCache cache,
        string nombre, double km, double? kmTotal,
        (double Lat, double Lon) origen, (double Lat, double Lon) destino, CancellationToken ct)
    {
        var nucleo = Nucleo(nombre);
        if (nucleo.Length == 0) return null;

        var ruta = await RutaCarreteraService.ObtenerAsync(
            http, cache, origen.Lat, origen.Lon, destino.Lat, destino.Lon, ct);
        var linea = ruta?.Grafica ?? [origen, destino];
        var esperado = PuntoEnKm(linea, km, kmTotal);

        var exacta = Catalogo.Value
            .Where(p => $" {p.Nombre} ".Contains($" {nucleo} ", StringComparison.Ordinal)
                && CalculoCostosRuta.HaversineKm(p.Lat, p.Lon, esperado.Lat, esperado.Lon) <= RadioPorNombreKm)
            .Select(p => (Plaza: p, Desvio: DistanciaALinea(linea, p)))
            .Where(c => c.Desvio <= (ruta is null ? DesvioSinRutaKm : DesvioPorNombreKm))
            .OrderBy(c => c.Desvio)
            .Select(c => c.Plaza)
            .FirstOrDefault();
        if (exacta is not null) return new UbicacionCaseta(exacta.Lat, exacta.Lon, false, "OpenStreetMap");

        var enRuta = ruta is null
            ? null
            : Catalogo.Value
                .Where(p => CalculoCostosRuta.HaversineKm(p.Lat, p.Lon, esperado.Lat, esperado.Lon) <= RadioSinNombreKm
                    && DistanciaALinea(linea, p) <= DistanciaMaximaARutaKm)
                .OrderBy(p => CalculoCostosRuta.HaversineKm(p.Lat, p.Lon, esperado.Lat, esperado.Lon))
                .FirstOrDefault();
        return enRuta is not null
            ? new UbicacionCaseta(enRuta.Lat, enRuta.Lon, true, "Caseta de OpenStreetMap más cercana al kilómetro indicado")
            : new UbicacionCaseta(esperado.Lat, esperado.Lon, true, "Kilómetro indicado por la SCT sobre la ruta");
    }

    private static List<PlazaOsm> LeerCatalogo()
    {
        using var recurso = typeof(UbicacionCasetaService).Assembly.GetManifestResourceStream(Recurso)
            ?? throw new InvalidOperationException($"No se encontró el recurso {Recurso}.");
        using var lector = new StreamReader(recurso, Encoding.UTF8);
        return lector.ReadToEnd()
            .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Skip(1)
            .Select(linea => linea.Split(';'))
            .Select(c => new PlazaOsm(
                Nucleo(c[0]),
                double.Parse(c[1], CultureInfo.InvariantCulture),
                double.Parse(c[2], CultureInfo.InvariantCulture)))
            .ToList();
    }

    internal static (double Lat, double Lon) PuntoEnKm(
        List<(double Lat, double Lon)> linea, double km, double? kmTotal)
    {
        var largos = linea.Zip(linea.Skip(1), (a, b) => CalculoCostosRuta.HaversineKm(a.Lat, a.Lon, b.Lat, b.Lon)).ToList();
        var largo = largos.Sum();
        var total = kmTotal is > 0 ? kmTotal.Value : largo;
        var restante = total <= 0 ? 0 : largo * Math.Clamp(km / total, 0, 1);
        for (var i = 0; i < largos.Count; i++)
        {
            if (restante <= largos[i] && largos[i] > 0)
            {
                var t = restante / largos[i];
                return (linea[i].Lat + (linea[i + 1].Lat - linea[i].Lat) * t,
                    linea[i].Lon + (linea[i + 1].Lon - linea[i].Lon) * t);
            }
            restante -= largos[i];
        }
        return linea[^1];
    }

    private static double DistanciaALinea(List<(double Lat, double Lon)> linea, PlazaOsm plaza)
    {
        var escala = Math.Cos(plaza.Lat * Math.PI / 180);
        var menor = double.MaxValue;
        for (var i = 1; i < linea.Count; i++)
        {
            var ax = (linea[i - 1].Lon - plaza.Lon) * escala;
            var ay = linea[i - 1].Lat - plaza.Lat;
            var dx = (linea[i].Lon - linea[i - 1].Lon) * escala;
            var dy = linea[i].Lat - linea[i - 1].Lat;
            var largo = dx * dx + dy * dy;
            var t = largo == 0 ? 0 : Math.Clamp(-(ax * dx + ay * dy) / largo, 0, 1);
            menor = Math.Min(menor, Math.Sqrt(Math.Pow(ax + t * dx, 2) + Math.Pow(ay + t * dy, 2)));
        }
        return menor * 111.2;
    }

    internal static string Nucleo(string nombre)
    {
        var texto = Normalizar(Regex.Replace(nombre, @"\(.*?\)", " "));
        texto = Regex.Replace(texto, @"\b(plaza|caseta|puente|de|cobro|no|nro|num|km|auxiliar|troncal)\b", " ");
        texto = Regex.Replace(texto, @"\b\d+\b", " ");
        return Regex.Replace(texto, @"\s+", " ").Trim();
    }

    private static string Normalizar(string valor)
    {
        var sb = new StringBuilder(valor.Length);
        foreach (var c in valor.ToLowerInvariant().Normalize(NormalizationForm.FormD))
        {
            if (char.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
            sb.Append(char.IsLetterOrDigit(c) ? c : ' ');
        }
        return Regex.Replace(sb.ToString(), @"\s+", " ").Trim();
    }
}
