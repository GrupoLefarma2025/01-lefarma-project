namespace Lefarma.API.Domain.Entities.Configuracion;

public class ApiKeyPersonal
{
    public int IdApiKey { get; set; }

    public int IdUsuario { get; set; }

    public string Nombre { get; set; } = string.Empty;

    public string PrefijoLlave { get; set; } = string.Empty;

    public string HashLlave { get; set; } = string.Empty;

    public bool Activo { get; set; } = true;

    public DateTime FechaCreacion { get; set; }

    public DateTime? FechaExpiracion { get; set; }

    public DateTime? FechaUltimoUso { get; set; }

    public DateTime? FechaRevocacion { get; set; }
}
