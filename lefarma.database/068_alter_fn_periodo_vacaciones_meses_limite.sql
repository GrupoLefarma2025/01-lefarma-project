-- =============================================================================
-- 068_alter_fn_periodo_vacaciones_meses_limite.sql
--
-- MÓDULO: Recursos Humanos (saldos de vacaciones por períodos)
-- TIPO:   función (CREATE OR ALTER)
-- TARGET: LefarmaDev / Lefarma
--
-- QUÉ HACE (idempotente)
--   Reemplaza rh.fn_periodo_vacaciones para que el plazo de disfrute lea la
--   variable de configuración rh.vacaciones.meses_limite_disfrute.
--   Si la variable no existe, está inactiva, no tiene destino SQL o su valor
--   no es un entero positivo, la función usa 18 (comportamiento anterior).
--
-- POR QUÉ
--   El 18 vivía duplicado en esta función (SQL) y en
--   VacacionesPeriodoHelper.CalcularPeriodo (C#). Como variable existe una
--   sola fuente para los dos destinos y el plazo se ajusta sin desplegar.
--
-- QUÉ NO HACE
--   - No actualiza períodos existentes: fecha_limite_disfrute es una columna
--     guardada en rh.saldos_vacaciones_periodos. Un cambio de política solo
--     afecta períodos nuevos hasta que se ejecute el UPDATE explícito
--     correspondiente sobre los ya creados.
--   - No cambia la firma ni las columnas devueltas; los consumidores
--     (migración 064, SP 065 y backend) siguen igual.
--
-- REQUISITO: módulo Configuración instalado (config.fn_obtener_variable) y la
--   variable sembrada por
--   0006_20261202-1815_configuracion_variable_rh_vacaciones_meses_limite.lefarma.sql.
--   Si falta la función de lectura, el script aborta con error.
--
-- ESTADO: pendiente de aplicar. No se ha ejecutado.
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;

IF OBJECT_ID(N'config.fn_obtener_variable', N'FN') IS NULL
BEGIN
    ;THROW 50400, N'No existe config.fn_obtener_variable. Aplica primero 0001_20261104-1800_configuracion_esquema-base.lefarma.sql.', 1;
END

DECLARE @funcion NVARCHAR(MAX) = N'
CREATE OR ALTER FUNCTION rh.fn_periodo_vacaciones (@fecha_ingreso DATE, @fecha DATE)
RETURNS TABLE
AS
RETURN
WITH n AS (
    SELECT TOP (DATEDIFF(YEAR, @fecha_ingreso, @fecha) + 2)
           ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) - 1 AS numero
    FROM sys.all_objects
),
periodos AS (
    SELECT numero,
           DATEADD(YEAR, numero, @fecha_ingreso) AS inicio,
           DATEADD(DAY, -1, DATEADD(YEAR, numero + 1, @fecha_ingreso)) AS fin
    FROM n
)
SELECT TOP 1
       numero,
       inicio,
       fin,
       DATEADD(MONTH, configuracion.meses, DATEADD(DAY, 1, fin)) AS limite_disfrute
FROM periodos
CROSS APPLY (
    SELECT CASE
               WHEN valores.meses IS NULL OR valores.meses < 1 THEN 18
               ELSE valores.meses
           END AS meses
    FROM (
        SELECT TRY_CONVERT(INT, config.fn_obtener_variable(N''rh.vacaciones.meses_limite_disfrute'')) AS meses
    ) AS valores
) AS configuracion
WHERE @fecha BETWEEN inicio AND fin
ORDER BY numero DESC;
';

EXEC sys.sp_executesql @funcion;

PRINT N'rh.fn_periodo_vacaciones actualizada: plazo de disfrute desde rh.vacaciones.meses_limite_disfrute (default 18).';
