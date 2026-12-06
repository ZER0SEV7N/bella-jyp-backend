-- Migración: poblar los vínculos laborales de los empleados existentes (EMP-M4).
--
-- Contexto:
--  * `vinculo_laboral` es la fuente de verdad para antigüedad, altas, ceses y rotación.
--  * Los empleados creados antes de EMP-M4 solo tienen las fechas en `empleados`.
--  * D3: `fecha_cese` es el último día trabajado y se copia tal cual al vínculo.
--  * D7: un empleado activo conserva su `fecha_inicio` original; el vínculo abierto usa esa fecha.
--  * Solo se actualizan datos: no se eliminan índices parciales ni se modifica el esquema.

BEGIN;

INSERT INTO "vinculo_laboral" ("id", "empleado_id", "fecha_inicio", "fecha_cese")
SELECT gen_random_uuid(), e."id", e."fecha_inicio", e."fecha_cese"
FROM "empleados" e
WHERE NOT EXISTS (
    SELECT 1
    FROM "vinculo_laboral" v
    WHERE v."empleado_id" = e."id"
);

COMMIT;
