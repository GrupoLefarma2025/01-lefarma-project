namespace Lefarma.API.Features.Configuracion.Cache;

public sealed class EjecutorLimpiezasProgramadas(
    IServiceScopeFactory scopes,
    ILogger<EjecutorLimpiezasProgramadas> logger) : BackgroundService
{
    private static readonly TimeSpan Intervalo = TimeSpan.FromSeconds(5);
    private static readonly TimeSpan EsperaTrasFalla = TimeSpan.FromMinutes(1);

    private long? _ultimaAvisada;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var espera = Intervalo;

        try
        {
            while (true)
            {
                await Task.Delay(espera, stoppingToken);
                espera = await EjecutarAsync(stoppingToken) ? Intervalo : EsperaTrasFalla;
            }
        }
        catch (OperationCanceledException)
        {
        }
    }

    private async Task<bool> EjecutarAsync(CancellationToken ct)
    {
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            _ultimaAvisada = await scope.ServiceProvider.GetRequiredService<ICacheUsuariosService>()
                .EjecutarProgramadasAsync(_ultimaAvisada, ct);
            return true;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "No se pudieron revisar las limpiezas de caché programadas; se reintenta en {Espera}.", EsperaTrasFalla);
            return false;
        }
    }
}
