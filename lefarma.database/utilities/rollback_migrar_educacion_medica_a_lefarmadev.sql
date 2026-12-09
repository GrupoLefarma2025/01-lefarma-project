/* ============================================================================
   Rollback de la copia de Educación Médica a LefarmaDev
   ----------------------------------------------------------------------------
   Deja LefarmaDev como estaba antes de la migración:
   - Elimina la vista vw_hospitales_clasificados.
   - Elimina las 9 columnas agregadas a hospital_extension.
   - Vacía las 4 tablas que ya existían y estaban vacías.
   - Elimina las 31 tablas creadas.
   No restaura datos que se hayan capturado después de la migración.
   ============================================================================ */

USE [LefarmaDev];
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> N'LefarmaDev'
    THROW 51100, 'El rollback debe ejecutarse en LefarmaDev.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'educacion_medica.vw_hospitales_clasificados', N'V') IS NOT NULL
        DROP VIEW educacion_medica.vw_hospitales_clasificados;

    IF OBJECT_ID(N'educacion_medica.hospital_extension', N'U') IS NOT NULL
    BEGIN
        DECLARE @drop nvarchar(max) = N'';
        SELECT @drop +=
            N'ALTER TABLE educacion_medica.hospital_extension DROP CONSTRAINT ' +
            QUOTENAME(dc.name) + N';' + CHAR(10)
        FROM sys.default_constraints dc
        JOIN sys.columns c
          ON c.object_id = dc.parent_object_id
         AND c.column_id = dc.parent_column_id
        WHERE dc.parent_object_id = OBJECT_ID(N'educacion_medica.hospital_extension')
          AND c.name IN (
              N'es_zona_metropolitana', N'id_region', N'es_almacen',
              N'es_farmacia', N'es_sede_taller', N'mostrar_educacion_medica',
              N'motivo_clasificacion', N'requiere_revision', N'clasificacion_manual'
          );

        IF LEN(@drop) > 0
            EXEC sp_executesql @drop;

        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'es_zona_metropolitana') IS NOT NULL
            ALTER TABLE educacion_medica.hospital_extension DROP COLUMN es_zona_metropolitana;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'id_region') IS NOT NULL
            ALTER TABLE educacion_medica.hospital_extension DROP COLUMN id_region;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'es_almacen') IS NOT NULL
            ALTER TABLE educacion_medica.hospital_extension DROP COLUMN es_almacen;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'es_farmacia') IS NOT NULL
            ALTER TABLE educacion_medica.hospital_extension DROP COLUMN es_farmacia;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'es_sede_taller') IS NOT NULL
            ALTER TABLE educacion_medica.hospital_extension DROP COLUMN es_sede_taller;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'mostrar_educacion_medica') IS NOT NULL
            ALTER TABLE educacion_medica.hospital_extension DROP COLUMN mostrar_educacion_medica;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'motivo_clasificacion') IS NOT NULL
            ALTER TABLE educacion_medica.hospital_extension DROP COLUMN motivo_clasificacion;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'requiere_revision') IS NOT NULL
            ALTER TABLE educacion_medica.hospital_extension DROP COLUMN requiere_revision;
        IF COL_LENGTH(N'educacion_medica.hospital_extension', N'clasificacion_manual') IS NOT NULL
            ALTER TABLE educacion_medica.hospital_extension DROP COLUMN clasificacion_manual;
    END;

    IF OBJECT_ID(N'educacion_medica.hospital_extension', N'U') IS NOT NULL
        DELETE FROM educacion_medica.hospital_extension;
    IF COL_LENGTH(N'educacion_medica.hospital_extension', N'fecha') IS NOT NULL
        ALTER TABLE educacion_medica.hospital_extension ALTER COLUMN fecha date NOT NULL;
    IF OBJECT_ID(N'educacion_medica.programas_anuales', N'U') IS NOT NULL
        DELETE FROM educacion_medica.programas_anuales;
    IF OBJECT_ID(N'educacion_medica.parametros_anestesias', N'U') IS NOT NULL
        DELETE FROM educacion_medica.parametros_anestesias;
    IF OBJECT_ID(N'educacion_medica.tipo_gerencia', N'U') IS NOT NULL
        DELETE FROM educacion_medica.tipo_gerencia;

    DROP TABLE IF EXISTS educacion_medica.ajustes_post_cierre;
    DROP TABLE IF EXISTS educacion_medica.config_ranking;
    DROP TABLE IF EXISTS educacion_medica.config_ranking_factores;
    DROP TABLE IF EXISTS educacion_medica.ejecutivo_region;
    DROP TABLE IF EXISTS educacion_medica.ejecutivo_suplente;
    DROP TABLE IF EXISTS educacion_medica.equipos_pareo;
    DROP TABLE IF EXISTS educacion_medica.especialista_gerencia;
    DROP TABLE IF EXISTS educacion_medica.especialista_region;
    DROP TABLE IF EXISTS educacion_medica.matrices_generales;
    DROP TABLE IF EXISTS educacion_medica.matrices_individuales;
    DROP TABLE IF EXISTS educacion_medica.parametros_modulo;
    DROP TABLE IF EXISTS educacion_medica.programas_anuales_detalles;
    DROP TABLE IF EXISTS educacion_medica.ranking_ejecucion_hospitales;
    DROP TABLE IF EXISTS educacion_medica.ranking_ejecuciones;
    DROP TABLE IF EXISTS educacion_medica.regiones_cat;
    DROP TABLE IF EXISTS educacion_medica.regiones_estados;
    DROP TABLE IF EXISTS educacion_medica.rutas;
    DROP TABLE IF EXISTS educacion_medica.rutas_versiones;
    DROP TABLE IF EXISTS educacion_medica.rutas_visitas;
    DROP TABLE IF EXISTS educacion_medica.selecciones_mensuales;
    DROP TABLE IF EXISTS educacion_medica.selecciones_mensuales_hospitales;
    DROP TABLE IF EXISTS educacion_medica.selecciones_regiones;
    DROP TABLE IF EXISTS educacion_medica.taller_asistencias;
    DROP TABLE IF EXISTS educacion_medica.taller_estados_historial;
    DROP TABLE IF EXISTS educacion_medica.taller_evidencias;
    DROP TABLE IF EXISTS educacion_medica.taller_materiales;
    DROP TABLE IF EXISTS educacion_medica.taller_recursos;
    DROP TABLE IF EXISTS educacion_medica.taller_solicitudes_cambio;
    DROP TABLE IF EXISTS educacion_medica.talleres;
    DROP TABLE IF EXISTS educacion_medica.tema_taller;
    DROP TABLE IF EXISTS educacion_medica.tipo_visita;

    COMMIT TRANSACTION;
    PRINT 'Rollback de Educación Médica completado en LefarmaDev.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
