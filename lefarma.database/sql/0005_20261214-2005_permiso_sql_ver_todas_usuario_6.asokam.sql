USE Asokam;
-- =============================================================================
-- 0005_20261214-2005_permiso_sql_ver_todas_usuario_6.asokam.sql
--
-- MÓDULO: SQL (Configuración → SQL → Ver todo) · ADR-00002
-- TIPO:   data
-- TARGET: Asokam (la usan pruebas y producción)
--
-- QUÉ HACE (idempotente)
--   1) Crea el permiso sql.ver_todas (categoría SQL, acción ver_todas).
--   2) Lo concede directo al usuario SamAccountName = '6'
--      (app.UsuariosPermisos, EsConcedido = 1, sin expiración).
--
-- POR QUÉ
--   La bandeja, las consultas aprendidas y el historial SQL son por perfil.
--   Solo quien tenga sql.ver_todas abre /configuracion/sql/todos (solo
--   lectura) y los endpoints /api/sql/todos/*. No se asigna a ningún rol.
--
-- EFECTO: hasta 5 minutos (caché de permisos), sin volver a iniciar sesión.
-- ROLLBACK: al final, comentado.
-- =============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

-- Dry-run: usuario destino y estado actual del permiso (1 fila con IdUsuario no nulo).
SELECT u.IdUsuario, u.SamAccountName, u.NombreCompleto,
       p.IdPermiso, p.CodigoPermiso, up.EsConcedido AS EsConcedidoActual
FROM app.Usuarios u
LEFT JOIN app.Permisos p ON p.CodigoPermiso = N'sql.ver_todas'
LEFT JOIN app.UsuariosPermisos up ON up.IdUsuario = u.IdUsuario AND up.IdPermiso = p.IdPermiso
WHERE u.SamAccountName = '6';

BEGIN TRANSACTION;

DECLARE @idUsuario INT = (SELECT IdUsuario FROM app.Usuarios WHERE SamAccountName = '6');

IF @idUsuario IS NULL
    THROW 50111, 'No existe el usuario con SamAccountName = 6 en app.Usuarios.', 1;

IF NOT EXISTS (SELECT 1 FROM app.Permisos WHERE CodigoPermiso = N'sql.ver')
    THROW 50112, 'Faltan los permisos sql.* en app.Permisos; aplique antes sql/0001.', 1;

INSERT INTO app.Permisos (CodigoPermiso, NombrePermiso, Descripcion, Categoria, Recurso, Accion, EsActivo)
SELECT N'sql.ver_todas',
       N'Ver lo SQL de todos',
       N'Abrir en solo lectura la bandeja, las consultas aprendidas y el historial SQL de todos los usuarios (Configuración → SQL → Ver todo).',
       N'SQL',
       N'sql',
       N'ver_todas',
       1
WHERE NOT EXISTS (SELECT 1 FROM app.Permisos WHERE CodigoPermiso = N'sql.ver_todas');

DECLARE @idPermiso INT = (SELECT IdPermiso FROM app.Permisos WHERE CodigoPermiso = N'sql.ver_todas');

UPDATE app.UsuariosPermisos
SET EsConcedido = 1,
    FechaAsignacion = GETDATE(),
    FechaExpiracion = NULL
WHERE IdUsuario = @idUsuario
  AND IdPermiso = @idPermiso;

INSERT INTO app.UsuariosPermisos (IdUsuario, IdPermiso, EsConcedido, FechaAsignacion, FechaExpiracion)
SELECT @idUsuario, @idPermiso, 1, GETDATE(), NULL
WHERE NOT EXISTS (
    SELECT 1 FROM app.UsuariosPermisos
    WHERE IdUsuario = @idUsuario AND IdPermiso = @idPermiso);

COMMIT TRANSACTION;

-- Verificación
SELECT u.SamAccountName, p.CodigoPermiso, up.EsConcedido, up.FechaAsignacion, up.FechaExpiracion
FROM app.UsuariosPermisos up
JOIN app.Usuarios u ON u.IdUsuario = up.IdUsuario
JOIN app.Permisos p ON p.IdPermiso = up.IdPermiso
WHERE p.CodigoPermiso = N'sql.ver_todas';

-- ROLLBACK
-- USE Asokam;
-- DELETE up
-- FROM app.UsuariosPermisos up
-- JOIN app.Permisos p ON p.IdPermiso = up.IdPermiso
-- WHERE p.CodigoPermiso = N'sql.ver_todas';
-- DELETE FROM app.Permisos WHERE CodigoPermiso = N'sql.ver_todas';
