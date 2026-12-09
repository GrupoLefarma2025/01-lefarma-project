/* ============================================================================
   Rollback de los workflows de Educación Médica en LefarmaDev
   ----------------------------------------------------------------------------
   Elimina los workflows 1063-1068, sus pasos, acciones, mappings,
   participantes y los tipos de acción 89-106.
   Si las tablas de Educación Médica todavía referencian estos workflows,
   el script se detiene: primero hay que revertir la migración de tablas.
   ============================================================================ */

USE [LefarmaDev];
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> N'LefarmaDev'
    THROW 51300, 'El rollback debe ejecutarse en LefarmaDev.', 1;

IF OBJECT_ID(N'educacion_medica.selecciones_mensuales', N'U') IS NOT NULL
   AND EXISTS (
       SELECT 1 FROM educacion_medica.selecciones_mensuales
       WHERE id_workflow BETWEEN 1063 AND 1068
   )
    THROW 51301, 'Hay selecciones que usan estos workflows. Revierte primero la migración de tablas.', 1;

IF OBJECT_ID(N'educacion_medica.matrices_generales', N'U') IS NOT NULL
   AND EXISTS (
       SELECT 1 FROM educacion_medica.matrices_generales
       WHERE id_workflow BETWEEN 1063 AND 1068
   )
    THROW 51302, 'Hay matrices que usan estos workflows. Revierte primero la migración de tablas.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    DELETE FROM config.workflow_participantes
    WHERE id_paso BETWEEN 1422 AND 1463;

    DELETE FROM config.workflow_acciones
    WHERE id_accion BETWEEN 1709 AND 1786;

    DELETE FROM config.workflow_mappings
    WHERE id_workflow BETWEEN 1063 AND 1068;

    DELETE FROM config.workflow_pasos
    WHERE id_workflow BETWEEN 1063 AND 1068;

    DELETE FROM config.workflows
    WHERE id_workflow BETWEEN 1063 AND 1068;

    IF NOT EXISTS (
        SELECT 1 FROM config.workflow_acciones
        WHERE id_tipo_accion BETWEEN 89 AND 106
    )
        DELETE FROM config.workflow_tipos_accion
        WHERE id_tipo_accion BETWEEN 89 AND 106;

    COMMIT TRANSACTION;
    PRINT 'Rollback de workflows de Educación Médica completado en LefarmaDev.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
