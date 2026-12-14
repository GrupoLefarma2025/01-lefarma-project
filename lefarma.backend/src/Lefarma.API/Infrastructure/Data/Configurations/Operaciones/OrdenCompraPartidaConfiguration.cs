using Lefarma.API.Domain.Entities.Operaciones;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lefarma.API.Infrastructure.Data.Configurations.Operaciones {
public class OrdenCompraPartidaConfiguration : IEntityTypeConfiguration<OrdenCompraPartida>
    {
        public void Configure(EntityTypeBuilder<OrdenCompraPartida> builder)
        {
            builder.ToTable("ordenes_compra_partidas", "operaciones");
            builder.HasKey(p => p.IdPartida);
            builder.Property(p => p.IdPartida).HasColumnName("id_partida").ValueGeneratedOnAdd();
            builder.Property(p => p.IdOrden).HasColumnName("id_orden");
            builder.Property(p => p.NumeroPartida).HasColumnName("numero_partida");
            builder.Property(p => p.Descripcion).HasColumnName("descripcion").HasColumnType("nvarchar(max)").IsRequired();
            builder.Property(p => p.Cantidad).HasColumnName("cantidad").HasColumnType("decimal(18,2)");
            builder.Property(p => p.IdUnidadMedida).HasColumnName("id_unidad_medida");
            builder.Property(p => p.PrecioUnitario).HasColumnName("precio_unitario").HasColumnType("decimal(18,2)");
            builder.Property(p => p.Descuento).HasColumnName("descuento").HasColumnType("decimal(18,2)").HasDefaultValue(0);
            builder.Property(p => p.IdTipoImpuesto).HasColumnName("id_tipo_impuesto");
            builder.Property(p => p.PorcentajeIva).HasColumnName("porcentaje_iva").HasColumnType("decimal(5,2)");
            builder.Property(p => p.TotalRetenciones).HasColumnName("total_retenciones").HasColumnType("decimal(18,2)").HasDefaultValue(0);
            builder.Property(p => p.OtrosImpuestos).HasColumnName("otros_impuestos").HasColumnType("decimal(18,2)").HasDefaultValue(0);
            builder.Property(p => p.Deducible).HasColumnName("deducible").HasDefaultValue(true);
            builder.Property(p => p.AjusteRedondeo).HasColumnName("ajuste_redondeo").HasColumnType("decimal(18,2)");
            builder.Property(p => p.Total).HasColumnName("total").HasColumnType("decimal(18,2)");
            builder.Property(p => p.IdProveedor).HasColumnName("id_proveedor");
            builder.Property(p => p.IdsCuentasBancarias).HasColumnName("ids_cuentas_bancarias").HasColumnType("nvarchar(max)");
            builder.Property(p => p.RequiereFactura).HasColumnName("requiere_factura").HasDefaultValue(true);
            builder.Property(p => p.TipoComprobante).HasColumnName("tipo_comprobante").HasMaxLength(20);
            builder.Property(p => p.CantidadFacturada).HasColumnName("cantidad_facturada").HasColumnType("decimal(18,3)");
            builder.Property(p => p.ImporteFacturado).HasColumnName("importe_facturado").HasColumnType("decimal(18,2)");
            builder.Property(p => p.EstadoFacturacion).HasColumnName("estado_facturacion").HasDefaultValue((byte)0);
        }
    }
}
