using Lefarma.API.Domain.Entities.Sql;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Sql;

public class SqlConsultaMensajeConfiguration : IEntityTypeConfiguration<SqlConsultaMensaje>
{
    public void Configure(EntityTypeBuilder<SqlConsultaMensaje> builder)
    {
        builder.ToTable("consulta_mensajes", "sql");

        builder.HasKey(m => m.IdMensaje);
        builder.Property(m => m.IdMensaje).HasColumnName("id_mensaje").ValueGeneratedOnAdd();

        builder.Property(m => m.IdConsulta).HasColumnName("id_consulta").IsRequired();
        builder.Property(m => m.Texto).HasColumnName("texto").HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(m => m.Autor).HasColumnName("autor").HasMaxLength(200).IsRequired();
        builder.Property(m => m.EsAgente).HasColumnName("es_agente").IsRequired();
        builder.Property(m => m.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(m => m.IdUsuario).HasColumnName("id_usuario");

        builder.HasIndex(m => new { m.IdConsulta, m.FechaCreacion })
            .HasDatabaseName("IX_sql_consulta_mensajes_consulta_fecha");
    }
}
