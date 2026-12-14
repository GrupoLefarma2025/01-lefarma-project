USE Asokam;
-- =============================================================================
-- 0003_20261214-1730_permisos_sql_usuario_6.asokam.sql
--
-- MÓDULO: SQL (Configuración → SQL)
-- TIPO:   data
-- TARGET: Asokam (la usan pruebas y producción)
--
-- QUÉ HACE (idempotente)
--   Concede directo al usuario SamAccountName = '6' los permisos sql.ver,
--   sql.gestionar y sql.ejecutar (app.UsuariosPermisos, EsConcedido = 1).
--   Si ya existía la fila (aunque fuera una denegación), la deja concedida
--   y sin expiración.
--
-- POR QUÉ
--   El backend no tiene bypass para SuperAdministrador: /api/sql/* responde
--   403 sin estos permisos. El script 0001 los creó pero no los asignó.
--
-- EFECTO: hasta 5 minutos (caché de permisos), sin volver a iniciar sesión.
-- ROLLBACK: al final, comentado.
-- =============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

-- Dry-run: qué se va a tocar (debe devolver 3 filas con IdUsuario no nulo).
SELECT u.IdUsuario, u.SamAccountName, u.NombreCompleto, p.IdPermiso, p.CodigoPermiso,
       up.EsConcedido AS EsConcedidoActual
FROM app.Permisos p
CROSS JOIN app.Usuarios u
LEFT JOIN app.UsuariosPermisos up ON up.IdUsuario = u.IdUsuario AND up.IdPermiso = p.IdPermiso
WHERE u.SamAccountName = '6'
  AND p.CodigoPermiso IN (N'sql.ver', N'sql.gestionar', N'sql.ejecutar');

BEGIN TRANSACTION;

DECLARE @idUsuario INT = (SELECT IdUsuario FROM app.Usuarios WHERE SamAccountName = '6');

IF @idUsuario IS NULL
    THROW 50061, 'No existe el usuario con SamAccountName = 6 en app.Usuarios.', 1;

IF (SELECT COUNT(*) FROM app.Permisos
    WHERE CodigoPermiso IN (N'sql.ver', N'sql.gestionar', N'sql.ejecutar')) < 3
    THROW 50062, 'Faltan permisos sql.* en app.Permisos; aplique antes el script 0001.', 1;

UPDATE up
SET EsConcedido = 1,
    FechaAsignacion = GETDATE(),
    FechaExpiracion = NULL
FROM app.UsuariosPermisos up
JOIN app.Permisos p ON p.IdPermiso = up.IdPermiso
WHERE up.IdUsuario = @idUsuario
  AND p.CodigoPermiso IN (N'sql.ver', N'sql.gestionar', N'sql.ejecutar');

INSERT INTO app.UsuariosPermisos (IdUsuario, IdPermiso, EsConcedido, FechaAsignacion, FechaExpiracion)
SELECT @idUsuario, p.IdPermiso, 1, GETDATE(), NULL
FROM app.Permisos p
WHERE p.CodigoPermiso IN (N'sql.ver', N'sql.gestionar', N'sql.ejecutar')
  AND NOT EXISTS (
      SELECT 1 FROM app.UsuariosPermisos up
      WHERE up.IdUsuario = @idUsuario AND up.IdPermiso = p.IdPermiso);

COMMIT TRANSACTION;

-- Verificación
SELECT u.SamAccountName, p.CodigoPermiso, up.EsConcedido, up.FechaAsignacion, up.FechaExpiracion
FROM app.UsuariosPermisos up
JOIN app.Usuarios u ON u.IdUsuario = up.IdUsuario
JOIN app.Permisos p ON p.IdPermiso = up.IdPermiso
WHERE u.SamAccountName = '6'
  AND p.CodigoPermiso LIKE N'sql.%';

-- ROLLBACK
-- USE Asokam;
-- DELETE up
-- FROM app.UsuariosPermisos up
-- JOIN app.Usuarios u ON u.IdUsuario = up.IdUsuario
-- JOIN app.Permisos p ON p.IdPermiso = up.IdPermiso
-- WHERE u.SamAccountName = '6'
--   AND p.CodigoPermiso IN (N'sql.ver', N'sql.gestionar', N'sql.ejecutar');
