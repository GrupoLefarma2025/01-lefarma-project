using Lefarma.API.Domain.Entities.Sql;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Sql;

public class SqlBitacoraConfiguration : IEntityTypeConfiguration<SqlBitacora>
{
    public void Configure(EntityTypeBuilder<SqlBitacora> builder)
    {
        builder.ToTable("bitacora", "sql");

        builder.HasKey(b => b.IdBitacora);
        builder.Property(b => b.IdBitacora).HasColumnName("id_bitacora").ValueGeneratedOnAdd();
        builder.Property(b => b.IdUsuario).HasColumnName("id_usuario").IsRequired();
        builder.Property(b => b.Tipo).HasColumnName("tipo").HasMaxLength(30).IsRequired();
        builder.Property(b => b.BaseDatos).HasColumnName("base_datos").HasMaxLength(128);
        builder.Property(b => b.Objeto).HasColumnName("objeto").HasMaxLength(256);
        builder.Property(b => b.Referencia).HasColumnName("referencia").HasMaxLength(100);
        builder.Property(b => b.Titulo).HasColumnName("titulo").HasMaxLength(300).IsRequired();
        builder.Property(b => b.Contenido).HasColumnName("contenido").HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(b => b.Hash).HasColumnName("hash").HasColumnType("char(64)").IsRequired();
        builder.Property(b => b.FechaEvento).HasColumnName("fecha_evento").IsRequired();
        builder.Property(b => b.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();

        builder.HasIndex(b => new { b.IdUsuario, b.Hash })
            .IsUnique()
            .HasDatabaseName("UQ_sql_bitacora_usuario_hash");

        builder.HasIndex(b => new { b.IdUsuario, b.FechaEvento })
            .HasDatabaseName("IX_sql_bitacora_usuario_fecha");
    }
}
