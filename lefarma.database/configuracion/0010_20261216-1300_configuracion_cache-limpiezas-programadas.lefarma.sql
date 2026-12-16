USE Lefarma;
-- =============================================================================
-- 0010_20261216-1300_configuracion_cache-limpiezas-programadas.lefarma.sql
--
-- MÓDULO: Configuración → Caché de usuarios (/configuracion/cache)
-- TIPO:   schema
-- TARGET: Lefarma (base productiva). Pruebas (5073) y producción (5074) la
--         comparten: se ejecuta una sola vez y sirve a los dos ambientes.
--
-- CONTEXTO
--   «Programar» deja una limpieza con fecha y hora. No puede vivir en
--   config.cache_limpiezas porque ahí el id es la época y se aplica en orden de
--   creación: al llegar la hora, la API inserta la limpieza real en
--   config.cache_limpiezas y liga aquí su id. Ver ADR
--   lefarma.docs/configuracion/decisiones/00003_carga-progresiva-y-cache-frontend.md
--
-- QUÉ HACE (idempotente)
--   Crea config.cache_limpiezas_programadas con sus restricciones e índice.
--   Vigente = sin id_cache_limpieza (no ejecutada) y sin fecha_cancelacion.
--   Las fechas se guardan en UTC.
--
-- REQUIERE
--   0007_20261214-1711_configuracion_cache-limpiezas.lefarma.sql
--
-- SEGURIDAD DE DESPLIEGUE
--   Sin la tabla, la API sigue entregando las limpiezas normales, pero
--   «Programar» falla y el registro anota una advertencia por minuto. Aplicar
--   este script ANTES de publicar el código.
--
-- ENSAYO (solo lectura)
--   SELECT OBJECT_ID(N'config.cache_limpiezas', N'U') AS requerida,
--          OBJECT_ID(N'config.cache_limpiezas_programadas', N'U') AS ya_existe;
--
-- ROLLBACK (al final, comentado).
-- =============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF OBJECT_ID(N'config.cache_limpiezas', N'U') IS NULL
    THROW 50010, N'Falta config.cache_limpiezas: aplica antes el script 0007.', 1;

IF OBJECT_ID(N'config.cache_limpiezas_programadas', N'U') IS NULL
BEGIN
    CREATE TABLE config.cache_limpiezas_programadas
    (
        id_cache_limpieza_programada BIGINT IDENTITY(1, 1) NOT NULL,
        alcance                      VARCHAR(10)           NOT NULL,
        id_usuario_objetivo          INT                   NULL,
        motivo                       NVARCHAR(300)         NULL,
        fecha_programada             DATETIME2(3)          NOT NULL,
        id_cache_limpieza            BIGINT                NULL,
        fecha_cancelacion            DATETIME2(3)          NULL,
        id_usuario_cancelacion       INT                   NULL,
        fecha_creacion               DATETIME2(3)          NOT NULL
            CONSTRAINT DF_cache_limpiezas_programadas_fecha_creacion DEFAULT (SYSUTCDATETIME()),
        id_usuario_creacion          INT                   NOT NULL,

        CONSTRAINT PK_cache_limpiezas_programadas
            PRIMARY KEY CLUSTERED (id_cache_limpieza_programada),
        CONSTRAINT FK_cache_limpiezas_programadas_limpieza
            FOREIGN KEY (id_cache_limpieza) REFERENCES config.cache_limpiezas (id_cache_limpieza),
        CONSTRAINT CK_cache_limpiezas_programadas_alcance
            CHECK (alcance IN ('global', 'usuario')),
        CONSTRAINT CK_cache_limpiezas_programadas_objetivo
            CHECK (
                (alcance = 'global'  AND id_usuario_objetivo IS NULL)
             OR (alcance = 'usuario' AND id_usuario_objetivo IS NOT NULL)
            ),
        CONSTRAINT CK_cache_limpiezas_programadas_cancelacion
            CHECK (
                (fecha_cancelacion IS NULL     AND id_usuario_cancelacion IS NULL)
             OR (fecha_cancelacion IS NOT NULL AND id_usuario_cancelacion IS NOT NULL
                 AND id_cache_limpieza IS NULL)
            )
    );

    PRINT N'Creada config.cache_limpiezas_programadas.';
END
ELSE
    PRINT N'config.cache_limpiezas_programadas ya existe; nada que crear.';

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_cache_limpiezas_programadas_vigentes'
      AND object_id = OBJECT_ID(N'config.cache_limpiezas_programadas'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_cache_limpiezas_programadas_vigentes
        ON config.cache_limpiezas_programadas (fecha_programada)
        INCLUDE (alcance, id_usuario_objetivo, id_cache_limpieza, fecha_cancelacion)
        WHERE id_cache_limpieza IS NULL AND fecha_cancelacion IS NULL;

    PRINT N'Creado IX_cache_limpiezas_programadas_vigentes.';
END

-- Verificación
SELECT
    OBJECT_ID(N'config.cache_limpiezas_programadas', N'U') AS id_tabla,
    (SELECT COUNT(*) FROM config.cache_limpiezas_programadas) AS filas;

-- ROLLBACK (destruye las limpiezas programadas)
-- USE Lefarma;
-- IF OBJECT_ID(N'config.cache_limpiezas_programadas', N'U') IS NOT NULL
--     DROP TABLE config.cache_limpiezas_programadas;
