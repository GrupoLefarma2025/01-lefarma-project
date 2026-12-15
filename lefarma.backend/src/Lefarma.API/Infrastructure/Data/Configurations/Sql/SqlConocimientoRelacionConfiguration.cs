using Lefarma.API.Domain.Entities.Sql;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Sql;

public class SqlConocimientoRelacionConfiguration : IEntityTypeConfiguration<SqlConocimientoRelacion>
{
    public void Configure(EntityTypeBuilder<SqlConocimientoRelacion> builder)
    {
        builder.ToTable("conocimiento_relaciones", "sql");

        builder.HasKey(r => r.IdRelacion);
        builder.Property(r => r.IdRelacion).HasColumnName("id_relacion").ValueGeneratedOnAdd();
        builder.Property(r => r.IdOrigen).HasColumnName("id_origen").IsRequired();
        builder.Property(r => r.IdDestino).HasColumnName("id_destino").IsRequired();
        builder.Property(r => r.Tipo).HasColumnName("tipo").HasMaxLength(30).IsRequired();
        builder.Property(r => r.Motivo).HasColumnName("motivo").HasMaxLength(1000);
        builder.Property(r => r.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(r => r.IdUsuarioCreacion).HasColumnName("id_usuario_creacion");

        builder.HasIndex(r => new { r.IdOrigen, r.IdDestino, r.Tipo })
            .IsUnique()
            .HasDatabaseName("UQ_sql_conocimiento_relaciones");
        builder.HasIndex(r => r.IdDestino).HasDatabaseName("IX_sql_conocimiento_relaciones_destino");
    }
}
