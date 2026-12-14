USE Lefarma;
-- =============================================================================
-- 0009_20261214-1900_configuracion_api-keys-personales.lefarma.sql
--
-- MÓDULO: Perfil → Configuración → Mis API keys
-- TIPO:   schema
-- TARGET: Lefarma (producción y pruebas 5073). Para desarrollo cambiar la
--         primera línea a USE LefarmaDev;
--
-- CONTEXTO
--   Cada usuario crea sus propias API keys. La API acepta el encabezado
--   X-API-Key con prefijo lfk_ en cualquier endpoint y actúa como el usuario
--   dueño, con sus permisos vivos (roles y permisos directos de Asokam).
--   Ver ADR lefarma.docs/sql/decisiones/00002_mcp-sql-lefarma-y-memoria-en-servidor.md
--
-- QUÉ HACE (idempotente)
--   Crea config.api_keys_personales con sus restricciones e índices.
--   Guarda solo el hash SHA-256 de la llave; la llave en claro se muestra una
--   sola vez al crearla y no se puede recuperar.
--
-- QUÉ NO HACE
--   - No crea FK hacia Asokam.app.Usuarios (otra base); la API valida que el
--     usuario exista y siga activo en cada uso.
--   - No crea permisos: cualquier usuario con sesión gestiona solo sus llaves.
--   - No siembra llaves.
--
-- ROLLBACK: al final, comentado.
-- =============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF SCHEMA_ID(N'config') IS NULL
    THROW 50090, 'No existe el esquema config; aplique antes configuracion/0001.', 1;

IF OBJECT_ID(N'config.api_keys_personales', N'U') IS NULL
BEGIN
    CREATE TABLE config.api_keys_personales
    (
        id_api_key          INT IDENTITY(1, 1) NOT NULL,
        id_usuario          INT                NOT NULL,
        nombre              NVARCHAR(200)      NOT NULL,
        prefijo_llave       NVARCHAR(24)       NOT NULL,
        hash_llave          CHAR(64)           NOT NULL,
        activo              BIT                NOT NULL
                                CONSTRAINT DF_api_keys_personales_activo DEFAULT (1),
        fecha_creacion      DATETIME2(3)       NOT NULL
                                CONSTRAINT DF_api_keys_personales_fecha_creacion DEFAULT (SYSUTCDATETIME()),
        fecha_expiracion    DATETIME2(3)       NULL,
        fecha_ultimo_uso    DATETIME2(3)       NULL,
        fecha_revocacion    DATETIME2(3)       NULL,

        CONSTRAINT PK_api_keys_personales
            PRIMARY KEY CLUSTERED (id_api_key),
        CONSTRAINT UQ_api_keys_personales_hash
            UNIQUE (hash_llave),
        CONSTRAINT CK_api_keys_personales_expiracion
            CHECK (fecha_expiracion IS NULL OR fecha_expiracion > fecha_creacion)
    );

    PRINT 'Creada config.api_keys_personales.';
END
ELSE
    PRINT 'config.api_keys_personales ya existe; nada que hacer.';

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_api_keys_personales_usuario'
      AND object_id = OBJECT_ID(N'config.api_keys_personales'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_api_keys_personales_usuario
        ON config.api_keys_personales (id_usuario, activo)
        INCLUDE (nombre, prefijo_llave, fecha_creacion, fecha_expiracion, fecha_ultimo_uso);
    PRINT 'Creado IX_api_keys_personales_usuario.';
END

SELECT COUNT(*) AS llaves FROM config.api_keys_personales;

-- ROLLBACK
-- USE Lefarma;
-- IF OBJECT_ID(N'config.api_keys_personales', N'U') IS NOT NULL
--     DROP TABLE config.api_keys_personales;
