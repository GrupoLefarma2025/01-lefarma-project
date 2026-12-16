USE Lefarma;
-- =============================================================================
-- 0011_20261216-1650_configuracion_cache-limpiezas-cierre-sesion.lefarma.sql
--
-- MÓDULO: Configuración → Caché de usuarios (/configuracion/cache)
-- TIPO:   schema
-- TARGET: Lefarma (base productiva). Pruebas (5073) y producción (5074) la
--         comparten: se ejecuta una sola vez y sirve a los dos ambientes.
--
-- CONTEXTO
--   «Cerrar sesión y borrar todo» es una limpieza más, pero además saca a la
--   persona y borra también su sesión y sus preferencias. Ver ADR
--   lefarma.docs/configuracion/decisiones/00003_carga-progresiva-y-cache-frontend.md
--
-- QUÉ HACE (idempotente)
--   Agrega config.cache_limpiezas.cierra_sesion (BIT, 0 por omisión). Las
--   limpiezas que ya existen quedan en 0.
--
-- REQUIERE
--   0007_20261214-1711_configuracion_cache-limpiezas.lefarma.sql
--
-- SEGURIDAD DE DESPLIEGUE
--   Aplicar ANTES de publicar el código: sin la columna falla toda la pantalla
--   Caché de usuarios. La versión publicada hoy no la usa y sigue funcionando.
--
-- ENSAYO (solo lectura)
--   SELECT OBJECT_ID(N'config.cache_limpiezas', N'U') AS requerida,
--          COL_LENGTH(N'config.cache_limpiezas', N'cierra_sesion') AS ya_existe;
--
-- ROLLBACK (al final, comentado).
-- =============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF OBJECT_ID(N'config.cache_limpiezas', N'U') IS NULL
    THROW 50011, N'Falta config.cache_limpiezas: aplica antes el script 0007.', 1;

IF COL_LENGTH(N'config.cache_limpiezas', N'cierra_sesion') IS NULL
BEGIN
    ALTER TABLE config.cache_limpiezas
        ADD cierra_sesion BIT NOT NULL
            CONSTRAINT DF_cache_limpiezas_cierra_sesion DEFAULT (0);

    PRINT N'Agregada config.cache_limpiezas.cierra_sesion.';
END
ELSE
    PRINT N'config.cache_limpiezas.cierra_sesion ya existe; nada que agregar.';

-- Verificación
SELECT
    COL_LENGTH(N'config.cache_limpiezas', N'cierra_sesion') AS bytes_columna,
    (SELECT COUNT(*) FROM config.cache_limpiezas) AS limpiezas;

-- ROLLBACK (pierde qué limpiezas cerraron sesión)
-- USE Lefarma;
-- IF OBJECT_ID(N'config.DF_cache_limpiezas_cierra_sesion', N'D') IS NOT NULL
--     ALTER TABLE config.cache_limpiezas DROP CONSTRAINT DF_cache_limpiezas_cierra_sesion;
-- IF COL_LENGTH(N'config.cache_limpiezas', N'cierra_sesion') IS NOT NULL
--     ALTER TABLE config.cache_limpiezas DROP COLUMN cierra_sesion;
