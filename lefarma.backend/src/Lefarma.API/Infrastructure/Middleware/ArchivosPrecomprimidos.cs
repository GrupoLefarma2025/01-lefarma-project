using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Net.Http.Headers;

namespace Lefarma.API.Infrastructure.Middleware;

/// <summary>
/// Sirve los assets de Vite ya comprimidos en el build (assets/x.js.gz, gzip nivel 9)
/// en lugar de comprimirlos en cada petición con nivel Fastest. Por HTTP sin TLS los
/// navegadores solo anuncian gzip/deflate, así que el .gz es lo que de verdad se usa.
/// </summary>
public static class ArchivosPrecomprimidos
{
    private const string PrefijoAssets = "/assets/";
    private const string ExtensionGzip = ".gz";

    public static IApplicationBuilder UseArchivosPrecomprimidos(this IApplicationBuilder app, IWebHostEnvironment entorno)
    {
        return app.Use(async (context, next) =>
        {
            var ruta = context.Request.Path.Value;

            if (ruta is null || !ruta.StartsWith(PrefijoAssets, StringComparison.OrdinalIgnoreCase))
            {
                await next();
                return;
            }

            // Los .gz son copias internas: pedidos directo saldrían con el tipo del original
            // y comprimidos otra vez por UseResponseCompression.
            if (ruta.EndsWith(ExtensionGzip, StringComparison.OrdinalIgnoreCase))
            {
                context.Response.StatusCode = StatusCodes.Status404NotFound;
                return;
            }

            if ((HttpMethods.IsGet(context.Request.Method) || HttpMethods.IsHead(context.Request.Method))
                && AceptaGzip(context.Request.Headers.AcceptEncoding)
                // El proveedor del webroot impide salir de wwwroot con "..".
                && entorno.WebRootFileProvider.GetFileInfo(ruta + ExtensionGzip).Exists)
            {
                context.Request.Path = ruta + ExtensionGzip;
                // Con Content-Encoding ya puesto, UseResponseCompression no la vuelve a comprimir.
                context.Response.Headers.ContentEncoding = "gzip";
                context.Response.Headers.Append(HeaderNames.Vary, HeaderNames.AcceptEncoding);
            }

            await next();
        });
    }

    private static bool AceptaGzip(Microsoft.Extensions.Primitives.StringValues acceptEncoding)
    {
        if (!StringWithQualityHeaderValue.TryParseList(acceptEncoding, out var valores))
        {
            return false;
        }

        // Un "gzip" explícito manda sobre "*" (RFC 9110 §12.5.3): "gzip;q=0, *" lo rechaza.
        var elegido = valores.FirstOrDefault(v => v.Value.Equals("gzip", StringComparison.OrdinalIgnoreCase))
            ?? valores.FirstOrDefault(v => v.Value.Equals("*", StringComparison.Ordinal));

        return elegido is not null && (elegido.Quality ?? 1) > 0;
    }
}

/// <summary>
/// Da a assets/x.js.gz el tipo de su original (text/javascript), no application/x-gzip.
/// </summary>
public sealed class ProveedorTiposPrecomprimidos : IContentTypeProvider
{
    private readonly FileExtensionContentTypeProvider _base = new();

    public bool TryGetContentType(string subpath, out string contentType)
    {
        if (subpath.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase)
            && subpath.EndsWith(".gz", StringComparison.OrdinalIgnoreCase))
        {
            subpath = subpath[..^3];
        }

        return _base.TryGetContentType(subpath, out contentType!);
    }
}
