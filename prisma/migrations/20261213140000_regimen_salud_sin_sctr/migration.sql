-- Migración: retirar el valor obsoleto `SCTR` del régimen de salud (FIN-F4).
--
-- Contexto:
--  * Desde el bloque 4.4 (D1) el SCTR se activa con los indicadores `sctr_salud`/`sctr_pension`
--    (condición, entidad y tasa), que coexisten con cualquier régimen de salud.
--  * El valor `SCTR` del enum ya no calculaba ningún aporte y confundía al usuario.
--  * Los registros existentes con `SCTR` pasan a `ESSALUD_REGULAR`; los campos `sctr_*`
--    se conservan intactos para que el contador complete la cobertura real.
--  * No se eliminan índices parciales como `uq_novedad_dso_aprobada` ni se tocan triggers.

BEGIN;

-- 1) Preservar la intención del registro antes de recrear el tipo.
UPDATE "dato_financiero"
SET "regimen_salud" = 'ESSALUD_REGULAR'
WHERE "regimen_salud" = 'SCTR';

-- 2) PostgreSQL no elimina valores de un enum: se recrea el tipo sin `SCTR`.
ALTER TYPE "regimen_salud_enum" RENAME TO "regimen_salud_enum_old";

CREATE TYPE "regimen_salud_enum" AS ENUM ('ESSALUD_REGULAR', 'EPS', 'ESSALUD_Y_EPS');

ALTER TABLE "dato_financiero"
  ALTER COLUMN "regimen_salud" DROP DEFAULT;

ALTER TABLE "dato_financiero"
  ALTER COLUMN "regimen_salud"
  TYPE "regimen_salud_enum"
  USING ("regimen_salud"::text::"regimen_salud_enum");

ALTER TABLE "dato_financiero"
  ALTER COLUMN "regimen_salud" SET DEFAULT 'ESSALUD_REGULAR';

DROP TYPE "regimen_salud_enum_old";

COMMIT;
