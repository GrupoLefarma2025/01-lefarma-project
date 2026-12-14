USE Asokam;
-- =============================================================================
-- 0008_20261214-1711_configuracion_permiso-limpiar-cache.asokam.sql
--
-- MÓDULO: Configuración → Caché de usuarios (/configuracion/cache)
-- TIPO:   data
-- TARGET: Asokam (AsokamDev apunta a la misma base de producción).
--
-- QUÉ HACE (idempotente)
--   Siembra el permiso baseapp.configuracion.limpiar_cache (formato de 3
--   partes aplicacion.menu.funcionalidad). Da acceso a la pantalla "Caché de
--   usuarios" y a los endpoints /api/configuracion/cache/estado, /historial y
--   /limpiar. El endpoint /sincronizar no lo requiere: lo usa todo navegador
--   con sesión.
--
-- QUÉ NO HACE
--   NO lo asigna a ningún rol ni usuario. La asignación se decide aparte y
--   nunca al rol "Usuario Estandar". El backend no tiene bypass de
--   SuperAdministrador: sin asignación explícita, la API responde 403.
--
-- ROLLBACK (al final, comentado).
-- =============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;

-- Dry-run: ¿ya existe?
SELECT IdPermiso, CodigoPermiso, EsActivo
FROM app.Permisos
WHERE CodigoPermiso = N'baseapp.configuracion.limpiar_cache';

IF NOT EXISTS (
    SELECT 1 FROM app.Permisos
    WHERE CodigoPermiso = N'baseapp.configuracion.limpiar_cache')
BEGIN
    INSERT INTO app.Permisos
        (CodigoPermiso, NombrePermiso, Descripcion, Categoria, Recurso, Accion, EsActivo)
    VALUES
        (N'baseapp.configuracion.limpiar_cache',
         N'Limpiar caché de usuarios',
         N'Ver la pantalla Caché de usuarios y ordenar a todos o a un usuario que su navegador borre datos temporales y recargue la versión nueva.',
         N'Configuración',
         N'configuracion',
         N'limpiar_cache',
         1);

    PRINT N'Permiso baseapp.configuracion.limpiar_cache creado (sin asignaciones).';
END
ELSE
    PRINT N'El permiso baseapp.configuracion.limpiar_cache ya existe; no se modifica.';

-- Verificación: 1 permiso y 0 asignaciones creadas por este script.
SELECT
    p.IdPermiso,
    p.CodigoPermiso,
    p.EsActivo,
    (SELECT COUNT(*) FROM app.RolesPermisos    rp WHERE rp.IdPermiso = p.IdPermiso) AS asignado_a_roles,
    (SELECT COUNT(*) FROM app.UsuariosPermisos up WHERE up.IdPermiso = p.IdPermiso) AS asignado_a_usuarios
FROM app.Permisos p
WHERE p.CodigoPermiso = N'baseapp.configuracion.limpiar_cache';

-- ROLLBACK
-- USE Asokam;
-- DELETE rp FROM app.RolesPermisos rp
--   JOIN app.Permisos p ON p.IdPermiso = rp.IdPermiso
--  WHERE p.CodigoPermiso = N'baseapp.configuracion.limpiar_cache';
-- DELETE up FROM app.UsuariosPermisos up
--   JOIN app.Permisos p ON p.IdPermiso = up.IdPermiso
--  WHERE p.CodigoPermiso = N'baseapp.configuracion.limpiar_cache';
-- DELETE FROM app.Permisos
--  WHERE CodigoPermiso = N'baseapp.configuracion.limpiar_cache';
