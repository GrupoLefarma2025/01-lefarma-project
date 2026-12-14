using ErrorOr;

namespace Lefarma.API.Features.Profile.ApiKeys;

public interface IApiKeysPersonalesService
{
    Task<List<ApiKeyPersonalResponse>> ListarAsync(int idUsuario, CancellationToken ct = default);

    Task<ErrorOr<ApiKeyPersonalCreadaResponse>> CrearAsync(int idUsuario, CrearApiKeyPersonalRequest request, CancellationToken ct = default);

    Task<ErrorOr<ApiKeyPersonalResponse>> RevocarAsync(int idUsuario, int idApiKey, CancellationToken ct = default);

    Task<ApiKeyPersonalIdentidad?> AutenticarAsync(string llave, CancellationToken ct = default);
}
