/* ============================================================================
   Copiar workflows de Educación Médica de LefarmaDev2 a LefarmaDev
   ----------------------------------------------------------------------------
   Copia los IDs 1063-1068 de workflows, sus pasos, acciones, mappings y
   participantes. No toca los workflows de otros módulos.
   Requisitos:
   - Ejecutar después de migrar_educacion_medica_a_lefarmadev.sql.
   - Revisar el script y ejecutarlo desde la Bandeja del panel SQL.
   ============================================================================ */

USE [LefarmaDev];
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> N'LefarmaDev'
    THROW 51200, 'El script debe ejecutarse en LefarmaDev.', 1;
IF OBJECT_ID(N'LefarmaDev2.educacion_medica.matrices_generales', N'U') IS NULL
    THROW 51201, 'Primero debe existir el esquema de Educación Médica en LefarmaDev2.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM config.workflow_tipos_accion WHERE id_tipo_accion = 89)
    BEGIN
        SET IDENTITY_INSERT config.workflow_tipos_accion ON;
        INSERT INTO config.workflow_tipos_accion
            (id_tipo_accion, codigo, nombre, descripcion, cambia_estado, activo, codigo_proceso)
        SELECT s.id_tipo_accion, s.codigo, s.nombre, s.descripcion, s.cambia_estado, s.activo, s.codigo_proceso
        FROM LefarmaDev2.config.workflow_tipos_accion s
        WHERE s.id_tipo_accion BETWEEN 89 AND 106
          AND NOT EXISTS (SELECT 1 FROM config.workflow_tipos_accion t WHERE t.id_tipo_accion = s.id_tipo_accion);
        SET IDENTITY_INSERT config.workflow_tipos_accion OFF;
    END;

    IF NOT EXISTS (SELECT 1 FROM config.workflows WHERE id_workflow = 1063)
    BEGIN
        SET IDENTITY_INSERT config.workflows ON;
        INSERT INTO config.workflows
            (id_workflow, nombre, descripcion, codigo_proceso, version, activo, fecha_creacion)
        SELECT s.id_workflow, s.nombre, s.descripcion, s.codigo_proceso, s.version, s.activo, s.fecha_creacion
        FROM LefarmaDev2.config.workflows s
        WHERE s.id_workflow BETWEEN 1063 AND 1068
          AND NOT EXISTS (SELECT 1 FROM config.workflows t WHERE t.id_workflow = s.id_workflow);
        SET IDENTITY_INSERT config.workflows OFF;
    END;

    IF NOT EXISTS (SELECT 1 FROM config.workflow_pasos WHERE id_paso = 1422)
    BEGIN
        SET IDENTITY_INSERT config.workflow_pasos ON;
        INSERT INTO config.workflow_pasos
            (id_paso, id_workflow, orden, nombre_paso, id_estado, descripcion_ayuda,
             handler_key, es_inicio, es_final, requiere_firma, requiere_comentario,
             requiere_adjunto, activo, permite_adjunto, permite_editar)
        SELECT s.id_paso, s.id_workflow, s.orden, s.nombre_paso, s.id_estado, s.descripcion_ayuda,
               s.handler_key, s.es_inicio, s.es_final, s.requiere_firma, s.requiere_comentario,
               s.requiere_adjunto, s.activo, s.permite_adjunto, s.permite_editar
        FROM LefarmaDev2.config.workflow_pasos s
        WHERE s.id_workflow BETWEEN 1063 AND 1068
          AND NOT EXISTS (SELECT 1 FROM config.workflow_pasos t WHERE t.id_paso = s.id_paso);
        SET IDENTITY_INSERT config.workflow_pasos OFF;
    END;

    IF NOT EXISTS (SELECT 1 FROM config.workflow_acciones WHERE id_accion = 1709)
    BEGIN
        SET IDENTITY_INSERT config.workflow_acciones ON;
        INSERT INTO config.workflow_acciones
            (id_accion, id_paso_origen, id_paso_destino, id_tipo_accion, activo, envia_concentrado)
        SELECT s.id_accion, s.id_paso_origen, s.id_paso_destino, s.id_tipo_accion, s.activo, s.envia_concentrado
        FROM LefarmaDev2.config.workflow_acciones s
        JOIN LefarmaDev2.config.workflow_pasos p ON p.id_paso = s.id_paso_origen
        WHERE p.id_workflow BETWEEN 1063 AND 1068
          AND NOT EXISTS (SELECT 1 FROM config.workflow_acciones t WHERE t.id_accion = s.id_accion);
        SET IDENTITY_INSERT config.workflow_acciones OFF;
    END;

    IF NOT EXISTS (SELECT 1 FROM config.workflow_mappings WHERE id_mapping = 1055)
    BEGIN
        SET IDENTITY_INSERT config.workflow_mappings ON;
        INSERT INTO config.workflow_mappings
            (id_mapping, codigo_proceso, id_scope_type, scope_id, id_workflow,
             prioridad_manual, activo, observaciones, fecha_creacion, creado_por,
             fecha_actualizacion)
        SELECT s.id_mapping, s.codigo_proceso, s.id_scope_type, s.scope_id, s.id_workflow,
               s.prioridad_manual, s.activo, s.observaciones, s.fecha_creacion, s.creado_por,
               s.fecha_actualizacion
        FROM LefarmaDev2.config.workflow_mappings s
        WHERE s.id_workflow BETWEEN 1063 AND 1068
          AND NOT EXISTS (SELECT 1 FROM config.workflow_mappings t WHERE t.id_mapping = s.id_mapping);
        SET IDENTITY_INSERT config.workflow_mappings OFF;
    END;

    IF NOT EXISTS (SELECT 1 FROM config.workflow_participantes WHERE id_paso = 1423)
    BEGIN
        SET IDENTITY_INSERT config.workflow_participantes ON;
        INSERT INTO config.workflow_participantes
            (id_participante, id_paso, id_rol, id_usuario, activo, requiere_jefe_inmediato, nivel_jefe)
        SELECT s.id_participante, s.id_paso, s.id_rol, s.id_usuario, s.activo,
               s.requiere_jefe_inmediato, s.nivel_jefe
        FROM LefarmaDev2.config.workflow_participantes s
        WHERE s.id_paso BETWEEN 1422 AND 1463
          AND NOT EXISTS (SELECT 1 FROM config.workflow_participantes t WHERE t.id_participante = s.id_participante);
        SET IDENTITY_INSERT config.workflow_participantes OFF;
    END;

    COMMIT TRANSACTION;
    PRINT 'Workflows de Educación Médica copiados a LefarmaDev.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
