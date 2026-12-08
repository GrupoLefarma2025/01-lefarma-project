/* ============================================================
   0006 — Permiso para subir adjuntos en la bandeja de órdenes
   BD destino: Asokam

   CONTEXTO
   --------
   Marco Polo Narváez Oropeza (SamAccountName 44, IdUsuario 73) necesita
   adjuntar documentos en el detalle de orden de compra de CxP
   (/cxp/ordenes/autorizaciones), incluida la acción «Devolución a
   corrección orden», sin recuperar el permiso global documentos.subir,
   que sigue denegado con EsConcedido = 0.

   El permiso ordenes.subir_adjuntos solo habilita la carga cuando
   EntidadTipo = 'OrdenCompra' y carpeta = 'ordenes-compra'; el resto de
   las cargas siguen exigiendo documentos.subir.

   Es idempotente: re-ejecutar no duplica filas.

   ROLLBACK
   --------
   DELETE FROM app.UsuariosPermisos
   WHERE IdUsuario = 73
     AND IdPermiso = (SELECT IdPermiso FROM app.Permisos
                      WHERE CodigoPermiso = N'ordenes.subir_adjuntos');

   DELETE FROM app.Permisos
   WHERE CodigoPermiso = N'ordenes.subir_adjuntos';
   ============================================================ */
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF NOT EXISTS (SELECT 1 FROM app.Permisos WHERE CodigoPermiso = N'ordenes.subir_adjuntos')
BEGIN
    INSERT INTO app.Permisos (CodigoPermiso, NombrePermiso, Descripcion, Categoria, Recurso, Accion)
    VALUES (N'ordenes.subir_adjuntos',
            N'Subir adjuntos en órdenes de compra',
            N'Permite adjuntar documentos a órdenes de compra desde la bandeja de autorizaciones de CxP.',
            N'Órdenes de compra', N'ordenes', N'subir_adjuntos');
END

IF EXISTS (
    SELECT 1
    FROM app.UsuariosPermisos up
    JOIN app.Permisos p ON p.IdPermiso = up.IdPermiso
    WHERE up.IdUsuario = 73
      AND p.CodigoPermiso = N'ordenes.subir_adjuntos'
)
BEGIN
    UPDATE up
    SET EsConcedido = 1,
        FechaExpiracion = NULL,
        FechaAsignacion = GETUTCDATE()
    FROM app.UsuariosPermisos up
    JOIN app.Permisos p ON p.IdPermiso = up.IdPermiso
    WHERE up.IdUsuario = 73
      AND p.CodigoPermiso = N'ordenes.subir_adjuntos';
END
ELSE
BEGIN
    INSERT INTO app.UsuariosPermisos (IdUsuario, IdPermiso, EsConcedido, FechaAsignacion, FechaExpiracion)
    SELECT 73, p.IdPermiso, 1, GETUTCDATE(), NULL
    FROM app.Permisos p
    WHERE p.CodigoPermiso = N'ordenes.subir_adjuntos';
END

COMMIT TRANSACTION;

SELECT u.IdUsuario, u.SamAccountName, u.NombreCompleto,
       p.IdPermiso, p.CodigoPermiso, p.EsActivo, up.EsConcedido
FROM app.UsuariosPermisos up
JOIN app.Usuarios u ON u.IdUsuario = up.IdUsuario
JOIN app.Permisos p ON p.IdPermiso = up.IdPermiso
WHERE up.IdUsuario = 73
  AND p.CodigoPermiso = N'ordenes.subir_adjuntos';
