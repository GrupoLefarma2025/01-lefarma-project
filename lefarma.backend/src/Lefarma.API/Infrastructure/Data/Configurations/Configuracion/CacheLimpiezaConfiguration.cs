using Lefarma.API.Domain.Entities.Configuracion;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Configuracion;

public class CacheLimpiezaConfiguration : IEntityTypeConfiguration<CacheLimpieza>
{
    public void Configure(EntityTypeBuilder<CacheLimpieza> builder)
    {
        builder.ToTable("cache_limpiezas", "config");

        builder.HasKey(c => c.IdCacheLimpieza);
        builder.Property(c => c.IdCacheLimpieza).HasColumnName("id_cache_limpieza").ValueGeneratedOnAdd();

        builder.Property(c => c.Alcance).HasColumnName("alcance").HasColumnType("varchar(10)").IsRequired();
        builder.Property(c => c.IdUsuarioObjetivo).HasColumnName("id_usuario_objetivo");
        builder.Property(c => c.Motivo).HasColumnName("motivo").HasMaxLength(300);
        builder.Property(c => c.CierraSesion).HasColumnName("cierra_sesion").IsRequired();
        builder.Property(c => c.FechaAplicacion).HasColumnName("fecha_aplicacion");
        builder.Property(c => c.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(c => c.IdUsuarioCreacion).HasColumnName("id_usuario_creacion").IsRequired();
    }
}
