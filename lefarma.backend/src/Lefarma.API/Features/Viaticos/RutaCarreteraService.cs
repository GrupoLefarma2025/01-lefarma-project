using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;

namespace Lefarma.API.Features.Viaticos;

public record RutaCarretera(double Km, double Horas, string Fuente, List<(double Lat, double Lon)> Grafica);

public static class RutaCarreteraService
{
    public const double FactorCarretera = 1.25;
    public const double VelocidadMediaKmH = 70.0;
    private const int MaximoPuntos = 1200;

    private static readonly (string Nombre, string Url)[] ServidoresPublicos =
    [
        ("OSRM/OpenStreetMap", "https://router.project-osrm.org/route/v1/driving/"),
        ("OSRM/FOSSGIS", "https://routing.openstreetmap.de/routed-car/route/v1/driving/"),
        ("OSRM/OpenStreetMap HTTP", "http://router.project-osrm.org/route/v1/driving/"),
    ];

    private static (string Nombre, string Url)[] _servidores = ServidoresPublicos;

    public static void Configurar(string? urlPropia) =>
        _servidores = string.IsNullOrWhiteSpace(urlPropia)
            ? ServidoresPublicos
            : [("OSRM/propio", $"{urlPropia.Trim().TrimEnd('/')}/route/v1/driving/"), .. ServidoresPublicos];

    public static async Task<RutaCarretera?> ObtenerAsync(HttpClient http, IMemoryCache cache,
        double latO, double lonO, double latD, double lonD, CancellationToken ct)
    {
        var coordenadas = string.Create(CultureInfo.InvariantCulture,
            $"{lonO:F5},{latO:F5};{lonD:F5},{latD:F5}");
        var clave = $"ruta-carretera:{coordenadas}";
        if (cache.TryGetValue(clave, out RutaCarretera? guardada) && guardada is not null) return guardada;

        foreach (var (nombre, url) in _servidores)
        {
            try
            {
                using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                cts.CancelAfter(TimeSpan.FromSeconds(10));
                using var res = await http.GetAsync(
                    $"{url}{coordenadas}?overview=full&geometries=geojson", cts.Token);
                res.EnsureSuccessStatusCode();
                using var doc = await JsonDocument.ParseAsync(
                    await res.Content.ReadAsStreamAsync(cts.Token), cancellationToken: cts.Token);
                var ruta = doc.RootElement.GetProperty("routes")[0];
                var puntos = ruta.GetProperty("geometry").GetProperty("coordinates").EnumerateArray()
                    .Select(p => (Lat: p[1].GetDouble(), Lon: p[0].GetDouble()))
                    .ToList();
                var resultado = new RutaCarretera(
                    ruta.GetProperty("distance").GetDouble() / 1000.0,
                    ruta.GetProperty("duration").GetDouble() / 3600.0,
                    $"{nombre} (en vivo)",
                    Simplificar(puntos));
                cache.Set(clave, resultado, TimeSpan.FromHours(24));
                return resultado;
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                Serilog.Log.Warning("{Servidor} no devolvió la ruta por carretera: {Tipo} {Error}",
                    nombre, ex.GetType().Name, ex.InnerException?.Message ?? ex.Message);
            }
        }
        return null;
    }

    public static (double Km, double Horas) Estimar(double latO, double lonO, double latD, double lonD)
    {
        var km = CalculoCostosRuta.HaversineKm(latO, lonO, latD, lonD) * FactorCarretera;
        return (km, km / VelocidadMediaKmH);
    }

    internal static List<(double Lat, double Lon)> Simplificar(List<(double Lat, double Lon)> puntos)
    {
        var resultado = puntos;
        for (var tolerancia = 0.0001; resultado.Count > MaximoPuntos; tolerancia *= 2)
            resultado = DouglasPeucker(puntos, tolerancia);
        return resultado.Select(p => (Math.Round(p.Lat, 5), Math.Round(p.Lon, 5))).ToList();
    }

    private static List<(double Lat, double Lon)> DouglasPeucker(
        List<(double Lat, double Lon)> puntos, double tolerancia)
    {
        var conservar = new bool[puntos.Count];
        conservar[0] = conservar[^1] = true;
        var pendientes = new Stack<(int Inicio, int Fin)>();
        pendientes.Push((0, puntos.Count - 1));
        while (pendientes.TryPop(out var rango))
        {
            var (inicio, fin) = rango;
            var lejano = -1;
            var mayor = tolerancia;
            for (var i = inicio + 1; i < fin; i++)
            {
                var distancia = DistanciaASegmento(puntos[i], puntos[inicio], puntos[fin]);
                if (distancia <= mayor) continue;
                mayor = distancia;
                lejano = i;
            }
            if (lejano < 0) continue;
            conservar[lejano] = true;
            pendientes.Push((inicio, lejano));
            pendientes.Push((lejano, fin));
        }
        return puntos.Where((_, i) => conservar[i]).ToList();
    }

    private static double DistanciaASegmento(
        (double Lat, double Lon) p, (double Lat, double Lon) a, (double Lat, double Lon) b)
    {
        var dLat = b.Lat - a.Lat;
        var dLon = b.Lon - a.Lon;
        var largo = dLat * dLat + dLon * dLon;
        var t = largo == 0 ? 0 : Math.Clamp(((p.Lat - a.Lat) * dLat + (p.Lon - a.Lon) * dLon) / largo, 0, 1);
        return Math.Sqrt(Math.Pow(p.Lat - a.Lat - t * dLat, 2) + Math.Pow(p.Lon - a.Lon - t * dLon, 2));
    }
}
