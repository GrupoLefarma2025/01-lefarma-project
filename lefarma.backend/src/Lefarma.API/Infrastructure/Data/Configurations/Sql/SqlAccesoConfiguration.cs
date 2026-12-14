using Lefarma.API.Domain.Entities.Sql;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Sql;

public class SqlAccesoConfiguration : IEntityTypeConfiguration<SqlAcceso>
{
    public void Configure(EntityTypeBuilder<SqlAcceso> builder)
    {
        builder.ToTable("accesos", "sql");

        builder.HasKey(a => a.IdAcceso);
        builder.Property(a => a.IdAcceso).HasColumnName("id_acceso").ValueGeneratedOnAdd();

        builder.Property(a => a.IdConexion).HasColumnName("id_conexion").IsRequired();
        builder.Property(a => a.Tipo).HasColumnName("tipo").HasMaxLength(20).IsRequired();
        builder.Property(a => a.UsuarioCifrado).HasColumnName("usuario_cifrado").HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(a => a.ContrasenaCifrada).HasColumnName("contrasena_cifrada").HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(a => a.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(a => a.FechaModificacion).HasColumnName("fecha_modificacion").IsRequired();
        builder.Property(a => a.IdUsuarioCreacion).HasColumnName("id_usuario_creacion");
        builder.Property(a => a.IdUsuarioModificacion).HasColumnName("id_usuario_modificacion");

        builder.HasIndex(a => new { a.IdConexion, a.Tipo })
            .IsUnique()
            .HasDatabaseName("UQ_sql_accesos_conexion_tipo");
    }
}
