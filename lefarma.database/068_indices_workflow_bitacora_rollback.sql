/*
    Rollback de 068_indices_workflow_bitacora.sql. Idempotente.
    Usar el mismo USE con el que se aplicó (LefarmaDev o Lefarma).
*/

USE LefarmaDev;
GO

IF EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('config.workflow_bitacora')
      AND name = 'IX_workflow_bitacora_usuario_entidad'
)
    DROP INDEX IX_workflow_bitacora_usuario_entidad ON config.workflow_bitacora;
GO

IF EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('config.workflow_bitacora')
      AND name = 'IX_workflow_bitacora_entidad'
)
    DROP INDEX IX_workflow_bitacora_entidad ON config.workflow_bitacora;
GO
