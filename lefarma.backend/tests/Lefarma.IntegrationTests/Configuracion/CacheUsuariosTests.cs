using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Lefarma.API.Domain.Entities.Auth;
using Lefarma.API.Features.Auth;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Services.Identity;
using Lefarma.API.Shared.Constants;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Lefarma.IntegrationTests.Configuracion;

/// <summary>
/// "Caché de usuarios" contra la API y las bases reales del entorno de desarrollo:
/// config.cache_limpiezas en Lefarma (script 0007) y usuarios/permisos en Asokam.
/// Cada limpieza que crea una prueba se borra al terminar esa prueba, y las
/// limpiezas reales que ya estaban pendientes vuelven a quedar pendientes.
/// </summary>
public sealed class CacheUsuariosTests : IClassFixture<CacheUsuariosTests.Fabrica>, IAsyncLifetime
{
    public sealed class Fabrica : WebApplicationFactory<Program>
    {
        private readonly string _webRoot = Path.Combine(Path.GetTempPath(), $"lefarma-cache-{Guid.NewGuid():N}");
        private Task<(Usuario ConPermiso, Usuario SinPermiso)>? _usuarios;

        public Fabrica() => Directory.CreateDirectory(Path.Combine(_webRoot, "media", "help"));

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            // Program.cs exige wwwroot/media/help al arrancar.
            builder.UseWebRoot(_webRoot);
            builder.ConfigureTestServices(services =>
            {
                // Solo la API: sin trabajos en segundo plano (correo, telemetría…).
                foreach (var d in services.Where(d => d.ServiceType == typeof(IHostedService)).ToList())
                {
                    services.Remove(d);
                }
            });
        }

        public Task<(Usuario ConPermiso, Usuario SinPermiso)> UsuariosAsync() => _usuarios ??= BuscarUsuariosAsync();

        private async Task<(Usuario, Usuario)> BuscarUsuariosAsync()
        {
            using var scope = Services.CreateScope();
            var asokam = scope.ServiceProvider.GetRequiredService<AsokamDbContext>();
            var permisos = scope.ServiceProvider.GetRequiredService<UserPermissionService>();
            const string codigo = Permissions.Configuracion.Update;

            var porRol = asokam.UsuariosRoles
                .Where(ur => ur.Rol.EsActivo && asokam.RolesPermisos.Any(rp =>
                    rp.IdRol == ur.IdRol && rp.Permiso.EsActivo && rp.Permiso.CodigoPermiso == codigo))
                .Select(ur => ur.IdUsuario);
            var directos = asokam.UsuariosPermisos
                .Where(up => up.EsConcedido && up.Permiso.EsActivo && up.Permiso.CodigoPermiso == codigo)
                .Select(up => up.IdUsuario);
            var candidatos = await porRol.Concat(directos).Distinct().ToListAsync();

            var activos = asokam.Usuarios.AsNoTracking().Where(u => u.EsActivo && !u.EsAnonimo && !u.EsRobot);

            Usuario? conPermiso = null;
            foreach (var u in await activos.Where(u => candidatos.Contains(u.IdUsuario)).OrderBy(u => u.IdUsuario).ToListAsync())
            {
                if ((await permisos.GetPermissionsAsync(u.IdUsuario)).Contains(codigo))
                {
                    conPermiso = u;
                    break;
                }
            }

            Usuario? sinPermiso = null;
            foreach (var u in await activos.Where(u => !candidatos.Contains(u.IdUsuario)).OrderBy(u => u.IdUsuario).Take(50).ToListAsync())
            {
                if (!(await permisos.GetPermissionsAsync(u.IdUsuario)).Contains(codigo))
                {
                    sinPermiso = u;
                    break;
                }
            }

            conPermiso.Should().NotBeNull($"debe existir en Asokam un usuario activo con {codigo}");
            sinPermiso.Should().NotBeNull($"debe existir en Asokam un usuario activo sin {codigo}");
            return (conPermiso!, sinPermiso!);
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            try { Directory.Delete(_webRoot, recursive: true); } catch (IOException) { }
        }
    }

    private const string RutaListado = "/api/consultas/configuracion.cache-usuarios";

    private readonly Fabrica _fabrica;
    private readonly List<long> _creadas = new();
    private readonly List<long> _pendientesPrevias = new();
    private readonly DateTime _inicio = DateTime.UtcNow.AddSeconds(-1);

    public CacheUsuariosTests(Fabrica fabrica) => _fabrica = fabrica;

    public Task InitializeAsync() => Task.CompletedTask;

    public async Task DisposeAsync()
    {
        using var scope = _fabrica.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        if (_creadas.Count > 0)
        {
            await db.CacheLimpiezas
                .Where(c => _creadas.Contains(c.IdCacheLimpieza))
                .ExecuteDeleteAsync();
        }

        if (_pendientesPrevias.Count > 0)
        {
            await db.CacheLimpiezas
                .Where(c => _pendientesPrevias.Contains(c.IdCacheLimpieza))
                .ExecuteUpdateAsync(s => s.SetProperty(c => c.FechaAplicacion, (DateTime?)null));
        }
    }

    /// <summary>Guarda las limpiezas reales pendientes del usuario para dejarlas igual al final.</summary>
    private async Task ConservarPendientesAsync(int idUsuario)
    {
        using var scope = _fabrica.Services.CreateScope();
        _pendientesPrevias.AddRange(await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>()
            .CacheLimpiezas.AsNoTracking()
            .Where(c => c.IdUsuarioObjetivo == idUsuario && c.FechaAplicacion == null)
            .Select(c => c.IdCacheLimpieza)
            .ToListAsync());
    }

    private async Task<HttpClient> ClienteComoAsync(Usuario usuario)
    {
        using var scope = _fabrica.Services.CreateScope();
        var token = await scope.ServiceProvider.GetRequiredService<ITokenService>().GenerateAccessTokenAsync(usuario);
        token.IsError.Should().BeFalse(token.IsError ? token.FirstError.Description : "");

        var cliente = _fabrica.CreateClient();
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token.Value);
        return cliente;
    }

    private static async Task<JsonElement> DataAsync(HttpResponseMessage respuesta)
    {
        var cuerpo = await respuesta.Content.ReadAsStringAsync();
        respuesta.StatusCode.Should().Be(HttpStatusCode.OK, cuerpo);
        return JsonDocument.Parse(cuerpo).RootElement.GetProperty("data").Clone();
    }

    private static async Task<JsonElement> ListarAsync(HttpClient cliente, object consulta)
        => await DataAsync(await cliente.PostAsJsonAsync(RutaListado, consulta));

    private static object PorId(int idUsuario) => new { campo = "idUsuario", op = "eq", valor = idUsuario };

    private async Task<long> LimpiarAsync(HttpClient cliente, object cuerpo)
    {
        var data = await DataAsync(await cliente.PostAsJsonAsync("/api/configuracion/cache/limpiar", cuerpo));
        var id = data.GetProperty("idCacheLimpieza").GetInt64();
        _creadas.Add(id);
        return id;
    }

    private static async Task<long> SincronizarAsync(HttpClient cliente, long? epocaLocal)
        => (await SincronizarCompletoAsync(cliente, epocaLocal)).Epoca;

    private static async Task<(long Epoca, bool Reiniciar)> SincronizarCompletoAsync(HttpClient cliente, long? epocaLocal)
    {
        var data = await DataAsync(await cliente.PostAsJsonAsync("/api/configuracion/cache/sincronizar", new { epocaLocal }));
        return (data.GetProperty("epoca").GetInt64(), data.GetProperty("reiniciar").GetBoolean());
    }

    private async Task<DateTime?> FechaAplicacionAsync(long id)
    {
        using var scope = _fabrica.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>()
            .CacheLimpiezas.AsNoTracking()
            .Where(c => c.IdCacheLimpieza == id)
            .Select(c => c.FechaAplicacion)
            .SingleAsync();
    }

    private async Task<int> CreadasPorAsync(int idUsuario)
    {
        using var scope = _fabrica.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>()
            .CacheLimpiezas.AsNoTracking()
            .CountAsync(c => c.IdUsuarioCreacion == idUsuario && c.FechaCreacion >= _inicio);
    }

    [Fact]
    public async Task Version_es_anonima_y_trae_la_epoca_de_cache()
    {
        var respuesta = await _fabrica.CreateClient().GetAsync("/api/version");

        respuesta.StatusCode.Should().Be(HttpStatusCode.OK);
        respuesta.Headers.CacheControl!.NoStore.Should().BeTrue();
        var json = JsonDocument.Parse(await respuesta.Content.ReadAsStringAsync()).RootElement;
        json.GetProperty("version").GetString().Should().NotBeNullOrWhiteSpace();
        json.GetProperty("epocaCache").GetInt64().Should().BeGreaterThanOrEqualTo(0);
    }

    [Theory]
    [InlineData("POST", "/api/configuracion/cache/sincronizar")]
    [InlineData("POST", "/api/configuracion/cache/limpiar")]
    [InlineData("GET", "/api/configuracion/cache/estado")]
    [InlineData("GET", "/api/configuracion/cache/historial")]
    [InlineData("POST", RutaListado)]
    public async Task Sin_sesion_responde_401(string metodo, string ruta)
    {
        var peticion = new HttpRequestMessage(new HttpMethod(metodo), ruta);
        if (metodo == "POST")
        {
            peticion.Content = JsonContent.Create(new { alcance = "global" });
        }

        var respuesta = await _fabrica.CreateClient().SendAsync(peticion);

        respuesta.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Sin_configuracion_update_no_ve_ni_limpia_y_no_queda_registro()
    {
        var (_, sinPermiso) = await _fabrica.UsuariosAsync();
        var cliente = await ClienteComoAsync(sinPermiso);

        (await cliente.GetAsync("/api/configuracion/cache/estado")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await cliente.GetAsync("/api/configuracion/cache/historial")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await cliente.PostAsJsonAsync(RutaListado, new { })).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await cliente.PostAsJsonAsync("/api/configuracion/cache/limpiar", new { alcance = "global" }))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await cliente.PostAsJsonAsync("/api/configuracion/cache/limpiar", new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario }))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);

        (await CreadasPorAsync(sinPermiso.IdUsuario)).Should().Be(0);
    }

    [Fact]
    public async Task Limpiar_rechaza_datos_invalidos_sin_registrar_nada()
    {
        var (conPermiso, sinPermiso) = await _fabrica.UsuariosAsync();
        var cliente = await ClienteComoAsync(conPermiso);

        async Task<HttpStatusCode> Enviar(object cuerpo) =>
            (await cliente.PostAsJsonAsync("/api/configuracion/cache/limpiar", cuerpo)).StatusCode;

        (await Enviar(new { alcance = "todos" })).Should().Be(HttpStatusCode.BadRequest);
        (await Enviar(new { alcance = "" })).Should().Be(HttpStatusCode.BadRequest);
        (await Enviar(new { alcance = "usuario" })).Should().Be(HttpStatusCode.BadRequest);
        (await Enviar(new { alcance = "usuario", idUsuario = 0 })).Should().Be(HttpStatusCode.BadRequest);
        (await Enviar(new { alcance = "usuario", idUsuario = -5 })).Should().Be(HttpStatusCode.BadRequest);
        (await Enviar(new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario, motivo = new string('x', 301) }))
            .Should().Be(HttpStatusCode.BadRequest);
        (await Enviar(new { alcance = "usuario", idUsuario = int.MaxValue })).Should().Be(HttpStatusCode.NotFound);

        (await CreadasPorAsync(conPermiso.IdUsuario)).Should().Be(0);
    }

    [Fact]
    public async Task Limpieza_de_un_usuario_desconectado_queda_pendiente_y_solo_su_navegador_la_confirma()
    {
        var (conPermiso, sinPermiso) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);
        var destino = await ClienteComoAsync(sinPermiso);
        await ConservarPendientesAsync(conPermiso.IdUsuario);
        await ConservarPendientesAsync(sinPermiso.IdUsuario);

        var respuesta = await DataAsync(await admin.PostAsJsonAsync("/api/configuracion/cache/limpiar",
            new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario, motivo = "prueba de integración" }));
        var epoca = respuesta.GetProperty("idCacheLimpieza").GetInt64();
        _creadas.Add(epoca);
        respuesta.GetProperty("alcance").GetString().Should().Be("usuario");
        respuesta.GetProperty("idUsuarioObjetivo").GetInt32().Should().Be(sinPermiso.IdUsuario);
        respuesta.GetProperty("conectado").GetBoolean().Should().BeFalse();

        // Otro usuario no ve la época ajena ni puede confirmarla con su propia época.
        (await SincronizarAsync(admin, epoca)).Should().BeLessThan(epoca);
        (await FechaAplicacionAsync(epoca)).Should().BeNull();

        // El destino recibe la época al entrar; sin época local todavía no confirma nada.
        (await SincronizarAsync(destino, null)).Should().Be(epoca);
        (await FechaAplicacionAsync(epoca)).Should().BeNull();

        // Una época local que no existe en la tabla (base restaurada, tabla recreada) no
        // confirma nada: el servidor pide al navegador volver a empezar.
        var (vigente, reiniciar) = await SincronizarCompletoAsync(destino, epoca + 1000);
        vigente.Should().Be(epoca);
        reiniciar.Should().BeTrue();
        (await FechaAplicacionAsync(epoca)).Should().BeNull();

        // Su navegador ya limpió hasta esa época: queda aplicada.
        (await SincronizarCompletoAsync(destino, epoca)).Should().Be((epoca, false));
        (await FechaAplicacionAsync(epoca)).Should().NotBeNull();

        var listado = await ListarAsync(admin, new { filtros = new[] { PorId(sinPermiso.IdUsuario) } });
        var fila = listado.GetProperty("filas").EnumerateArray().Single();
        fila.GetProperty("conectado").GetBoolean().Should().BeFalse();
        fila.GetProperty("ultimaLimpieza").GetProperty("idCacheLimpieza").GetInt64().Should().Be(epoca);
        fila.GetProperty("ultimaLimpieza").GetProperty("fechaAplicacion").ValueKind.Should().Be(JsonValueKind.String);

        var historial = await DataAsync(await admin.GetAsync("/api/configuracion/cache/historial?maximo=20"));
        historial.EnumerateArray().Should().Contain(h => h.GetProperty("idCacheLimpieza").GetInt64() == epoca);

        var siguiente = await LimpiarAsync(admin, new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario });
        var actualizado = await ListarAsync(admin, new { filtros = new[] { PorId(sinPermiso.IdUsuario) } });
        var ultima = actualizado.GetProperty("filas").EnumerateArray().Single().GetProperty("ultimaLimpieza");
        ultima.GetProperty("idCacheLimpieza").GetInt64().Should().Be(siguiente);
        ultima.GetProperty("fechaAplicacion").ValueKind.Should().Be(JsonValueKind.Null);
    }

    [Fact]
    public async Task Listado_pagina_en_el_servidor_y_recorre_a_todos_los_activos_sin_repetir()
    {
        var (conPermiso, _) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);
        using var scope = _fabrica.Services.CreateScope();
        var esperados = await scope.ServiceProvider.GetRequiredService<AsokamDbContext>().Usuarios.AsNoTracking()
            .Where(u => u.EsActivo && !u.EsAnonimo && !u.EsRobot)
            .Select(u => u.IdUsuario)
            .ToListAsync();
        const int tamano = 20;

        var vistos = new List<int>();
        for (var pagina = 1; pagina <= (esperados.Count + tamano - 1) / tamano; pagina++)
        {
            var data = await ListarAsync(admin, new { pagina, tamano });
            data.GetProperty("totalCount").GetInt32().Should().Be(esperados.Count);
            var ids = data.GetProperty("filas").EnumerateArray().Select(f => f.GetProperty("idUsuario").GetInt32()).ToList();
            ids.Count.Should().Be(Math.Min(tamano, esperados.Count - vistos.Count));
            vistos.AddRange(ids);
        }

        vistos.Should().OnlyHaveUniqueItems().And.BeEquivalentTo(esperados);
    }

    [Fact]
    public async Task Listado_busca_por_nombre_cuenta_y_correo()
    {
        var (conPermiso, _) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);

        foreach (var texto in new[] { conPermiso.NombreCompleto, conPermiso.SamAccountName, conPermiso.Correo }
            .Where(t => !string.IsNullOrWhiteSpace(t)))
        {
            var data = await ListarAsync(admin, new { buscar = texto, tamano = 500 });
            data.GetProperty("filas").EnumerateArray()
                .Should().Contain(f => f.GetProperty("idUsuario").GetInt32() == conPermiso.IdUsuario, texto);
        }

        (await ListarAsync(admin, new { buscar = "zzz-no-existe-zzz" })).GetProperty("totalCount").GetInt32().Should().Be(0);
    }

    [Fact]
    public async Task Listado_filtra_y_ordena_por_conexion_y_estado_cuenta_a_los_conectados()
    {
        var (conPermiso, sinPermiso) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);
        var destino = await ClienteComoAsync(sinPermiso);
        using var corte = new CancellationTokenSource(TimeSpan.FromSeconds(20));
        using var flujo = await destino.SendAsync(
            new HttpRequestMessage(HttpMethod.Get, "/api/auth/sse"),
            HttpCompletionOption.ResponseHeadersRead,
            corte.Token);
        using var lector = new StreamReader(await flujo.Content.ReadAsStreamAsync(corte.Token));
        (await lector.ReadLineAsync(corte.Token)).Should().Be("event: connected");

        var conectados = await ListarAsync(admin, new { filtros = new[] { new { campo = "conectado", op = "eq", valor = true } }, tamano = 500 });
        conectados.GetProperty("filas").EnumerateArray()
            .Should().OnlyContain(f => f.GetProperty("conectado").GetBoolean())
            .And.Contain(f => f.GetProperty("idUsuario").GetInt32() == sinPermiso.IdUsuario);

        var ordenados = await ListarAsync(admin, new { orden = new[] { new { campo = "conectado", desc = true } }, tamano = 1 });
        ordenados.GetProperty("filas")[0].GetProperty("conectado").GetBoolean().Should().BeTrue();

        var estado = await DataAsync(await admin.GetAsync("/api/configuracion/cache/estado"));
        estado.GetProperty("usuariosConectados").GetInt32().Should().Be(conectados.GetProperty("totalCount").GetInt32());
        estado.TryGetProperty("usuarios", out _).Should().BeFalse();
    }

    [Fact]
    public async Task Limpieza_de_un_usuario_conectado_le_llega_al_instante_por_sse()
    {
        var (conPermiso, sinPermiso) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);
        var destino = await ClienteComoAsync(sinPermiso);
        using var corte = new CancellationTokenSource(TimeSpan.FromSeconds(20));

        using var flujo = await destino.SendAsync(
            new HttpRequestMessage(HttpMethod.Get, "/api/auth/sse"),
            HttpCompletionOption.ResponseHeadersRead,
            corte.Token);
        flujo.StatusCode.Should().Be(HttpStatusCode.OK);
        using var lector = new StreamReader(await flujo.Content.ReadAsStreamAsync(corte.Token));

        async Task<(string Evento, string Datos)> SiguienteEventoAsync()
        {
            string evento = "", datos = "";
            while (await lector.ReadLineAsync(corte.Token) is { } linea)
            {
                if (linea.StartsWith("event: ")) evento = linea["event: ".Length..];
                else if (linea.StartsWith("data: ")) datos = linea["data: ".Length..];
                else if (linea.Length == 0 && evento.Length > 0) return (evento, datos);
            }

            throw new InvalidOperationException("El canal SSE se cerró antes de tiempo.");
        }

        (await SiguienteEventoAsync()).Evento.Should().Be("connected");
        _fabrica.Services.GetRequiredService<ISseService>().IsUserConnected(sinPermiso.IdUsuario).Should().BeTrue();

        var respuesta = await DataAsync(await admin.PostAsJsonAsync("/api/configuracion/cache/limpiar",
            new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario }));
        var epoca = respuesta.GetProperty("idCacheLimpieza").GetInt64();
        _creadas.Add(epoca);
        respuesta.GetProperty("conectado").GetBoolean().Should().BeTrue();

        var (nombre, datos) = await SiguienteEventoAsync();
        nombre.Should().Be("cache.limpiar");
        var aviso = JsonDocument.Parse(datos).RootElement;
        aviso.GetProperty("epoca").GetInt64().Should().Be(epoca);
        aviso.GetProperty("alcance").GetString().Should().Be("usuario");
    }

    [Fact]
    public async Task Limpieza_global_sube_la_epoca_de_todos_incluso_sin_sesion()
    {
        var (conPermiso, sinPermiso) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);

        var epoca = await LimpiarAsync(admin, new { alcance = "GLOBAL ", motivo = "  prueba de integración  " });

        var version = JsonDocument.Parse(await _fabrica.CreateClient().GetStringAsync("/api/version")).RootElement;
        version.GetProperty("epocaCache").GetInt64().Should().Be(epoca);
        (await SincronizarAsync(await ClienteComoAsync(sinPermiso), null)).Should().Be(epoca);

        var historial = await DataAsync(await admin.GetAsync("/api/configuracion/cache/historial?maximo=5"));
        var registro = historial.EnumerateArray().Single(h => h.GetProperty("idCacheLimpieza").GetInt64() == epoca);
        registro.GetProperty("alcance").GetString().Should().Be("global");
        registro.GetProperty("idUsuarioObjetivo").ValueKind.Should().Be(JsonValueKind.Null);
        registro.GetProperty("motivo").GetString().Should().Be("prueba de integración");
        registro.GetProperty("idUsuarioCreacion").GetInt32().Should().Be(conPermiso.IdUsuario);
    }
}
