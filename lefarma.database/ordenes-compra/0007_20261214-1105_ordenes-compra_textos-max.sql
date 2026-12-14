/* ============================================================
   0007 — Textos libres de la orden de compra a MAX
   BD destino: Lefarma (base principal, DefaultConnection)

   CONTEXTO
   --------
   En CxP, los textos libres de la orden de compra estaban topados
   en pantalla/API (y algunos en BD):

   - operaciones.ordenes_compra_partidas.descripcion
     Zod .max(500) y FluentValidation MaximumLength(500) [quitados];
     EF HasMaxLength(500) -> nvarchar(max).
     BD: el legacy la crea VARCHAR(500); en Lefarma y LefarmaDev
     ya es VARCHAR(MAX) (verificado 2026-12-14).
   - ordenes_compra.nota_forma_pago (EF 500) y notas_generales
     (EF 1000): sin tope en Zod ni en FluentValidation; EF pasa a
     nvarchar(max). En BD ya son VARCHAR(MAX) en ambos ambientes.
   - ordenes_compra.facturar_a y domicilio_entrega: maxLength={800}
     en pantalla [quitado]; EF 800 -> nvarchar(max). En BD siguen
     en NVARCHAR(400) en Lefarma y LefarmaDev (verificado
     2026-12-14): este script sí las altera ahí.

   Es idempotente: cada ALTER solo corre si la columna aún no es MAX.

   ROLLBACK
   --------
   ALTER TABLE operaciones.ordenes_compra_partidas
       ALTER COLUMN descripcion VARCHAR(500) NOT NULL;
   ALTER TABLE operaciones.ordenes_compra
       ALTER COLUMN facturar_a NVARCHAR(400) NULL;
   ALTER TABLE operaciones.ordenes_compra
       ALTER COLUMN domicilio_entrega NVARCHAR(400) NULL;
   -- nota_forma_pago y notas_generales ya eran VARCHAR(MAX); sin rollback.

   Ojo: si ya se guardaron textos más largos que el tipo original,
   el rollback no aplica tal cual; primero hay que recortarlos.
   ============================================================ */
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF EXISTS (SELECT 1
           FROM sys.columns
           WHERE object_id = OBJECT_ID('[operaciones].[ordenes_compra_partidas]')
             AND name = 'descripcion'
             AND max_length <> -1)
BEGIN
    ALTER TABLE operaciones.ordenes_compra_partidas
        ALTER COLUMN descripcion NVARCHAR(MAX) NOT NULL;
END

IF EXISTS (SELECT 1
           FROM sys.columns
           WHERE object_id = OBJECT_ID('[operaciones].[ordenes_compra]')
             AND name = 'nota_forma_pago'
             AND max_length <> -1)
BEGIN
    ALTER TABLE operaciones.ordenes_compra
        ALTER COLUMN nota_forma_pago NVARCHAR(MAX) NULL;
END

IF EXISTS (SELECT 1
           FROM sys.columns
           WHERE object_id = OBJECT_ID('[operaciones].[ordenes_compra]')
             AND name = 'notas_generales'
             AND max_length <> -1)
BEGIN
    ALTER TABLE operaciones.ordenes_compra
        ALTER COLUMN notas_generales NVARCHAR(MAX) NULL;
END

IF EXISTS (SELECT 1
           FROM sys.columns
           WHERE object_id = OBJECT_ID('[operaciones].[ordenes_compra]')
             AND name = 'facturar_a'
             AND max_length <> -1)
BEGIN
    ALTER TABLE operaciones.ordenes_compra
        ALTER COLUMN facturar_a NVARCHAR(MAX) NULL;
END

IF EXISTS (SELECT 1
           FROM sys.columns
           WHERE object_id = OBJECT_ID('[operaciones].[ordenes_compra]')
             AND name = 'domicilio_entrega'
             AND max_length <> -1)
BEGIN
    ALTER TABLE operaciones.ordenes_compra
        ALTER COLUMN domicilio_entrega NVARCHAR(MAX) NULL;
END

COMMIT TRANSACTION;
