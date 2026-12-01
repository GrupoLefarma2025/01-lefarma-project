namespace Lefarma.API.Features.OrdenesCompra.Captura
{
    public static class OrdenCompraEstados
    {
        public static readonly string[] Terminados = { "PAGADA", "CERRADA", "RECHAZADA", "CANCELADA" };

        public const string GrupoPendientes = "pendientes";
        public const string GrupoTerminadas = "terminadas";
    }
}
