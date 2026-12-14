namespace Lefarma.API.Features.Sql;

public interface ISqlBovedaService
{
    string Cifrar(string textoPlano);

    string Descifrar(string valorCifrado);

    string EnmascararUsuario(string usuarioPlano);
}
