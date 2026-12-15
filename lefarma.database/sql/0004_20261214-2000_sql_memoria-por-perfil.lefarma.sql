USE Lefarma;
-- =============================================================================
-- 0004_20261214-2000_sql_memoria-por-perfil.lefarma.sql
--
-- MÓDULO: SQL (Configuración → SQL) · ADR-00002 (MCP sql-lefarma)
-- TIPO:   schema + data
-- TARGET: Lefarma (la usan pruebas 5073 y producción 5074). Para desarrollo
--         local cambie el USE a LefarmaDev; la Asokam hermana se resuelve sola.
--
-- QUÉ HACE (idempotente)
--   1) Crea las tablas de memoria del MCP sql-lefarma:
--      - sql.conocimiento           → fichas GENERALES de las bases (tablas,
--                                     vistas, SP, jobs, notas); una por
--                                     tipo + base + esquema + objeto.
--      - sql.conocimiento_versiones → cada versión de la ficha con su autor y
--                                     origen (registro, importacion, descartada).
--      - sql.consultas_aprendidas   → lecturas SELECT por PERFIL (id_usuario),
--                                     sin duplicar: id_usuario + base + hash.
--      - sql.bitacora               → historial por PERFIL (lecturas,
--                                     resultados, snapshots, cambios, drift).
--   2) Asigna las filas de sql.consultas sin dueño (creadas con la API key de
--      integración anterior) al usuario SamAccountName = '6', para que la
--      bandeja por perfil no las esconda.
--
-- QUÉ NO HACE
--   - No migra la memoria del MCP sql-server-local: eso lo hace
--     `sql-lefarma migrar --aplicar` por la API, después de revisar el ensayo.
--   - No crea el permiso sql.ver_todas: es el script 0005 (Asokam).
--
-- ROLLBACK: al final, comentado.
-- =============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;

DECLARE @db_actual sysname = DB_NAME();
DECLARE @db_asokam sysname =
    CASE WHEN @db_actual = N'Lefarma' THEN N'Asokam'
         WHEN @db_actual IN (N'LefarmaDev', N'LefarmaDev2') THEN N'AsokamDev'
    END;
DECLARE @mensaje NVARCHAR(2048);
DECLARE @id_usuario_6 INT;
DECLARE @sql NVARCHAR(MAX);

IF @db_asokam IS NULL
BEGIN
    SET @mensaje = CONCAT(N'0004 (sql) solo corre sobre Lefarma, LefarmaDev o LefarmaDev2. Base actual: [', @db_actual, N'].');
    THROW 50101, @mensaje, 1;
END

IF SCHEMA_ID(N'sql') IS NULL OR OBJECT_ID(N'sql.consultas', N'U') IS NULL
    THROW 50102, 'No existe sql.consultas: aplique antes sql/0001.', 1;

SET @sql = N'SELECT @id = IdUsuario FROM ' + QUOTENAME(@db_asokam) + N'.app.Usuarios WHERE SamAccountName = N''6'';';
EXEC sys.sp_executesql @sql, N'@id INT OUTPUT', @id = @id_usuario_6 OUTPUT;

IF @id_usuario_6 IS NULL
    THROW 50103, 'No existe el usuario SamAccountName = 6 en la Asokam hermana.', 1;

-- Dry-run: filas de la bandeja sin dueño que pasarán al usuario 6.
SELECT id_consulta, codigo, nombre, estado, solicitante, fecha_creacion,
       id_usuario_nuevo = @id_usuario_6
FROM sql.consultas
WHERE id_usuario_creacion IS NULL;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'sql.conocimiento', N'U') IS NULL
    BEGIN
        CREATE TABLE sql.conocimiento
        (
            id_conocimiento         BIGINT IDENTITY(1,1) NOT NULL,
            tipo                    NVARCHAR(30)  NOT NULL,
            base_datos              NVARCHAR(128) NOT NULL CONSTRAINT DF_sql_conocimiento_base DEFAULT (N''),
            esquema                 NVARCHAR(128) NOT NULL CONSTRAINT DF_sql_conocimiento_esquema DEFAULT (N''),
            objeto                  NVARCHAR(256) NOT NULL,
            titulo                  NVARCHAR(300) NOT NULL,
            contenido               NVARCHAR(MAX) NOT NULL,
            hash                    CHAR(64)      NOT NULL,
            version                 INT           NOT NULL CONSTRAINT DF_sql_conocimiento_version DEFAULT (1),
            activo                  BIT           NOT NULL CONSTRAINT DF_sql_conocimiento_activo DEFAULT (1),
            fecha_creacion          DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_conocimiento_fecha_creacion DEFAULT (SYSUTCDATETIME()),
            fecha_modificacion      DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_conocimiento_fecha_modificacion DEFAULT (SYSUTCDATETIME()),
            id_usuario_creacion     INT           NULL,
            id_usuario_modificacion INT           NULL,
            CONSTRAINT PK_sql_conocimiento PRIMARY KEY CLUSTERED (id_conocimiento),
            CONSTRAINT UQ_sql_conocimiento_objeto UNIQUE (tipo, base_datos, esquema, objeto),
            CONSTRAINT CK_sql_conocimiento_tipo CHECK (tipo IN (N'nota', N'tabla', N'vista', N'procedimiento', N'funcion', N'job', N'tema', N'referencia'))
        );
        PRINT 'Creada sql.conocimiento.';
    END

    IF OBJECT_ID(N'sql.conocimiento_versiones', N'U') IS NULL
    BEGIN
        CREATE TABLE sql.conocimiento_versiones
        (
            id_version      BIGINT IDENTITY(1,1) NOT NULL,
            id_conocimiento BIGINT        NOT NULL,
            numero          INT           NOT NULL,
            titulo          NVARCHAR(300) NOT NULL,
            contenido       NVARCHAR(MAX) NOT NULL,
            hash            CHAR(64)      NOT NULL,
            origen          NVARCHAR(20)  NOT NULL,
            nota            NVARCHAR(1000) NULL,
            fecha_creacion  DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_conocimiento_versiones_fecha DEFAULT (SYSUTCDATETIME()),
            id_usuario      INT           NULL,
            CONSTRAINT PK_sql_conocimiento_versiones PRIMARY KEY CLUSTERED (id_version),
            CONSTRAINT UQ_sql_conocimiento_versiones_numero UNIQUE (id_conocimiento, numero),
            CONSTRAINT CK_sql_conocimiento_versiones_origen CHECK (origen IN (N'registro', N'importacion', N'descartada')),
            CONSTRAINT FK_sql_conocimiento_versiones_conocimiento FOREIGN KEY (id_conocimiento)
                REFERENCES sql.conocimiento (id_conocimiento) ON DELETE CASCADE
        );
        PRINT 'Creada sql.conocimiento_versiones.';
    END

    IF OBJECT_ID(N'sql.consultas_aprendidas', N'U') IS NULL
    BEGIN
        CREATE TABLE sql.consultas_aprendidas
        (
            id_consulta_aprendida BIGINT IDENTITY(1,1) NOT NULL,
            id_usuario            INT            NOT NULL,
            base_datos            NVARCHAR(128)  NOT NULL,
            titulo                NVARCHAR(300)  NOT NULL,
            proposito             NVARCHAR(1000) NULL,
            sql_texto             NVARCHAR(MAX)  NOT NULL,
            hash                  CHAR(64)       NOT NULL,
            tablas                NVARCHAR(1000) NULL,
            etiquetas             NVARCHAR(500)  NULL,
            usos                  INT            NOT NULL CONSTRAINT DF_sql_consultas_aprendidas_usos DEFAULT (1),
            ultimas_filas         INT            NULL,
            ultimo_resultado      NVARCHAR(4000) NULL,
            id_conexion           BIGINT         NULL,
            origen                NVARCHAR(20)   NOT NULL CONSTRAINT DF_sql_consultas_aprendidas_origen DEFAULT (N'agente'),
            fecha_primer_uso      DATETIME2(3)   NOT NULL CONSTRAINT DF_sql_consultas_aprendidas_primer DEFAULT (SYSUTCDATETIME()),
            fecha_ultimo_uso      DATETIME2(3)   NOT NULL CONSTRAINT DF_sql_consultas_aprendidas_ultimo DEFAULT (SYSUTCDATETIME()),
            CONSTRAINT PK_sql_consultas_aprendidas PRIMARY KEY CLUSTERED (id_consulta_aprendida),
            CONSTRAINT UQ_sql_consultas_aprendidas_usuario_hash UNIQUE (id_usuario, base_datos, hash)
        );
        PRINT 'Creada sql.consultas_aprendidas.';
    END

    IF OBJECT_ID(N'sql.bitacora', N'U') IS NULL
    BEGIN
        CREATE TABLE sql.bitacora
        (
            id_bitacora    BIGINT IDENTITY(1,1) NOT NULL,
            id_usuario     INT           NOT NULL,
            tipo           NVARCHAR(30)  NOT NULL,
            base_datos     NVARCHAR(128) NULL,
            objeto         NVARCHAR(256) NULL,
            referencia     NVARCHAR(100) NULL,
            titulo         NVARCHAR(300) NOT NULL,
            contenido      NVARCHAR(MAX) NOT NULL,
            hash           CHAR(64)      NOT NULL,
            fecha_evento   DATETIME2(3)  NOT NULL,
            fecha_creacion DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_bitacora_fecha_creacion DEFAULT (SYSUTCDATETIME()),
            CONSTRAINT PK_sql_bitacora PRIMARY KEY CLUSTERED (id_bitacora),
            CONSTRAINT UQ_sql_bitacora_usuario_hash UNIQUE (id_usuario, hash),
            CONSTRAINT CK_sql_bitacora_tipo CHECK (tipo IN (N'lectura', N'resultado', N'snapshot', N'cambio', N'drift', N'evento', N'bandeja'))
        );
        PRINT 'Creada sql.bitacora.';
    END

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_sql_bitacora_usuario_fecha' AND object_id = OBJECT_ID(N'sql.bitacora'))
        CREATE INDEX IX_sql_bitacora_usuario_fecha ON sql.bitacora (id_usuario, fecha_evento DESC);

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_sql_consultas_aprendidas_usuario_uso' AND object_id = OBJECT_ID(N'sql.consultas_aprendidas'))
        CREATE INDEX IX_sql_consultas_aprendidas_usuario_uso ON sql.consultas_aprendidas (id_usuario, fecha_ultimo_uso DESC);

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_sql_consultas_usuario_creacion' AND object_id = OBJECT_ID(N'sql.consultas'))
        CREATE INDEX IX_sql_consultas_usuario_creacion ON sql.consultas (id_usuario_creacion, fecha_creacion DESC);

    UPDATE sql.consultas
    SET id_usuario_creacion = @id_usuario_6
    WHERE id_usuario_creacion IS NULL;
    PRINT CONCAT('Consultas de la bandeja asignadas al usuario 6: ', @@ROWCOUNT);

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;

-- Verificación
SELECT tabla = N'sql.conocimiento', filas = (SELECT COUNT(*) FROM sql.conocimiento)
UNION ALL SELECT N'sql.conocimiento_versiones', (SELECT COUNT(*) FROM sql.conocimiento_versiones)
UNION ALL SELECT N'sql.consultas_aprendidas', (SELECT COUNT(*) FROM sql.consultas_aprendidas)
UNION ALL SELECT N'sql.bitacora', (SELECT COUNT(*) FROM sql.bitacora)
UNION ALL SELECT N'sql.consultas sin dueño', (SELECT COUNT(*) FROM sql.consultas WHERE id_usuario_creacion IS NULL);

-- ROLLBACK
-- Las filas que el paso 2 asignó al usuario 6 no se pueden distinguir de las
-- que ya eran suyas; guarde el resultado del dry-run para revertirlas por id.
-- USE Lefarma;
-- UPDATE sql.consultas SET id_usuario_creacion = NULL WHERE id_consulta IN (/* ids del dry-run */);
-- IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_sql_consultas_usuario_creacion' AND object_id = OBJECT_ID(N'sql.consultas'))
--     DROP INDEX IX_sql_consultas_usuario_creacion ON sql.consultas;
-- IF OBJECT_ID(N'sql.bitacora', N'U') IS NOT NULL DROP TABLE sql.bitacora;
-- IF OBJECT_ID(N'sql.consultas_aprendidas', N'U') IS NOT NULL DROP TABLE sql.consultas_aprendidas;
-- IF OBJECT_ID(N'sql.conocimiento_versiones', N'U') IS NOT NULL DROP TABLE sql.conocimiento_versiones;
-- IF OBJECT_ID(N'sql.conocimiento', N'U') IS NOT NULL DROP TABLE sql.conocimiento;
