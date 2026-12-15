using Lefarma.API.Domain.Entities.Sql;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Sql;

public class SqlConocimientoConfiguration : IEntityTypeConfiguration<SqlConocimiento>
{
    public void Configure(EntityTypeBuilder<SqlConocimiento> builder)
    {
        builder.ToTable("conocimiento", "sql");

        builder.HasKey(c => c.IdConocimiento);
        builder.Property(c => c.IdConocimiento).HasColumnName("id_conocimiento").ValueGeneratedOnAdd();
        builder.Property(c => c.Tipo).HasColumnName("tipo").HasMaxLength(30).IsRequired();
        builder.Property(c => c.BaseDatos).HasColumnName("base_datos").HasMaxLength(128).IsRequired();
        builder.Property(c => c.Esquema).HasColumnName("esquema").HasMaxLength(128).IsRequired();
        builder.Property(c => c.Objeto).HasColumnName("objeto").HasMaxLength(256).IsRequired();
        builder.Property(c => c.Titulo).HasColumnName("titulo").HasMaxLength(300).IsRequired();
        builder.Property(c => c.Contenido).HasColumnName("contenido").HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(c => c.Hash).HasColumnName("hash").HasColumnType("char(64)").IsRequired();
        builder.Property(c => c.Version).HasColumnName("version").IsRequired();
        builder.Property(c => c.Activo).HasColumnName("activo").IsRequired();
        builder.Property(c => c.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(c => c.FechaModificacion).HasColumnName("fecha_modificacion").IsRequired();
        builder.Property(c => c.IdUsuarioCreacion).HasColumnName("id_usuario_creacion");
        builder.Property(c => c.IdUsuarioModificacion).HasColumnName("id_usuario_modificacion");

        builder.HasIndex(c => new { c.Tipo, c.BaseDatos, c.Esquema, c.Objeto })
            .IsUnique()
            .HasDatabaseName("UQ_sql_conocimiento_objeto");

        builder.HasMany(c => c.Versiones)
            .WithOne(v => v.Conocimiento)
            .HasForeignKey(v => v.IdConocimiento)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
