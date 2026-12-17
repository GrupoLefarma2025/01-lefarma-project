using Lefarma.API.Domain.Entities.Auth;
using Lefarma.API.Domain.Entities.Catalogos;
using Lefarma.API.Domain.Entities.Config;
using Lefarma.API.Domain.Entities.Configuracion;
using Lefarma.API.Domain.Entities.EducacionMedica;
using Lefarma.API.Domain.Entities.Viaticos;
using Lefarma.API.Domain.Entities.Logging;
using Lefarma.API.Domain.Entities.Notifications;
using Lefarma.API.Domain.Entities.Operaciones;
using Lefarma.API.Domain.Entities.Help;
using Lefarma.API.Domain.Entities.Archivos;
using Microsoft.EntityFrameworkCore;
using System.Reflection;
using Lefarma.API.Domain.Entities.Rh;
using Lefarma.API.Domain.Entities.Telemetria;

namespace Lefarma.API.Infrastructure.Data {
public class ApplicationDbContext : DbContext
    {
        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options)
        {
        }

        public DbSet<Empresa> Empresas { get; set; }
        public DbSet<Sucursal> Sucursales { get; set; }
        public DbSet<TipoDia> TiposDia { get; set; }
        public DbSet<TipoGasto> TiposGasto { get; set; }
        public DbSet<Area> Areas { get; set; }
        public DbSet<Medida> Medidas { get; set; }
        public DbSet<UnidadMedida> UnidadesMedida { get; set; }
        public DbSet<UsuarioDetalle> UsuariosDetalle { get; set; }
        public DbSet<FormaPago> FormasPago { get; set; }

        public DbSet<Workflow> Workflows { get; set; }
        public DbSet<WorkflowPaso> WorkflowPasos { get; set; }
        public DbSet<WorkflowParticipante> WorkflowParticipantes { get; set; }
        public DbSet<EmpleadoJefeConfig> EmpleadoJefesConfig { get; set; }
        public DbSet<EmpleadoJefeOverride> EmpleadoJefesOverride { get; set; }
        public DbSet<WorkflowJefeExcluido> WorkflowJefesExcluidos { get; set; }
        public DbSet<WorkflowAccion> WorkflowAcciones { get; set; }
        public DbSet<WorkflowAccionHandler> WorkflowAccionHandlers { get; set; }
        public DbSet<WorkflowCampo> WorkflowCampos { get; set; }
        public DbSet<WorkflowNotificacion> WorkflowNotificaciones { get; set; }
        public DbSet<WorkflowCanalTemplate> WorkflowCanalTemplates { get; set; }
        public DbSet<WorkflowTipoNotificacion> WorkflowTiposNotificacion { get; set; }
        public DbSet<WorkflowCondicion> WorkflowCondiciones { get; set; }
        public DbSet<WorkflowBitacora> WorkflowBitacoras { get; set; }
        public DbSet<WorkflowRecordatorio> WorkflowRecordatorios { get; set; }
        public DbSet<WorkflowRecordatorioLog> WorkflowRecordatorioLogs { get; set; }
        public DbSet<WorkflowRecordatorioCanal> WorkflowRecordatorioCanales { get; set; }
        public DbSet<WorkflowNotificacionCanal> WorkflowNotificacionCanales { get; set; }
        public DbSet<WorkflowNotificacionesPlantillas> WorkflowNotificacionesPlantillas { get; set; }
        public DbSet<WorkflowScopeType> WorkflowScopeTypes { get; set; }
        public DbSet<WorkflowMapping> WorkflowMappings { get; set; }
        public DbSet<WorkflowEstados> WorkflowEstados { get; set; }
        public DbSet<WorkflowTipoAccion> WorkflowTiposAccion { get; set; }
        public DbSet<UsuarioAlcanceEmpresa> UsuariosAlcanceEmpresa { get; set; }

        public DbSet<ConfigVariable> ConfigVariables { get; set; }
        public DbSet<ConfigVariableBitacora> ConfigVariablesBitacora { get; set; }
        public DbSet<ConfigIntegracion> ConfigIntegraciones { get; set; }
        public DbSet<ApiKeyPersonal> ApiKeysPersonales { get; set; }
        public DbSet<ConfigModulo> ConfigModulos { get; set; }
        public DbSet<CacheLimpieza> CacheLimpiezas { get; set; }
        public DbSet<CacheLimpiezaProgramada> CacheLimpiezasProgramadas { get; set; }

        public DbSet<Domain.Entities.Sql.SqlConsulta> SqlConsultas { get; set; }
        public DbSet<Domain.Entities.Sql.SqlConsultaVersion> SqlConsultaVersiones { get; set; }
        public DbSet<Domain.Entities.Sql.SqlConsultaMensaje> SqlConsultaMensajes { get; set; }
        public DbSet<Domain.Entities.Sql.SqlConocimiento> SqlConocimiento { get; set; }
        public DbSet<Domain.Entities.Sql.SqlConocimientoVersion> SqlConocimientoVersiones { get; set; }
        public DbSet<Domain.Entities.Sql.SqlConocimientoRelacion> SqlConocimientoRelaciones { get; set; }
        public DbSet<Domain.Entities.Sql.SqlConsultaAprendida> SqlConsultasAprendidas { get; set; }
        public DbSet<Domain.Entities.Sql.SqlBitacora> SqlBitacora { get; set; }

        public DbSet<LoteTelemetriaProcesado> TelemetriaLotesProcesados { get; set; }
        public DbSet<EventoErrorTelemetria> TelemetriaErrores { get; set; }
        public DbSet<EventoClicTelemetria> TelemetriaClics { get; set; }
        public DbSet<MapaCalorTelemetria> TelemetriaMapasCalor { get; set; }
        public DbSet<VisitaTelemetria> TelemetriaVisitas { get; set; }
        public DbSet<ParametroTelemetria> TelemetriaParametros { get; set; }

        public DbSet<OrdenCompra> OrdenesCompra { get; set; }
        public DbSet<OrdenCompraPartida> OrdenesCompraPartidas { get; set; }
        public DbSet<Pago> Pagos { get; set; }
        public DbSet<Comprobacion> Comprobaciones { get; set; }
        public DbSet<EnvioConcentrado> EnviosConcentrado { get; set; }

        public DbSet<SolicitudPersonal> SolicitudesPersonal { get; set; }
        public DbSet<SolicitudPersonalDetalle> SolicitudesPersonalDetalle { get; set; }
        public DbSet<EnvioSolicitud> EnviosSolicitudes { get; set; }
        public DbSet<TipoSolicitud> TiposSolicitud { get; set; }
        public DbSet<IncidenciaChecadoPlantilla> PlantillasIncidenciasChecado { get; set; }
        public DbSet<IncidenciaChecadoNotificacionHistorial> IncidenciasChecadoNotificacionesHistorial { get; set; }
        public DbSet<IncidenciaChecadoConfig> IncidenciasChecadoConfig { get; set; }
        public DbSet<DiaHabil> DiasHabiles { get; set; }
        public DbSet<SaldoVacacionesPeriodo> SaldosVacacionesPeriodos { get; set; }
        public DbSet<SaldoVacacionesArrastre> SaldosVacacionesArrastres { get; set; }

        public DbSet<HospitalExtension> HospitalesExtension { get; set; }
        public DbSet<RegionCatalogo> RegionesCat { get; set; }
        public DbSet<RegionEstado> RegionesEstados { get; set; }
        public DbSet<Municipio> Municipios { get; set; }
        public DbSet<TipoGerencia> TiposGerencia { get; set; }
        public DbSet<TipoVisita> TiposVisita { get; set; }
        public DbSet<TemaTaller> TemasTaller { get; set; }
        public DbSet<ParametroAnestesia> ParametrosAnestesia { get; set; }
        public DbSet<EquipoPareo> EquiposPareo { get; set; }
        public DbSet<EjecutivoRegion> EjecutivosRegion { get; set; }
        public DbSet<EjecutivoSuplente> EjecutivosSuplentes { get; set; }
        public DbSet<EspecialistaGerencia> EspecialistasGerencia { get; set; }
        public DbSet<EspecialistaRegion> EspecialistasRegion { get; set; }
        public DbSet<SeleccionMensual> SeleccionesMensuales { get; set; }
        public DbSet<SeleccionHospital> SeleccionesHospitales { get; set; }
        public DbSet<SeleccionRegion> SeleccionesRegiones { get; set; }
    public DbSet<Ruta> Rutas { get; set; }
    public DbSet<RutaVisita> RutasVisitas { get; set; }
    public DbSet<RutaVersion> RutasVersiones { get; set; }
        public DbSet<ParametroModulo> ParametrosModulo { get; set; }
        public DbSet<ConfigRanking> ConfigsRanking { get; set; }
        public DbSet<ConfigRankingFactor> ConfigsRankingFactores { get; set; }
        public DbSet<RankingEjecucion> RankingsEjecuciones { get; set; }
        public DbSet<RankingEjecucionHospital> RankingsEjecucionesHospitales { get; set; }
        public DbSet<Taller> Talleres { get; set; }
        public DbSet<TallerRecurso> TalleresRecursos { get; set; }
        public DbSet<TallerMaterial> TalleresMateriales { get; set; }
        public DbSet<TallerAsistencia> TalleresAsistencias { get; set; }
        public DbSet<TallerEvidencia> TalleresEvidencias { get; set; }
        public DbSet<TallerEstadoHistorial> TalleresEstadosHistorial { get; set; }
        public DbSet<AjustePostCierre> AjustesPostCierre { get; set; }
        public DbSet<TallerSolicitudCambio> TalleresSolicitudesCambio { get; set; }
        public DbSet<MatrizIndividual> MatricesIndividuales { get; set; }
        public DbSet<MatrizGeneral> MatricesGenerales { get; set; }

        public DbSet<Proveedor> Proveedores { get; set; }
        public DbSet<ProveedorDetalle> ProveedoresDetalle { get; set; }
        public DbSet<ProveedorFormaPagoCuenta> ProveedoresFormasPagoCuentas { get; set; }
        public DbSet<StagingProveedor> StagingProveedores { get; set; }
        public DbSet<StagingProveedorDetalle> StagingProveedoresDetalle { get; set; }
        public DbSet<StagingProveedorFormaPagoCuenta> StagingProveedoresFormasPagoCuentas { get; set; }
        public DbSet<CentroCosto> CentrosCosto { get; set; }
        public DbSet<CuentaContable> CuentasContables { get; set; }
        public DbSet<EstatusOrden> EstatusOrden { get; set; }
        public DbSet<RegimenFiscal> RegimenesFiscales { get; set; }
        public DbSet<Banco> Bancos { get; set; }
        public DbSet<MedioPago> MediosPago { get; set; }
        public DbSet<TipoImpuesto> TiposImpuesto { get; set; }
        public DbSet<Moneda> Monedas { get; set; }

        public DbSet<Usuario> Usuarios { get; set; }
        public DbSet<Rol> Roles { get; set; }
        public DbSet<Permiso> Permisos { get; set; }
        public DbSet<UsuarioRol> UsuariosRoles { get; set; }
        public DbSet<RolPermiso> RolesPermisos { get; set; }
        public DbSet<UsuarioPermiso> UsuariosPermisos { get; set; }
        public DbSet<Sesion> Sesiones { get; set; }
        public DbSet<RefreshToken> RefreshTokens { get; set; }
        public DbSet<DominioConfig> DominioConfigs { get; set; }
        public DbSet<AuditLog> AuditLogs { get; set; }

        public DbSet<ErrorLog> ErrorLogs { get; set; }
        public DbSet<BusinessAuditLog> BusinessAuditLogs { get; set; }

        public DbSet<Notification> Notifications { get; set; }
        public DbSet<NotificationChannel> NotificationChannels { get; set; }
        public DbSet<UserNotification> UserNotifications { get; set; }

        public DbSet<VwDirectorioActivo> VwDirectorioActivo { get; set; }

        public DbSet<HelpModule> HelpModules { get; set; }
        public DbSet<HelpArticle> HelpArticles { get; set; }
        public DbSet<HelpImage> HelpImages { get; set; }

    public DbSet<Solicitud> Solicitudes { get; set; }
    public DbSet<SolicitudOpcion> SolicitudOpciones { get; set; }
    public DbSet<SolicitudOrigenEmVisita> SolicitudOrigenEmVisitas { get; set; }
        public DbSet<SolicitudAjuste> SolicitudAjustes { get; set; }
        public DbSet<SolicitudEvento> SolicitudEventos { get; set; }

        public DbSet<Archivo> Archivos { get; set; }
        public DbSet<ArchivoEliminado> ArchivosEliminados { get; set; }

        public DbSet<Comprobante> Comprobantes { get; set; }
        public DbSet<ComprobantePartida> ComprobantesPartidas { get; set; }

        public static string? ValorJson(string json, string ruta) =>
            throw new InvalidOperationException("ValorJson solo se usa dentro de consultas SQL.");

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.HasDbFunction(() => ValorJson(default!, default!)).HasName("JSON_VALUE").IsBuiltIn();
            modelBuilder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());

            modelBuilder.Entity<OrdenCompra>()
                .HasOne(o => o.Empresa)
                .WithMany()
                .HasForeignKey(o => o.IdEmpresa)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<OrdenCompra>()
                .HasOne(o => o.Sucursal)
                .WithMany()
                .HasForeignKey(o => o.IdSucursal)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<OrdenCompra>()
                .HasOne(o => o.Area)
                .WithMany()
                .HasForeignKey(o => o.IdArea)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<OrdenCompra>()
                .HasOne(o => o.TipoGasto)
                .WithMany()
                .HasForeignKey(o => o.IdTipoGasto)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Empresa>()
                .Property(e => e.PuedeSeleccionarEmpresas)
                .HasColumnName("puede_seleccionar_empresas");
        }
    }
}
