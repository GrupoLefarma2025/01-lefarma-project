using Lefarma.API.Domain.Entities.Sql;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Sql;

public class SqlConexionConfiguration : IEntityTypeConfiguration<SqlConexion>
{
    public void Configure(EntityTypeBuilder<SqlConexion> builder)
    {
        builder.ToTable("conexiones", "sql");

        builder.HasKey(c => c.IdConexion);
        builder.Property(c => c.IdConexion).HasColumnName("id_conexion").ValueGeneratedOnAdd();

        builder.Property(c => c.Nombre).HasColumnName("nombre").HasMaxLength(200).IsRequired();
        builder.Property(c => c.Servidor).HasColumnName("servidor").HasMaxLength(255).IsRequired();
        builder.Property(c => c.Puerto).HasColumnName("puerto").IsRequired();
        builder.Property(c => c.BaseDatos).HasColumnName("base_datos").HasMaxLength(200).IsRequired();
        builder.Property(c => c.Ambiente).HasColumnName("ambiente").HasMaxLength(50).IsRequired();
        builder.Property(c => c.EsProductivo).HasColumnName("es_productivo").IsRequired();
        builder.Property(c => c.Proyecto).HasColumnName("proyecto").HasMaxLength(100);
        builder.Property(c => c.Activo).HasColumnName("activo").HasDefaultValue(true).IsRequired();
        builder.Property(c => c.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(c => c.FechaModificacion).HasColumnName("fecha_modificacion").IsRequired();
        builder.Property(c => c.IdUsuarioCreacion).HasColumnName("id_usuario_creacion");
        builder.Property(c => c.IdUsuarioModificacion).HasColumnName("id_usuario_modificacion");

        builder.HasIndex(c => c.Nombre).IsUnique().HasDatabaseName("UQ_sql_conexiones_nombre");

        builder.HasMany(c => c.Accesos)
            .WithOne(a => a.Conexion)
            .HasForeignKey(a => a.IdConexion)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(c => c.Consultas)
            .WithOne(s => s.Conexion)
            .HasForeignKey(s => s.IdConexion)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
