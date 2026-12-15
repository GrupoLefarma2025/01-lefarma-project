USE Lefarma;
-- =============================================================================
-- 0006_20261215-1700_sql_conocimiento-relaciones.lefarma.sql
--
-- MÓDULO: SQL (Configuración → SQL) · ADR-00003 (búsqueda sin IA y grafo)
-- TIPO:   schema
-- TARGET: Lefarma (la usan pruebas 5073 y producción 5074). Para desarrollo
--         local cambie el USE a LefarmaDev.
--
-- QUÉ HACE (idempotente)
--   Crea sql.conocimiento_relaciones: las conexiones MANUALES del grafo del
--   conocimiento (las automáticas «menciona» se calculan y no se guardan).
--   - id_origen → sql.conocimiento (borra en cascada).
--   - id_destino → sql.conocimiento (sin cascada: SQL Server no admite dos
--     rutas de cascada hacia la misma tabla; el conocimiento no se borra).
--   - tipo: relacionada, usa, alimenta, fk, documenta.
--   - Una relación no se repite (origen, destino, tipo) ni une una ficha
--     consigo misma.
--
-- QUÉ NO HACE
--   No crea conexiones: las crean los agentes con sql_link_knowledge.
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

IF DB_NAME() NOT IN (N'Lefarma', N'LefarmaDev', N'LefarmaDev2')
BEGIN
    DECLARE @mensaje NVARCHAR(2048) = CONCAT(N'0006 (sql) solo corre sobre Lefarma, LefarmaDev o LefarmaDev2. Base actual: [', DB_NAME(), N'].');
    THROW 50111, @mensaje, 1;
END

IF OBJECT_ID(N'sql.conocimiento', N'U') IS NULL
    THROW 50112, 'No existe sql.conocimiento: aplique antes sql/0004.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'sql.conocimiento_relaciones', N'U') IS NULL
    BEGIN
        CREATE TABLE sql.conocimiento_relaciones
        (
            id_relacion         BIGINT IDENTITY(1,1) NOT NULL,
            id_origen           BIGINT         NOT NULL,
            id_destino          BIGINT         NOT NULL,
            tipo                NVARCHAR(30)   NOT NULL CONSTRAINT DF_sql_conocimiento_relaciones_tipo DEFAULT (N'relacionada'),
            motivo              NVARCHAR(1000) NULL,
            fecha_creacion      DATETIME2(3)   NOT NULL CONSTRAINT DF_sql_conocimiento_relaciones_fecha DEFAULT (SYSUTCDATETIME()),
            id_usuario_creacion INT            NULL,
            CONSTRAINT PK_sql_conocimiento_relaciones PRIMARY KEY CLUSTERED (id_relacion),
            CONSTRAINT UQ_sql_conocimiento_relaciones UNIQUE (id_origen, id_destino, tipo),
            CONSTRAINT CK_sql_conocimiento_relaciones_distintas CHECK (id_origen <> id_destino),
            CONSTRAINT CK_sql_conocimiento_relaciones_tipo CHECK (tipo IN (N'relacionada', N'usa', N'alimenta', N'fk', N'documenta')),
            CONSTRAINT FK_sql_conocimiento_relaciones_origen FOREIGN KEY (id_origen)
                REFERENCES sql.conocimiento (id_conocimiento) ON DELETE CASCADE,
            CONSTRAINT FK_sql_conocimiento_relaciones_destino FOREIGN KEY (id_destino)
                REFERENCES sql.conocimiento (id_conocimiento)
        );
        PRINT 'Creada sql.conocimiento_relaciones.';
    END

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_sql_conocimiento_relaciones_destino' AND object_id = OBJECT_ID(N'sql.conocimiento_relaciones'))
        CREATE INDEX IX_sql_conocimiento_relaciones_destino ON sql.conocimiento_relaciones (id_destino);

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;

-- Verificación
SELECT tabla = N'sql.conocimiento_relaciones',
       existe = CASE WHEN OBJECT_ID(N'sql.conocimiento_relaciones', N'U') IS NULL THEN 0 ELSE 1 END,
       filas = (SELECT COUNT(*) FROM sql.conocimiento_relaciones);

-- ROLLBACK (borra también las conexiones manuales que hayan creado los agentes)
-- USE Lefarma;
-- IF OBJECT_ID(N'sql.conocimiento_relaciones', N'U') IS NOT NULL DROP TABLE sql.conocimiento_relaciones;
