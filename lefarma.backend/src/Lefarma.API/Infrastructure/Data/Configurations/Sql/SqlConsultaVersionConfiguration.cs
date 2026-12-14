using Lefarma.API.Domain.Entities.Sql;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Sql;

public class SqlConsultaVersionConfiguration : IEntityTypeConfiguration<SqlConsultaVersion>
{
    public void Configure(EntityTypeBuilder<SqlConsultaVersion> builder)
    {
        builder.ToTable("consulta_versiones", "sql");

        builder.HasKey(v => v.IdVersion);
        builder.Property(v => v.IdVersion).HasColumnName("id_version").ValueGeneratedOnAdd();

        builder.Property(v => v.IdConsulta).HasColumnName("id_consulta").IsRequired();
        builder.Property(v => v.Numero).HasColumnName("numero").IsRequired();
        builder.Property(v => v.SqlTexto).HasColumnName("sql_texto").HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(v => v.RollbackSql).HasColumnName("rollback_sql").HasColumnType("nvarchar(max)");
        builder.Property(v => v.SinRollbackMotivo).HasColumnName("sin_rollback_motivo").HasMaxLength(1000);
        builder.Property(v => v.Mensaje).HasColumnName("mensaje").HasMaxLength(500);
        builder.Property(v => v.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(v => v.IdUsuario).HasColumnName("id_usuario");

        builder.HasIndex(v => new { v.IdConsulta, v.Numero })
            .IsUnique()
            .HasDatabaseName("UQ_sql_consulta_versiones_consulta_numero");
    }
}
