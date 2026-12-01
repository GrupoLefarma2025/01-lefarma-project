using FluentAssertions;
using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Domain.Entities.Config;
using Lefarma.API.Domain.Entities.Operaciones;
using Lefarma.API.Features.OrdenesCompra.Captura;
using Lefarma.API.Features.OrdenesCompra.Captura.DTOs;
using Lefarma.API.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Lefarma.Tests;

public class OrdenCompraBandejaTests
{
    private static ApplicationDbContext CrearContexto()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"bandeja-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDbContext(options);
    }

    private static WorkflowEstados Estado(int id, string codigo) => new()
    {
        IdEstado = id,
        Codigo = codigo,
        Nombre = codigo,
        Activo = true
    };

    private static OrdenCompra Orden(
        int id,
        WorkflowEstados estado,
        decimal total = 100m,
        DateTime? fechaLimite = null,
        string? notas = null,
        int? idProveedor = null) => new()
    {
        IdOrden = id,
        Folio = $"OC-{id:0000}",
        IdEmpresa = 1,
        IdSucursal = 1,
        IdArea = 1,
        IdTipoGasto = 1,
        IdUsuarioCreador = 1,
        IdEstado = estado.IdEstado,
        Estado = estado,
        IdWorkflow = 1,
        IdProveedor = idProveedor,
        NotasGenerales = notas,
        FechaSolicitud = DateTime.Today,
        FechaLimitePago = fechaLimite ?? DateTime.Today.AddDays(30),
        FechaCreacion = DateTime.Today.AddMinutes(id),
        Total = total
    };

    [Fact]
    public void Busqueda_Encuentra_Por_Folio_Proveedor_Y_Notas()
    {
        using var db = CrearContexto();
        var estado = Estado(1, "REVISION");
        var proveedor = new Proveedor
        {
            IdProveedor = 5,
            RazonSocial = "FARMACIA CENTRAL SA",
            RazonSocialNormalizada = "FARMACIA CENTRAL SA"
        };

        db.WorkflowEstados.Add(estado);
        db.Proveedores.Add(proveedor);
        db.OrdenesCompra.AddRange(
            Orden(1, estado, notas: "entrega urgente", idProveedor: 5),
            Orden(2, estado, notas: "sin pendientes"));
        db.SaveChanges();

        var q = db.OrdenesCompra.Include(o => o.Proveedor).AsQueryable();

        OrdenCompraService.AplicarBusqueda(q, "FARMACIA").ToList().Select(o => o.IdOrden)
            .Should().BeEquivalentTo(new[] { 1 });
        OrdenCompraService.AplicarBusqueda(q, "urgente").ToList().Select(o => o.IdOrden)
            .Should().BeEquivalentTo(new[] { 1 });
        OrdenCompraService.AplicarBusqueda(q, "OC-0002").ToList().Select(o => o.IdOrden)
            .Should().BeEquivalentTo(new[] { 2 });
        OrdenCompraService.AplicarBusqueda(q, "inexistente").ToList()
            .Should().BeEmpty();
    }

    [Fact]
    public void Busqueda_Vacia_Devuelve_Todo()
    {
        using var db = CrearContexto();
        var estado = Estado(1, "REVISION");
        db.WorkflowEstados.Add(estado);
        db.OrdenesCompra.AddRange(Orden(1, estado), Orden(2, estado));
        db.SaveChanges();

        OrdenCompraService.AplicarBusqueda(db.OrdenesCompra.AsQueryable(), "   ").ToList()
            .Should().HaveCount(2);
    }

    [Fact]
    public async Task Resumen_Calcula_Totales_Y_Conteos_Por_Estado()
    {
        using var db = CrearContexto();
        var revision = Estado(1, "REVISION");
        var pagada = Estado(8, "PAGADA");
        var cerrada = Estado(10, "CERRADA");
        var rechazada = Estado(11, "RECHAZADA");
        var cancelada = Estado(12, "CANCELADA");

        db.WorkflowEstados.AddRange(revision, pagada, cerrada, rechazada, cancelada);
        db.OrdenesCompra.AddRange(
            Orden(1, revision, total: 100m, fechaLimite: DateTime.Today.AddDays(-2)),
            Orden(2, revision, total: 200m, fechaLimite: DateTime.Today.AddDays(3)),
            Orden(3, pagada, total: 300m),
            Orden(4, cerrada, total: 400m),
            Orden(5, rechazada, total: 500m),
            Orden(6, cancelada, total: 600m));
        db.SaveChanges();

        var resumen = await OrdenCompraService.CalcularResumenAsync(db.OrdenesCompra.AsQueryable());

        resumen.Total.Should().Be(6);
        resumen.MontoTotal.Should().Be(2100m);
        resumen.Vencidas.Should().Be(1);
        resumen.PorVencerSieteDias.Should().Be(1);
        resumen.Pagadas.Should().Be(1);
        resumen.Cerradas.Should().Be(1);
        resumen.Rechazadas.Should().Be(1);
        resumen.Canceladas.Should().Be(1);
    }

    [Fact]
    public void Filtros_Anio_Creacion_Monto_Y_Vencidas()
    {
        using var db = CrearContexto();
        var estado = Estado(1, "REVISION");
        db.WorkflowEstados.Add(estado);

        var orden2025 = Orden(1, estado, total: 100m, fechaLimite: DateTime.Today.AddDays(-1));
        orden2025.FechaCreacion = new DateTime(2025, 6, 1);

        var orden2026a = Orden(2, estado, total: 500m, fechaLimite: DateTime.Today.AddDays(5));
        orden2026a.FechaCreacion = new DateTime(2026, 1, 15);

        var orden2026b = Orden(3, estado, total: 1000m, fechaLimite: DateTime.Today.AddDays(10));
        orden2026b.FechaCreacion = new DateTime(2026, 7, 1);

        db.OrdenesCompra.AddRange(orden2025, orden2026a, orden2026b);
        db.SaveChanges();

        var q = db.OrdenesCompra.AsQueryable();

        OrdenCompraService.AplicarFiltrosSimples(q, new OrdenCompraRequest { AnioCreacion = 2026 })
            .ToList().Select(o => o.IdOrden).Should().BeEquivalentTo(new[] { 2, 3 });

        OrdenCompraService.AplicarFiltrosSimples(q, new OrdenCompraRequest { MontoMin = 200m, MontoMax = 600m })
            .ToList().Select(o => o.IdOrden).Should().BeEquivalentTo(new[] { 2 });

        OrdenCompraService.AplicarFiltrosSimples(q, new OrdenCompraRequest { SoloVencidas = true })
            .ToList().Select(o => o.IdOrden).Should().BeEquivalentTo(new[] { 1 });

        OrdenCompraService.AplicarFiltrosSimples(q, new OrdenCompraRequest { IdTipoGasto = 1 })
            .ToList().Should().HaveCount(3);
    }

    [Fact]
    public async Task Resumen_Sin_Ordenes_Devuelve_Ceros()
    {
        using var db = CrearContexto();

        var resumen = await OrdenCompraService.CalcularResumenAsync(db.OrdenesCompra.AsQueryable());

        resumen.Total.Should().Be(0);
        resumen.MontoTotal.Should().Be(0m);
        resumen.Vencidas.Should().Be(0);
    }
}


