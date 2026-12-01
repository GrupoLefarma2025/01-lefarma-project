using System.Security.Claims;
using System.Text.Json;
using Lefarma.API.Domain.Entities.Auth;
using Lefarma.API.Features.Configuracion.Consultas;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Services.Identity;
using Lefarma.API.Shared.Consultas;
using Lefarma.API.Shared.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Lefarma.Tests.Consultas;

public sealed class ConsultasControllerTests
{
    private const int IdUsuario = 7;

    [Fact]
    public async Task Consultar_FuenteNoRegistrada_Devuelve404()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        using var permiso = CrearPermisos("configuracion.view");
        var controller = CrearController(contexto, permiso.Servicio);

        var resultado = await controller.Consultar("no.existe", new ConsultaRequest(), CancellationToken.None);

        var notFound = Assert.IsType<NotFoundObjectResult>(resultado);
        var respuesta = Assert.IsType<ApiResponse<ConsultaResultado>>(notFound.Value);
        Assert.False(respuesta.Success);
    }

    [Fact]
    public async Task ObtenerEsquema_FuenteNoRegistrada_Devuelve404()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        using var permiso = CrearPermisos("configuracion.view");
        var controller = CrearController(contexto, permiso.Servicio);

        var resultado = await controller.ObtenerEsquema("no.existe");

        Assert.IsType<NotFoundObjectResult>(resultado);
    }

    [Fact]
    public async Task ObtenerEsquema_SinPermisoDeLectura_Devuelve403()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        using var permiso = CrearPermisos("otro.permiso");
        var controller = CrearController(contexto, permiso.Servicio);

        var resultado = await controller.ObtenerEsquema("configuracion.variables");

        var prohibido = Assert.IsType<ObjectResult>(resultado);
        Assert.Equal(StatusCodes.Status403Forbidden, prohibido.StatusCode);
    }

    [Fact]
    public async Task Consultar_SinPermisoDeLectura_Devuelve403()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        using var permiso = CrearPermisos("otro.permiso");
        var controller = CrearController(contexto, permiso.Servicio);

        var resultado = await controller.Consultar("configuracion.variables", new ConsultaRequest(), CancellationToken.None);

        var prohibido = Assert.IsType<ObjectResult>(resultado);
        Assert.Equal(StatusCodes.Status403Forbidden, prohibido.StatusCode);
        var respuesta = Assert.IsType<ApiResponse<object>>(prohibido.Value);
        Assert.False(respuesta.Success);
    }

    [Fact]
    public async Task Consultar_ConPermiso_DevuelveResultadoConApiResponse()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        using var permiso = CrearPermisos("configuracion.view");
        var controller = CrearController(contexto, permiso.Servicio);

        var resultado = await controller.Consultar(
            "configuracion.variables",
            new ConsultaRequest { Columnas = ["clave"], Tamano = 2 },
            CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(resultado);
        var respuesta = Assert.IsType<ApiResponse<ConsultaResultado>>(ok.Value);
        Assert.True(respuesta.Success);
        Assert.NotNull(respuesta.Data);
        Assert.Equal(5, respuesta.Data!.TotalCount);
        Assert.Equal(2, respuesta.Data.Filas.Count);
    }

    [Fact]
    public async Task ObtenerEsquema_FuenteRegistrada_DevuelveEsquema()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        using var permiso = CrearPermisos("configuracion.view");
        var controller = CrearController(contexto, permiso.Servicio);

        var resultado = await controller.ObtenerEsquema("configuracion.variables");

        var ok = Assert.IsType<OkObjectResult>(resultado);
        var respuesta = Assert.IsType<ApiResponse<ConsultaEsquema>>(ok.Value);
        Assert.True(respuesta.Success);
        Assert.Equal("idVariable", respuesta.Data!.RowKey);
    }

    [Fact]
    public async Task Consultar_FiltroConValorNulo_Devuelve400()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        using var permiso = CrearPermisos("configuracion.view");
        var controller = CrearController(contexto, permiso.Servicio);

        var resultado = await controller.Consultar(
            "configuracion.variables",
            new ConsultaRequest
            {
                Filtros =
                [
                    new FiltroConsulta
                    {
                        Campo = "activo",
                        Op = "eq",
                        Valor = JsonSerializer.SerializeToElement<object?>(null)
                    }
                ]
            },
            CancellationToken.None);

        var badRequest = Assert.IsType<BadRequestObjectResult>(resultado);
        var respuesta = Assert.IsType<ApiResponse<object>>(badRequest.Value);
        Assert.False(respuesta.Success);
        Assert.Equal("Validation.filtros", respuesta.Errors![0].Code);
    }

    private static ConsultasController CrearController(ApplicationDbContext contexto, UserPermissionService permiso)
    {
        var controller = new ConsultasController(
            [new ConfigVariablesFuente(contexto)],
            permiso)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    RequestServices = new ServiceCollection().BuildServiceProvider(),
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        [new Claim(ClaimTypes.NameIdentifier, IdUsuario.ToString())],
                        "prueba"))
                }
            }
        };

        return controller;
    }

    private static PermisosDePrueba CrearPermisos(params string[] codigos)
    {
        var options = new DbContextOptionsBuilder<AsokamDbContext>()
            .UseInMemoryDatabase($"permisos-{Guid.NewGuid()}")
            .Options;
        var asokam = new AsokamDbContext(options);

        var ids = codigos.Select((codigo, indice) => new Permiso
        {
            IdPermiso = indice + 1,
            CodigoPermiso = codigo,
            NombrePermiso = codigo,
            EsActivo = true
        }).ToList();

        asokam.Permisos.AddRange(ids);
        asokam.Roles.Add(new Rol { IdRol = 1, NombreRol = "Consulta", EsActivo = true });
        asokam.RolesPermisos.AddRange(ids.Select(permiso => new RolPermiso
        {
            IdRolPermiso = permiso.IdPermiso,
            IdRol = 1,
            IdPermiso = permiso.IdPermiso
        }));
        asokam.UsuariosRoles.Add(new UsuarioRol { IdUsuarioRol = 1, IdUsuario = IdUsuario, IdRol = 1 });
        asokam.SaveChanges();

        var cache = new MemoryCache(new MemoryCacheOptions());
        return new PermisosDePrueba(new UserPermissionService(asokam, cache), cache, asokam);
    }

    private sealed record PermisosDePrueba(
        UserPermissionService Servicio,
        MemoryCache Cache,
        AsokamDbContext Contexto) : IDisposable
    {
        public void Dispose()
        {
            Cache.Dispose();
            Contexto.Dispose();
        }
    }
}
