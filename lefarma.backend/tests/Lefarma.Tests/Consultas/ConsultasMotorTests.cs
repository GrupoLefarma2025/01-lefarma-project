using System.Text.Json;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Consultas;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Lefarma.Tests.Consultas;

public sealed class ConsultasMotorTests
{
    private static readonly HashSet<string> PermisosCompletos = ConsultasPruebas.Permisos(
        Permissions.Configuracion.View,
        Permissions.Configuracion.Update,
        Permissions.Configuracion.History);

    [Fact]
    public void Esquema_ExponeFuenteRowKeyColumnasAccionesYValoresPorDefecto()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var esquema = fuente.Esquema;

        Assert.Equal("configuracion.variables", esquema.Fuente);
        Assert.Equal("idVariable", esquema.RowKey);
        Assert.Equal(20, esquema.TamanoDefault);
        Assert.Contains(esquema.Columnas, c => c.Id == "nombre" && c.Tipo == "texto" && c.Buscable);
        Assert.Contains(esquema.Columnas, c => c.Id == "clave" && c.Tipo == "codigo");
        Assert.Contains(esquema.Columnas, c => c.Id == "namespace" && c.Filtrable);
        Assert.DoesNotContain(esquema.Columnas, c => c.Id == "valor" && c.Filtrable);
        Assert.Single(esquema.OrdenDefault);
        Assert.Equal("clave", esquema.OrdenDefault[0].Campo);
        Assert.False(esquema.OrdenDefault[0].Desc);
        Assert.Equal(
            ["editar", "historial", "desactivar", "reactivar"],
            esquema.Acciones.Select(a => a.Id).ToArray());
        Assert.Contains(esquema.Acciones, a => a.Id == "desactivar" && a.Variante == "destructive");
    }

    [Fact]
    public async Task Ejecutar_ColumnaNoDeclarada_DevuelveErrorDeValidacion()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest { Columnas = ["noExiste"] },
            PermisosCompletos);

        Assert.True(resultado.IsError);
        Assert.Equal("Validation.columnas", resultado.FirstError.Code);
    }

    [Fact]
    public async Task Ejecutar_FiltroYOrden_DevuelveFilasFiltradasYOrdenadas()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Columnas = ["nombre", "clave", "activo"],
                Filtros = [new FiltroConsulta { Campo = "activo", Op = "eq", Valor = true }],
                Orden = [new OrdenConsulta { Campo = "nombre", Desc = true }]
            },
            PermisosCompletos);

        Assert.False(resultado.IsError);
        var consulta = resultado.Value;
        Assert.Equal(4, consulta.TotalCount);
        Assert.Equal(
            ["Echo", "Delta", "Charlie", "Alfa"],
            consulta.Filas.Select(f => (string)f["nombre"]!).ToArray());
        Assert.All(consulta.Filas, fila => Assert.Equal(true, fila["activo"]));
    }

    [Fact]
    public async Task Ejecutar_Paginacion_CalculaTotalPaginasEIncluyeRowKey()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Columnas = ["clave"],
                Orden = [new OrdenConsulta { Campo = "clave" }],
                Pagina = 2,
                Tamano = 2
            },
            PermisosCompletos);

        Assert.False(resultado.IsError);
        var consulta = resultado.Value;
        Assert.Equal(5, consulta.TotalCount);
        Assert.Equal(3, consulta.TotalPages);
        Assert.Equal(2, consulta.Pagina);
        Assert.Equal(2, consulta.Tamano);
        Assert.Equal(2, consulta.Filas.Count);
        Assert.Equal("sistema.nombre", consulta.Filas[0]["clave"]);
        Assert.All(consulta.Filas, fila =>
        {
            Assert.Equal(2, fila.Count);
            Assert.True(fila.ContainsKey("idVariable"));
        });
    }

    [Fact]
    public async Task Ejecutar_SinOrden_UsaOrdenPredeterminadoPorClave()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest { Columnas = ["clave"] },
            PermisosCompletos);

        Assert.False(resultado.IsError);
        Assert.Equal(
            [
                "sistema.correo.host",
                "sistema.correo.puerto",
                "sistema.nombre",
                "smtp.host",
                "smtp.puerto"
            ],
            resultado.Value.Filas.Select(f => (string)f["clave"]!).ToArray());
    }

    [Fact]
    public async Task Ejecutar_Agregados_DevuelveMaximoYConteo()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Agregados =
                [
                    new AgregadoConsulta { Campo = "version", Fn = "max" },
                    new AgregadoConsulta { Campo = "idVariable", Fn = "count" }
                ]
            },
            PermisosCompletos);

        Assert.False(resultado.IsError);
        Assert.Equal(14L, resultado.Value.Agregados["version:max"]);
        Assert.Equal(5, resultado.Value.Agregados["idVariable:count"]);
    }

    [Fact]
    public async Task Ejecutar_AccionesPorFila_RespetaEstadoYPermisos()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest(),
            ConsultasPruebas.Permisos(Permissions.Configuracion.View, Permissions.Configuracion.Update));

        Assert.False(resultado.IsError);
        var acciones = resultado.Value.AccionesPorFila;
        Assert.Equal(["editar", "desactivar"], acciones["1"].ToArray());
        Assert.Equal(["editar", "reactivar"], acciones["2"].ToArray());
        Assert.DoesNotContain("historial", acciones.Values.SelectMany(a => a));

        var conHistorial = await fuente.EjecutarAsync(
            new ConsultaRequest { Tamano = 1, Orden = [new OrdenConsulta { Campo = "idVariable" }] },
            ConsultasPruebas.Permisos(
                Permissions.Configuracion.View,
                Permissions.Configuracion.Update,
                Permissions.Configuracion.History));

        Assert.False(conHistorial.IsError);
        Assert.Equal(["editar", "historial", "desactivar"], conHistorial.Value.AccionesPorFila["1"].ToArray());

        var soloLectura = await fuente.EjecutarAsync(
            new ConsultaRequest(),
            ConsultasPruebas.Permisos(Permissions.Configuracion.View));

        Assert.False(soloLectura.IsError);
        Assert.Empty(soloLectura.Value.AccionesPorFila);
    }

    [Fact]
    public async Task Ejecutar_Buscar_RecorreColumnasBuscables()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest { Buscar = "correo", Columnas = ["clave"] },
            PermisosCompletos);

        Assert.False(resultado.IsError);
        Assert.Equal(3, resultado.Value.TotalCount);
        Assert.Equal(
            [ConsultasPruebas.Delta, ConsultasPruebas.Echo, ConsultasPruebas.Alfa],
            resultado.Value.Filas.Select(f => (long)f["idVariable"]!).ToArray());
    }

    [Fact]
    public async Task Ejecutar_FiltroInBetweenYNamespace()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var porNamespace = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Columnas = ["idVariable"],
                Filtros = [new FiltroConsulta { Campo = "namespace", Op = "eq", Valor = "correo" }]
            },
            PermisosCompletos);

        Assert.False(porNamespace.IsError);
        Assert.Equal(
            [ConsultasPruebas.Delta, ConsultasPruebas.Echo],
            porNamespace.Value.Filas.Select(f => (long)f["idVariable"]!).ToArray());

        var porBetween = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Columnas = ["idVariable"],
                Filtros = [new FiltroConsulta { Campo = "version", Op = "between", Valor = new object[] { 2, 7 } }]
            },
            PermisosCompletos);

        Assert.False(porBetween.IsError);
        Assert.Equal(4, porBetween.Value.TotalCount);

        var porIn = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Columnas = ["idVariable"],
                Filtros = [new FiltroConsulta { Campo = "tipoDato", Op = "in", Valor = new object[] { "string", "json" } }]
            },
            PermisosCompletos);

        Assert.False(porIn.IsError);
        Assert.Equal(3, porIn.Value.TotalCount);
    }

    [Fact]
    public async Task Ejecutar_ValorJson_SeConvierteAlTipoDeLaColumna()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Filtros =
                [
                    new FiltroConsulta
                    {
                        Campo = "activo",
                        Op = "eq",
                        Valor = JsonSerializer.SerializeToElement(true)
                    },
                    new FiltroConsulta
                    {
                        Campo = "fechaModificacion",
                        Op = "gte",
                        Valor = JsonSerializer.SerializeToElement("2026-02-01T00:00:00Z")
                    }
                ]
            },
            PermisosCompletos);

        Assert.False(resultado.IsError);
        Assert.Equal(3, resultado.Value.TotalCount);
    }

    [Fact]
    public async Task Ejecutar_TamanoFueraDeRango_DevuelveErrorDeValidacion()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(new ConsultaRequest { Tamano = 501 }, PermisosCompletos);

        Assert.True(resultado.IsError);
        Assert.Equal("Validation.tamano", resultado.FirstError.Code);

        var pagina = await fuente.EjecutarAsync(new ConsultaRequest { Pagina = 0 }, PermisosCompletos);

        Assert.True(pagina.IsError);
        Assert.Equal("Validation.pagina", pagina.FirstError.Code);
    }

    [Fact]
    public async Task Ejecutar_OperadorNoPermitidoParaElTipo_DevuelveErrorDeValidacion()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Filtros = [new FiltroConsulta { Campo = "activo", Op = "contains", Valor = "true" }]
            },
            PermisosCompletos);

        Assert.True(resultado.IsError);
        Assert.Equal("Validation.filtros", resultado.FirstError.Code);
    }

    [Fact]
    public async Task Ejecutar_CampoDeFiltroNoDeclaradoONoFiltrable_DevuelveErrorDeValidacion()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var noDeclarado = await fuente.EjecutarAsync(
            new ConsultaRequest { Filtros = [new FiltroConsulta { Campo = "inexistente", Op = "eq", Valor = 1 }] },
            PermisosCompletos);

        Assert.True(noDeclarado.IsError);
        Assert.Equal("Validation.filtros", noDeclarado.FirstError.Code);

        var noFiltrable = await fuente.EjecutarAsync(
            new ConsultaRequest { Filtros = [new FiltroConsulta { Campo = "valor", Op = "eq", Valor = "x" }] },
            PermisosCompletos);

        Assert.True(noFiltrable.IsError);
        Assert.Equal("Validation.filtros", noFiltrable.FirstError.Code);
    }

    [Fact]
    public async Task Ejecutar_OrdenNoDeclaradoONoOrdenable_DevuelveErrorDeValidacion()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var noDeclarado = await fuente.EjecutarAsync(
            new ConsultaRequest { Orden = [new OrdenConsulta { Campo = "inexistente" }] },
            PermisosCompletos);

        Assert.True(noDeclarado.IsError);
        Assert.Equal("Validation.orden", noDeclarado.FirstError.Code);

        var noOrdenable = await fuente.EjecutarAsync(
            new ConsultaRequest { Orden = [new OrdenConsulta { Campo = "valor" }] },
            PermisosCompletos);

        Assert.True(noOrdenable.IsError);
        Assert.Equal("Validation.orden", noOrdenable.FirstError.Code);
    }

    [Fact]
    public async Task Ejecutar_AgregadoNoPermitido_DevuelveErrorDeValidacion()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest { Agregados = [new AgregadoConsulta { Campo = "nombre", Fn = "sum" }] },
            PermisosCompletos);

        Assert.True(resultado.IsError);
        Assert.Equal("Validation.agregados", resultado.FirstError.Code);
    }

    [Fact]
    public async Task Ejecutar_AgregadoMaxSobreColumnaAnulable_NoLanzaYDevuelveValor()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Agregados = [new AgregadoConsulta { Campo = "idModulo", Fn = "max" }]
            },
            PermisosCompletos);

        Assert.False(resultado.IsError);
        Assert.Equal(ConsultasPruebas.ModuloSistema, resultado.Value.Agregados["idModulo:max"]);
    }

    [Fact]
    public async Task Ejecutar_AgregadosCombinados_DevuelveTodosLosCalculosEnUnaConsulta()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Agregados =
                [
                    new AgregadoConsulta { Campo = "version", Fn = "max" },
                    new AgregadoConsulta { Campo = "version", Fn = "min" },
                    new AgregadoConsulta { Campo = "version", Fn = "sum" },
                    new AgregadoConsulta { Campo = "version", Fn = "avg" },
                    new AgregadoConsulta { Campo = "idVariable", Fn = "count" },
                    new AgregadoConsulta { Campo = "idModulo", Fn = "max" },
                    new AgregadoConsulta { Campo = "fechaModificacion", Fn = "max" }
                ]
            },
            PermisosCompletos);

        Assert.False(resultado.IsError);
        var agregados = resultado.Value.Agregados;
        Assert.Equal(14L, agregados["version:max"]);
        Assert.Equal(2L, agregados["version:min"]);
        Assert.Equal(31L, agregados["version:sum"]);
        Assert.Equal(6.2, (double)agregados["version:avg"]!);
        Assert.Equal(5, agregados["idVariable:count"]);
        Assert.Equal(ConsultasPruebas.ModuloSistema, agregados["idModulo:max"]);
        Assert.Equal(
            new DateTime(2026, 3, 1, 9, 30, 0, DateTimeKind.Utc),
            agregados["fechaModificacion:max"]);
    }

    [Fact]
    public async Task Ejecutar_AgregadosSinFilas_DevuelveConteoCeroYRestoNulo()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest
            {
                Filtros = [new FiltroConsulta { Campo = "tipoDato", Op = "eq", Valor = "inexistente" }],
                Agregados =
                [
                    new AgregadoConsulta { Campo = "idVariable", Fn = "count" },
                    new AgregadoConsulta { Campo = "version", Fn = "max" }
                ]
            },
            PermisosCompletos);

        Assert.False(resultado.IsError);
        Assert.Equal(0, resultado.Value.Agregados["idVariable:count"]);
        Assert.Null(resultado.Value.Agregados["version:max"]);
    }

    [Fact]
    public async Task Ejecutar_FiltroConValorJsonNulo_DevuelveErrorDeValidacion()
    {
        using var contexto = ConsultasPruebas.CrearContexto();
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var resultado = await fuente.EjecutarAsync(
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
            PermisosCompletos);

        Assert.True(resultado.IsError);
        Assert.Equal("Validation.filtros", resultado.FirstError.Code);
    }

    [Fact]
    public async Task Ejecutar_OrdenConEmpates_DesempataPorRowKeyEntrePaginas()
    {
        using var contexto = ConsultasPruebas.CrearContexto(inverso: true);
        var fuente = ConsultasPruebas.CrearFuente(contexto);

        var paginas = new List<long[]>();
        for (var numero = 1; numero <= 3; numero++)
        {
            var resultado = await fuente.EjecutarAsync(
                new ConsultaRequest
                {
                    Columnas = ["idVariable"],
                    Orden = [new OrdenConsulta { Campo = "activo" }],
                    Pagina = numero,
                    Tamano = 2
                },
                PermisosCompletos);

            Assert.False(resultado.IsError);
            paginas.Add(resultado.Value.Filas.Select(f => (long)f["idVariable"]!).ToArray());
        }

        Assert.Equal(new[] { ConsultasPruebas.Bravo, ConsultasPruebas.Alfa }, paginas[0]);
        Assert.Equal(new[] { ConsultasPruebas.Charlie, ConsultasPruebas.Delta }, paginas[1]);
        Assert.Equal(new[] { ConsultasPruebas.Echo }, paginas[2]);
    }

    [Fact]
    public async Task Ejecutar_ColumnasDeModulo_SeResuelvenSinEntidadesRastreadas()
    {
        var opciones = ConsultasPruebas.Opciones($"consultas-modulo-{Guid.NewGuid()}");
        using (var siembra = new ApplicationDbContext(opciones))
        {
            ConsultasPruebas.Sembrar(siembra);
        }

        using var contexto = new ApplicationDbContext(opciones);
        Assert.Empty(contexto.ChangeTracker.Entries());

        var fuente = ConsultasPruebas.CrearFuente(contexto);
        var resultado = await fuente.EjecutarAsync(
            new ConsultaRequest { Columnas = ["clave", "modulo", "moduloNombre", "moduloColor"] },
            PermisosCompletos);

        Assert.False(resultado.IsError);
        var conModulo = Assert.Single(resultado.Value.Filas, f => (string)f["clave"]! == "sistema.nombre");
        Assert.Equal("sistema", conModulo["modulo"]);
        Assert.Equal("Sistema", conModulo["moduloNombre"]);
        Assert.Equal("#eb6c36", conModulo["moduloColor"]);

        var sinModulo = Assert.Single(resultado.Value.Filas, f => (string)f["clave"]! == "smtp.host");
        Assert.Null(sinModulo["modulo"]);
        Assert.Null(sinModulo["moduloNombre"]);
        Assert.Null(sinModulo["moduloColor"]);
    }
}
