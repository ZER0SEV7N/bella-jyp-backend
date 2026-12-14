-- Migración: columnas de conceptos del motor en la planilla (PLA-F14).
--
-- Contexto:
--  * Desde el PR #15 el motor devuelve `pago_descanso`, `bonos_fijos` y `variables_regulares`.
--  * El upsert de `generarPlanilla` copia todos los montos del resultado, pero las columnas
--    no existían: Prisma cortaba con "Unknown argument" y el congelado respondía 409.
--  * Solo se agregan columnas con default; no se eliminan índices ni triggers existentes.

BEGIN;

ALTER TABLE "historial_planillas"
  ADD COLUMN "pago_descanso" DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN "bonos_fijos" DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN "variables_regulares" DECIMAL(12, 4) NOT NULL DEFAULT 0.0000;

COMMENT ON COLUMN "historial_planillas"."pago_descanso" IS 'Pago por trabajo en día de descanso o feriado sin descanso sustitutorio (D6).';
COMMENT ON COLUMN "historial_planillas"."bonos_fijos" IS 'Conceptos fijos remunerativos del período (4.1).';
COMMENT ON COLUMN "historial_planillas"."variables_regulares" IS 'Conceptos variables regulares del período (4.1).';

COMMIT;
