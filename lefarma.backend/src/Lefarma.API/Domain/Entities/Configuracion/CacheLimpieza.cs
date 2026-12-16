namespace Lefarma.API.Domain.Entities.Configuracion;

/// <summary>
/// Orden de limpiar la caché del navegador, global o para un usuario. El id es la
/// "época": cada navegador guarda la última que aplicó y limpia cuando el servidor
/// tiene una mayor.
/// </summary>
public class CacheLimpieza
{
    public const string AlcanceGlobal = "global";
    public const string AlcanceUsuario = "usuario";

    public long IdCacheLimpieza { get; set; }

    public string Alcance { get; set; } = AlcanceGlobal;

    public int? IdUsuarioObjetivo { get; set; }

    public string? Motivo { get; set; }

    public bool CierraSesion { get; set; }

    /// <summary>Cuándo confirmó el navegador del usuario que aplicó la limpieza (solo alcance usuario).</summary>
    public DateTime? FechaAplicacion { get; set; }

    public DateTime FechaCreacion { get; set; }

    public int IdUsuarioCreacion { get; set; }
}
