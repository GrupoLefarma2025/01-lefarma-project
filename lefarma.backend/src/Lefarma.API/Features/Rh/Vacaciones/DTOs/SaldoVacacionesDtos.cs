namespace Lefarma.API.Features.Rh.Vacaciones.DTOs
{
    public class SaldoVacacionesRequest
    {
        public int? IdEmpresa { get; set; }
        public int? IdUsuario { get; set; }
        public DateTime? FechaInicioPeriodo { get; set; }
        public DateTime? FechaFinPeriodo { get; set; }
        public bool SoloVigentes { get; set; }
    }

    public class SaldoVacacionesCreateRequest
    {
        public int IdUsuario { get; set; }
        public int IdEmpresa { get; set; }
        public DateTime? FechaInicioPeriodo { get; set; }
        public decimal? DiasGenerados { get; set; }
        public decimal DiasVencidos { get; set; }
        public decimal DiasCompensados { get; set; }
        public decimal DiasAjustados { get; set; }
        public decimal DiasTomados { get; set; }
    }

    public class SaldoVacacionesResponse
    {
        public int IdSaldo { get; set; }
        public int IdUsuario { get; set; }
        public string? UsuarioNombre { get; set; }
        public long? Nomina { get; set; }
        public int IdEmpresa { get; set; }
        public string? EmpresaNombre { get; set; }
        public DateTime FechaInicioPeriodo { get; set; }
        public DateTime FechaFinPeriodo { get; set; }
        public DateTime FechaLimiteDisfrute { get; set; }
        public int NumeroPeriodo { get; set; }
        public string Periodo { get; set; } = string.Empty;
        public decimal DiasGenerados { get; set; }
        public decimal DiasVencidos { get; set; }
        public decimal DiasCompensados { get; set; }
        public decimal DiasAjustados { get; set; }
        public decimal DiasAjustadosArrastre { get; set; }
        public decimal DiasTomados { get; set; }
        public decimal DiasPendientes { get; set; }
        public decimal DiasPendientesTotal { get; set; }
        public decimal DiasTomadosTotal { get; set; }
        public decimal DiasCompensadosTotal { get; set; }
        public decimal DiasAjustadosTotal { get; set; }
        public decimal DiasAjustadosArrastreTotal { get; set; }
        public int PeriodosIncluidos { get; set; }
        public decimal DiasPorVencer { get; set; }
        public DateTime? FechaLimiteVencimiento { get; set; }
        public bool Activo { get; set; }
    }

    public class SaldoVacacionesDetalleResponse : SaldoVacacionesResponse
    {
        public string? Correo { get; set; }
        public string? Puesto { get; set; }
        public string? Departamento { get; set; }
        public string? EmpleadoEmpresa { get; set; }
        public DateTime? FechaIngreso { get; set; }
        public int? Antiguedad { get; set; }
        public decimal? VacacionesPorAntiguedad { get; set; }
        public DateTime? FechaModificacion { get; set; }
        public string? AjustadoPor { get; set; }
        public int DiasEnTramite { get; set; }
        public decimal DiasPendientesProyectado { get; set; }
        public List<SolicitudVacacionesDetalleDto> Solicitudes { get; set; } = new();
        public List<SaldoVacacionesHistorialDto> Historial { get; set; } = new();
        public List<SaldoVacacionesArrastreDto> Arrastres { get; set; } = new();
        public List<SaldoVacacionesAjusteHistorialDto> HistorialAjustes { get; set; } = new();
    }

    public class SaldoVacacionesArrastreDto
    {
        public int IdArrastre { get; set; }
        public string Descripcion { get; set; } = string.Empty;
        public DateTime FechaCorte { get; set; }
        public decimal DiasTotal { get; set; }
        public decimal DiasAplicados { get; set; }
        public decimal DiasRestante { get; set; }
    }

    public class SaldoVacacionesAjusteHistorialDto
    {
        public DateTime Fecha { get; set; }
        public int IdUsuario { get; set; }
        public string? UsuarioNombre { get; set; }
        public string Motivo { get; set; } = string.Empty;
        public decimal DiasAjustados { get; set; }
        public decimal DiasVencidos { get; set; }
        public decimal DiasCompensados { get; set; }
    }

    public class SaldoVacacionesHistorialDto
    {
        public int IdSaldo { get; set; }
        public int NumeroPeriodo { get; set; }
        public DateTime FechaInicioPeriodo { get; set; }
        public DateTime FechaFinPeriodo { get; set; }
        public string Periodo { get; set; } = string.Empty;
        public decimal DiasGenerados { get; set; }
        public decimal DiasVencidos { get; set; }
        public decimal DiasCompensados { get; set; }
        public decimal DiasAjustados { get; set; }
        public decimal DiasAjustadosArrastre { get; set; }
        public decimal DiasTomados { get; set; }
        public decimal DiasPendientes { get; set; }
    }

    public class SolicitudVacacionesDetalleDto
    {
        public int IdSolicitud { get; set; }
        public string Folio { get; set; } = string.Empty;
        public string? EstadoCodigo { get; set; }
        public string? EstadoNombre { get; set; }
        public bool EnTramite { get; set; }
        public DateTime FechaInicio { get; set; }
        public DateTime FechaFin { get; set; }
        public int Dias { get; set; }
        public List<DateTime> Fechas { get; set; } = new();
    }

    public class SaldoVacacionesAjusteRequest
    {
        public decimal? DiasAjustados { get; set; }
        public decimal? DiasVencidos { get; set; }
        public decimal? DiasCompensados { get; set; }
        public string Motivo { get; set; } = string.Empty;
    }
}
