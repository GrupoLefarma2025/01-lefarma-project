namespace Lefarma.API.Features.Configuracion.Cache;

public sealed class LimpiarCacheRequest
{
    /// <summary>"global" (todos los usuarios) o "usuario" (solo IdUsuario).</summary>
    public string Alcance { get; set; } = string.Empty;

    public int? IdUsuario { get; set; }

    public string? Motivo { get; set; }
}

public sealed class SincronizarCacheRequest
{
    /// <summary>Última época que este navegador ya aplicó; null si nunca guardó una.</summary>
    public long? EpocaLocal { get; set; }
}

public sealed class SincronizarCacheResponse
{
    /// <summary>Época vigente para el usuario: la mayor entre la global y la suya.</summary>
    public long Epoca { get; set; }

    /// <summary>
    /// La época local del navegador es mayor que cualquier limpieza registrada (tabla
    /// recreada o base restaurada): debe olvidarla y volver a empezar desde Epoca.
    /// </summary>
    public bool Reiniciar { get; set; }
}

public sealed class LimpiezaCacheResponse
{
    public long IdCacheLimpieza { get; set; }

    public string Alcance { get; set; } = string.Empty;

    public int? IdUsuarioObjetivo { get; set; }

    public string? NombreUsuarioObjetivo { get; set; }

    public string? Motivo { get; set; }

    public DateTime FechaCreacion { get; set; }

    public DateTime? FechaAplicacion { get; set; }

    public int IdUsuarioCreacion { get; set; }

    public string? NombreUsuarioCreacion { get; set; }

    /// <summary>Solo en la respuesta de limpiar: si el destino tenía sesión abierta y recibió el aviso al instante.</summary>
    public bool? Conectado { get; set; }

    /// <summary>Solo en limpiezas globales: conexiones en tiempo real que recibieron el aviso.</summary>
    public int? ConexionesAvisadas { get; set; }
}

public sealed class UsuarioCacheResponse
{
    public int IdUsuario { get; set; }

    public string? SamAccountName { get; set; }

    public string NombreCompleto { get; set; } = string.Empty;

    public string? Correo { get; set; }

    public bool Conectado { get; set; }

    public LimpiezaCacheResponse? UltimaLimpieza { get; set; }
}

public sealed class EstadoCacheResponse
{
    public string Version { get; set; } = string.Empty;

    public long EpocaGlobal { get; set; }

    public int ConexionesActivas { get; set; }

    public LimpiezaCacheResponse? UltimaLimpiezaGlobal { get; set; }

    public List<UsuarioCacheResponse> Usuarios { get; set; } = new();
}
