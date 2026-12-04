using Lefarma.API.Domain.Entities.Rh;

namespace Lefarma.API.Features.Rh.SolicitudesPersonal.DTOs
{
    public class SolicitudPersonalResponse
    {
        public int IdSolicitud { get; set; }
        public string Folio { get; set; } = string.Empty;
        public int IdEmpresa { get; set; }
        public string? EmpresaNombre { get; set; }
        public int IdSucursal { get; set; }
        public string? SucursalNombre { get; set; }
        public int? IdArea { get; set; }
        public string? AreaNombre { get; set; }
        public int? IdEstado { get; set; }
        public string? EstadoNombre { get; set; }
        public string? EstadoColor { get; set; }
        public int? IdWorkflow { get; set; }
        public int? IdPasoActual { get; set; }
        public string? PasoActual { get; set; }
        public int IdUsuarioCreador { get; set; }
        public string? CreadorNombre { get; set; }
        public int? IdUsuarioSolicitante { get; set; }
        public string? SolicitanteNombre { get; set; }
        public string? SolicitantePuesto { get; set; }
        public string? Ubicacion { get; set; }

        public int IdTipoSolicitud { get; set; }
        public string? TipoSolicitudNombre { get; set; }
        public string Categoria { get; set; } = string.Empty;

        public string? LugarComision { get; set; }
        public string? Motivo { get; set; }
        public DateTime? FechaEnvio { get; set; }
        public DateTime? FechaInicio { get; set; }
        public DateTime? FechaFin { get; set; }
        public DateTime? FechaReposicion { get; set; }
        public int? DiasSolicitados { get; set; }
        public DateTime? FechaRegreso { get; set; }
        public DateTime FechaCreacion { get; set; }
        public DateTime? FechaModificacion { get; set; }
        public List<SolicitudPersonalDetalleDto> Detalle { get; set; } = new();
        public SaldoVacacionesSolicitudDto? SaldoVacaciones { get; set; }
    }

    public class SaldoVacacionesSolicitudDto
    {
        public List<SaldoVacacionesSolicitudPeriodoDto> Periodos { get; set; } = new();
        public decimal DiasArrastre { get; set; }
        public decimal DiasPendientes { get; set; }
        public int DiasQueDescuentan { get; set; }
        public decimal SaldoResultante { get; set; }
        public bool QuedaNegativo { get; set; }
    }

    public class SaldoVacacionesSolicitudPeriodoDto
    {
        public int NumeroPeriodo { get; set; }
        public DateTime FechaInicioPeriodo { get; set; }
        public DateTime FechaFinPeriodo { get; set; }
        public string Periodo { get; set; } = string.Empty;
        public decimal DiasPendientes { get; set; }
        public int DiasQueDescuentan { get; set; }
        public decimal SaldoResultante { get; set; }
        public bool QuedaNegativo { get; set; }
    }

    public class SolicitudPersonalRequest
    {
        public int? IdEmpresa { get; set; }
        public int? IdSucursal { get; set; }
        public int? IdArea { get; set; }
        public int? IdEstado { get; set; }
        public bool VerTodas { get; set; }
        public int? IdUsuarioCreador { get; set; }
        public int? IdUsuarioSolicitante { get; set; }
        public int? IdTipoSolicitud { get; set; }
        public string? Categoria { get; set; }
        public string? Estados { get; set; }
        public string? IdsEstados { get; set; }
        public DateTime? FechaCreacionDesde { get; set; }
        public DateTime? FechaCreacionHasta { get; set; }
        public DateTime? FechaDiasDesde { get; set; }
        public DateTime? FechaDiasHasta { get; set; }
        public string? Busqueda { get; set; }
        public int? Max { get; set; }
        public string? OrderBy { get; set; } = "FechaCreacion";
        public string? OrderDirection { get; set; } = "asc";
        public int Page { get; set; } = 1;
        public int PageSize { get; set; } = 20;
        public bool SoloConteo { get; set; }
        public bool SoloPendientes { get; set; }

        public string? Periodo { get; set; }
        public DateTime? FechaInicio { get; set; }
        public DateTime? FechaFin { get; set; }
        public long? Nomina { get; set; }
        public string? Nombre { get; set; }
        public string? Departamento { get; set; }
        public string? Puesto { get; set; }
    }

    public class SolicitudPersonalBandejaResumen
    {
        public int Total { get; set; }
        public int PendientesFirma { get; set; }
        public int SinAvanzar7 { get; set; }
        public int Cerradas { get; set; }
        public int Canceladas { get; set; }
        public int Rechazadas { get; set; }
    }

    public class SolicitudPersonalBandejaResponse
    {
        public List<SolicitudPersonalResponse> Items { get; set; } = new();
        public int TotalCount { get; set; }
        public int Page { get; set; }
        public int PageSize { get; set; }
        public SolicitudPersonalBandejaResumen Resumen { get; set; } = new();
    }

    public class SolicitudesPersonalConteosResponse
    {
        public int Pendientes { get; set; }
        public int Terminadas { get; set; }
    }

    public class CreateSolicitudPersonalRequest
    {
        public int IdSolicitud { get; set; }
        public int IdEmpresa { get; set; }
        public int IdSucursal { get; set; }
        public int IdArea { get; set; }
        public int IdTipoSolicitud { get; set; }
        public int? IdUsuarioSolicitante { get; set; }
        public string? Motivo { get; set; }
        public string? LugarComision { get; set; }
        public DateTime? FechaInicio { get; set; }
        public DateTime? FechaFin { get; set; }
        public int? DiasSolicitados { get; set; }
        public DateTime? FechaRegreso { get; set; }
        public DateTime? FechaReposicion { get; set; }
        public List<SolicitudPersonalDetalleDto> Detalle { get; set; } = new();
    }

    public class SolicitudPersonalDetalleDto
    {
        public DateTime Fecha { get; set; }
        public string? Comentario { get; set; }
        public TimeSpan? Entrada { get; set; }
        public TimeSpan? Entro { get; set; }
        public TimeSpan? Salida { get; set; }
        public TimeSpan? Salio { get; set; }
    }

    public class AutorizacionesIncidenciasResponse
    {
        public int Anio { get; set; }
        public int Mes { get; set; }
        public int Total { get; set; }
        public List<AutorizacionIncidenciaPorEmpleado> PorEmpleado { get; set; } = new();
        public List<AutorizacionIncidenciaDetalle> Detalle { get; set; } = new();
    }

    public class AutorizacionIncidenciaPorEmpleado
    {
        public int IdUsuario { get; set; }
        public string Nombre { get; set; } = string.Empty;
        public int Total { get; set; }
    }

    public class AutorizacionIncidenciaDetalle
    {
        public int IdSolicitud { get; set; }
        public string Folio { get; set; } = string.Empty;
        public int IdUsuarioSolicitante { get; set; }
        public string EmpleadoNombre { get; set; } = string.Empty;
        public string TipoSolicitud { get; set; } = string.Empty;
        public string? Motivo { get; set; }
        public DateTime? FechaIncidencia { get; set; }
        public DateTime? FechaAutorizacion { get; set; }
        public string? EstadoNombre { get; set; }
    }
}
