namespace Lefarma.API.Shared.Consultas;

public sealed class RegistroFuentesConsulta(IServiceScopeFactory scopeFactory)
{
    private readonly Lazy<IReadOnlyDictionary<string, ObjectFactory>> _fabricas =
        new(() => ConstruirFabricas(scopeFactory));

    public IFuenteConsulta? Resolver(IServiceProvider servicios, string clave) =>
        _fabricas.Value.TryGetValue(clave, out var fabrica)
            ? (IFuenteConsulta)fabrica(servicios, null)
            : null;

    private static IReadOnlyDictionary<string, ObjectFactory> ConstruirFabricas(IServiceScopeFactory scopeFactory)
    {
        using var scope = scopeFactory.CreateScope();
        return scope.ServiceProvider.GetServices<IFuenteConsulta>().ToDictionary(
            f => f.Clave,
            f => ActivatorUtilities.CreateFactory(f.GetType(), Type.EmptyTypes),
            StringComparer.OrdinalIgnoreCase);
    }
}
