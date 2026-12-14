using FluentAssertions;
using Lefarma.API.Domain.Entities.Sql;
using Lefarma.API.Features.Archivos.Settings;
using Lefarma.API.Features.Sql;
using Lefarma.API.Features.Sql.DTOs;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Infrastructure.Files;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Lefarma.IntegrationTests;

public class SqlBandejaFlowTests
{
    private sealed class EntornoPrueba : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;

        public string ApplicationName { get; set; } = "Lefarma.IntegrationTests";

        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;

        public IFileProvider ContentRootFileProvider { get; set; } = null!;
    }

    private static (SqlConexionesArchivo Archivo, SqlConexionesService Conexiones, SqlBandejaService Bandeja, SqlBovedaService Boveda) BuildServicios()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(databaseName: $"sql-bandeja-{Guid.NewGuid():N}")
            .Options;
        var db = new ApplicationDbContext(options);

        var claveBase64 = Convert.ToBase64String(new byte[32]);
        var configuracion = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["SqlBoveda:Clave"] = claveBase64
            })
            .Build();
        var entorno = new EntornoPrueba();
        var boveda = new SqlBovedaService(configuracion, entorno, NullLogger<SqlBovedaService>.Instance);
        var archivosSettings = Options.Create(new ArchivosSettings
        {
            PrivatePath = Path.Combine(Path.GetTempPath(), $"sql-conexiones-{Guid.NewGuid():N}"),
            EncryptionKey = Convert.ToBase64String(Enumerable.Range(1, 32).Select(i => (byte)i).ToArray())
        });
        var archivo = new SqlConexionesArchivo(
            archivosSettings,
            entorno,
            new AesFileCipher(archivosSettings));
        var conexiones = new SqlConexionesService(archivo, boveda, NullLogger<SqlConexionesService>.Instance);
        var ejecucion = new SqlEjecucionService(archivo, NullLogger<SqlEjecucionService>.Instance);
        var bandeja = new SqlBandejaService(db, archivo, ejecucion, NullLogger<SqlBandejaService>.Instance);

        return (archivo, conexiones, bandeja, boveda);
    }

    private static async Task<long> CrearConexionAsync(SqlConexionesService conexiones)
    {
        var resultado = await conexiones.CrearAsync(new CrearConexionRequest
        {
            Nombre = "LefarmaDev",
            Servidor = "192.168.4.2",
            Puerto = 1433,
            BaseDatos = "LefarmaDev",
            Ambiente = "Desarrollo",
            EsProductivo = false,
            Proyecto = "lefarma"
        }, idUsuario: 7);

        resultado.IsError.Should().BeFalse();
        return resultado.Value.IdConexion;
    }

    [Fact]
    public void Boveda_CifraYDescifra_SinGuardarTextoPlano()
    {
        var (_, _, _, boveda) = BuildServicios();

        var cifrado = boveda.Cifrar("Cl4ve-Super-Secreta-123");

        cifrado.Should().NotContain("Cl4ve-Super-Secreta-123");
        cifrado.Should().StartWith("v1.");
        boveda.Descifrar(cifrado).Should().Be("Cl4ve-Super-Secreta-123");
        boveda.Cifrar("Cl4ve-Super-Secreta-123").Should().NotBe(cifrado);
    }

    [Fact]
    public async Task GuardarCredencial_GuardaCifrado_YEnmascaraUsuario()
    {
        var (archivo, conexiones, _, _) = BuildServicios();
        var idConexion = await CrearConexionAsync(conexiones);

        var resultado = await conexiones.GuardarCredencialAsync(idConexion, "lectura", new GuardarCredencialRequest
        {
            Usuario = "ia_lectura",
            Contrasena = "Cl4ve-Super-Secreta-123"
        }, idUsuario: 7);

        resultado.IsError.Should().BeFalse();
        resultado.Value.AccesoLectura.Should().NotBeNull();
        resultado.Value.AccesoLectura!.TieneCredencial.Should().BeTrue();
        resultado.Value.AccesoLectura.UsuarioEnmascarado.Should().Be("ia***");
        resultado.Value.AccesoEjecucion.Should().BeNull();

        var acceso = (await archivo.ObtenerAsync(idConexion))!.Accesos.Single();
        acceso.Tipo.Should().Be(SqlAcceso.TipoLectura);
        acceso.Usuario.Should().Be("ia_lectura");

        var bytesEnDisco = await File.ReadAllBytesAsync(archivo.Ruta);
        var textoEnDisco = System.Text.Encoding.UTF8.GetString(bytesEnDisco);
        textoEnDisco.Should().NotContain("ia_lectura");
        textoEnDisco.Should().NotContain("Cl4ve-Super-Secreta-123");
        textoEnDisco.Should().NotContain("192.168.4.2");
    }

    [Fact]
    public async Task Bandeja_Crear_DuplicadoPendienteRechazado()
    {
        var (_, conexiones, bandeja, _) = BuildServicios();
        var idConexion = await CrearConexionAsync(conexiones);

        var solicitud = new CrearConsultaRequest
        {
            Nombre = "Ajuste de prueba",
            Resumen = "Sube un precio",
            Sql = "UPDATE dbo.Precios SET Precio = 1 WHERE Id = 1;",
            RollbackSql = "UPDATE dbo.Precios SET Precio = 2 WHERE Id = 1;",
            IdConexion = idConexion,
            Riesgo = "medio",
            TipoCambio = "datos",
            EsActualizacion = true
        };

        var primera = await bandeja.CrearAsync(solicitud, "agente-prueba", null);
        primera.IsError.Should().BeFalse();
        primera.Value.Estado.Should().Be(SqlConsulta.EstadoPendiente);
        primera.Value.Version.Should().Be(1);
        primera.Value.Versiones.Should().ContainSingle();

        var duplicada = await bandeja.CrearAsync(solicitud, "agente-prueba", null);
        duplicada.IsError.Should().BeTrue();
        duplicada.FirstError.Description.Should().Contain("pendiente");
    }

    [Fact]
    public async Task Bandeja_NuevaVersion_ExigeVersionEsperadaYRestaura()
    {
        var (_, conexiones, bandeja, _) = BuildServicios();
        var idConexion = await CrearConexionAsync(conexiones);

        var creada = await bandeja.CrearAsync(new CrearConsultaRequest
        {
            Nombre = "Carga inicial",
            Sql = "INSERT INTO dbo.T (Id) VALUES (1);",
            RollbackSql = "DELETE FROM dbo.T WHERE Id = 1;",
            IdConexion = idConexion,
            Riesgo = "bajo",
            TipoCambio = "datos"
        }, "agente-prueba", null);
        creada.IsError.Should().BeFalse();

        var obsoleta = await bandeja.ActualizarSqlAsync(creada.Value.IdConsulta, new ActualizarConsultaSqlRequest
        {
            Sql = "INSERT INTO dbo.T (Id) VALUES (2);",
            VersionEsperada = creada.Value.Version + 5
        }, "agente-prueba", null);
        obsoleta.IsError.Should().BeTrue();
        obsoleta.FirstError.Description.Should().Contain("modificado");

        var actualizada = await bandeja.ActualizarSqlAsync(creada.Value.IdConsulta, new ActualizarConsultaSqlRequest
        {
            Sql = "INSERT INTO dbo.T (Id) VALUES (2);",
            Mensaje = "Corrección del agente",
            VersionEsperada = creada.Value.Version
        }, "agente-prueba", null);
        actualizada.IsError.Should().BeFalse();
        actualizada.Value.Version.Should().Be(2);
        actualizada.Value.Sql.Should().Contain("VALUES (2)");

        var restaurada = await bandeja.RestaurarVersionAsync(
            creada.Value.IdConsulta,
            numeroVersion: 1,
            new RestaurarVersionRequest { VersionEsperada = 2 },
            "persona",
            7);
        restaurada.IsError.Should().BeFalse();
        restaurada.Value.Version.Should().Be(3);
        restaurada.Value.Sql.Should().Contain("VALUES (1)");
    }

    [Fact]
    public async Task Bandeja_SinRollbackNiMotivo_Rechazada()
    {
        var (_, conexiones, bandeja, _) = BuildServicios();
        var idConexion = await CrearConexionAsync(conexiones);

        var resultado = await bandeja.CrearAsync(new CrearConsultaRequest
        {
            Nombre = "Sin rollback",
            Sql = "DELETE FROM dbo.T WHERE Id = 1;",
            RollbackSql = null,
            SinRollbackMotivo = null,
            IdConexion = idConexion,
            Riesgo = "alto",
            TipoCambio = "datos"
        }, "agente-prueba", null);

        resultado.IsError.Should().BeTrue();
        resultado.FirstError.Description.Should().Contain("rollback");
    }

    [Fact]
    public async Task Bandeja_Ejecutar_SinCredencialEjecucion_QuedaEnError()
    {
        var (_, conexiones, bandeja, _) = BuildServicios();
        var idConexion = await CrearConexionAsync(conexiones);

        var creada = await bandeja.CrearAsync(new CrearConsultaRequest
        {
            Nombre = "Debe ejecutarse",
            Sql = "UPDATE dbo.T SET X = 1;",
            SinRollbackMotivo = "Dato recalculable",
            IdConexion = idConexion,
            Riesgo = "bajo",
            TipoCambio = "datos"
        }, "agente-prueba", null);
        creada.IsError.Should().BeFalse();

        var ejecutada = await bandeja.EjecutarAsync(creada.Value.IdConsulta, "persona", 7);

        ejecutada.IsError.Should().BeFalse();
        ejecutada.Value.Estado.Should().Be(SqlConsulta.EstadoError);
        ejecutada.Value.Resultado.Should().Contain("no tiene credencial de ejecución");
        ejecutada.Value.Mensajes.Should().Contain(m => m.Autor == "Sistema" && m.Texto.Contains("falló"));
    }

    [Fact]
    public async Task Bandeja_MensajeYCancelacion_QuedanRegistrados()
    {
        var (_, conexiones, bandeja, _) = BuildServicios();
        var idConexion = await CrearConexionAsync(conexiones);

        var creada = await bandeja.CrearAsync(new CrearConsultaRequest
        {
            Nombre = "Para cancelar",
            Sql = "SELECT 1;",
            SinRollbackMotivo = "Solo lectura",
            IdConexion = idConexion,
            Riesgo = "bajo",
            TipoCambio = "consulta",
            SesionId = "sesion-123"
        }, "agente-prueba", null);
        creada.IsError.Should().BeFalse();
        creada.Value.SesionId.Should().Be("sesion-123");

        var mensaje = await bandeja.AgregarMensajeAsync(
            creada.Value.IdConsulta,
            new AgregarMensajeRequest { Texto = "¿Por qué este filtro?" },
            "persona",
            esAgente: false,
            7);
        mensaje.IsError.Should().BeFalse();
        mensaje.Value.EsAgente.Should().BeFalse();

        var cancelada = await bandeja.CancelarAsync(
            creada.Value.IdConsulta,
            new CancelarConsultaRequest { Motivo = "Ya no hace falta" },
            7);
        cancelada.IsError.Should().BeFalse();
        cancelada.Value.Estado.Should().Be(SqlConsulta.EstadoCancelada);
        cancelada.Value.MotivoCancelacion.Should().Be("Ya no hace falta");
        cancelada.Value.Mensajes.Should().ContainSingle(m => m.Texto == "¿Por qué este filtro?");
    }

    [Theory]
    [InlineData("SELECT * FROM dbo.T WHERE Id = 1;", true)]
    [InlineData("WITH x AS (SELECT 1 AS Id) SELECT * FROM x;", true)]
    [InlineData("UPDATE dbo.T SET X = 1;", false)]
    [InlineData("SELECT * INTO dbo.Copia FROM dbo.T;", false)]
    [InlineData("SELECT 1; DROP TABLE dbo.T;", false)]
    [InlineData("EXEC sp_who2;", false)]
    public void LecturaValidador_SoloAceptaSelectSeguro(string sql, bool esperadoValido)
    {
        var error = SqlLecturaValidador.Validar(sql);

        if (esperadoValido)
        {
            error.Should().BeNull();
        }
        else
        {
            error.Should().NotBeNull();
        }
    }
}
