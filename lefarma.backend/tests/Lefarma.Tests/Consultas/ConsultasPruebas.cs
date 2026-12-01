using Lefarma.API.Domain.Entities.Configuracion;
using Lefarma.API.Features.Configuracion.Consultas;
using Lefarma.API.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Lefarma.Tests.Consultas;

internal static class ConsultasPruebas
{
    public const long Alfa = 1;
    public const long Bravo = 2;
    public const long Charlie = 3;
    public const long Delta = 4;
    public const long Echo = 5;
    public const long ModuloSistema = 10;

    public static ApplicationDbContext CrearContexto(bool inverso = false)
    {
        var contexto = new ApplicationDbContext(Opciones($"consultas-{Guid.NewGuid()}"));
        Sembrar(contexto, inverso);
        return contexto;
    }

    public static DbContextOptions<ApplicationDbContext> Opciones(string nombre)
        => new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(nombre)
            .Options;

    public static ConfigVariablesFuente CrearFuente(ApplicationDbContext contexto) => new(contexto);

    public static HashSet<string> Permisos(params string[] permisos) => new(permisos, StringComparer.Ordinal);

    public static void Sembrar(ApplicationDbContext contexto, bool inverso = false)
    {
        var creacion = new DateTime(2026, 1, 1, 8, 0, 0, DateTimeKind.Utc);

        contexto.ConfigModulos.Add(new ConfigModulo
        {
            IdModulo = ModuloSistema,
            Clave = "sistema",
            Nombre = "Sistema",
            Color = "#eb6c36",
            Activo = true,
            FechaCreacion = creacion,
            FechaModificacion = creacion
        });

        var variables = new List<ConfigVariable>
        {
            new()
            {
                IdVariable = Alfa,
                Clave = "smtp.host",
                Nombre = "Alfa",
                Descripcion = "Servidor de correo saliente",
                TipoDato = "string",
                ValorJson = "\"smtp.local\"",
                DisponibleBackend = true,
                DisponibleFrontend = true,
                DisponibleSql = false,
                DisponibleIntegraciones = false,
                Activo = true,
                Version = 3,
                FechaCreacion = creacion,
                FechaModificacion = new DateTime(2026, 1, 5, 9, 30, 0, DateTimeKind.Utc)
            },
            new ConfigVariable
            {
                IdVariable = Bravo,
                Clave = "smtp.puerto",
                Nombre = "Bravo",
                TipoDato = "numero",
                ValorJson = "587",
                DisponibleBackend = true,
                DisponibleFrontend = false,
                DisponibleSql = true,
                DisponibleIntegraciones = false,
                Activo = false,
                Version = 5,
                FechaCreacion = creacion,
                FechaModificacion = new DateTime(2026, 1, 10, 9, 30, 0, DateTimeKind.Utc)
            },
            new ConfigVariable
            {
                IdVariable = Charlie,
                Clave = "sistema.nombre",
                Nombre = "Charlie",
                TipoDato = "string",
                ValorJson = "{\"a\":1}",
                IdModulo = ModuloSistema,
                DisponibleBackend = true,
                DisponibleFrontend = true,
                DisponibleSql = false,
                DisponibleIntegraciones = true,
                Activo = true,
                Version = 14,
                FechaCreacion = creacion,
                FechaModificacion = new DateTime(2026, 2, 1, 9, 30, 0, DateTimeKind.Utc)
            },
            new ConfigVariable
            {
                IdVariable = Delta,
                Clave = "sistema.correo.host",
                Nombre = "Delta",
                TipoDato = "json",
                ValorJson = "true",
                IdModulo = ModuloSistema,
                DisponibleBackend = false,
                DisponibleFrontend = true,
                DisponibleSql = false,
                DisponibleIntegraciones = false,
                Activo = true,
                Version = 2,
                FechaCreacion = creacion,
                FechaModificacion = new DateTime(2026, 2, 10, 9, 30, 0, DateTimeKind.Utc)
            },
            new ConfigVariable
            {
                IdVariable = Echo,
                Clave = "sistema.correo.puerto",
                Nombre = "Echo",
                TipoDato = "numero",
                ValorJson = "25",
                DisponibleBackend = false,
                DisponibleFrontend = false,
                DisponibleSql = true,
                DisponibleIntegraciones = false,
                Activo = true,
                Version = 7,
                FechaCreacion = creacion,
                FechaModificacion = new DateTime(2026, 3, 1, 9, 30, 0, DateTimeKind.Utc)
            }
        };

        contexto.ConfigVariables.AddRange(inverso ? variables.AsEnumerable().Reverse() : variables);
        contexto.SaveChanges();
    }
}
