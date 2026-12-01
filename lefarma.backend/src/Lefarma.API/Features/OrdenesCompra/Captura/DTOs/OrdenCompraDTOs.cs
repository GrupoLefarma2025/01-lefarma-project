using Lefarma.API.Domain.Entities.Operaciones;
using Lefarma.API.Shared.Models;

namespace Lefarma.API.Features.OrdenesCompra.Captura.DTOs
{

    public class CuentaPagoTesoreroResponse
    {
        public int? IdFormaPago { get; set; }
        public string? FormaPago { get; set; }
        public int? IdBanco { get; set; }
        public string? Banco { get; set; }
        public string? NumeroCuenta { get; set; }
        public string? Clabe { get; set; }
    }

    public class HistorialOrdenItemResponse
    {
        public DateTime Fecha { get; set; }
        public int IdUsuario { get; set; }
        public string? Banco { get; set; }
        public string? Cuenta { get; set; }
        public string? Clabe { get; set; }
        public string? UsuarioNombre { get; set; }
    }

    public class OrdenCompraResponse
    {
        public int IdOrden { get; set; }
        public string Folio { get; set; } = string.Empty;
        public int IdEmpresa { get; set; }
        public string? EmpresaNombre { get; set; }
        public int IdSucursal { get; set; }
        public string? SucursalNombre { get; set; }
        public int IdArea { get; set; }
        public string? AreaNombre { get; set; }
        public int IdTipoGasto { get; set; }
        public string? TipoGastoNombre { get; set; }
        public int? IdProveedor { get; set; }
        public string? RazonSocialProveedor { get; set; }
        public List<int>? IdsCuentasBancarias { get; set; }
        public List<int>? IdsFormaPago { get; set; }
        public List<string>? FormasPagoNombres { get; set; }
        public int? NumeroMensualidades { get; set; }
        public CuentaPagoTesoreroResponse? CuentaPagoTesorero { get; set; }
        public List<HistorialOrdenItemResponse>? Historial { get; set; }
        public int? IdEstado { get; set; }
        public string? EstadoNombre { get; set; }
        public string? EstadoColor { get; set; }
        public int? IdWorkflow { get; set; }
        public string? NombreWorkflow { get; set; }
        public int? IdPasoActual { get; set; }
        public int IdUsuarioCreador { get; set; }
        public string? SolicitanteNombre { get; set; }
        public string? SolicitantePuesto { get; set; }
        public string? SolicitanteArea { get; set; }
        public string? SolicitanteCorreo { get; set; }
        public string? SegundoAutorizador { get; set; }
        public string? SegundoAutorizadorPuesto { get; set; }
        public string? SegundoAutorizadorArea { get; set; }
        public bool SinDatosFiscales { get; set; }
        public string? NotaFormaPago { get; set; }
        public string? NotasGenerales { get; set; }
        public string? FacturarA { get; set; }
        public string? DomicilioEntrega { get; set; }
        public int? IdCentroCosto { get; set; }
        public string? CentroCostoNombre { get; set; }
        public int? IdCuentaContable { get; set; }
        public string? CuentaContableNumero { get; set; }
        public string? CuentaContableDescripcion { get; set; }
        public bool RequiereComprobacionPago { get; set; }
        public bool RequiereComprobacionGasto { get; set; }
        public bool RequierePagoAnticipado { get; set; }
        public DateTime? FechaSolicitud { get; set; }
        public DateTime FechaLimitePago { get; set; }
        public DateTime? FechaAutorizacion { get; set; }
        public DateTime? FechaPago { get; set; }
        public DateTime? FechaCierre { get; set; }
        public DateTime? FechaRechazo { get; set; }
        public DateTime? FechaCancelacion { get; set; }
        public DateTime FechaCreacion { get; set; }
        public decimal Subtotal { get; set; }
        public decimal TotalIva { get; set; }
        public decimal Total { get; set; }
        public int? IdMoneda { get; set; }
        public string? MonedaCodigo { get; set; }
        public string? MonedaSimbolo { get; set; }
        public decimal TipoCambioAplicado { get; set; }
        public int? FolioTransporte { get; set; }
        public string? NombreTraslado { get; set; }
        public List<OrdenCompraPartidaResponse> Partidas { get; set; } = new();
    }

    public class OrdenCompraRequest
    {
        public int? IdEmpresa { get; set; }
        public int? IdSucursal { get; set; }
        public int? IdArea { get; set; }
        public int? IdTipoGasto { get; set; }
        public int? IdEstado { get; set; }
        public int? IdWorkflow { get; set; }
        public int? IdUsuarioCreador { get; set; }
        public bool? SoloEnvioConcentrado { get; set; }
        public string? GrupoEstados { get; set; }
        public string? Buscar { get; set; }
        public int? AnioCreacion { get; set; }
        public decimal? MontoMin { get; set; }
        public decimal? MontoMax { get; set; }
        public bool? SoloVencidas { get; set; }
        public int Page { get; set; } = 1;
        public int PageSize { get; set; } = 10;
        public int? Max { get; set; }
        public string? OrderBy { get; set; } = "FechaCreacion";
        public string? OrderDirection { get; set; } = "desc";
    }

    public class OrdenCompraConteoResponse
    {
        public int Pendientes { get; set; }
        public int Terminadas { get; set; }
    }

    public class OrdenCompraBandejaResumen
    {
        public int Total { get; set; }
        public decimal MontoTotal { get; set; }
        public int Vencidas { get; set; }
        public int PorVencerSieteDias { get; set; }
        public int Pagadas { get; set; }
        public int Cerradas { get; set; }
        public int Rechazadas { get; set; }
        public int Canceladas { get; set; }
    }

    public class OrdenCompraBandejaResponse : PagedResult<OrdenCompraResponse>
    {
        public OrdenCompraBandejaResumen Resumen { get; set; } = new();
    }

    public class OrdenCompraCreadorResponse
    {
        public int IdUsuario { get; set; }
        public string Nombre { get; set; } = string.Empty;
    }

    public class OrdenCompraFlujoResponse
    {
        public int IdWorkflow { get; set; }
        public string Nombre { get; set; } = string.Empty;
    }

    public class CreateOrdenCompraRequest
    {
        public int? IdOrden { get; set; }
        public required int IdEmpresa { get; set; }
        public required int IdSucursal { get; set; }
        public required int IdArea { get; set; }
        public required int IdTipoGasto { get; set; }
        public required DateTime FechaLimitePago { get; set; }
        public int? IdProveedor { get; set; }
        public List<int>? IdsCuentasBancarias { get; set; }
        public List<int>? IdsFormaPago { get; set; }
        public int? NumeroMensualidades { get; set; }
        public bool SinDatosFiscales { get; set; }
        public bool RequierePagoAnticipado { get; set; }
        public string? NotaFormaPago { get; set; }
        public string? NotasGenerales { get; set; }
        public string? FacturarA { get; set; }
        public string? DomicilioEntrega { get; set; }
        public int? IdMoneda { get; set; }
        public decimal TipoCambioAplicado { get; set; } = 1m;
        public int? FolioTransporte { get; set; }
        public required List<CreatePartidaRequest> Partidas { get; set; }
    }

    public class OrdenCompraPartidaResponse
    {
        public int IdPartida { get; set; }
        public int NumeroPartida { get; set; }
        public string Descripcion { get; set; } = string.Empty;
        public decimal Cantidad { get; set; }
        public int IdUnidadMedida { get; set; }
        public decimal PrecioUnitario { get; set; }
        public decimal Descuento { get; set; }
        public int? IdTipoImpuesto { get; set; }
        public decimal PorcentajeIva { get; set; }
        public decimal TotalRetenciones { get; set; }
        public decimal OtrosImpuestos { get; set; }
        public decimal? AjusteRedondeo { get; set; }
        public bool Deducible { get; set; }
        public decimal Total { get; set; }
        public string? UnidadMedidaNombre { get; set; }
        public int? IdProveedor { get; set; }
        public string? IdsCuentasBancarias { get; set; }
        public bool RequiereFactura { get; set; } = true;
        public string? TipoComprobante { get; set; }
        public decimal? CantidadFacturada { get; set; }
        public decimal? ImporteFacturado { get; set; }
        public byte EstadoFacturacion { get; set; }
    }

    public class CreatePartidaRequest
    {
        public int? IdPartida { get; set; }
        public required string Descripcion { get; set; }
        public required decimal Cantidad { get; set; }
        public required int IdUnidadMedida { get; set; }
        public required decimal PrecioUnitario { get; set; }
        public decimal Descuento { get; set; }
        public int? IdTipoImpuesto { get; set; }
        public decimal PorcentajeIva { get; set; }
        public decimal TotalRetenciones { get; set; }
        public decimal OtrosImpuestos { get; set; }
        public decimal? AjusteRedondeo { get; set; }
        public bool Deducible { get; set; } = true;
        public int? IdProveedor { get; set; }
        public string? IdsCuentasBancarias { get; set; }
        public bool RequiereFactura { get; set; } = true;
        public string? TipoComprobante { get; set; }
    }

    public class CuentasBancariasYFormasPago
    {
        public List<int> IdsCuentasBancarias { get; set; } = new();
        public List<int> IdsFormaPago { get; set; } = new();
        public int? NumeroMensualidades { get; set; }
    }
}
