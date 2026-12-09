/* ============================================================================
   Copiar el módulo Educación Médica de LefarmaDev2 a LefarmaDev
   ----------------------------------------------------------------------------
   Origen:  LefarmaDev2.educacion_medica
   Destino: LefarmaDev.educacion_medica
   Qué hace:
   - Crea las 31 tablas que faltan, copiando estructura y datos con SELECT INTO.
   - Agrega 9 columnas faltantes a hospital_extension.
   - Copia los datos de tipo_gerencia, parametros_anestesias, programas_anuales
     y hospital_extension, que ya existen pero están vacías.
   - Agrega las restricciones DEFAULT que falten.
   - Crea la vista vw_hospitales_clasificados.
   - Excluye hospital_extension_backup_20261107.
   - No copia workflows, permisos ni usuarios.
   Requisitos:
   - Detener el backend del ambiente de pruebas antes de ejecutar.
   - Revisar el script y ejecutarlo desde la Bandeja del panel SQL.
   - El rollback está en el item de la Bandeja.
   ============================================================================ */

USE [LefarmaDev];
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> N'LefarmaDev'
    THROW 51000, 'El script debe ejecutarse en LefarmaDev.', 1;
IF DB_ID(N'LefarmaDev2') IS NULL
    THROW 51001, 'No existe la base origen LefarmaDev2.', 1;
IF OBJECT_ID(N'LefarmaDev2.educacion_medica.hospital_extension', N'U') IS NULL
    THROW 51002, 'No existe el esquema de Educación Médica en LefarmaDev2.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    IF SCHEMA_ID(N'educacion_medica') IS NULL
        EXEC(N'CREATE SCHEMA educacion_medica AUTHORIZATION dbo;');

    IF OBJECT_ID(N'educacion_medica.hospital_extension', N'U') IS NOT NULL
    BEGIN
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'es_zona_metropolitana') IS NULL
            ALTER TABLE educacion_medica.hospital_extension ADD es_zona_metropolitana bit NULL;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'id_region') IS NULL
            ALTER TABLE educacion_medica.hospital_extension ADD id_region int NULL;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'es_almacen') IS NULL
            ALTER TABLE educacion_medica.hospital_extension ADD es_almacen bit NULL;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'es_farmacia') IS NULL
            ALTER TABLE educacion_medica.hospital_extension ADD es_farmacia bit NULL;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'es_sede_taller') IS NULL
            ALTER TABLE educacion_medica.hospital_extension ADD es_sede_taller bit NULL;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'mostrar_educacion_medica') IS NULL
            ALTER TABLE educacion_medica.hospital_extension ADD mostrar_educacion_medica bit NOT NULL CONSTRAINT DF_EM_hospital_extension_mostrar DEFAULT (0) WITH VALUES;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'motivo_clasificacion') IS NULL
            ALTER TABLE educacion_medica.hospital_extension ADD motivo_clasificacion nvarchar(200) NULL;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'requiere_revision') IS NULL
            ALTER TABLE educacion_medica.hospital_extension ADD requiere_revision bit NOT NULL CONSTRAINT DF_EM_hospital_extension_revision DEFAULT (0) WITH VALUES;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'clasificacion_manual') IS NULL
            ALTER TABLE educacion_medica.hospital_extension ADD clasificacion_manual bit NOT NULL CONSTRAINT DF_EM_hospital_extension_clasificacion DEFAULT (0) WITH VALUES;
        IF EXISTS (
            SELECT 1
            FROM sys.columns
            WHERE object_id = OBJECT_ID(N'educacion_medica.hospital_extension')
              AND name = N'fecha'
              AND is_nullable = 0
        )
            ALTER TABLE educacion_medica.hospital_extension ALTER COLUMN fecha date NULL;
    END;

    DECLARE @ddl nvarchar(max) = N'';
    SELECT @ddl +=
        N'IF OBJECT_ID(N''educacion_medica.' + t.name + N''', N''U'') IS NULL ' +
        N'SELECT * INTO educacion_medica.' + QUOTENAME(t.name) +
        N' FROM LefarmaDev2.educacion_medica.' + QUOTENAME(t.name) + N';' + CHAR(10)
    FROM LefarmaDev2.sys.tables t
    JOIN LefarmaDev2.sys.schemas s ON s.schema_id = t.schema_id
    WHERE s.name = N'educacion_medica'
      AND t.name <> N'hospital_extension_backup_20261107'
      AND OBJECT_ID(N'educacion_medica.' + t.name, N'U') IS NULL
    ORDER BY t.name;

    IF LEN(@ddl) > 0
        EXEC sp_executesql @ddl;

    DECLARE @def nvarchar(max) = N'';
    SELECT @def +=
        N'ALTER TABLE educacion_medica.' + QUOTENAME(t.name) +
        N' ADD CONSTRAINT ' + QUOTENAME(LEFT(N'DF_EM_' + t.name + N'_' + c.name, 120)) +
        N' DEFAULT ' + dc.definition + N' FOR ' + QUOTENAME(c.name) + N';' + CHAR(10)
    FROM LefarmaDev2.sys.default_constraints dc
    JOIN LefarmaDev2.sys.tables t ON t.object_id = dc.parent_object_id
    JOIN LefarmaDev2.sys.schemas s ON s.schema_id = t.schema_id
    JOIN LefarmaDev2.sys.columns c ON c.object_id = t.object_id AND c.column_id = dc.parent_column_id
    WHERE s.name = N'educacion_medica'
      AND t.name <> N'hospital_extension_backup_20261107'
      AND OBJECT_ID(N'educacion_medica.' + t.name, N'U') IS NOT NULL
      AND COL_LENGTH(N'educacion_medica.' + t.name, c.name) IS NOT NULL
      AND NOT EXISTS (
          SELECT 1
          FROM sys.default_constraints d2
          JOIN sys.columns c2
            ON c2.object_id = d2.parent_object_id
           AND c2.column_id = d2.parent_column_id
          WHERE d2.parent_object_id = OBJECT_ID(N'educacion_medica.' + t.name)
            AND c2.name = c.name
      )
    ORDER BY t.name, c.column_id;

    IF LEN(@def) > 0
        EXEC sp_executesql @def;

    DECLARE @copy TABLE (name sysname PRIMARY KEY, orden int NOT NULL);
    INSERT INTO @copy (name, orden) VALUES
        (N'tipo_gerencia', 1),
        (N'parametros_anestesias', 2),
        (N'programas_anuales', 3),
        (N'hospital_extension', 4);

    DECLARE @name sysname;
    DECLARE @cols nvarchar(max);
    DECLARE @copy_sql nvarchar(max);
    DECLARE copy_cur CURSOR LOCAL FAST_FORWARD FOR
        SELECT name FROM @copy ORDER BY orden;

    OPEN copy_cur;
    FETCH NEXT FROM copy_cur INTO @name;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        IF OBJECT_ID(N'educacion_medica.' + @name, N'U') IS NOT NULL
           AND NOT EXISTS (
               SELECT 1
               FROM sys.dm_db_partition_stats
               WHERE object_id = OBJECT_ID(N'educacion_medica.' + @name)
                 AND index_id IN (0, 1)
                 AND row_count > 0
           )
        BEGIN
            SELECT @cols = STRING_AGG(QUOTENAME(c.name), N',')
                   WITHIN GROUP (ORDER BY c.column_id)
            FROM sys.columns c
            WHERE c.object_id = OBJECT_ID(N'educacion_medica.' + @name)
              AND EXISTS (
                  SELECT 1
                  FROM LefarmaDev2.sys.columns c2
                  WHERE c2.object_id = OBJECT_ID(N'LefarmaDev2.educacion_medica.' + @name)
                    AND c2.name = c.name
              );

            IF @cols IS NULL
                THROW 51003, 'No se pudieron resolver columnas para copiar la tabla de Educación Médica.', 1;

            SET @copy_sql =
                N'SET IDENTITY_INSERT educacion_medica.' + QUOTENAME(@name) + N' ON;' +
                N'INSERT INTO educacion_medica.' + QUOTENAME(@name) +
                N' (' + @cols + N') SELECT ' + @cols +
                N' FROM LefarmaDev2.educacion_medica.' + QUOTENAME(@name) + N';' +
                N'SET IDENTITY_INSERT educacion_medica.' + QUOTENAME(@name) + N' OFF;';
            EXEC sp_executesql @copy_sql;
        END;
        FETCH NEXT FROM copy_cur INTO @name;
    END;
    CLOSE copy_cur;
    DEALLOCATE copy_cur;

    DECLARE @view_sql nvarchar(max) = (
        SELECT sm.definition
        FROM LefarmaDev2.sys.sql_modules sm
        WHERE sm.object_id = OBJECT_ID(N'LefarmaDev2.educacion_medica.vw_hospitales_clasificados')
    );
    IF @view_sql IS NULL
        THROW 51004, 'No existe la vista vw_hospitales_clasificados en LefarmaDev2.', 1;

    IF CHARINDEX(N'CREATE VIEW', @view_sql) = 0
        THROW 51005, 'La definición de la vista no empieza con CREATE VIEW.', 1;

    SET @view_sql = STUFF(@view_sql, CHARINDEX(N'CREATE VIEW', @view_sql),
                          LEN(N'CREATE VIEW'), N'CREATE OR ALTER VIEW');

    EXEC sp_executesql @view_sql;

    COMMIT TRANSACTION;
    PRINT 'Migración de Educación Médica completada en LefarmaDev.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
