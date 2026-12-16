namespace Lefarma.API.Domain.Entities.Configuracion;

public class CacheLimpiezaProgramada
{
    public long IdCacheLimpiezaProgramada { get; set; }

    public string Alcance { get; set; } = CacheLimpieza.AlcanceGlobal;

    public int? IdUsuarioObjetivo { get; set; }

    public string? Motivo { get; set; }

    public DateTime FechaProgramada { get; set; }

    public long? IdCacheLimpieza { get; set; }

    public DateTime? FechaCancelacion { get; set; }

    public int? IdUsuarioCancelacion { get; set; }

    public DateTime FechaCreacion { get; set; }

    public int IdUsuarioCreacion { get; set; }
}
