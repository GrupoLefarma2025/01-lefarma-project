using Lefarma.API.Features.Viaticos.DTOs;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using Swashbuckle.AspNetCore.Annotations;

namespace Lefarma.API.Features.Viaticos;

[ApiController]
[Route("api/viaticos")]
[EndpointGroupName("Viaticos")]
[Authorize]
public class CostosRutaController : ControllerBase
{
    private readonly IHttpClientFactory _http;
    private readonly IMemoryCache _cache;
    private readonly ApplicationDbContext _context;
    private readonly DeteccionPrecioSettings _deteccion;

    public CostosRutaController(IHttpClientFactory http, IMemoryCache cache, ApplicationDbContext context,
        IOptions<DeteccionPrecioSettings> deteccion)
    {
        _http = http;
        _cache = cache;
        _context = context;
        _deteccion = deteccion.Value;
    }

    [HttpPost("costos-ruta/calcular")]
    [SwaggerOperation(
        Summary = "Calcular itinerario y costos de viáticos",
        Description = "Stateless (la configuración de viáticos se lee de viaticos.config_parametros). Estima tramos por modo (auto/renta/bus/avión/taxi/transporte), arma 6 propuestas, ruta armada magna vs premium, hoteles y compartidos. Todo estimado lleva estimado:true + fuente.")]
    [SwaggerResponse(200, "Cálculo exitoso", typeof(ApiResponse<CostosRutaResponse>))]
    [SwaggerResponse(400, "Entrada inválida")]
    public async Task<IActionResult> Calcular([FromBody] CostosRutaRequest request, CancellationToken ct = default)
    {
        try
        {
            var client = CrearCliente();
            await ConfiguracionViaticosService.ActualizarAsync(_context, _cache, ct);
            var municipios = await MunicipiosAsync(ct);
            var resultado = await CalculoCostosRuta.CalcularAsync(request, client, _cache, ct, municipios, _deteccion);
            return Ok(new ApiResponse<CostosRutaResponse>
            {
                Success = true,
                Message = "Itinerario calculado exitosamente.",
                Data = resultado
            });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ApiResponse<object> { Success = false, Message = ex.Message });
        }
    }

    [HttpPost("costos-ruta/trazo")]
    [SwaggerOperation(
        Summary = "Trazar una ruta por carretera",
        Description = "Recibe de 2 a 25 puntos en orden y devuelve, por cada tramo, la geometría por carretera, los kilómetros y las horas. Si el servicio de rutas no responde, el tramo llega con estimado:true y solo sus dos extremos.")]
    [SwaggerResponse(200, "Trazo obtenido", typeof(ApiResponse<TrazoRutaResponse>))]
    [SwaggerResponse(400, "Puntos inválidos")]
    public async Task<IActionResult> Trazar([FromBody] TrazoRutaRequest request, CancellationToken ct = default)
    {
        if (request.Puntos.Count is < 2 or > 25 || !request.Puntos.All(CoordenadaValida))
            return BadRequest(new ApiResponse<object> { Success = false, Message = "Manda de 2 a 25 puntos con coordenadas válidas." });

        var client = CrearCliente();
        var tramos = new List<TrazoRutaTramo>();
        foreach (var (a, b) in request.Puntos.Zip(request.Puntos.Skip(1)))
        {
            var ruta = await RutaCarreteraService.ObtenerAsync(client, _cache, a.Lat, a.Lng, b.Lat, b.Lng, ct);
            var (km, horas) = ruta is null
                ? RutaCarreteraService.Estimar(a.Lat, a.Lng, b.Lat, b.Lng)
                : (ruta.Km, ruta.Horas);
            tramos.Add(new TrazoRutaTramo
            {
                Km = Math.Round(km, 1),
                Horas = Math.Round(horas, 2),
                Estimado = ruta is null,
                Puntos = ruta?.Grafica.Select(p => new[] { p.Lat, p.Lon }).ToList()
                    ?? [[a.Lat, a.Lng], [b.Lat, b.Lng]],
            });
        }
        return Ok(new ApiResponse<TrazoRutaResponse>
        {
            Success = true,
            Message = "Trazo obtenido.",
            Data = new TrazoRutaResponse { Tramos = tramos },
        });
    }

    [HttpPost("costos-ruta/casetas/ubicacion")]
    [SwaggerOperation(
        Summary = "Ubicar una caseta en el mapa",
        Description = "La SCT no publica coordenadas: se busca la plaza por nombre en OpenStreetMap cerca del kilómetro indicado. Si no aparece, devuelve la posición sobre la ruta con aproximada:true.")]
    [SwaggerResponse(200, "Ubicación obtenida", typeof(ApiResponse<UbicacionCasetaResponse>))]
    [SwaggerResponse(400, "Datos inválidos")]
    [SwaggerResponse(404, "No se pudo ubicar")]
    public async Task<IActionResult> UbicarCaseta([FromBody] UbicacionCasetaRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Nombre) || request.Nombre.Length > 150
            || !double.IsFinite(request.Km) || request.Km < 0
            || !CoordenadaValida(request.Origen) || !CoordenadaValida(request.Destino))
            return BadRequest(new ApiResponse<object> { Success = false, Message = "Indica el nombre de la caseta, su kilómetro y los extremos del tramo." });

        var ubicacion = await UbicacionCasetaService.UbicarAsync(CrearCliente(), _cache,
            request.Nombre, request.Km, request.KmTotal,
            (request.Origen.Lat, request.Origen.Lng), (request.Destino.Lat, request.Destino.Lng), ct);
        if (ubicacion is null)
            return NotFound(new ApiResponse<object> { Success = false, Message = "No se pudo ubicar la caseta." });

        return Ok(new ApiResponse<UbicacionCasetaResponse>
        {
            Success = true,
            Message = "Ubicación obtenida.",
            Data = new UbicacionCasetaResponse
            {
                Lat = Math.Round(ubicacion.Lat, 6),
                Lng = Math.Round(ubicacion.Lon, 6),
                Aproximada = ubicacion.Aproximada,
                Fuente = ubicacion.Fuente,
            },
        });
    }

    private static bool CoordenadaValida(CoordenadaRuta c) =>
        c.Lat is >= -90 and <= 90 && c.Lng is >= -180 and <= 180 && (c.Lat != 0 || c.Lng != 0);

    private HttpClient CrearCliente()
    {
        var client = _http.CreateClient();
        client.DefaultRequestHeaders.UserAgent.ParseAdd("GrupoLefarmaViaticos/1.0 (soporte@lefarma.com)");
        return client;
    }

    private async Task<IReadOnlyList<MunicipioCercano>> MunicipiosAsync(CancellationToken ct)
    {
        try
        {
            var lista = await _cache.GetOrCreateAsync("viaticos:municipios-cat-v2", async entry =>
            {
                entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(24);
                return await _context.Municipios
                    .AsNoTracking()
                    .Where(m => m.Activo && m.Latitud != null && m.Longitud != null)
                    .Select(m => new MunicipioCercano(m.Nombre, m.Latitud!.Value, m.Longitud!.Value, m.CodigoEstado))
                    .ToListAsync(ct);
            });

            return lista ?? (IReadOnlyList<MunicipioCercano>)Array.Empty<MunicipioCercano>();
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch
        {
            return Array.Empty<MunicipioCercano>();
        }
    }
}
