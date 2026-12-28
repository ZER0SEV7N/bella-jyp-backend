-- Migración: bandera explícita es_afp en el catálogo de regímenes pensionarios (CAT-M2).
--
-- Contexto:
--  * El backend detectaba un régimen AFP buscando "AFP" o "SPP" en el nombre.
--  * Se agrega la columna booleana es_afp y se puebla a partir de los nombres existentes:
--    ONP queda en false; SPP/AFP y las administradoras (Habitat, Integra, Prima, Profuturo)
--    quedan en true.
--  * No se eliminan índices parciales como uq_novedad_dso_aprobada ni se tocan triggers.

BEGIN;

ALTER TABLE "regimen_pension"
ADD COLUMN "es_afp" BOOLEAN NOT NULL DEFAULT false;

UPDATE "regimen_pension"
SET "es_afp" = true
WHERE UPPER(TRIM("nombre")) IN ('SPP', 'AFP')
   OR UPPER("nombre") LIKE '%AFP%'
   OR UPPER("nombre") LIKE '%SPP%'
   OR UPPER("nombre") LIKE '%HABITAT%'
   OR UPPER("nombre") LIKE '%INTEGRA%'
   OR UPPER("nombre") LIKE '%PRIMA%'
   OR UPPER("nombre") LIKE '%PROFUTURO%';

COMMIT;
