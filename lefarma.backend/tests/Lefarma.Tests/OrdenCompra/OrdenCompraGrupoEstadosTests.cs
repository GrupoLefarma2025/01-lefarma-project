using FluentAssertions;
using Lefarma.API.Domain.Entities.Config;
using Lefarma.API.Domain.Entities.Operaciones;
using Lefarma.API.Features.OrdenesCompra.Captura;
using Lefarma.API.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Lefarma.Tests;

public class OrdenCompraGrupoEstadosTests
{
    private static ApplicationDbContext CrearContexto()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"grupo-estados-{Guid.NewGuid():N}")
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

    private static OrdenCompra Orden(int id, WorkflowEstados estado) => new()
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
        FechaSolicitud = new DateTime(2026, 12, 1),
        FechaLimitePago = new DateTime(2026, 12, 15),
        FechaCreacion = new DateTime(2026, 12, 1, 0, id, 0)
    };

    private static List<OrdenCompra> Sembrar(ApplicationDbContext db)
    {
        var estados = new[]
        {
            Estado(1, "CREADA"),
            Estado(2, "REVISION_CXP"),
            Estado(8, "PAGADA"),
            Estado(10, "CERRADA"),
            Estado(11, "RECHAZADA"),
            Estado(12, "CANCELADA")
        };

        var ordenes = new List<OrdenCompra>();
        for (var i = 0; i < estados.Length; i++)
            ordenes.Add(Orden(i + 1, estados[i]));

        db.WorkflowEstados.AddRange(estados);
        db.OrdenesCompra.AddRange(ordenes);
        db.SaveChanges();
        return ordenes;
    }

    private static List<string> Resolver(ApplicationDbContext db, string? grupo)
    {
        var query = OrdenCompraService.AplicarGrupoEstados(db.OrdenesCompra.Include(o => o.Estado).AsQueryable(), grupo);
        return query.ToList().Select(o => o.Estado?.Codigo ?? string.Empty).ToList();
    }

    [Fact]
    public void Sin_Grupo_Devuelve_Todas_Las_Ordenes()
    {
        using var db = CrearContexto();
        Sembrar(db);

        Resolver(db, null).Should().HaveCount(6);
    }

    [Fact]
    public void Pendientes_Excluye_Estados_Terminados()
    {
        using var db = CrearContexto();
        Sembrar(db);

        var codigos = Resolver(db, "pendientes");

        codigos.Should().BeEquivalentTo("CREADA", "REVISION_CXP");
    }

    [Fact]
    public void Terminadas_Contiene_Solo_Estados_Terminados()
    {
        using var db = CrearContexto();
        Sembrar(db);

        var codigos = Resolver(db, "terminadas");

        codigos.Should().BeEquivalentTo("PAGADA", "CERRADA", "RECHAZADA", "CANCELADA");
    }

    [Fact]
    public void Grupo_Ignora_Mayusculas_Y_Espacios()
    {
        using var db = CrearContexto();
        Sembrar(db);

        Resolver(db, "  PENDIENTES ").Should().BeEquivalentTo("CREADA", "REVISION_CXP");
    }

    [Fact]
    public void Grupo_Desconocido_Devuelve_Todas_Las_Ordenes()
    {
        using var db = CrearContexto();
        Sembrar(db);

        Resolver(db, "otro").Should().HaveCount(6);
    }
}


