using Lefarma.API.Features.Auth;

namespace Lefarma.API.Features.Mantenimiento;

public sealed class VigilanteAvisosMantenimiento(
    AvisosMantenimientoServicio servicio,
    ISseService sseService,
    ILogger<VigilanteAvisosMantenimiento> logger) : BackgroundService
{
    private static readonly TimeSpan Intervalo = TimeSpan.FromSeconds(2);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var huellaAnterior = LeerHuella();
        using var temporizador = new PeriodicTimer(Intervalo);

        try
        {
            while (await temporizador.WaitForNextTickAsync(stoppingToken))
            {
                var huella = LeerHuella();
                if (huella == huellaAnterior)
                {
                    continue;
                }

                huellaAnterior = huella;
                try
                {
                    await sseService.BroadcastAsync(
                        "mantenimiento.changed",
                        new { timestamp = DateTimeOffset.UtcNow },
                        stoppingToken);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    logger.LogWarning(ex, "No se pudo avisar por SSE el cambio de avisos de mantenimiento.");
                }
            }
        }
        catch (OperationCanceledException)
        {
        }
    }

    private string LeerHuella()
    {
        try
        {
            var archivo = new FileInfo(servicio.RutaArchivo);
            return archivo.Exists ? $"{archivo.LastWriteTimeUtc.Ticks}:{archivo.Length}" : string.Empty;
        }
        catch (IOException)
        {
            return string.Empty;
        }
    }
}
