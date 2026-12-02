/*
    Índices de config.workflow_bitacora para el historial de órdenes y solicitudes.
    Origen: sys.dm_db_missing_index_* del 02-dic-2026. En Lefarma, (id_entidad, tipo_entidad)
    acumulaba 1 213 seeks (88 % de impacto) y (id_usuario, id_entidad, tipo_entidad) 1 205 (98 %).
    Idempotente. Ejecutar primero en LefarmaDev; para producción cambiar el USE a Lefarma.
    Rollback: 068_indices_workflow_bitacora_rollback.sql
*/

USE LefarmaDev;
GO

SET NOCOUNT ON;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('config.workflow_bitacora')
      AND name = 'IX_workflow_bitacora_entidad'
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_workflow_bitacora_entidad
        ON config.workflow_bitacora (id_entidad, tipo_entidad)
        INCLUDE (id_usuario, id_accion, fecha_evento);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID('config.workflow_bitacora')
      AND name = 'IX_workflow_bitacora_usuario_entidad'
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_workflow_bitacora_usuario_entidad
        ON config.workflow_bitacora (id_usuario, id_entidad, tipo_entidad)
        INCLUDE (id_accion, fecha_evento);
END
GO

SELECT i.name, i.type_desc
FROM sys.indexes i
WHERE i.object_id = OBJECT_ID('config.workflow_bitacora')
  AND i.name IN ('IX_workflow_bitacora_entidad', 'IX_workflow_bitacora_usuario_entidad');
GO
