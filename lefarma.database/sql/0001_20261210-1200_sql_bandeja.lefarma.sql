USE Lefarma;
-- =============================================================================
-- 0001_20261210-1200_sql_bandeja.lefarma.sql
--
-- MÓDULO: SQL (Configuración → SQL): bandeja del agente + bóveda de conexiones
-- TIPO:   schema + data
-- TARGET: LefarmaDev / Lefarma (familia .lefarma)
--
-- QUÉ CREA (idempotente)
--   1) Esquema `sql` si no existe.
--   2) Tablas:
--      - sql.conexiones          → catálogo de conexiones (servidor, puerto,
--                                   base, ambiente, productivo, proyecto).
--      - sql.accesos             → bóveda: 2 credenciales por conexión,
--                                   tipo 'lectura' (agente/IA, solo SELECT) y
--                                   'ejecucion' (persona que ejecuta la
--                                   bandeja). Usuario y contraseña van
--                                   CIFRADOS (AES-GCM, formato v1) por la API;
--                                   la clave vive en SqlBoveda__Clave del
--                                   servidor y nunca viaja a la base.
--      - sql.consultas           → bandeja del agente (nombre, resumen, SQL,
--                                   rollback o motivo sin rollback, snapshot
--                                   de la conexión, riesgo, tipo de cambio,
--                                   proyecto, solicitante, sesión, estado:
--                                   pendiente, ejecutada, error, archivada,
--                                   cancelada; resultado y versión actual).
--      - sql.consulta_versiones  → cada versión del SQL (se crea una al
--                                   editar SQL/rollback o al restaurar).
--      - sql.consulta_mensajes   → hilo de la consulta (persona ↔ agente).
--   3) Índices de consulta por estado/fecha, conexión y código único.
--   4) Módulo de configuración clave 'sql' en config.modulos (para agrupar
--      variables), si la tabla existe.
--   5) Permisos sql.ver, sql.gestionar y sql.ejecutar en la base Asokam
--      hermana (mismo patrón que configuracion/0002). NO asigna permisos a
--      roles ni usuarios: tras aplicar este script, un administrador debe
--      asignar sql.* a los roles que verán el módulo (incluido
--      SuperAdministrador, que no tiene bypass en el backend).
--
-- QUÉ NO HACE
--   - No siembra conexiones ni credenciales: el catálogo se captura en
--     Configuración → SQL → Conexiones y las contraseñas solo existen
--     cifradas por la API.
--   - No asigna permisos (ver punto 5).
--   - No toca datos existentes.
--
-- ORDEN: independiente de otros scripts de módulo. Requiere SQL Server 2016
--   SP1 o superior. Lote único sin GO (compatible con el panel «Explorador
--   SQL»/SSMS y con DbUp).
--
-- ESTADO: pendiente de aplicar. No se ha ejecutado en ningún ambiente.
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

BEGIN TRY
    BEGIN TRANSACTION;

    IF SCHEMA_ID(N'sql') IS NULL
        EXEC(N'CREATE SCHEMA sql;');

    IF OBJECT_ID(N'sql.conexiones', N'U') IS NULL
    BEGIN
        CREATE TABLE sql.conexiones
        (
            id_conexion             BIGINT IDENTITY(1,1) NOT NULL,
            nombre                  NVARCHAR(200) NOT NULL,
            servidor                NVARCHAR(255) NOT NULL,
            puerto                  INT           NOT NULL CONSTRAINT DF_sql_conexiones_puerto DEFAULT (1433),
            base_datos              NVARCHAR(200) NOT NULL,
            ambiente                NVARCHAR(50)  NOT NULL,
            es_productivo           BIT           NOT NULL CONSTRAINT DF_sql_conexiones_es_productivo DEFAULT (0),
            proyecto                NVARCHAR(100) NULL,
            activo                  BIT           NOT NULL CONSTRAINT DF_sql_conexiones_activo DEFAULT (1),
            fecha_creacion          DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_conexiones_fecha_creacion DEFAULT (SYSUTCDATETIME()),
            fecha_modificacion      DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_conexiones_fecha_modificacion DEFAULT (SYSUTCDATETIME()),
            id_usuario_creacion     INT           NULL,
            id_usuario_modificacion INT           NULL,
            CONSTRAINT PK_sql_conexiones PRIMARY KEY CLUSTERED (id_conexion),
            CONSTRAINT UQ_sql_conexiones_nombre UNIQUE (nombre),
            CONSTRAINT CK_sql_conexiones_ambiente CHECK (ambiente IN (N'Produccion', N'Desarrollo', N'Pruebas')),
            CONSTRAINT CK_sql_conexiones_puerto CHECK (puerto BETWEEN 1 AND 65535)
        );
        PRINT 'Creada sql.conexiones.';
    END

    IF OBJECT_ID(N'sql.accesos', N'U') IS NULL
    BEGIN
        CREATE TABLE sql.accesos
        (
            id_acceso               BIGINT IDENTITY(1,1) NOT NULL,
            id_conexion             BIGINT        NOT NULL,
            tipo                    NVARCHAR(20)  NOT NULL,
            usuario_cifrado         NVARCHAR(MAX) NOT NULL,
            contrasena_cifrada      NVARCHAR(MAX) NOT NULL,
            fecha_creacion          DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_accesos_fecha_creacion DEFAULT (SYSUTCDATETIME()),
            fecha_modificacion      DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_accesos_fecha_modificacion DEFAULT (SYSUTCDATETIME()),
            id_usuario_creacion     INT           NULL,
            id_usuario_modificacion INT           NULL,
            CONSTRAINT PK_sql_accesos PRIMARY KEY CLUSTERED (id_acceso),
            CONSTRAINT UQ_sql_accesos_conexion_tipo UNIQUE (id_conexion, tipo),
            CONSTRAINT CK_sql_accesos_tipo CHECK (tipo IN (N'lectura', N'ejecucion')),
            CONSTRAINT FK_sql_accesos_conexion FOREIGN KEY (id_conexion)
                REFERENCES sql.conexiones (id_conexion) ON DELETE CASCADE
        );
        PRINT 'Creada sql.accesos.';
    END

    IF OBJECT_ID(N'sql.consultas', N'U') IS NULL
    BEGIN
        CREATE TABLE sql.consultas
        (
            id_consulta             BIGINT IDENTITY(1,1) NOT NULL,
            codigo                  NVARCHAR(30)  NOT NULL,
            nombre                  NVARCHAR(200) NOT NULL,
            resumen                 NVARCHAR(500) NULL,
            sql_texto               NVARCHAR(MAX) NOT NULL,
            rollback_sql            NVARCHAR(MAX) NULL,
            sin_rollback_motivo     NVARCHAR(1000) NULL,
            id_conexion             BIGINT        NOT NULL,
            nombre_conexion         NVARCHAR(200) NOT NULL,
            servidor                NVARCHAR(255) NOT NULL,
            puerto                  INT           NOT NULL CONSTRAINT DF_sql_consultas_puerto DEFAULT (1433),
            base_datos              NVARCHAR(200) NOT NULL,
            ambiente                NVARCHAR(50)  NOT NULL,
            es_productivo           BIT           NOT NULL CONSTRAINT DF_sql_consultas_es_productivo DEFAULT (0),
            proyecto                NVARCHAR(100) NULL,
            tipo_cambio             NVARCHAR(30)  NOT NULL CONSTRAINT DF_sql_consultas_tipo_cambio DEFAULT (N'datos'),
            es_actualizacion        BIT           NOT NULL CONSTRAINT DF_sql_consultas_es_actualizacion DEFAULT (0),
            riesgo                  NVARCHAR(20)  NOT NULL CONSTRAINT DF_sql_consultas_riesgo DEFAULT (N'bajo'),
            notas_ejecucion         NVARCHAR(MAX) NULL,
            parametros_json         NVARCHAR(MAX) NULL,
            solicitante             NVARCHAR(200) NULL,
            sesion_id               NVARCHAR(200) NULL,
            estado                  NVARCHAR(30)  NOT NULL CONSTRAINT DF_sql_consultas_estado DEFAULT (N'pendiente'),
            resultado               NVARCHAR(MAX) NULL,
            filas_afectadas         INT           NULL,
            fecha_ejecucion         DATETIME2(3)  NULL,
            id_usuario_ejecucion    INT           NULL,
            motivo_cancelacion      NVARCHAR(1000) NULL,
            nota_archivo            NVARCHAR(1000) NULL,
            version                 INT           NOT NULL CONSTRAINT DF_sql_consultas_version DEFAULT (1),
            fecha_creacion          DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_consultas_fecha_creacion DEFAULT (SYSUTCDATETIME()),
            fecha_modificacion      DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_consultas_fecha_modificacion DEFAULT (SYSUTCDATETIME()),
            id_usuario_creacion     INT           NULL,
            id_usuario_modificacion INT           NULL,
            CONSTRAINT PK_sql_consultas PRIMARY KEY CLUSTERED (id_consulta),
            CONSTRAINT UQ_sql_consultas_codigo UNIQUE (codigo),
            CONSTRAINT CK_sql_consultas_estado CHECK (estado IN (N'pendiente', N'ejecutada', N'error', N'archivada', N'cancelada')),
            CONSTRAINT CK_sql_consultas_riesgo CHECK (riesgo IN (N'bajo', N'medio', N'alto', N'critico')),
            CONSTRAINT CK_sql_consultas_tipo_cambio CHECK (tipo_cambio IN (N'datos', N'esquema', N'procedimiento', N'consulta', N'mixta')),
            CONSTRAINT FK_sql_consultas_conexion FOREIGN KEY (id_conexion)
                REFERENCES sql.conexiones (id_conexion)
        );
        PRINT 'Creada sql.consultas.';
    END

    IF OBJECT_ID(N'sql.consulta_versiones', N'U') IS NULL
    BEGIN
        CREATE TABLE sql.consulta_versiones
        (
            id_version          BIGINT IDENTITY(1,1) NOT NULL,
            id_consulta         BIGINT        NOT NULL,
            numero              INT           NOT NULL,
            sql_texto           NVARCHAR(MAX) NOT NULL,
            rollback_sql        NVARCHAR(MAX) NULL,
            sin_rollback_motivo NVARCHAR(1000) NULL,
            mensaje             NVARCHAR(500) NULL,
            fecha_creacion      DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_consulta_versiones_fecha_creacion DEFAULT (SYSUTCDATETIME()),
            id_usuario          INT           NULL,
            CONSTRAINT PK_sql_consulta_versiones PRIMARY KEY CLUSTERED (id_version),
            CONSTRAINT UQ_sql_consulta_versiones_consulta_numero UNIQUE (id_consulta, numero),
            CONSTRAINT FK_sql_consulta_versiones_consulta FOREIGN KEY (id_consulta)
                REFERENCES sql.consultas (id_consulta) ON DELETE CASCADE
        );
        PRINT 'Creada sql.consulta_versiones.';
    END

    IF OBJECT_ID(N'sql.consulta_mensajes', N'U') IS NULL
    BEGIN
        CREATE TABLE sql.consulta_mensajes
        (
            id_mensaje      BIGINT IDENTITY(1,1) NOT NULL,
            id_consulta     BIGINT        NOT NULL,
            texto           NVARCHAR(MAX) NOT NULL,
            autor           NVARCHAR(200) NOT NULL,
            es_agente       BIT           NOT NULL CONSTRAINT DF_sql_consulta_mensajes_es_agente DEFAULT (0),
            fecha_creacion  DATETIME2(3)  NOT NULL CONSTRAINT DF_sql_consulta_mensajes_fecha_creacion DEFAULT (SYSUTCDATETIME()),
            id_usuario      INT           NULL,
            CONSTRAINT PK_sql_consulta_mensajes PRIMARY KEY CLUSTERED (id_mensaje),
            CONSTRAINT FK_sql_consulta_mensajes_consulta FOREIGN KEY (id_consulta)
                REFERENCES sql.consultas (id_consulta) ON DELETE CASCADE
        );
        PRINT 'Creada sql.consulta_mensajes.';
    END

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_sql_consultas_estado_fecha' AND object_id = OBJECT_ID(N'sql.consultas'))
        CREATE INDEX IX_sql_consultas_estado_fecha ON sql.consultas (estado, fecha_creacion DESC);

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_sql_consultas_conexion' AND object_id = OBJECT_ID(N'sql.consultas'))
        CREATE INDEX IX_sql_consultas_conexion ON sql.consultas (id_conexion);

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_sql_consulta_mensajes_consulta_fecha' AND object_id = OBJECT_ID(N'sql.consulta_mensajes'))
        CREATE INDEX IX_sql_consulta_mensajes_consulta_fecha ON sql.consulta_mensajes (id_consulta, fecha_creacion);

    IF OBJECT_ID(N'config.modulos', N'U') IS NOT NULL
        EXEC sys.sp_executesql N'
            IF NOT EXISTS (SELECT 1 FROM config.modulos WHERE clave = N''sql'')
            BEGIN
                INSERT INTO config.modulos (clave, nombre, descripcion, color, activo)
                VALUES (N''sql'', N''SQL'', N''Módulo SQL: bandeja del agente y bóveda de conexiones.'', N''#6366f1'', 1);
                PRINT ''Módulo de configuración sql sembrado.'';
            END';

    DECLARE @db_actual sysname = DB_NAME();
    DECLARE @db_asokam sysname;
    DECLARE @mensaje NVARCHAR(2048);

    IF @db_actual = N'Lefarma'
        SET @db_asokam = N'Asokam';
    ELSE IF @db_actual IN (N'LefarmaDev', N'LefarmaDev2')
        SET @db_asokam = N'AsokamDev';
    ELSE
    BEGIN
        SET @mensaje = CONCAT(
            N'0001 (sql) solo puede ejecutarse sobre Lefarma, LefarmaDev o LefarmaDev2. ',
            N'Base actual: [', @db_actual, N']. Se aborta y se revierte el esquema.');
        THROW 50041, @mensaje, 1;
    END

    IF DB_ID(@db_asokam) IS NULL
    BEGIN
        SET @mensaje = CONCAT(
            N'No existe la base Asokam hermana esperada: [', @db_asokam,
            N']. Se aborta y se revierte el esquema.');
        THROW 50042, @mensaje, 1;
    END

    IF OBJECT_ID(QUOTENAME(@db_asokam) + N'.app.Permisos', N'U') IS NULL
    BEGIN
        SET @mensaje = CONCAT(
            N'No existe [', @db_asokam, N'].app.Permisos. Se aborta y se revierte el esquema.');
        THROW 50043, @mensaje, 1;
    END

    IF OBJECT_ID(N'tempdb..#sql_permisos') IS NOT NULL
        DROP TABLE #sql_permisos;

    CREATE TABLE #sql_permisos
    (
        codigo      NVARCHAR(256)  NOT NULL,
        nombre      NVARCHAR(512)  NOT NULL,
        descripcion NVARCHAR(1024) NULL,
        accion      NVARCHAR(256)  NOT NULL
    );

    INSERT INTO #sql_permisos (codigo, nombre, descripcion, accion)
    VALUES
        (N'sql.ver',
         N'Ver módulo SQL',
         N'Consultar conexiones, la bandeja del agente y ejecutar lecturas SELECT con la credencial de lectura.',
         N'ver'),
        (N'sql.gestionar',
         N'Administrar módulo SQL',
         N'Crear y editar conexiones y credenciales de la bóveda, crear consultas en la bandeja y archivarlas o cancelarlas.',
         N'gestionar'),
        (N'sql.ejecutar',
         N'Ejecutar consultas SQL',
         N'Ejecutar consultas de la bandeja y sus rollbacks con la credencial de ejecución. Nunca lo hace un agente.',
         N'ejecutar');

    DECLARE @sql_permisos NVARCHAR(MAX);
    SET @sql_permisos = N'
        INSERT INTO ' + QUOTENAME(@db_asokam) + N'.app.Permisos
            (CodigoPermiso, NombrePermiso, Descripcion, Categoria, Recurso, Accion, EsActivo)
        SELECT
            p.codigo,
            p.nombre,
            p.descripcion,
            N''SQL'',
            N''sql'',
            p.accion,
            1
        FROM #sql_permisos AS p
        WHERE NOT EXISTS
        (
            SELECT 1
            FROM ' + QUOTENAME(@db_asokam) + N'.app.Permisos AS x
            WHERE x.CodigoPermiso = p.codigo
        );';

    EXEC sys.sp_executesql @sql_permisos;

    DROP TABLE #sql_permisos;

    DECLARE @total_permisos INT = 0;
    SET @sql_permisos = N'
        SELECT @total = COUNT(*)
        FROM ' + QUOTENAME(@db_asokam) + N'.app.Permisos
        WHERE CodigoPermiso IN (N''sql.ver'', N''sql.gestionar'', N''sql.ejecutar'');';

    EXEC sys.sp_executesql
        @sql_permisos,
        N'@total INT OUTPUT',
        @total = @total_permisos OUTPUT;

    IF @total_permisos < 3
    BEGIN
        SET @mensaje = CONCAT(
            N'Se esperaban 3 permisos sql.* en [', @db_asokam,
            N'].app.Permisos y solo hay ', @total_permisos, N'. Se revierte el script.');
        THROW 50044, @mensaje, 1;
    END

    COMMIT TRANSACTION;

    PRINT CONCAT(N'Permisos sql.* en [', @db_asokam, N'].app.Permisos: ', @total_permisos, N' de 3.');
    PRINT 'AVISO: este script no asigna sql.* a ningún rol. Asigne sql.ver, sql.gestionar y sql.ejecutar desde la administración de usuarios.';

    SELECT
        tabla = N'sql.conexiones', filas = (SELECT COUNT(*) FROM sql.conexiones)
    UNION ALL
    SELECT
        tabla = N'sql.accesos', filas = (SELECT COUNT(*) FROM sql.accesos)
    UNION ALL
    SELECT
        tabla = N'sql.consultas', filas = (SELECT COUNT(*) FROM sql.consultas)
    UNION ALL
    SELECT
        tabla = N'sql.consulta_versiones', filas = (SELECT COUNT(*) FROM sql.consulta_versiones)
    UNION ALL
    SELECT
        tabla = N'sql.consulta_mensajes', filas = (SELECT COUNT(*) FROM sql.consulta_mensajes);
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
