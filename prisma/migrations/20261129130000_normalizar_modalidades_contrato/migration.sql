-- Migración: normalizar modalidades de contrato al catálogo oficial (CON-M1).
--
-- Contexto:
--  * El catálogo `GET /core/catalogos/modalidades-contrato` usa códigos con guion bajo:
--    INDEFINIDO, PLAZO_FIJO, NECESIDAD_DEL_MERCADO, etc.
--  * Había contratos guardados con `INDETERMINADO` (dato mock del frontend) y con el
--    texto `'NECESIDAD DEL MERCADO'` (default anterior del contrato de shared-contracts).
--  * Solo se actualizan datos: no se eliminan índices parciales ni se modifica el esquema.

BEGIN;

UPDATE "contratos"
SET "tipo_modalidad" = CASE
    WHEN UPPER(TRIM("tipo_modalidad")) = 'INDETERMINADO' THEN 'INDEFINIDO'
    WHEN UPPER(TRIM("tipo_modalidad")) = 'NECESIDAD DEL MERCADO' THEN 'NECESIDAD_DEL_MERCADO'
    ELSE "tipo_modalidad"
END
WHERE UPPER(TRIM("tipo_modalidad")) IN ('INDETERMINADO', 'NECESIDAD DEL MERCADO');

-- Un contrato INDEFINIDO no debe conservar una fecha de fin (regla CON-M1)
UPDATE "contratos"
SET "fecha_fin" = NULL
WHERE "tipo_modalidad" = 'INDEFINIDO'
  AND "fecha_fin" IS NOT NULL;

COMMIT;
