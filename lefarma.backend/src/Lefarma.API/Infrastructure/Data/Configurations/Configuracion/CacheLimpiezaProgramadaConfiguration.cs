using Lefarma.API.Domain.Entities.Configuracion;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Configuracion;

public class CacheLimpiezaProgramadaConfiguration : IEntityTypeConfiguration<CacheLimpiezaProgramada>
{
    public void Configure(EntityTypeBuilder<CacheLimpiezaProgramada> builder)
    {
        builder.ToTable("cache_limpiezas_programadas", "config");

        builder.HasKey(p => p.IdCacheLimpiezaProgramada);
        builder.Property(p => p.IdCacheLimpiezaProgramada).HasColumnName("id_cache_limpieza_programada").ValueGeneratedOnAdd();

        builder.Property(p => p.Alcance).HasColumnName("alcance").HasColumnType("varchar(10)").IsRequired();
        builder.Property(p => p.IdUsuarioObjetivo).HasColumnName("id_usuario_objetivo");
        builder.Property(p => p.Motivo).HasColumnName("motivo").HasMaxLength(300);
        builder.Property(p => p.FechaProgramada).HasColumnName("fecha_programada").IsRequired();
        builder.Property(p => p.IdCacheLimpieza).HasColumnName("id_cache_limpieza");
        builder.Property(p => p.FechaCancelacion).HasColumnName("fecha_cancelacion");
        builder.Property(p => p.IdUsuarioCancelacion).HasColumnName("id_usuario_cancelacion");
        builder.Property(p => p.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(p => p.IdUsuarioCreacion).HasColumnName("id_usuario_creacion").IsRequired();

        builder.HasOne<CacheLimpieza>()
            .WithMany()
            .HasForeignKey(p => p.IdCacheLimpieza)
            .OnDelete(DeleteBehavior.NoAction);
    }
}
