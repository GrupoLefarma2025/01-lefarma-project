using System.IO.Compression;
using System.Text;
using UglyToad.PdfPig;
using UglyToad.PdfPig.Content;
using PdfSharp.Pdf.IO;

namespace Lefarma.API.Features.Sigma.Services.PdfSignature;

public sealed record CoincidenciaTexto(
    int Pagina,
    int Rotacion,
    double AnchoContenido,
    double AltoContenido,
    CajaContenido Caja,
    bool EsRespaldo = false);

public static class PdfTextLocator
{
    private const double ToleranciaLinea = 1.0;

    private static readonly Dictionary<string, double> AscensosBase14 = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Helvetica"] = 1.075,
        ["Helvetica-Bold"] = 1.070,
        ["Helvetica-Oblique"] = 1.070,
        ["Helvetica-BoldOblique"] = 1.073,
        ["Times-Roman"] = 1.053,
        ["Times-Bold"] = 1.044,
        ["Times-Italic"] = 0.951,
        ["Times-BoldItalic"] = 0.972,
        ["Courier"] = 0.932,
        ["Courier-Bold"] = 1.007,
        ["Courier-Oblique"] = 0.920,
        ["Courier-BoldOblique"] = 0.997,
        ["Symbol"] = 1.010,
        ["ZapfDingbats"] = 0.851
    };

    public static IReadOnlyList<CoincidenciaTexto> Buscar(byte[] pdf, string texto)
    {
        if (pdf is null || pdf.Length == 0 || string.IsNullOrEmpty(texto))
        {
            return Array.Empty<CoincidenciaTexto>();
        }

        using var documento = PdfDocument.Open(pdf);
        var encontradas = new List<CoincidenciaTexto>();
        var anotaciones = LeerAnotaciones(pdf);

        for (var numero = 1; numero <= documento.NumberOfPages; numero++)
        {
            var pagina = documento.GetPage(numero);
            var antes = encontradas.Count;
            AgregarDePagina(pagina, texto, encontradas);
            if (encontradas.Count == antes)
            {
                AgregarDeAnotacion(anotaciones, pagina, texto, encontradas);
            }
        }

        if (encontradas.Count == 0)
        {
            var respaldo = RespaldoSiContiene(pdf, texto, documento);
            if (respaldo is not null)
            {
                encontradas.Add(respaldo);
            }
        }

        return encontradas;
    }

    public static IReadOnlyList<CoincidenciaTexto> BuscarEnPrimeraPagina(byte[] pdf, string texto)
    {
        if (pdf is null || pdf.Length == 0 || string.IsNullOrEmpty(texto))
        {
            return Array.Empty<CoincidenciaTexto>();
        }

        using var documento = PdfDocument.Open(pdf);
        var anotaciones = LeerAnotaciones(pdf);

        for (var numero = 1; numero <= documento.NumberOfPages; numero++)
        {
            var encontradas = new List<CoincidenciaTexto>();
            var pagina = documento.GetPage(numero);
            AgregarDePagina(pagina, texto, encontradas);
            if (encontradas.Count == 0)
            {
                AgregarDeAnotacion(anotaciones, pagina, texto, encontradas);
            }
            if (encontradas.Count > 0)
            {
                return encontradas;
            }
        }

        var respaldo = RespaldoSiContiene(pdf, texto, documento);
        return respaldo is null
            ? Array.Empty<CoincidenciaTexto>()
            : new[] { respaldo };
    }

    private static void AgregarDePagina(Page pagina, string texto, List<CoincidenciaTexto> acumuladas)
    {
        var letras = pagina.Letters;
        if (letras.Count == 0)
        {
            return;
        }

        var antes = acumuladas.Count;
        AgregarEnSecuencia(letras, pagina, texto, acumuladas);
        if (acumuladas.Count > antes)
        {
            return;
        }

        var ordenadas = letras
            .OrderByDescending(l => Math.Round(l.StartBaseLine.Y))
            .ThenBy(l => l.StartBaseLine.X)
            .ToList();
        AgregarEnSecuencia(ordenadas, pagina, texto, acumuladas);
    }

    private static void AgregarEnSecuencia(
        IReadOnlyList<Letter> letras,
        Page pagina,
        string texto,
        List<CoincidenciaTexto> acumuladas)
    {
        var constructor = new StringBuilder(letras.Count * 2);
        var mapa = new List<int>(letras.Count * 2);
        for (var indice = 0; indice < letras.Count; indice++)
        {
            var valor = letras[indice].Value ?? string.Empty;
            if (valor.Length == 0)
            {
                continue;
            }

            constructor.Append(valor);
            for (var caracter = 0; caracter < valor.Length; caracter++)
            {
                mapa.Add(indice);
            }
        }

        var contenido = constructor.ToString();
        if (contenido.Length == 0)
        {
            return;
        }

        var rotacion = pagina.Rotation.Value;
        var desde = 0;

        while (desde <= contenido.Length - texto.Length)
        {
            var posicion = contenido.IndexOf(texto, desde, StringComparison.OrdinalIgnoreCase);
            if (posicion < 0)
            {
                break;
            }

            var primera = mapa[posicion];
            var ultima = mapa[posicion + texto.Length - 1];
            if (TryCombinar(letras, primera, ultima, out var caja))
            {
                acumuladas.Add(new CoincidenciaTexto(
                    pagina.Number,
                    rotacion,
                    pagina.Width,
                    pagina.Height,
                    caja));
            }

            desde = posicion + Math.Max(1, texto.Length);
        }
    }

    private sealed record AnotacionTexto(int Pagina, string Contenido, CajaContenido Caja);

    private static List<AnotacionTexto> LeerAnotaciones(byte[] pdf)
    {
        var resultado = new List<AnotacionTexto>();
        try
        {
            using var flujo = new MemoryStream(pdf);
            using var documento = PdfReader.Open(flujo, PdfDocumentOpenMode.Import);
            for (var indice = 0; indice < documento.Pages.Count; indice++)
            {
                foreach (var elemento in documento.Pages[indice].Annotations)
                {
                    if (elemento is not PdfSharp.Pdf.Annotations.PdfAnnotation anotacion)
                    {
                        continue;
                    }

                    var subtipo = (anotacion.Elements["/Subtype"]?.ToString() ?? string.Empty).TrimStart('/');
                    if (!string.Equals(subtipo, "FreeText", StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }

                    var rect = anotacion.Rectangle;
                    var x0 = Math.Min(rect.X1, rect.X2);
                    var y0 = Math.Min(rect.Y1, rect.Y2);
                    var x1 = Math.Max(rect.X1, rect.X2);
                    var y1 = Math.Max(rect.Y1, rect.Y2);
                    if (x1 <= x0 || y1 <= y0)
                    {
                        continue;
                    }

                    resultado.Add(new AnotacionTexto(indice + 1, anotacion.Contents ?? string.Empty, new CajaContenido(x0, y0, x1, y1)));
                }
            }
        }
        catch (Exception)
        {
            return new List<AnotacionTexto>();
        }

        return resultado;
    }

    private static void AgregarDeAnotacion(List<AnotacionTexto> anotaciones, Page pagina, string texto, List<CoincidenciaTexto> acumuladas)
    {
        foreach (var anotacion in anotaciones)
        {
            if (anotacion.Pagina != pagina.Number)
            {
                continue;
            }

            if (anotacion.Contenido.IndexOf(texto, StringComparison.OrdinalIgnoreCase) < 0)
            {
                continue;
            }

            acumuladas.Add(new CoincidenciaTexto(
                pagina.Number,
                pagina.Rotation.Value,
                pagina.Width,
                pagina.Height,
                anotacion.Caja));
        }
    }

    private static CoincidenciaTexto? RespaldoSiContiene(byte[] pdf, string texto, PdfDocument documento)
    {
        if (!ContieneMarcadorSinPosicion(pdf, texto))
        {
            return null;
        }

        var pagina = documento.GetPage(documento.NumberOfPages);
        const double ancho = 200;
        var x0 = Math.Max(0, (pagina.Width - ancho) / 2);
        return new CoincidenciaTexto(
            pagina.Number,
            pagina.Rotation.Value,
            pagina.Width,
            pagina.Height,
            new CajaContenido(x0, 36, x0 + ancho, 86),
            EsRespaldo: true);
    }

    private static bool ContieneMarcadorSinPosicion(byte[] pdf, string texto)
    {
        if (texto.All(c => c <= 127) && ContieneAscii(pdf, Encoding.ASCII.GetBytes(texto)))
        {
            return true;
        }

        if (Contiene(pdf, Encoding.Unicode.GetBytes(texto))
            || Contiene(pdf, Encoding.BigEndianUnicode.GetBytes(texto)))
        {
            return true;
        }

        foreach (var contenido in StreamsDescomprimidos(pdf))
        {
            if (texto.All(c => c <= 127) && ContieneAscii(contenido, Encoding.ASCII.GetBytes(texto)))
            {
                return true;
            }

            if (Contiene(contenido, Encoding.Unicode.GetBytes(texto))
                || Contiene(contenido, Encoding.BigEndianUnicode.GetBytes(texto)))
            {
                return true;
            }
        }

        return false;
    }

    private static bool ContieneAscii(byte[] datos, byte[] aguja)
    {
        if (aguja.Length == 0 || datos.Length < aguja.Length)
        {
            return false;
        }

        var desde = 0;
        while (desde <= datos.Length - aguja.Length)
        {
            var pos = datos.AsSpan(desde).IndexOf(aguja[0]);
            if (pos < 0)
            {
                return false;
            }

            var inicio = desde + pos;
            var coincide = true;
            for (var k = 1; k < aguja.Length; k++)
            {
                if (char.ToUpperInvariant((char)datos[inicio + k])
                    != char.ToUpperInvariant((char)aguja[k]))
                {
                    coincide = false;
                    break;
                }
            }

            if (coincide)
            {
                return true;
            }

            desde = inicio + 1;
        }

        return false;
    }

    private static bool Contiene(byte[] datos, byte[] aguja) =>
        aguja.Length > 0 && datos.AsSpan().IndexOf(aguja) >= 0;

    private static IEnumerable<byte[]> StreamsDescomprimidos(byte[] pdf)
    {
        var marca = Encoding.ASCII.GetBytes("stream");
        var fin = Encoding.ASCII.GetBytes("endstream");
        var desde = 0;

        while (desde < pdf.Length)
        {
            var posStream = IndiceDe(pdf, marca, desde);
            if (posStream < 0)
            {
                yield break;
            }

            var inicio = posStream + marca.Length;
            if (inicio < pdf.Length && pdf[inicio] == (byte)'\r')
            {
                inicio++;
            }

            if (inicio < pdf.Length && pdf[inicio] == (byte)'\n')
            {
                inicio++;
            }

            var posFin = IndiceDe(pdf, fin, inicio);
            if (posFin < 0)
            {
                yield break;
            }

            var longitud = posFin - inicio;
            while (longitud > 0 && pdf[inicio + longitud - 1] is (byte)'\r' or (byte)'\n')
            {
                longitud--;
            }

            var descomprimido = IntentarDescomprimir(pdf.AsSpan(inicio, longitud));
            if (descomprimido is not null)
            {
                yield return descomprimido;
            }

            desde = posFin + fin.Length;
        }
    }

    private static byte[]? IntentarDescomprimir(ReadOnlySpan<byte> datos)
    {
        try
        {
            using var entrada = new MemoryStream(datos.ToArray());
            using var zlib = new ZLibStream(entrada, CompressionMode.Decompress);
            using var salida = new MemoryStream();
            zlib.CopyTo(salida);
            return salida.ToArray();
        }
        catch (InvalidDataException)
        {
        }

        try
        {
            using var entrada = new MemoryStream(datos.ToArray());
            using var deflate = new DeflateStream(entrada, CompressionMode.Decompress);
            using var salida = new MemoryStream();
            deflate.CopyTo(salida);
            return salida.ToArray();
        }
        catch (InvalidDataException)
        {
            return null;
        }
    }

    private static int IndiceDe(byte[] datos, byte[] aguja, int desde)
    {
        var pos = datos.AsSpan(desde).IndexOf(aguja);
        return pos < 0 ? -1 : desde + pos;
    }

    private static bool TryCombinar(
        IReadOnlyList<Letter> letras,
        int primera,
        int ultima,
        out CajaContenido caja)
    {
        caja = default;

        var baseMinima = double.MaxValue;
        var baseMaxima = double.MinValue;
        var alturaBase14 = double.MinValue;
        var x0 = double.MaxValue;
        var y0 = double.MaxValue;
        var x1 = double.MinValue;
        var y1 = double.MinValue;

        for (var indice = primera; indice <= ultima; indice++)
        {
            var letra = letras[indice];
            baseMinima = Math.Min(baseMinima, letra.StartBaseLine.Y);
            baseMaxima = Math.Max(baseMaxima, letra.StartBaseLine.Y);

            if (letra.FontName is { Length: > 0 } nombreFuente
                && AscensosBase14.TryGetValue(nombreFuente, out var ascenso))
            {
                alturaBase14 = Math.Max(alturaBase14, letra.StartBaseLine.Y + (ascenso * letra.FontSize));
            }

            var rectangulo = letra.GlyphRectangleLoose;
            if (rectangulo.Width <= 0 || rectangulo.Height <= 0)
            {
                rectangulo = letra.BoundingBox;
            }

            if (rectangulo.Width <= 0 && rectangulo.Height <= 0)
            {
                continue;
            }

            x0 = Math.Min(x0, rectangulo.Left);
            y0 = Math.Min(y0, rectangulo.Bottom);
            x1 = Math.Max(x1, rectangulo.Right);
            y1 = Math.Max(y1, rectangulo.Top);
        }

        if (alturaBase14 > y1)
        {
            y1 = alturaBase14;
        }

        if (baseMaxima - baseMinima > ToleranciaLinea || x1 <= x0 || y1 <= y0)
        {
            return false;
        }

        caja = new CajaContenido(x0, y0, x1, y1);
        return true;
    }
}
