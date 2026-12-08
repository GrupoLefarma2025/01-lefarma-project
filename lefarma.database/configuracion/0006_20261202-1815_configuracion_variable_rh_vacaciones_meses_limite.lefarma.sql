-- =============================================================================
-- 0006_20261202-1815_configuracion_variable_rh_vacaciones_meses_limite.lefarma.sql
--
-- MÓDULO: Configuración (variable de Recursos Humanos)
-- TIPO:   seed
-- TARGET: LefarmaDev / Lefarma (familia .lefarma)
--
-- QUÉ HACE (idempotente)
--   1) Asegura el módulo「rh」en config.modulos. En LefarmaDev ya existe con
--      id_modulo 3; en una base sin el módulo lo crea.
--   2) Siembra la variable rh.vacaciones.meses_limite_disfrute: tipo integer,
--      valor 18, destinos Backend + SQL, activa y ligada al módulo rh.
--   3) Registra la creación en config.variables_bitacora (accion「crear」)
--      replicando lo que hace la API: version = 1 y snapshot en
--      datos_nuevos_json. Así la variable no nace sin historial.
--
-- POR QUÉ
--   El plazo de disfrute de vacaciones usa el número 18 en dos lugares que
--   deben coincidir: la función SQL rh.fn_periodo_vacaciones y el helper C#
--   VacacionesPeriodoHelper.CalcularPeriodo. En appsettings solo lo vería el
--   backend; como variable lo leen los dos destinos: SQL con
--   config.fn_obtener_variable y C# con IConfiguracionRuntimeService.
--
-- QUÉ NO HACE
--   - No recalcula períodos existentes: fecha_limite_disfrute está guardada
--     en rh.saldos_vacaciones_periodos y no es columna calculada. Un cambio de
--     política solo afecta períodos nuevos; los vigentes requieren un UPDATE
--     explícito de fecha_limite_disfrute.
--   - No altera rh.fn_periodo_vacaciones: eso vive en
--     068_alter_fn_periodo_vacaciones_meses_limite.sql.
--   - No sobreescribe el valor si la variable ya existe; respeta lo que se
--     haya configurado desde la UI.
--
-- ORDEN: ejecutar después de 0001 (esquema y config.fn_obtener_variable),
--   0003 (config.modulos) y 0004 (color de módulos, opcional). Después de
--   este, 068_alter_fn_periodo_vacaciones_meses_limite.sql.
--
-- LOTE ÚNICO: sin GO, para que lo acepte el migrador DbUp junto al resto de
--   los scripts de configuracion/.
--
-- ESTADO: pendiente de aplicar. No se ha ejecutado.
-- =============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;

IF OBJECT_ID(N'config.variables', N'U') IS NULL
BEGIN
    ;THROW 50300, N'No existe config.variables. Aplica primero 0001_20261104-1800_configuracion_esquema-base.lefarma.sql.', 1;
END

IF OBJECT_ID(N'config.variables_bitacora', N'U') IS NULL
BEGIN
    ;THROW 50301, N'No existe config.variables_bitacora. Aplica primero 0001_20261104-1800_configuracion_esquema-base.lefarma.sql.', 1;
END

IF OBJECT_ID(N'config.modulos', N'U') IS NULL
BEGIN
    ;THROW 50302, N'No existe config.modulos. Aplica primero 0003_20261119-1620_configuracion_modulos.lefarma.sql.', 1;
END

DECLARE @clave       NVARCHAR(200)  = N'rh.vacaciones.meses_limite_disfrute';
DECLARE @nombre      NVARCHAR(200)  = N'Meses de límite para disfrutar vacaciones';
DECLARE @descripcion NVARCHAR(1000) = N'Número de meses que se suman al día siguiente del fin del período para calcular fecha_limite_disfrute. Valor por defecto 18. Solo aplica a períodos nuevos: no recalcula fechas ya guardadas.';
DECLARE @id_modulo   BIGINT;
DECLARE @id_variable BIGINT;
DECLARE @ahora       DATETIME2(3) = SYSUTCDATETIME();
DECLARE @snapshot    NVARCHAR(MAX);

SELECT @id_modulo = id_modulo
FROM config.modulos
WHERE clave = N'rh';

IF @id_modulo IS NULL
BEGIN
    INSERT INTO config.modulos (clave, nombre, descripcion)
    VALUES (N'rh', N'Recursos Humanos', N'Variables de configuración del módulo de Recursos Humanos.');

    SET @id_modulo = SCOPE_IDENTITY();

    PRINT N'Módulo [rh] creado.';
END
ELSE
    PRINT N'Módulo [rh] ya existe. Skip.';

IF EXISTS (SELECT 1 FROM config.variables WHERE clave = @clave)
BEGIN
    PRINT N'Variable [rh.vacaciones.meses_limite_disfrute] ya existe. No se sobreescribe.';
END
ELSE
BEGIN
    INSERT INTO config.variables
    (
        clave,
        nombre,
        descripcion,
        tipo_dato,
        valor_json,
        disponible_backend,
        disponible_frontend,
        disponible_sql,
        disponible_integraciones,
        activo,
        id_modulo,
        version,
        fecha_creacion,
        fecha_modificacion
    )
    VALUES
    (
        @clave,
        @nombre,
        @descripcion,
        'integer',
        N'18',
        1,
        0,
        1,
        0,
        1,
        @id_modulo,
        1,
        @ahora,
        @ahora
    );

    SET @id_variable = SCOPE_IDENTITY();

    SET @snapshot = CONCAT(
        N'{"idVariable":', @id_variable,
        N',"clave":"', @clave, N'"',
        N',"nombre":"', @nombre, N'"',
        N',"descripcion":"', @descripcion, N'"',
        N',"tipoDato":"integer"',
        N',"valor":18',
        N',"esquema":null',
        N',"disponibleBackend":true',
        N',"disponibleFrontend":false',
        N',"disponibleSql":true',
        N',"disponibleIntegraciones":false',
        N',"activo":true',
        N',"version":1}');

    INSERT INTO config.variables_bitacora
    (
        id_operacion,
        id_variable,
        clave,
        accion,
        datos_anteriores_json,
        datos_nuevos_json,
        id_usuario,
        fecha_creacion
    )
    VALUES
    (
        NEWID(),
        @id_variable,
        @clave,
        'crear',
        NULL,
        @snapshot,
        NULL,
        @ahora
    );

    PRINT N'Variable [rh.vacaciones.meses_limite_disfrute] creada con valor 18 (Backend + SQL).';
END

SELECT
    v.id_variable,
    v.clave,
    v.tipo_dato,
    v.valor_json,
    v.disponible_backend,
    v.disponible_frontend,
    v.disponible_sql,
    v.disponible_integraciones,
    v.activo,
    v.version,
    m.clave AS modulo
FROM config.variables AS v
LEFT JOIN config.modulos AS m
    ON m.id_modulo = v.id_modulo
WHERE v.clave = @clave;
