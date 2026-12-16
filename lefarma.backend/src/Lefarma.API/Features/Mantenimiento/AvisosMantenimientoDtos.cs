namespace Lefarma.API.Features.Mantenimiento;

public sealed record AvisoMantenimientoDto(
    string Id,
    DateTimeOffset ProgramadoPara,
    int DuracionMinutos,
    DateTimeOffset ExpiraEn);

internal sealed class ArchivoAvisosMantenimiento
{
    public int Version { get; set; }

    public List<AvisoMantenimientoArchivo> Avisos { get; set; } = [];
}

internal sealed class AvisoMantenimientoArchivo
{
    public string Id { get; set; } = string.Empty;

    public DateTimeOffset ProgramadoPara { get; set; }

    public int DuracionMinutos { get; set; }

    public DateTimeOffset ExpiraEn { get; set; }
}
