USE Lefarma;
-- =============================================================================
-- 0002_20261214-1700_conexiones_en_archivo_cifrado.lefarma.sql
--
-- MÓDULO: SQL (Configuración → SQL → Conexiones)
-- TIPO:   schema
-- TARGET: Lefarma (producción). Para desarrollo cambiar la primera línea a
--         USE LefarmaDev;
--
-- CONTEXTO
--   Las conexiones y sus credenciales dejan de vivir en sql.conexiones y
--   sql.accesos: la API las guarda en un solo archivo cifrado
--   <ArchivosSettings:PrivatePath>\sql\conexiones.enc (AES-256-GCM con
--   ArchivosSettings:EncryptionKey). No se importa nada de las tablas: si el
--   archivo no existe, la lista arranca vacía y los id_conexion empiezan en 1.
--
-- QUÉ HACE (idempotente)
--   Quita FK_sql_consultas_conexion para que la bandeja acepte consultas de
--   conexiones dadas de alta en el archivo (sus id_conexion ya no existen en
--   sql.conexiones).
--
-- QUÉ NO HACE
--   - No borra sql.conexiones ni sql.accesos: quedan sin uso (la API ya no
--     las lee ni las escribe).
--   - No toca datos de sql.consultas.
--
-- ROLLBACK (al final, comentado): vuelve a crear la FK con NOCHECK para no
--   fallar por las consultas de conexiones que solo existen en el archivo.
-- =============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF EXISTS (
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = N'FK_sql_consultas_conexion'
      AND parent_object_id = OBJECT_ID(N'sql.consultas'))
BEGIN
    ALTER TABLE sql.consultas DROP CONSTRAINT FK_sql_consultas_conexion;
    PRINT 'Eliminada FK_sql_consultas_conexion.';
END
ELSE
    PRINT 'FK_sql_consultas_conexion no existe; nada que hacer.';

-- ROLLBACK
-- USE Lefarma;
-- IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_sql_consultas_conexion')
--     ALTER TABLE sql.consultas WITH NOCHECK
--         ADD CONSTRAINT FK_sql_consultas_conexion FOREIGN KEY (id_conexion)
--             REFERENCES sql.conexiones (id_conexion);
