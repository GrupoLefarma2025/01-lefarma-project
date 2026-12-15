namespace Lefarma.API.Domain.Entities.Sql;

public class SqlConocimientoRelacion
{
    public const string TipoRelacionada = "relacionada";

    public static readonly string[] Tipos = [TipoRelacionada, "usa", "alimenta", "fk", "documenta"];

    public long IdRelacion { get; set; }

    public long IdOrigen { get; set; }

    public long IdDestino { get; set; }

    public string Tipo { get; set; } = TipoRelacionada;

    public string? Motivo { get; set; }

    public DateTime FechaCreacion { get; set; }

    public int? IdUsuarioCreacion { get; set; }
}
