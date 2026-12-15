using Lefarma.API.Domain.Entities.Sql;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Sql;

public class SqlConocimientoVersionConfiguration : IEntityTypeConfiguration<SqlConocimientoVersion>
{
    public void Configure(EntityTypeBuilder<SqlConocimientoVersion> builder)
    {
        builder.ToTable("conocimiento_versiones", "sql");

        builder.HasKey(v => v.IdVersion);
        builder.Property(v => v.IdVersion).HasColumnName("id_version").ValueGeneratedOnAdd();
        builder.Property(v => v.IdConocimiento).HasColumnName("id_conocimiento").IsRequired();
        builder.Property(v => v.Numero).HasColumnName("numero").IsRequired();
        builder.Property(v => v.Titulo).HasColumnName("titulo").HasMaxLength(300).IsRequired();
        builder.Property(v => v.Contenido).HasColumnName("contenido").HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(v => v.Hash).HasColumnName("hash").HasColumnType("char(64)").IsRequired();
        builder.Property(v => v.Origen).HasColumnName("origen").HasMaxLength(20).IsRequired();
        builder.Property(v => v.Nota).HasColumnName("nota").HasMaxLength(1000);
        builder.Property(v => v.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(v => v.IdUsuario).HasColumnName("id_usuario");

        builder.HasIndex(v => new { v.IdConocimiento, v.Numero })
            .IsUnique()
            .HasDatabaseName("UQ_sql_conocimiento_versiones_numero");
    }
}
