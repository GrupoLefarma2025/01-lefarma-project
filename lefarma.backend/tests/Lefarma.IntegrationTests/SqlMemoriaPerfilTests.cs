using FluentAssertions;
using Lefarma.API.Domain.Entities.Auth;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Archivos.Settings;
using Lefarma.API.Features.Sql;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Infrastructure.Files;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Lefarma.IntegrationTests;

public class SqlMemoriaPerfilTests
{
    private const int Ana = 7;
    private const int Beto = 8;

    private sealed class EntornoPrueba : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;

        public string ApplicationName { get; set; } = "Lefarma.IntegrationTests";

        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;

        public IFileProvider ContentRootFileProvider { get; set; } = null!;
    }

    private sealed record Servicios(
        ApplicationDbContext Db,
        AsokamDbContext Asokam,
        SqlBandejaService Bandeja,
        SqlMemoriaService Memoria,
        long IdConexion);

    private static async Task<Servicios> BuildAsync()
    {
        var db = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"sql-memoria-{Guid.NewGuid():N}")
            .Options);
        var asokam = new AsokamDbContext(new DbContextOptionsBuilder<AsokamDbContext>()
            .UseInMemoryDatabase($"sql-memoria-asokam-{Guid.NewGuid():N}")
            .Options);
        var settings = Options.Create(new ArchivosSettings
        {
            PrivatePath = Path.Combine(Path.GetTempPath(), $"sql-memoria-{Guid.NewGuid():N}"),
            EncryptionKey = Convert.ToBase64String(Enumerable.Range(1, 32).Select(i => (byte)i).ToArray())
        });
        var archivo = new SqlConexionesArchivo(settings, new EntornoPrueba(), new AesFileCipher(settings));
        var configuracion = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["SqlBoveda:Clave"] = Convert.ToBase64String(new byte[32]) })
            .Build();
        var boveda = new SqlBovedaService(configuracion, new EntornoPrueba(), NullLogger<SqlBovedaService>.Instance);
        var conexiones = new SqlConexionesService(archivo, boveda, NullLogger<SqlConexionesService>.Instance);
        var conexion = await conexiones.CrearAsync(new CrearConexionRequest
        {
            Nombre = "LefarmaDev",
            Servidor = "192.168.4.2",
            Puerto = 1433,
            BaseDatos = "LefarmaDev",
            Ambiente = "Desarrollo",
            EsProductivo = false
        }, idUsuario: Ana);
        conexion.IsError.Should().BeFalse();

        var ejecucion = new SqlEjecucionService(archivo, NullLogger<SqlEjecucionService>.Instance);
        var bandeja = new SqlBandejaService(db, archivo, ejecucion, NullLogger<SqlBandejaService>.Instance);
        var memoria = new SqlMemoriaService(db, asokam, archivo, NullLogger<SqlMemoriaService>.Instance, new MemoryCache(new MemoryCacheOptions()));
        return new Servicios(db, asokam, bandeja, memoria, conexion.Value.IdConexion);
    }

    private static CrearConsultaRequest Solicitud(long idConexion, string nombre) => new()
    {
        Nombre = nombre,
        Sql = "UPDATE dbo.T SET X = 1 WHERE Id = 1;",
        RollbackSql = "UPDATE dbo.T SET X = 0 WHERE Id = 1;",
        IdConexion = idConexion,
        Riesgo = "bajo",
        TipoCambio = "datos"
    };

    [Fact]
    public async Task Bandeja_OtroPerfil_NoLaVeNiLaModifica()
    {
        var s = await BuildAsync();
        var creada = await s.Bandeja.CrearAsync(Solicitud(s.IdConexion, "Ajuste de Ana"), "Ana", Ana);
        creada.IsError.Should().BeFalse();
        creada.Value.IdUsuarioCreacion.Should().Be(Ana);
        var id = creada.Value.IdConsulta;

        (await s.Bandeja.ObtenerAsync(id, Beto)).IsError.Should().BeTrue();
        (await s.Bandeja.ListarAsync(new FiltrosBandeja { IdUsuarioDueno = Beto })).Value.Should().BeEmpty();
        (await s.Bandeja.AgregarMensajeAsync(id, new AgregarMensajeRequest { Texto = "hola" }, "Beto", true, Beto)).IsError.Should().BeTrue();
        (await s.Bandeja.CancelarAsync(id, new CancelarConsultaRequest { Motivo = "no" }, Beto)).IsError.Should().BeTrue();
        (await s.Bandeja.ArchivarAsync(id, new ArchivarConsultaRequest(), Beto)).IsError.Should().BeTrue();
        (await s.Bandeja.ActualizarSqlAsync(id, new ActualizarConsultaSqlRequest
        {
            Sql = "DELETE FROM dbo.T;",
            VersionEsperada = creada.Value.Version
        }, "Beto", Beto)).IsError.Should().BeTrue();

        (await s.Bandeja.ObtenerAsync(id, Ana)).Value.Sql.Should().Contain("SET X = 1");
        (await s.Bandeja.ListarAsync(new FiltrosBandeja { IdUsuarioDueno = Ana })).Value.Should().ContainSingle();
        (await s.Bandeja.ObtenerAsync(id, null)).IsError.Should().BeFalse();
        (await s.Bandeja.ListarAsync(new FiltrosBandeja())).Value.Should().ContainSingle();
    }

    [Fact]
    public async Task Bandeja_MismoSqlPendienteEnOtroPerfil_NoEsDuplicado()
    {
        var s = await BuildAsync();

        (await s.Bandeja.CrearAsync(Solicitud(s.IdConexion, "Mismo ajuste"), "Ana", Ana)).IsError.Should().BeFalse();
        (await s.Bandeja.CrearAsync(Solicitud(s.IdConexion, "Mismo ajuste"), "Beto", Beto)).IsError.Should().BeFalse();
        (await s.Bandeja.CrearAsync(Solicitud(s.IdConexion, "Mismo ajuste"), "Ana", Ana)).IsError.Should().BeTrue();
    }

    [Fact]
    public async Task Lecturas_SeAprendenPorPerfil_YCuentanUsos()
    {
        var s = await BuildAsync();
        var respuesta = new ConsultaLecturaResponse { Columnas = ["Id"], TotalFilas = 3, BaseDatos = "LefarmaDev" };

        await s.Memoria.RegistrarLecturaAsync(Ana, s.IdConexion, new ConsultaLecturaRequest
        {
            Sql = "SELECT Id FROM dbo.Clientes c JOIN dbo.Pedidos p ON p.IdCliente = c.Id;",
            Proposito = "Clientes con pedido"
        }, respuesta);
        await s.Memoria.RegistrarLecturaAsync(Ana, s.IdConexion, new ConsultaLecturaRequest
        {
            Sql = "select id   from dbo.clientes c join dbo.pedidos p on p.idcliente = c.id -- otra vez",
            Proposito = "Clientes con pedido"
        }, respuesta);
        await s.Memoria.RegistrarLecturaAsync(Beto, s.IdConexion, new ConsultaLecturaRequest
        {
            Sql = "SELECT 1;",
            Proposito = "Prueba de Beto"
        }, respuesta);

        var deAna = await s.Memoria.ListarConsultasAprendidasAsync(Ana, null, null, 50);
        deAna.Should().ContainSingle();
        deAna[0].Usos.Should().Be(2);
        deAna[0].Tablas.Should().Contain("dbo.Clientes").And.Contain("dbo.Pedidos");
        deAna[0].BaseDatos.Should().Be("LefarmaDev");

        (await s.Memoria.ListarConsultasAprendidasAsync(Beto, null, null, 50)).Should().ContainSingle(c => c.Titulo == "Prueba de Beto");
        (await s.Memoria.ListarBitacoraAsync(Ana, "lectura", null, 50)).Should().HaveCount(2);
        (await s.Memoria.ListarBitacoraAsync(Beto, null, null, 50)).Should().ContainSingle();
        (await s.Memoria.ListarConsultasAprendidasAsync(null, null, null, 50)).Should().HaveCount(2);
    }

    [Fact]
    public async Task Conocimiento_EsGeneral_YCadaCambioQuedaComoVersion()
    {
        var s = await BuildAsync();
        var ficha = new RegistrarConocimientoRequest
        {
            Tipo = "tabla",
            BaseDatos = "Lefarma",
            Esquema = "dbo",
            Objeto = "Clientes",
            Contenido = "Catálogo de clientes."
        };

        var primera = await s.Memoria.RegistrarConocimientoAsync(ficha, Ana);
        var repetida = await s.Memoria.RegistrarConocimientoAsync(ficha, Ana);
        ficha.Contenido = "Catálogo de clientes. La columna Activo indica baja lógica.";
        var cambio = await s.Memoria.RegistrarConocimientoAsync(ficha, Beto);

        primera.Value.Version.Should().Be(1);
        repetida.Value.Versiones.Should().HaveCount(1);
        cambio.Value.Version.Should().Be(2);
        cambio.Value.IdConocimiento.Should().Be(primera.Value.IdConocimiento);
        cambio.Value.Versiones.Select(v => v.IdUsuario).Should().BeEquivalentTo(new int?[] { Beto, Ana });

        var obtenida = await s.Memoria.ObtenerConocimientoPorObjetoAsync("tabla", "Lefarma", "dbo", "Clientes");
        obtenida.Value.Contenido.Should().Contain("baja lógica");
        (await s.Memoria.BuscarConocimientoAsync("Activo", null, null, 10)).Should().ContainSingle();
        (await s.Memoria.RegistrarConocimientoAsync(new RegistrarConocimientoRequest { Tipo = "otro", Objeto = "x", Contenido = "y" }, Ana))
            .IsError.Should().BeTrue();
    }

    [Fact]
    public async Task ImportarMemoria_DosVeces_NoDuplicaNada()
    {
        var s = await BuildAsync();
        var lote = new ImportarMemoriaRequest
        {
            Conocimiento =
            [
                new ImportarConocimientoItem
                {
                    Tipo = "tabla",
                    BaseDatos = "Artricenter_Produccion",
                    Esquema = "dbo",
                    Objeto = "Pacientes",
                    Contenido = "Descripción elegida.",
                    Fecha = new DateTime(2026, 11, 20, 0, 0, 0, DateTimeKind.Utc),
                    Historial =
                    [
                        new ImportarVersionConocimiento { Contenido = "Descripción anterior.", Fecha = new DateTime(2026, 10, 1, 0, 0, 0, DateTimeKind.Utc) },
                        new ImportarVersionConocimiento { Contenido = "Descripción contradictoria.", Origen = "descartada", Nota = "Elegida la otra" }
                    ]
                }
            ],
            Consultas =
            [
                new ImportarConsultaAprendidaItem { BaseDatos = "Lefarma", Titulo = "Pedidos", Sql = "SELECT * FROM dbo.Pedidos;", Usos = 4 },
                new ImportarConsultaAprendidaItem { BaseDatos = "Lefarma", Titulo = "Pedidos (copia)", Sql = "select *   from dbo.pedidos" }
            ],
            Bitacora =
            [
                new RegistrarBitacoraRequest { Tipo = "resultado", Titulo = "Conteo", Contenido = "12 filas", BaseDatos = "Lefarma" },
                new RegistrarBitacoraRequest { Tipo = "resultado", Titulo = "Conteo", Contenido = "12 filas", BaseDatos = "Lefarma" }
            ]
        };

        var primera = await s.Memoria.ImportarMemoriaAsync(lote, Ana);
        primera.IsError.Should().BeFalse();
        primera.Value.ConocimientoNuevo.Should().Be(1);
        primera.Value.VersionesAgregadas.Should().Be(3);
        primera.Value.ConsultasNuevas.Should().Be(1);
        primera.Value.BitacoraNueva.Should().Be(1);
        primera.Value.Errores.Should().BeEmpty();

        var segunda = await s.Memoria.ImportarMemoriaAsync(lote, Ana);
        segunda.Value.ConocimientoNuevo.Should().Be(0);
        segunda.Value.ConocimientoActualizado.Should().Be(0);
        segunda.Value.VersionesAgregadas.Should().Be(0);
        segunda.Value.ConsultasNuevas.Should().Be(0);
        segunda.Value.BitacoraNueva.Should().Be(0);

        var ficha = await s.Memoria.ObtenerConocimientoPorObjetoAsync("tabla", "Artricenter_Produccion", "dbo", "Pacientes");
        ficha.Value.Contenido.Should().Be("Descripción elegida.");
        ficha.Value.Versiones.Should().HaveCount(3);
        ficha.Value.Versiones.Should().ContainSingle(v => v.Origen == SqlConocimientoVersion.OrigenDescartada);
        (await s.Db.SqlConsultasAprendidas.CountAsync()).Should().Be(1);
        (await s.Db.SqlBitacora.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task ImportarBandeja_ConservaEstado_YNoRepiteCodigos()
    {
        var s = await BuildAsync();
        var lote = new ImportarBandejaRequest
        {
            Consultas =
            [
                new ImportarBandejaItem
                {
                    Codigo = "Q-20261101-101010-abcd",
                    Nombre = "Ajuste viejo",
                    Sql = "UPDATE dbo.T SET X = 2;",
                    NombreConexion = "LefarmaDev",
                    BaseDatos = "LefarmaDev",
                    Ambiente = "develop",
                    Estado = "archivada",
                    NotaArchivo = "Ya aplicado a mano",
                    FechaCreacion = new DateTime(2026, 11, 1, 10, 10, 10, DateTimeKind.Utc),
                    Versiones = [new ImportarVersionBandeja { SqlTexto = "UPDATE dbo.T SET X = 1;" }, new ImportarVersionBandeja { SqlTexto = "UPDATE dbo.T SET X = 2;" }],
                    Mensajes = [new ImportarMensajeBandeja { Texto = "¿Seguro?", Autor = "Brandom" }]
                },
                new ImportarBandejaItem { Codigo = "Q-MAL", Nombre = "Sin estado", Sql = "SELECT 1;", BaseDatos = "x", Ambiente = "develop", Estado = "rara" }
            ]
        };

        var primera = await s.Memoria.ImportarBandejaAsync(lote, Ana);
        primera.Value.Nuevas.Should().Be(1);
        primera.Value.Errores.Should().ContainSingle();

        var segunda = await s.Memoria.ImportarBandejaAsync(lote, Ana);
        segunda.Value.Nuevas.Should().Be(0);
        segunda.Value.Omitidas.Should().Be(1);

        var lista = await s.Bandeja.ListarAsync(new FiltrosBandeja { IdUsuarioDueno = Ana });
        lista.Value.Should().ContainSingle();
        var detalle = await s.Bandeja.ObtenerAsync(lista.Value[0].IdConsulta, Ana);
        detalle.Value.Estado.Should().Be(SqlConsulta.EstadoArchivada);
        detalle.Value.IdConexion.Should().Be(s.IdConexion);
        detalle.Value.Version.Should().Be(2);
        detalle.Value.Versiones.Should().HaveCount(2);
        detalle.Value.Mensajes.Should().ContainSingle(m => m.Texto == "¿Seguro?");
        detalle.Value.SinRollbackMotivo.Should().Contain("sin rollback");
        (await s.Bandeja.ListarAsync(new FiltrosBandeja { IdUsuarioDueno = Beto })).Value.Should().BeEmpty();
    }

    [Fact]
    public async Task Supervision_UsuariosConDatos_TraeNombresYConteos()
    {
        var s = await BuildAsync();
        s.Asokam.Usuarios.Add(new Usuario { IdUsuario = Ana, SamAccountName = "7", NombreCompleto = "Ana Pruebas" });
        await s.Asokam.SaveChangesAsync();
        (await s.Bandeja.CrearAsync(Solicitud(s.IdConexion, "Ajuste de Ana"), "Ana", Ana)).IsError.Should().BeFalse();
        await s.Memoria.RegistrarBitacoraAsync(new RegistrarBitacoraRequest { Tipo = "evento", Titulo = "Nota", Contenido = "Algo" }, Beto);

        var usuarios = await s.Memoria.UsuariosConDatosAsync();

        usuarios.Should().HaveCount(2);
        usuarios.Should().ContainSingle(u => u.IdUsuario == Ana && u.Nombre == "Ana Pruebas" && u.Bandeja == 1);
        usuarios.Should().ContainSingle(u => u.IdUsuario == Beto && u.Nombre == "Usuario 8" && u.Bitacora == 1);
    }
}
