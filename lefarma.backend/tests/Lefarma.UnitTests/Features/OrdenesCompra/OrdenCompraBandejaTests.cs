using ErrorOr;
using FluentAssertions;
using Lefarma.API.Domain.Entities.Auth;
using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Domain.Entities.Config;
using Lefarma.API.Domain.Entities.Operaciones;
using Lefarma.API.Domain.Interfaces.Config;
using Lefarma.API.Domain.Interfaces.Operaciones;
using Lefarma.API.Features.OrdenesCompra.Bandeja;
using Lefarma.API.Features.OrdenesCompra.Captura;
using Lefarma.API.Features.OrdenesCompra.Captura.DTOs;
using Lefarma.API.Features.OrdenesCompra.Visibilidad;
using Lefarma.API.Features.Profile;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Services.Identity;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Logging;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace Lefarma.UnitTests.Features.OrdenesCompra;

/// <summary>
/// Bandeja paginada de Autorizaciones OC: 25 órdenes visibles para la persona (10 pendientes ajenas, 5 propias,
/// 5 pagadas y 5 rechazadas) más 5 de otra empresa que no debe ver.
/// </summary>
public class OrdenCompraBandejaTests
{
    private const int Usuario = 30;
    private const int OtroCreador = 98;
    private const int Ajeno = 99;

    [Fact]
    public async Task La_bandeja_omite_pagada_y_rechazada_y_pagina_el_resto()
    {
        using var arnes = new Arnes();
        arnes.SembrarTodo();
        var alcance = await arnes.AlcanceDe(Usuario);

        var pagina = Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery(), Usuario, alcance));

        pagina.TotalCount.Should().Be(15);
        pagina.Page.Should().Be(1);
        pagina.PageSize.Should().Be(10);
        pagina.TotalPages.Should().Be(2);
        pagina.Items.Should().HaveCount(10);
        pagina.Items.Should().OnlyContain(o => o.IdEstado != 5 && o.IdEstado != 8);
    }

    [Fact]
    public async Task Las_paginas_no_se_solapan_y_la_ultima_trae_el_resto()
    {
        using var arnes = new Arnes();
        arnes.SembrarTodo();
        var alcance = await arnes.AlcanceDe(Usuario);

        var primera = Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery { Page = 1 }, Usuario, alcance));
        var segunda = Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery { Page = 2 }, Usuario, alcance));

        var ids = primera.Items.Concat(segunda.Items).Select(o => o.IdOrden).ToList();
        primera.Items.Select(o => o.IdOrden).Intersect(segunda.Items.Select(o => o.IdOrden)).Should().BeEmpty();
        ids.Distinct().Should().HaveCount(15);
        segunda.Items.Should().HaveCount(5);
        segunda.TotalPages.Should().Be(2);
    }

    [Fact]
    public async Task Incluir_finalizadas_trae_pagada_y_rechazada()
    {
        using var arnes = new Arnes();
        arnes.SembrarTodo();
        var alcance = await arnes.AlcanceDe(Usuario);

        var pagina = Ok(await arnes.Servicio.GetBandejaAsync(
            new OrdenCompraBandejaQuery { IncluirFinalizadas = true, PageSize = 100 }, Usuario, alcance));

        pagina.TotalCount.Should().Be(25);
        pagina.Items.Should().Contain(o => o.IdEstado == 5);
        pagina.Items.Should().Contain(o => o.IdEstado == 8);
    }

    [Fact]
    public async Task El_page_size_se_respeta_y_nunca_pasa_de_cien()
    {
        using var arnes = new Arnes();
        arnes.SembrarTodo();
        var alcance = await arnes.AlcanceDe(Usuario);

        var cinco = Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery { PageSize = 5 }, Usuario, alcance));
        cinco.Items.Should().HaveCount(5);
        cinco.TotalPages.Should().Be(3);

        var tope = Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery { PageSize = 250 }, Usuario, alcance));
        tope.PageSize.Should().Be(100);
        tope.Items.Should().HaveCount(15);
    }

    [Fact]
    public async Task La_busqueda_entra_por_folio_proveedor_contacto_partidas_y_notas()
    {
        using var arnes = new Arnes();
        arnes.SembrarTodo();
        var alcance = await arnes.AlcanceDe(Usuario);

        Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery { Search = "OC-BANDEJA-00007" }, Usuario, alcance))
            .TotalCount.Should().Be(1);
        Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery { Search = "ACEROS DEL NORTE" }, Usuario, alcance))
            .TotalCount.Should().Be(1);
        Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery { Search = "LAURA" }, Usuario, alcance))
            .TotalCount.Should().Be(1);
        Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery { Search = "TORNILLO" }, Usuario, alcance))
            .TotalCount.Should().Be(1);
        Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery { Search = "sin nota que exista" }, Usuario, alcance))
            .TotalCount.Should().Be(0);
    }

    [Fact]
    public async Task Ordena_por_folio_ascendente_y_total_descendente()
    {
        using var arnes = new Arnes();
        arnes.SembrarTodo();
        var alcance = await arnes.AlcanceDe(Usuario);

        var porFolio = Ok(await arnes.Servicio.GetBandejaAsync(
            new OrdenCompraBandejaQuery { SortBy = "folio", SortDir = "asc", PageSize = 100 }, Usuario, alcance));
        porFolio.Items.Select(o => o.Folio).Should().BeInAscendingOrder();

        var porTotal = Ok(await arnes.Servicio.GetBandejaAsync(
            new OrdenCompraBandejaQuery { SortBy = "total", SortDir = "desc", PageSize = 100 }, Usuario, alcance));
        porTotal.Items.Select(o => o.Total).Should().BeInDescendingOrder();
        porTotal.Items[0].Total.Should().Be(205);
    }

    [Fact]
    public async Task La_visibilidad_deja_fuera_lo_que_no_alcanza()
    {
        using var arnes = new Arnes();
        arnes.SembrarTodo();
        var alcance = await arnes.AlcanceDe(Usuario);

        var pagina = Ok(await arnes.Servicio.GetBandejaAsync(new OrdenCompraBandejaQuery { PageSize = 100 }, Usuario, alcance));

        pagina.TotalCount.Should().Be(15);
        pagina.Items.Select(o => o.IdOrden).Should().NotIntersectWith(new[] { 9001, 9002, 9003, 9004, 9005 });
    }

    [Fact]
    public async Task Los_filtros_salen_de_lo_visible_y_no_de_la_busqueda_actual()
    {
        using var arnes = new Arnes();
        arnes.SembrarTodo();
        var alcance = await arnes.AlcanceDe(Usuario);

        var filtros = Ok(await arnes.Servicio.GetBandejaFiltrosAsync(Usuario, alcance));

        filtros.Creadores.Select(o => o.Id).Should().BeEquivalentTo(new[] { Usuario, OtroCreador });
        filtros.Creadores.Should().NotContain(o => o.Id == Ajeno);
        filtros.Empresas.Should().ContainSingle().Which.Id.Should().Be(3);
        filtros.Flujos.Should().ContainSingle().Which.Id.Should().Be(6);
        filtros.Estados.Select(o => o.Id).Should().BeEquivalentTo(new[] { 2, 5, 8 });
        filtros.Estados.Should().OnlyContain(o => !string.IsNullOrWhiteSpace(o.Nombre));
    }

    [Fact]
    public void Combinar_id_estado_con_listas_se_rechaza_antes_de_consultar()
    {
        new OrdenCompraBandejaQuery { IdEstado = 2, Estados = "5,8" }.Validar().Should().Contain("idEstado");
        new OrdenCompraBandejaQuery { IdEstado = 2, ExcluirEstados = "5" }.Validar().Should().NotBeNull();
        new OrdenCompraBandejaQuery { Estados = "5,8" }.Validar().Should().BeNull();
        new OrdenCompraBandejaQuery { Estados = "5,ocho" }.Validar().Should().NotBeNull();
        new OrdenCompraBandejaQuery { Search = new string('x', 201) }.Validar().Should().NotBeNull();
    }

    [Fact]
    public void Page_y_page_size_se_normalizan()
    {
        var vacia = new OrdenCompraBandejaQuery();
        vacia.Page.Should().Be(1);
        vacia.PageSize.Should().Be(10);

        new OrdenCompraBandejaQuery { Page = 0, PageSize = -3 }.Page.Should().Be(1);
        new OrdenCompraBandejaQuery { PageSize = 0 }.PageSize.Should().Be(10);
        new OrdenCompraBandejaQuery { PageSize = 250 }.PageSize.Should().Be(100);
        new OrdenCompraBandejaQuery { Page = 4 }.Page.Should().Be(4);
    }

    private static T Ok<T>(ErrorOr<T> resultado)
    {
        resultado.IsError.Should().BeFalse(resultado.IsError ? resultado.Errors[0].Description : string.Empty);
        return resultado.Value;
    }

    private sealed class Arnes : IDisposable
    {
        private readonly MemoryCache _cache;

        public ApplicationDbContext App { get; }
        public AsokamDbContext Asokam { get; }
        public OrdenCompraVisibilidadService Visibilidad { get; }
        public OrdenCompraService Servicio { get; }

        public Arnes()
        {
            App = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseInMemoryDatabase($"oc-bandeja-{Guid.NewGuid()}")
                .Options);

            Asokam = new AsokamDbContext(new DbContextOptionsBuilder<AsokamDbContext>()
                .UseInMemoryDatabase($"oc-bandeja-asokam-{Guid.NewGuid()}")
                .Options);

            var asistencias = new AsistenciasDbContext(new DbContextOptionsBuilder<AsistenciasDbContext>()
                .UseInMemoryDatabase($"oc-bandeja-asistencias-{Guid.NewGuid()}")
                .Options);

            _cache = new MemoryCache(new MemoryCacheOptions());
            var permisos = new UserPermissionService(Asokam, _cache);
            Visibilidad = new OrdenCompraVisibilidadService(App, Asokam, permisos, new Mock<IJefeInmediatoResolver>().Object);

            var repo = new Mock<IOrdenCompraRepository>();
            repo.Setup(r => r.GetQueryable()).Returns(() => App.OrdenesCompra.AsQueryable());

            Servicio = new OrdenCompraService(
                repo.Object,
                new Mock<IWorkflowRepository>().Object,
                new Mock<IWorkflowResolver>().Object,
                App,
                Asokam,
                asistencias,
                new Mock<IProfileService>().Object,
                permisos,
                Visibilidad,
                new NullWideEventAccessor(),
                NullLogger<OrdenCompraService>.Instance);
        }

        public async Task<AlcanceOrdenCompra> AlcanceDe(int idUsuario)
        {
            _cache.Set(
                $"user_permissions_{idUsuario}",
                new HashSet<string>(new[] { Permissions.OrdenesCompra.VerPorEmpresa }, StringComparer.Ordinal),
                UserPermissionService.CacheDuration);
            App.UsuariosAlcanceEmpresa.Add(new UsuarioAlcanceEmpresa
            {
                IdUsuario = idUsuario,
                IdEmpresa = 3,
                Activo = true,
                FechaCreacion = DateTime.UtcNow,
            });
            App.SaveChanges();
            return await Visibilidad.ResolverAsync(idUsuario);
        }

        public void SembrarTodo()
        {
            SembrarCatalogos();
            SembrarOrdenes();
        }

        private void SembrarCatalogos()
        {
            App.Empresas.Add(new Empresa { IdEmpresa = 3, Nombre = "Lefarma Norte", FechaCreacion = DateTime.UtcNow });
            // Los catálogos obligatorios de la orden: sin ellos el Include los vuelve INNER JOIN y no vuelve ninguna fila.
            App.Sucursales.Add(new Sucursal { IdSucursal = 1, IdEmpresa = 3, Nombre = "Sucursal Norte", NombreNormalizado = "sucursal norte" });
            App.Areas.Add(new Area { IdArea = 1, IdEmpresa = 3, Nombre = "Compras", NombreNormalizado = "compras" });
            App.TiposGasto.Add(new TipoGasto { IdTipoGasto = 1, Nombre = "Gasto general", NombreNormalizado = "gasto general", Activo = true });
            App.Workflows.Add(new Workflow
            {
                IdWorkflow = 6,
                Nombre = "OC Norte",
                CodigoProceso = CodigoProceso.ORDEN_COMPRA,
                Activo = true,
                FechaCreacion = DateTime.UtcNow,
            });
            App.WorkflowEstados.AddRange(
                new WorkflowEstados { IdEstado = 2, Codigo = WorkflowEstadoCodigo.REVISION, Nombre = "En Revisión" },
                new WorkflowEstados { IdEstado = 5, Codigo = WorkflowEstadoCodigo.PAGADA, Nombre = "Pagada" },
                new WorkflowEstados { IdEstado = 8, Codigo = WorkflowEstadoCodigo.RECHAZADA, Nombre = "Rechazada" });

            Asokam.Usuarios.AddRange(
                new Usuario { IdUsuario = Usuario, NombreCompleto = "Ana Propia", SamAccountName = "ana" },
                new Usuario { IdUsuario = OtroCreador, NombreCompleto = "Beto Ajeno", SamAccountName = "beto" },
                new Usuario { IdUsuario = Ajeno, NombreCompleto = "Carla Oculta", SamAccountName = "carla" });
            App.SaveChanges();
            Asokam.SaveChanges();
        }

        private void SembrarOrdenes()
        {
            var empresa = App.Empresas.Local.Single(e => e.IdEmpresa == 3);
            var workflow = App.Workflows.Local.Single(w => w.IdWorkflow == 6);

            for (var i = 1; i <= 10; i++)
            {
                var orden = SembrarOrden(1000 + i, OtroCreador, 2, $"OC-BANDEJA-{i:D5}", 100 + i, new DateTime(2026, 11, i));
                orden.Empresa = empresa;
                orden.IdWorkflow = workflow.IdWorkflow;
            }

            for (var i = 1; i <= 5; i++)
            {
                var orden = SembrarOrden(1100 + i, OtroCreador, 5, $"OC-PAGADA-{i:D3}", 300 + i, new DateTime(2026, 11, 20 + i));
                orden.Empresa = empresa;
                orden.IdWorkflow = workflow.IdWorkflow;
            }

            for (var i = 1; i <= 5; i++)
            {
                var orden = SembrarOrden(1200 + i, OtroCreador, 8, $"OC-RECHAZADA-{i:D3}", 400 + i, new DateTime(2026, 11, 20 + i));
                orden.Empresa = empresa;
                orden.IdWorkflow = workflow.IdWorkflow;
            }

            for (var i = 1; i <= 5; i++)
            {
                var orden = SembrarOrden(1300 + i, Usuario, 2, $"OC-PROPIA-{i:D3}", 200 + i, new DateTime(2026, 11, 25 + i));
                orden.Empresa = empresa;
                orden.IdWorkflow = workflow.IdWorkflow;
            }

            // Otra empresa y otro flujo: la persona no los alcanza.
            for (var i = 1; i <= 5; i++)
                SembrarOrden(9000 + i, Ajeno, 2, $"OC-OCULTA-{i:D3}", 500 + i, new DateTime(2026, 11, 10 + i), empresa: 9, workflow: 7);

            // Proveedor con contacto y partida, cada dato en una orden distinta para la búsqueda.
            var proveedor = new Proveedor
            {
                IdProveedor = 77,
                RazonSocial = "ACEROS DEL NORTE",
                RazonSocialNormalizada = "aceros del norte",
                FechaRegistro = DateTime.UtcNow,
            };
            App.Proveedores.Add(proveedor);

            var conProveedor = App.OrdenesCompra.Local.Single(o => o.IdOrden == 1003);
            conProveedor.IdProveedor = 77;
            conProveedor.Proveedor = proveedor;

            var conContacto = App.OrdenesCompra.Local.Single(o => o.IdOrden == 1005);
            conContacto.IdProveedor = 78;
            conContacto.Proveedor = new Proveedor
            {
                IdProveedor = 78,
                RazonSocial = "FERRETERIA SUR",
                RazonSocialNormalizada = "ferreteria sur",
                FechaRegistro = DateTime.UtcNow,
                Detalle = new ProveedorDetalle { PersonaContactoNombre = "LAURA MENDOZA" },
            };
            App.Proveedores.Add(conContacto.Proveedor);

            var conPartida = App.OrdenesCompra.Local.Single(o => o.IdOrden == 1004);
            conPartida.Partidas.Add(new OrdenCompraPartida
            {
                IdPartida = 1,
                NumeroPartida = 1,
                Descripcion = "CAJA DE TORNILLO 3/8",
                Cantidad = 2,
                IdUnidadMedida = 1,
                PrecioUnitario = 50,
                Total = 100,
            });

            App.SaveChanges();
        }

        private OrdenCompra SembrarOrden(
            int id,
            int creador,
            int estado,
            string folio,
            decimal total,
            DateTime fecha,
            int empresa = 3,
            int workflow = 6)
        {
            var orden = new OrdenCompra
            {
                IdOrden = id,
                Folio = folio,
                IdEmpresa = empresa,
                IdSucursal = 1,
                IdArea = 1,
                IdTipoGasto = 1,
                IdUsuarioCreador = creador,
                IdWorkflow = workflow,
                IdPasoActual = 1,
                IdEstado = estado,
                FechaLimitePago = fecha.AddDays(30),
                FechaSolicitud = fecha.AddDays(-1),
                FechaCreacion = fecha,
                Total = total,
            };
            App.OrdenesCompra.Add(orden);
            return orden;
        }

        public void Dispose()
        {
            App.Dispose();
            Asokam.Dispose();
            _cache.Dispose();
        }
    }
}
