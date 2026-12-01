using System.Linq.Expressions;
using Lefarma.API.Domain.Entities.Configuracion;

namespace Lefarma.API.Features.Configuracion;

public static class ConfigVariableNamespace
{
    public static readonly Expression<Func<ConfigVariable, string>> DeClave =
        v => v.Clave.IndexOf('.') < 0
            ? v.Clave
            : v.Clave.Substring(v.Clave.IndexOf('.') + 1).IndexOf('.') < 0
                ? v.Clave.Substring(0, v.Clave.IndexOf('.'))
                : v.Clave.Substring(
                    v.Clave.IndexOf('.') + 1,
                    v.Clave.Substring(v.Clave.IndexOf('.') + 1).IndexOf('.'));

    public static readonly Expression<Func<ConfigVariable, object?>> DeClaveComoObjeto =
        Expression.Lambda<Func<ConfigVariable, object?>>(
            Expression.Convert(DeClave.Body, typeof(object)),
            DeClave.Parameters);
}
