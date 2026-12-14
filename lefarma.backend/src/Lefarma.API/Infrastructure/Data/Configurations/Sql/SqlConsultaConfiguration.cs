using Lefarma.API.Domain.Entities.Sql;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Sql;

public class SqlConsultaConfiguration : IEntityTypeConfiguration<SqlConsulta>
{
    public void Configure(EntityTypeBuilder<SqlConsulta> builder)
    {
        builder.ToTable("consultas", "sql");

        builder.HasKey(s => s.IdConsulta);
        builder.Property(s => s.IdConsulta).HasColumnName("id_consulta").ValueGeneratedOnAdd();

        builder.Property(s => s.Codigo).HasColumnName("codigo").HasMaxLength(30).IsRequired();
        builder.Property(s => s.Nombre).HasColumnName("nombre").HasMaxLength(200).IsRequired();
        builder.Property(s => s.Resumen).HasColumnName("resumen").HasMaxLength(500);
        builder.Property(s => s.SqlTexto).HasColumnName("sql_texto").HasColumnType("nvarchar(max)").IsRequired();
        builder.Property(s => s.RollbackSql).HasColumnName("rollback_sql").HasColumnType("nvarchar(max)");
        builder.Property(s => s.SinRollbackMotivo).HasColumnName("sin_rollback_motivo").HasMaxLength(1000);
        builder.Property(s => s.IdConexion).HasColumnName("id_conexion").IsRequired();
        builder.Property(s => s.NombreConexion).HasColumnName("nombre_conexion").HasMaxLength(200).IsRequired();
        builder.Property(s => s.Servidor).HasColumnName("servidor").HasMaxLength(255).IsRequired();
        builder.Property(s => s.Puerto).HasColumnName("puerto").IsRequired();
        builder.Property(s => s.BaseDatos).HasColumnName("base_datos").HasMaxLength(200).IsRequired();
        builder.Property(s => s.Ambiente).HasColumnName("ambiente").HasMaxLength(50).IsRequired();
        builder.Property(s => s.EsProductivo).HasColumnName("es_productivo").IsRequired();
        builder.Property(s => s.Proyecto).HasColumnName("proyecto").HasMaxLength(100);
        builder.Property(s => s.TipoCambio).HasColumnName("tipo_cambio").HasMaxLength(30).IsRequired();
        builder.Property(s => s.EsActualizacion).HasColumnName("es_actualizacion").IsRequired();
        builder.Property(s => s.Riesgo).HasColumnName("riesgo").HasMaxLength(20).IsRequired();
        builder.Property(s => s.NotasEjecucion).HasColumnName("notas_ejecucion").HasColumnType("nvarchar(max)");
        builder.Property(s => s.ParametrosJson).HasColumnName("parametros_json").HasColumnType("nvarchar(max)");
        builder.Property(s => s.Solicitante).HasColumnName("solicitante").HasMaxLength(200);
        builder.Property(s => s.SesionId).HasColumnName("sesion_id").HasMaxLength(200);
        builder.Property(s => s.Estado).HasColumnName("estado").HasMaxLength(30).IsRequired();
        builder.Property(s => s.Resultado).HasColumnName("resultado").HasColumnType("nvarchar(max)");
        builder.Property(s => s.FilasAfectadas).HasColumnName("filas_afectadas");
        builder.Property(s => s.FechaEjecucion).HasColumnName("fecha_ejecucion");
        builder.Property(s => s.IdUsuarioEjecucion).HasColumnName("id_usuario_ejecucion");
        builder.Property(s => s.MotivoCancelacion).HasColumnName("motivo_cancelacion").HasMaxLength(1000);
        builder.Property(s => s.NotaArchivo).HasColumnName("nota_archivo").HasMaxLength(1000);
        builder.Property(s => s.Version).HasColumnName("version").IsRequired();
        builder.Property(s => s.FechaCreacion).HasColumnName("fecha_creacion").IsRequired();
        builder.Property(s => s.FechaModificacion).HasColumnName("fecha_modificacion").IsRequired();
        builder.Property(s => s.IdUsuarioCreacion).HasColumnName("id_usuario_creacion");
        builder.Property(s => s.IdUsuarioModificacion).HasColumnName("id_usuario_modificacion");

        builder.HasIndex(s => s.Codigo).IsUnique().HasDatabaseName("UQ_sql_consultas_codigo");
        builder.HasIndex(s => new { s.Estado, s.FechaCreacion }).HasDatabaseName("IX_sql_consultas_estado_fecha");
        builder.HasIndex(s => s.IdConexion).HasDatabaseName("IX_sql_consultas_conexion");

        builder.HasMany(s => s.Versiones)
            .WithOne(v => v.Consulta)
            .HasForeignKey(v => v.IdConsulta)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(s => s.Mensajes)
            .WithOne(m => m.Consulta)
            .HasForeignKey(m => m.IdConsulta)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
