-- Migración: apellidos paterno y materno separados para AFPnet (INT-F5).
--
-- Contexto:
--  * Se agregan columnas nullable para conservar compatibilidad con el apellido completo.
--  * `apellido` no se modifica en el backfill: sigue siendo la fuente visible del legajo.
--  * El backfill es determinista y sin pérdida: el primer token queda como paterno y el resto
--    como materno; si solo hay un token, materno queda vacío para revisión de RRHH.
--  * No se tocan índices parciales ni triggers existentes.

BEGIN;

ALTER TABLE "empleados"
ADD COLUMN "apellido_paterno" VARCHAR(100),
ADD COLUMN "apellido_materno" VARCHAR(100);

UPDATE "empleados"
SET "apellido_paterno" = CASE
        WHEN position(' ' in btrim("apellido")) > 0 THEN split_part(btrim("apellido"), ' ', 1)
        ELSE btrim("apellido")
    END,
    "apellido_materno" = CASE
        WHEN position(' ' in btrim("apellido")) > 0 THEN
            NULLIF(btrim(substr(btrim("apellido"), position(' ' in btrim("apellido")) + 1)), '')
        ELSE ''
    END
WHERE "apellido_paterno" IS NULL;

COMMENT ON COLUMN "empleados"."apellido_paterno" IS 'Apellido paterno separado para AFPnet; se sincroniza con apellido.';
COMMENT ON COLUMN "empleados"."apellido_materno" IS 'Apellido materno separado para AFPnet; se sincroniza con apellido.';

COMMIT;
