using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Lefarma.API.Domain.Entities.Auth;
using Lefarma.API.Features.Auth;
using Lefarma.API.Features.Configuracion.Cache;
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
    private readonly List<long> _programadas = new();
    private readonly List<long> _pendientesPrevias = new();
    private readonly DateTime _inicio = DateTime.UtcNow.AddSeconds(-1);

    public CacheUsuariosTests(Fabrica fabrica) => _fabrica = fabrica;

    public Task InitializeAsync() => Task.CompletedTask;

    public async Task DisposeAsync()
    {
        using var scope = _fabrica.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        if (_programadas.Count > 0)
        {
            var propias = db.CacheLimpiezasProgramadas.Where(p => _programadas.Contains(p.IdCacheLimpiezaProgramada));
            _creadas.AddRange(await propias
                .Where(p => p.IdCacheLimpieza != null)
                .Select(p => p.IdCacheLimpieza!.Value)
                .ToListAsync());
            await propias.ExecuteDeleteAsync();
        }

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
    [InlineData("GET", RutaProgramadas)]
    [InlineData("POST", RutaProgramadas)]
    [InlineData("DELETE", RutaProgramadas + "/1")]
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
        (await cliente.GetAsync(RutaProgramadas)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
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
        (await Enviar(new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario, modo = "forzada" }))
            .Should().Be(HttpStatusCode.BadRequest);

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
        using var canal = await CanalSse.AbrirAsync(destino);

        (await canal.SiguienteEventoAsync()).Evento.Should().Be("connected");
        _fabrica.Services.GetRequiredService<ISseService>().IsUserConnected(sinPermiso.IdUsuario).Should().BeTrue();

        var respuesta = await DataAsync(await admin.PostAsJsonAsync("/api/configuracion/cache/limpiar",
            new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario }));
        var epoca = respuesta.GetProperty("idCacheLimpieza").GetInt64();
        _creadas.Add(epoca);
        respuesta.GetProperty("conectado").GetBoolean().Should().BeTrue();

        var (nombre, datos) = await canal.SiguienteEventoAsync();
        nombre.Should().Be("cache.limpiar");
        datos.GetProperty("epoca").GetInt64().Should().Be(epoca);
        datos.GetProperty("alcance").GetString().Should().Be("usuario");
        datos.GetProperty("modo").GetString().Should().Be("aviso");

        var inmediata = await LimpiarAsync(admin, new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario, modo = "INMEDIATA" });
        (nombre, datos) = await canal.SiguienteEventoAsync();
        nombre.Should().Be("cache.limpiar");
        datos.GetProperty("epoca").GetInt64().Should().Be(inmediata);
        datos.GetProperty("modo").GetString().Should().Be("inmediata");
    }

    private sealed class CanalSse : IDisposable
    {
        private readonly CancellationTokenSource _corte = new(TimeSpan.FromSeconds(20));
        private HttpResponseMessage? _flujo;
        private StreamReader? _lector;

        public static async Task<CanalSse> AbrirAsync(HttpClient cliente)
        {
            var canal = new CanalSse();
            canal._flujo = await cliente.SendAsync(
                new HttpRequestMessage(HttpMethod.Get, "/api/auth/sse"),
                HttpCompletionOption.ResponseHeadersRead,
                canal._corte.Token);
            canal._flujo.StatusCode.Should().Be(HttpStatusCode.OK);
            canal._lector = new StreamReader(await canal._flujo.Content.ReadAsStreamAsync(canal._corte.Token));
            return canal;
        }

        public async Task<(string Evento, JsonElement Datos)> SiguienteEventoAsync()
        {
            string evento = "", datos = "";
            while (await _lector!.ReadLineAsync(_corte.Token) is { } linea)
            {
                if (linea.StartsWith("event: ")) evento = linea["event: ".Length..];
                else if (linea.StartsWith("data: ")) datos = linea["data: ".Length..];
                else if (linea.Length == 0 && evento.Length > 0) return (evento, JsonDocument.Parse(datos).RootElement.Clone());
            }

            throw new InvalidOperationException("El canal SSE se cerró antes de tiempo.");
        }

        public void Dispose()
        {
            _lector?.Dispose();
            _flujo?.Dispose();
            _corte.Dispose();
        }
    }

    private sealed class FactEnBaseDesechableAttribute : FactAttribute
    {
        public FactEnBaseDesechableAttribute()
        {
            var conexion = Environment.GetEnvironmentVariable("ConnectionStrings__AsokamConnection") ?? "";
            if (!conexion.Contains("(localdb)", StringComparison.OrdinalIgnoreCase))
            {
                Skip = "Cierra sesiones en Asokam: solo corre con ConnectionStrings__AsokamConnection en LocalDB.";
            }
        }
    }

    private async Task<string> RefreshTokenAsync(Usuario usuario, string? clientId = null)
    {
        using var scope = _fabrica.Services.CreateScope();
        var token = await scope.ServiceProvider.GetRequiredService<ITokenService>()
            .GenerateRefreshTokenAsync(usuario, null, clientId);
        token.IsError.Should().BeFalse();
        return token.Value;
    }

    private async Task<HttpStatusCode> RenovarAsync(string refreshToken)
        => (await _fabrica.CreateClient().PostAsJsonAsync("/api/auth/refresh", new { refreshToken })).StatusCode;

    private async Task<int> VigentesAsync(int idUsuario, string? clientId)
    {
        using var scope = _fabrica.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<AsokamDbContext>()
            .RefreshTokens.CountAsync(t => t.IdUsuario == idUsuario && t.ClientId == clientId && !t.EsRevocado);
    }

    private static async Task<HttpStatusCode> PedirSincronizarAsync(HttpClient cliente)
        => (await cliente.PostAsJsonAsync("/api/configuracion/cache/sincronizar", new { epocaLocal = (long?)null })).StatusCode;

    private static Task EsperarSegundoSiguienteAsync() => Task.Delay(1100);

    [FactEnBaseDesechable]
    public async Task Cerrar_la_sesion_de_un_usuario_lo_saca_en_el_servidor_y_no_toca_a_los_demas()
    {
        var (conPermiso, sinPermiso) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);
        var destino = await ClienteComoAsync(sinPermiso);
        var refreshDestino = await RefreshTokenAsync(sinPermiso);
        await RefreshTokenAsync(sinPermiso, "web-app");
        var refreshAdmin = await RefreshTokenAsync(conPermiso);
        using var canal = await CanalSse.AbrirAsync(destino);
        (await canal.SiguienteEventoAsync()).Evento.Should().Be("connected");
        (await PedirSincronizarAsync(destino)).Should().Be(HttpStatusCode.OK);

        (await destino.PostAsJsonAsync("/api/configuracion/cache/limpiar",
            new { alcance = "usuario", idUsuario = conPermiso.IdUsuario, modo = "sesion" })).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await PedirSincronizarAsync(admin)).Should().Be(HttpStatusCode.OK);

        await EsperarSegundoSiguienteAsync();
        var epoca = await LimpiarAsync(admin, new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario, modo = "sesion" });

        var (evento, datos) = await canal.SiguienteEventoAsync();
        evento.Should().Be("cache.limpiar");
        datos.GetProperty("modo").GetString().Should().Be("sesion");
        datos.GetProperty("cierre").GetProperty("epoca").GetInt64().Should().Be(epoca);
        datos.GetProperty("cierre").GetProperty("fecha").GetString().Should().EndWith("Z");

        var rechazo = await destino.PostAsJsonAsync("/api/configuracion/cache/sincronizar", new { epocaLocal = (long?)null });
        rechazo.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        rechazo.Headers.GetValues("X-Cierre-Sesion").Single()
            .Should().Be($"{epoca} {datos.GetProperty("cierre").GetProperty("fecha").GetDateTime():O}");
        (await RenovarAsync(refreshDestino)).Should().NotBe(HttpStatusCode.OK);
        (await VigentesAsync(sinPermiso.IdUsuario, null)).Should().Be(0);
        (await VigentesAsync(sinPermiso.IdUsuario, "web-app")).Should().BeGreaterThan(0);
        (await PedirSincronizarAsync(admin)).Should().Be(HttpStatusCode.OK);
        (await RenovarAsync(refreshAdmin)).Should().Be(HttpStatusCode.OK);

        await EsperarSegundoSiguienteAsync();
        var deVuelta = await ClienteComoAsync(sinPermiso);
        (await SincronizarAsync(deVuelta, null)).Should().Be(epoca);
        (await FechaAplicacionAsync(epoca)).Should().BeNull();
        var aviso = await LimpiarAsync(admin, new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario });
        var vigente = await DataAsync(await deVuelta.PostAsJsonAsync("/api/configuracion/cache/sincronizar", new { epocaLocal = epoca }));
        vigente.GetProperty("epoca").GetInt64().Should().Be(aviso);
        vigente.GetProperty("cierre").GetProperty("epoca").GetInt64().Should().Be(epoca);
        (await FechaAplicacionAsync(epoca)).Should().NotBeNull();

        var historial = (await DataAsync(await admin.GetAsync("/api/configuracion/cache/historial?maximo=2"))).EnumerateArray()
            .ToDictionary(h => h.GetProperty("idCacheLimpieza").GetInt64(), h => h.GetProperty("cierraSesion").GetBoolean());
        historial[epoca].Should().BeTrue();
        historial[aviso].Should().BeFalse();
    }

    [FactEnBaseDesechable]
    public async Task Cerrar_la_sesion_de_todos_incluye_a_quien_la_ordena_y_se_anuncia_sin_sesion()
    {
        var (conPermiso, sinPermiso) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);
        var destino = await ClienteComoAsync(sinPermiso);
        var refreshAdmin = await RefreshTokenAsync(conPermiso);

        await EsperarSegundoSiguienteAsync();
        var epoca = await LimpiarAsync(admin, new { alcance = "global", modo = "sesion" });

        (await PedirSincronizarAsync(destino)).Should().Be(HttpStatusCode.Unauthorized);
        (await PedirSincronizarAsync(admin)).Should().Be(HttpStatusCode.Unauthorized);
        (await RenovarAsync(refreshAdmin)).Should().NotBe(HttpStatusCode.OK);

        await EsperarSegundoSiguienteAsync();
        admin = await ClienteComoAsync(conPermiso);
        var aviso = await LimpiarAsync(admin, new { alcance = "global" });
        var version = JsonDocument.Parse(await _fabrica.CreateClient().GetStringAsync("/api/version")).RootElement;
        version.GetProperty("epocaCache").GetInt64().Should().Be(aviso);
        version.GetProperty("cierre").GetProperty("epoca").GetInt64().Should().Be(epoca);
    }

    private const string RutaProgramadas = "/api/configuracion/cache/programadas";

    private async Task<long> ProgramarAsync(HttpClient cliente, int idUsuario, DateTimeOffset fecha)
    {
        var data = await DataAsync(await cliente.PostAsJsonAsync(RutaProgramadas,
            new { alcance = "usuario", idUsuario, motivo = "prueba de integración", fechaProgramada = fecha }));
        var id = data.GetProperty("idCacheLimpiezaProgramada").GetInt64();
        _programadas.Add(id);
        return id;
    }

    private async Task VencerAsync(long idProgramada)
    {
        using var scope = _fabrica.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>()
            .CacheLimpiezasProgramadas
            .Where(p => p.IdCacheLimpiezaProgramada == idProgramada)
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.FechaProgramada, DateTime.UtcNow.AddSeconds(-1)));
    }

    private async Task<long?> EpocaDeProgramadaAsync(long idProgramada)
    {
        using var scope = _fabrica.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>()
            .CacheLimpiezasProgramadas.AsNoTracking()
            .Where(p => p.IdCacheLimpiezaProgramada == idProgramada)
            .Select(p => p.IdCacheLimpieza)
            .SingleAsync();
    }

    private async Task<long> EjecutarProgramadasAsync(long? ultimaAvisada = null)
    {
        using var scope = _fabrica.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<ICacheUsuariosService>().EjecutarProgramadasAsync(ultimaAvisada);
    }

    private static async Task<long?> ProximaProgramadaAsync(HttpClient cliente)
    {
        var data = await DataAsync(await cliente.PostAsJsonAsync(
            "/api/configuracion/cache/sincronizar", new { epocaLocal = (long?)null }));
        var programada = data.GetProperty("programada");
        return programada.ValueKind == JsonValueKind.Null
            ? null
            : programada.GetProperty("idCacheLimpiezaProgramada").GetInt64();
    }

    [Fact]
    public async Task Programar_rechaza_fechas_pasadas_y_destinos_invalidos()
    {
        var (conPermiso, sinPermiso) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);
        var futuro = DateTimeOffset.UtcNow.AddDays(1);

        async Task<HttpStatusCode> Enviar(object cuerpo) =>
            (await admin.PostAsJsonAsync(RutaProgramadas, cuerpo)).StatusCode;

        (await Enviar(new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario })).Should().Be(HttpStatusCode.BadRequest);
        (await Enviar(new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario, fechaProgramada = DateTimeOffset.UtcNow.AddSeconds(-5) }))
            .Should().Be(HttpStatusCode.BadRequest);
        (await Enviar(new { alcance = "todos", fechaProgramada = futuro })).Should().Be(HttpStatusCode.BadRequest);
        (await Enviar(new { alcance = "usuario", fechaProgramada = futuro })).Should().Be(HttpStatusCode.BadRequest);
        (await Enviar(new { alcance = "usuario", idUsuario = int.MaxValue, fechaProgramada = futuro })).Should().Be(HttpStatusCode.NotFound);
        (await (await ClienteComoAsync(sinPermiso)).PostAsJsonAsync(RutaProgramadas, new { alcance = "global", fechaProgramada = futuro }))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);

        using var scope = _fabrica.Services.CreateScope();
        (await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>()
            .CacheLimpiezasProgramadas.CountAsync(p => p.FechaCreacion >= _inicio)).Should().Be(0);
    }

    [Fact]
    public async Task Limpieza_programada_se_avisa_desde_antes_y_se_ejecuta_una_sola_vez_al_llegar_la_hora()
    {
        var (conPermiso, sinPermiso) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);
        var destino = await ClienteComoAsync(sinPermiso);
        using var canal = await CanalSse.AbrirAsync(destino);
        (await canal.SiguienteEventoAsync()).Evento.Should().Be("connected");

        var fecha = DateTimeOffset.UtcNow.AddHours(2);
        var id = await ProgramarAsync(admin, sinPermiso.IdUsuario, fecha.ToOffset(TimeSpan.FromHours(-6)));

        (await canal.SiguienteEventoAsync()).Evento.Should().Be("cache.programada");
        (await ProximaProgramadaAsync(destino)).Should().Be(id);
        (await ProximaProgramadaAsync(admin)).Should().NotBe(id);

        var listada = (await DataAsync(await admin.GetAsync(RutaProgramadas))).EnumerateArray()
            .Single(p => p.GetProperty("idCacheLimpiezaProgramada").GetInt64() == id);
        listada.GetProperty("fechaProgramada").GetDateTimeOffset().Should().BeCloseTo(fecha, TimeSpan.FromMilliseconds(5));
        listada.GetProperty("idUsuarioObjetivo").GetInt32().Should().Be(sinPermiso.IdUsuario);

        var avisadaPorEsteSitio = await EjecutarProgramadasAsync();
        (await EpocaDeProgramadaAsync(id)).Should().BeNull();

        await VencerAsync(id);
        var avisadas = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => EjecutarProgramadasAsync(avisadaPorEsteSitio)));

        var epoca = await EpocaDeProgramadaAsync(id);
        epoca.Should().NotBeNull();
        (await CreadasPorAsync(conPermiso.IdUsuario)).Should().Be(1);

        avisadas.Should().AllBeEquivalentTo(epoca);

        foreach (var _ in avisadas)
        {
            var (evento, datos) = await canal.SiguienteEventoAsync();
            evento.Should().Be("cache.limpiar");
            datos.GetProperty("epoca").GetInt64().Should().Be(epoca!.Value);
            datos.GetProperty("modo").GetString().Should().Be("inmediata");
            datos.GetProperty("idProgramada").GetInt64().Should().Be(id);
        }

        (await EjecutarProgramadasAsync(epoca)).Should().Be(epoca);
        await LimpiarAsync(admin, new { alcance = "usuario", idUsuario = sinPermiso.IdUsuario });
        (await canal.SiguienteEventoAsync()).Datos.GetProperty("epoca").GetInt64().Should().BeGreaterThan(epoca!.Value);

        (await SincronizarAsync(destino, null)).Should().BeGreaterThan(epoca.Value);
        (await ProximaProgramadaAsync(destino)).Should().BeNull();
        (await admin.DeleteAsync($"{RutaProgramadas}/{id}")).StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task Limpieza_programada_cancelada_no_se_ejecuta()
    {
        var (conPermiso, sinPermiso) = await _fabrica.UsuariosAsync();
        var admin = await ClienteComoAsync(conPermiso);
        var destino = await ClienteComoAsync(sinPermiso);
        var id = await ProgramarAsync(admin, sinPermiso.IdUsuario, DateTimeOffset.UtcNow.AddHours(2));

        (await destino.DeleteAsync($"{RutaProgramadas}/{id}")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await admin.DeleteAsync($"{RutaProgramadas}/{long.MaxValue}")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        (await admin.DeleteAsync($"{RutaProgramadas}/{id}")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await admin.DeleteAsync($"{RutaProgramadas}/{id}")).StatusCode.Should().Be(HttpStatusCode.Conflict);

        (await ProximaProgramadaAsync(destino)).Should().BeNull();
        (await DataAsync(await admin.GetAsync(RutaProgramadas))).EnumerateArray()
            .Should().NotContain(p => p.GetProperty("idCacheLimpiezaProgramada").GetInt64() == id);

        await VencerAsync(id);
        await EjecutarProgramadasAsync();
        (await EpocaDeProgramadaAsync(id)).Should().BeNull();
        (await CreadasPorAsync(conPermiso.IdUsuario)).Should().Be(0);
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
