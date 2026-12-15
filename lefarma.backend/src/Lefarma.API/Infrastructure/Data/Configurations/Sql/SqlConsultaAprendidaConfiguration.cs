using Lefarma.API.Domain.Entities.Sql;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Sql;

public class SqlConsultaAprendidaConfiguration : IEntityTypeConfiguration<SqlConsultaAprendida>
{
    public void Configure(EntityTypeBuilder<SqlConsultaAprendida> builder)
    {
        builder.ToTable("consultas_aprendidas", "sql");

        builder.HasKey(c => c.IdConsultaAprendida);
        builder.Property(c => c.IdConsultaAprendida).HasColumnName("id_consulta_aprendida").ValueGeneratedOnAdd();
        builder.Property(c => c.IdUsuario).HasColumnName("id_usuario").IsRequired();
        builder.Property(c => c.BaseDatos).HasColumnName("base_datos").HasMaxLength(128).IsRequired();
        builder.Property(c => c.Titulo).HasColumnName("titulo").HasMaxLength(300).IsRequired();
        builder.Property(c => c.Proposito).HasColumnName("proposito").HasMaxLength(1000);
        builder.Property(c => c.SqlTexto).HasColumnName("sql_texto").HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(c => c.Hash).HasColumnName("hash").HasColumnType("char(64)").IsRequired();
        builder.Property(c => c.Tablas).HasColumnName("tablas").HasMaxLength(1000);
        builder.Property(c => c.Etiquetas).HasColumnName("etiquetas").HasMaxLength(500);
        builder.Property(c => c.Usos).HasColumnName("usos").IsRequired();
        builder.Property(c => c.UltimasFilas).HasColumnName("ultimas_filas");
        builder.Property(c => c.UltimoResultado).HasColumnName("ultimo_resultado").HasMaxLength(4000);
        builder.Property(c => c.IdConexion).HasColumnName("id_conexion");
        builder.Property(c => c.Origen).HasColumnName("origen").HasMaxLength(20).IsRequired();
        builder.Property(c => c.FechaPrimerUso).HasColumnName("fecha_primer_uso").IsRequired();
        builder.Property(c => c.FechaUltimoUso).HasColumnName("fecha_ultimo_uso").IsRequired();

        builder.HasIndex(c => new { c.IdUsuario, c.BaseDatos, c.Hash })
            .IsUnique()
            .HasDatabaseName("UQ_sql_consultas_aprendidas_usuario_hash");
    }
}
