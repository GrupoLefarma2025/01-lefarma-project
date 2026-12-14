using Lefarma.API.Domain.Entities.Configuracion;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Configuracion;

public class ApiKeyPersonalConfiguration : IEntityTypeConfiguration<ApiKeyPersonal>
{
    public void Configure(EntityTypeBuilder<ApiKeyPersonal> builder)
    {
        builder.ToTable("api_keys_personales", "config");

        builder.HasKey(k => k.IdApiKey);
        builder.Property(k => k.IdApiKey).HasColumnName("id_api_key").ValueGeneratedOnAdd();

        builder.Property(k => k.IdUsuario).HasColumnName("id_usuario").IsRequired();
        builder.Property(k => k.Nombre).HasColumnName("nombre").HasMaxLength(200).IsRequired();
        builder.Property(k => k.PrefijoLlave).HasColumnName("prefijo_llave").HasMaxLength(24).IsRequired();
        builder.Property(k => k.HashLlave).HasColumnName("hash_llave").HasColumnType("char(64)").IsRequired();
        builder.Property(k => k.Activo).HasColumnName("activo").IsRequired();
        builder.Property(k => k.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(k => k.FechaExpiracion).HasColumnName("fecha_expiracion");
        builder.Property(k => k.FechaUltimoUso).HasColumnName("fecha_ultimo_uso");
        builder.Property(k => k.FechaRevocacion).HasColumnName("fecha_revocacion");

        builder.HasIndex(k => k.HashLlave)
            .IsUnique()
            .HasDatabaseName("UQ_api_keys_personales_hash");

        builder.HasIndex(k => new { k.IdUsuario, k.Activo })
            .HasDatabaseName("IX_api_keys_personales_usuario");
    }
}
