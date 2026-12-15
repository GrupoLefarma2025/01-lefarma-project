USE Lefarma;
-- =============================================================================
-- 0007_20261214-1711_configuracion_cache-limpiezas.lefarma.sql
--
-- MÓDULO: Configuración → Caché de usuarios (/configuracion/cache)
-- TIPO:   schema
-- TARGET: Lefarma. Pruebas (5073) y producción (5074) usan cada una una base
--         llamada Lefarma en su propio servidor: ejecutarlo conectado al
--         servidor del ambiente que se va a probar o publicar.
--         Es el ÚNICO script de esta funcionalidad: no hay nada que correr en
--         Asokam (la pantalla usa el permiso existente configuracion.update).
--
-- CONTEXTO
--   El botón "Limpiar caché" (global o por usuario) registra una fila aquí y
--   la API avisa por SSE (evento cache.limpiar). El id es la "época": cada
--   navegador guarda la última que aplicó y, si el servidor tiene una mayor,
--   borra sus datos temporales y recarga la versión nueva en el siguiente
--   cambio de pantalla. Quien no está conectado la recibe al volver a entrar
--   porque la época queda persistida aquí. Ver ADR
--   lefarma.docs/configuracion/decisiones/00003_carga-progresiva-y-cache-frontend.md
--
-- QUÉ HACE (idempotente)
--   Crea config.cache_limpiezas con sus restricciones e índice.
--   Es una bitácora de solo inserción (no es tabla maestra): sin columna
--   activo ni fecha_modificacion; fecha_aplicacion es el acuse del navegador
--   del usuario destino (solo alcance 'usuario').
--
-- QUÉ NO HACE
--   - No siembra filas: la época global arranca en 0.
--   - No crea permisos: se reutiliza configuracion.update, que ya existe.
--
-- SEGURIDAD DE DESPLIEGUE
--   La API tolera que la tabla no exista: /api/version responde
--   epocaCache = 0 y registra una advertencia. Aun así, aplicar este script
--   ANTES de publicar el código.
--
-- ROLLBACK (al final, comentado).
-- =============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF NOT EXISTS (SELECT 1 FROM sys.schemas WHERE name = N'config')
    EXEC (N'CREATE SCHEMA config');

IF OBJECT_ID(N'config.cache_limpiezas', N'U') IS NULL
BEGIN
    CREATE TABLE config.cache_limpiezas
    (
        id_cache_limpieza    BIGINT IDENTITY(1, 1) NOT NULL,
        alcance              VARCHAR(10)           NOT NULL,
        id_usuario_objetivo  INT                   NULL,
        motivo               NVARCHAR(300)         NULL,
        fecha_aplicacion     DATETIME2(3)          NULL,
        fecha_creacion       DATETIME2(3)          NOT NULL
            CONSTRAINT DF_cache_limpiezas_fecha_creacion DEFAULT (SYSUTCDATETIME()),
        id_usuario_creacion  INT                   NOT NULL,

        CONSTRAINT PK_cache_limpiezas
            PRIMARY KEY CLUSTERED (id_cache_limpieza),
        CONSTRAINT CK_cache_limpiezas_alcance
            CHECK (alcance IN ('global', 'usuario')),
        -- global no lleva destino; usuario lo exige.
        CONSTRAINT CK_cache_limpiezas_objetivo
            CHECK (
                (alcance = 'global'  AND id_usuario_objetivo IS NULL)
             OR (alcance = 'usuario' AND id_usuario_objetivo IS NOT NULL)
            ),
        -- el acuse solo tiene sentido para limpiezas personales.
        CONSTRAINT CK_cache_limpiezas_aplicacion
            CHECK (fecha_aplicacion IS NULL OR alcance = 'usuario')
    );

    PRINT N'Creada config.cache_limpiezas.';
END
ELSE
    PRINT N'config.cache_limpiezas ya existe; nada que crear.';

-- Época personal (MAX por usuario) y pendientes de acuse por usuario.
IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_cache_limpiezas_usuario'
      AND object_id = OBJECT_ID(N'config.cache_limpiezas'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_cache_limpiezas_usuario
        ON config.cache_limpiezas (id_usuario_objetivo, id_cache_limpieza)
        INCLUDE (fecha_aplicacion)
        WHERE id_usuario_objetivo IS NOT NULL;

    PRINT N'Creado IX_cache_limpiezas_usuario.';
END

-- Verificación
SELECT
    OBJECT_ID(N'config.cache_limpiezas', N'U') AS id_tabla,
    (SELECT COUNT(*) FROM config.cache_limpiezas) AS filas;

-- ROLLBACK (destruye el historial de limpiezas)
-- USE Lefarma;
-- IF OBJECT_ID(N'config.cache_limpiezas', N'U') IS NOT NULL
--     DROP TABLE config.cache_limpiezas;
