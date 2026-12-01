using FluentAssertions;
using Lefarma.API.Features.OrdenesCompra.Bandeja;
using Lefarma.API.Features.OrdenesCompra.Captura;
using Lefarma.API.Features.OrdenesCompra.Captura.DTOs;
using Lefarma.API.Features.OrdenesCompra.Visibilidad;
using Lefarma.API.Shared.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Moq;
using System.Security.Claims;

namespace Lefarma.UnitTests.Features.OrdenesCompra;

/// <summary>
/// Enlace del controlador: la consulta llega tal cual al servicio, el 400 por combinar estados no consulta nada y
/// los filtros se devuelven en el sobre de siempre.
/// </summary>
public class OrdenCompraBandejaControllerTests
{
    private const int Usuario = 70;

    private readonly Mock<IOrdenCompraService> _servicio = new();
    private readonly Mock<IOrdenCompraVisibilidadService> _visibilidad = new();
    private readonly Mock<IConfiguration> _configuracion = new();

    [Fact]
    public async Task El_controlador_entrega_la_pagina_y_respeta_la_consulta()
    {
        var pagina = new PagedResult<OrdenCompraResponse>
        {
            Items = new List<OrdenCompraResponse> { new() { IdOrden = 1, Folio = "OC-1" } },
            TotalCount = 1,
            Page = 1,
            PageSize = 10,
        };
        _servicio
            .Setup(s => s.GetBandejaAsync(It.IsAny<OrdenCompraBandejaQuery>(), Usuario, It.IsAny<AlcanceOrdenCompra>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(pagina);

        var resultado = await Controlador().GetBandeja(new OrdenCompraBandejaQuery { IdEstado = 2, PageSize = 10 });

        var ok = resultado.Should().BeOfType<OkObjectResult>().Subject;
        var cuerpo = ok.Value.Should().BeOfType<ApiResponse<PagedResult<OrdenCompraResponse>>>().Subject;
        cuerpo.Success.Should().BeTrue();
        cuerpo.Data!.TotalCount.Should().Be(1);
        cuerpo.Data.Items.Should().ContainSingle().Which.Folio.Should().Be("OC-1");
        _servicio.Verify(s => s.GetBandejaAsync(
            It.Is<OrdenCompraBandejaQuery>(q => q.IdEstado == 2 && q.PageSize == 10),
            Usuario,
            It.IsAny<AlcanceOrdenCompra>(),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Combinar_id_estado_con_estados_responde_400_sin_llamar_al_servicio()
    {
        var resultado = await Controlador().GetBandeja(new OrdenCompraBandejaQuery { IdEstado = 2, Estados = "5,8" });

        var malo = resultado.Should().BeOfType<BadRequestObjectResult>().Subject;
        var cuerpo = malo.Value.Should().BeOfType<ApiResponse<object>>().Subject;
        cuerpo.Success.Should().BeFalse();
        cuerpo.Message.Should().Contain("idEstado");
        _servicio.Verify(
            s => s.GetBandejaAsync(It.IsAny<OrdenCompraBandejaQuery>(), It.IsAny<int>(), It.IsAny<AlcanceOrdenCompra>(), It.IsAny<CancellationToken>()),
            Times.Never);
    }

    [Fact]
    public async Task El_controlador_entrega_los_filtros()
    {
        var filtros = new OrdenCompraBandejaFiltrosResponse
        {
            Creadores = { new OrdenCompraBandejaFiltroOpcion { Id = 7, Nombre = "Ana" } },
        };
        _servicio
            .Setup(s => s.GetBandejaFiltrosAsync(Usuario, It.IsAny<AlcanceOrdenCompra>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(filtros);

        var resultado = await Controlador().GetBandejaFiltros();

        var ok = resultado.Should().BeOfType<OkObjectResult>().Subject;
        var cuerpo = ok.Value.Should().BeOfType<ApiResponse<OrdenCompraBandejaFiltrosResponse>>().Subject;
        cuerpo.Data!.Creadores.Should().ContainSingle().Which.Nombre.Should().Be("Ana");
    }

    private OrdenCompraController Controlador()
    {
        _visibilidad
            .Setup(v => v.ResolverAsync(It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(AlcanceOrdenCompra.Vacio(Usuario));

        var contexto = new DefaultHttpContext();
        contexto.User = new ClaimsPrincipal(new ClaimsIdentity(
            new[] { new Claim(ClaimTypes.NameIdentifier, Usuario.ToString()) }, "prueba"));

        return new OrdenCompraController(_servicio.Object, _visibilidad.Object, _configuracion.Object)
        {
            ControllerContext = new ControllerContext { HttpContext = contexto },
        };
    }
}
