using System.Linq.Expressions;
using System.Text.Json;
using Lefarma.API.Domain.Entities.Configuracion;
using Lefarma.API.Infrastructure.Data;
using Lefarma.API.Shared.Constants;
using Lefarma.API.Shared.Consultas;

namespace Lefarma.API.Features.Configuracion.Consultas;

public sealed class ConfigVariablesFuente : FuenteConsulta<ConfigVariable>
{
    private static readonly Expression<Func<ConfigVariable, object?>> NamespaceDeClave =
        v => v.Clave.IndexOf('.') < 0
            ? v.Clave
            : v.Clave.Substring(v.Clave.IndexOf('.') + 1).IndexOf('.') < 0
                ? v.Clave.Substring(0, v.Clave.IndexOf('.'))
                : v.Clave.Substring(
                    v.Clave.IndexOf('.') + 1,
                    v.Clave.Substring(v.Clave.IndexOf('.') + 1).IndexOf('.'));

    private readonly ApplicationDbContext _context;

    public ConfigVariablesFuente(ApplicationDbContext context)
    {
        _context = context;

        Columna("idVariable", "ID", TiposColumnaConsulta.Numero, v => v.IdVariable, ordenable: true, filtrable: true);
        Columna("nombre", "Variable", TiposColumnaConsulta.Texto, v => v.Nombre, ordenable: true, filtrable: true, buscable: true);
        Columna("clave", "Clave", TiposColumnaConsulta.Codigo, v => v.Clave, ordenable: true, filtrable: true, buscable: true);
        Columna("descripcion", "Descripción", TiposColumnaConsulta.Texto, v => v.Descripcion, ordenable: true, filtrable: true, buscable: true);
        Columna("modulo", "Módulo", TiposColumnaConsulta.Codigo, v => v.Modulo != null ? v.Modulo.Clave : null, ordenable: true, filtrable: true);
        Columna("moduloNombre", "Módulo (nombre)", TiposColumnaConsulta.Texto, v => v.Modulo != null ? v.Modulo.Nombre : null, ordenable: true);
        Columna("moduloColor", "Módulo (color)", TiposColumnaConsulta.Codigo, v => v.Modulo != null ? v.Modulo.Color : null);
        Columna("namespace", "Namespace", TiposColumnaConsulta.Codigo, NamespaceDeClave, ordenable: true, filtrable: true);
        Columna("tipoDato", "Tipo de dato", TiposColumnaConsulta.Codigo, v => v.TipoDato, ordenable: true, filtrable: true);
        Columna("valor", "Valor", TiposColumnaConsulta.Json, v => ResumenValor(v.ValorJson));
        Columna("disponibleBackend", "Backend", TiposColumnaConsulta.Booleano, v => v.DisponibleBackend, ordenable: true, filtrable: true);
        Columna("disponibleFrontend", "Frontend", TiposColumnaConsulta.Booleano, v => v.DisponibleFrontend, ordenable: true, filtrable: true);
        Columna("disponibleSql", "SQL", TiposColumnaConsulta.Booleano, v => v.DisponibleSql, ordenable: true, filtrable: true);
        Columna("disponibleIntegraciones", "Integraciones", TiposColumnaConsulta.Booleano, v => v.DisponibleIntegraciones, ordenable: true, filtrable: true);
        Columna("activo", "Activo", TiposColumnaConsulta.Booleano, v => v.Activo, ordenable: true, filtrable: true);
        Columna("version", "Versión", TiposColumnaConsulta.Numero, v => v.Version, ordenable: true, filtrable: true);
        Columna("fechaModificacion", "Última modificación", TiposColumnaConsulta.FechaHora, v => v.FechaModificacion, ordenable: true, filtrable: true);
        Columna("valorJson", "Valor (JSON)", TiposColumnaConsulta.Json, v => v.ValorJson);
        Columna("esquema", "Esquema", TiposColumnaConsulta.Json, v => v.EsquemaJson);
        Columna("idModulo", "ID de módulo", TiposColumnaConsulta.Numero, v => v.IdModulo, filtrable: true);

        RowKey("idVariable", v => v.IdVariable);
        OrdenPredeterminado("clave");
        TamanoPredeterminado = 20;

        Accion("editar", "Editar", "pencil", Permissions.Configuracion.Update);
        Accion("historial", "Historial", "history", Permissions.Configuracion.History);
        Accion("desactivar", "Desactivar", "ban", Permissions.Configuracion.Update, v => v.Activo, "destructive");
        Accion("reactivar", "Reactivar", "rotate-ccw", Permissions.Configuracion.Update, v => !v.Activo);
    }

    public override string Clave => "configuracion.variables";

    public override string PermisoLectura => Permissions.Configuracion.View;

    public override IQueryable<ConfigVariable> Query() => _context.ConfigVariables;

    private static string ResumenValor(string valorJson)
    {
        if (string.IsNullOrWhiteSpace(valorJson))
        {
            return string.Empty;
        }

        try
        {
            using var documento = JsonDocument.Parse(valorJson);
            var raiz = documento.RootElement;

            return raiz.ValueKind switch
            {
                JsonValueKind.Null or JsonValueKind.Undefined => string.Empty,
                JsonValueKind.String => raiz.GetString() ?? string.Empty,
                JsonValueKind.True => "Sí",
                JsonValueKind.False => "No",
                JsonValueKind.Number => raiz.GetRawText(),
                _ => Resumir(raiz.GetRawText())
            };
        }
        catch (JsonException)
        {
            return valorJson;
        }
    }

    private static string Resumir(string texto)
        => texto.Length <= 80 ? texto : string.Concat(texto.AsSpan(0, 79), "…");
}
