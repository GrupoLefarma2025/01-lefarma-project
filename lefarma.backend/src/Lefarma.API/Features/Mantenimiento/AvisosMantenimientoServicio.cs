using System.Text.Json;

namespace Lefarma.API.Features.Mantenimiento;

public sealed class AvisosMantenimientoServicio
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private readonly ILogger<AvisosMantenimientoServicio> _logger;

    public AvisosMantenimientoServicio(IWebHostEnvironment entorno, ILogger<AvisosMantenimientoServicio> logger)
    {
        _logger = logger;
        RutaArchivo = Path.Combine(entorno.ContentRootPath, "_ops", "mantenimiento.json");
    }

    public string RutaArchivo { get; }

    public IReadOnlyList<AvisoMantenimientoDto> ObtenerVigentes(DateTimeOffset ahora)
    {
        var archivo = LeerArchivo();
        if (archivo?.Avisos is null)
        {
            return [];
        }

        return archivo.Avisos
            .Where(a => !string.IsNullOrWhiteSpace(a.Id)
                        && a.DuracionMinutos > 0
                        && a.ExpiraEn > ahora
                        && a.ProgramadoPara < a.ExpiraEn)
            .OrderBy(a => a.ProgramadoPara)
            .Select(a => new AvisoMantenimientoDto(
                a.Id,
                a.ProgramadoPara,
                a.DuracionMinutos,
                a.ExpiraEn))
            .ToList();
    }

    private ArchivoAvisosMantenimiento? LeerArchivo()
    {
        try
        {
            if (!File.Exists(RutaArchivo))
            {
                return null;
            }

            using var stream = new FileStream(
                RutaArchivo,
                FileMode.Open,
                FileAccess.Read,
                FileShare.ReadWrite | FileShare.Delete);
            return JsonSerializer.Deserialize<ArchivoAvisosMantenimiento>(stream, JsonOptions);
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "El archivo de avisos de mantenimiento no tiene JSON válido.");
            return null;
        }
        catch (UnauthorizedAccessException ex)
        {
            _logger.LogWarning(ex, "La aplicación no puede leer el archivo de avisos de mantenimiento.");
            return null;
        }
        catch (IOException)
        {
            return null;
        }
    }
}
