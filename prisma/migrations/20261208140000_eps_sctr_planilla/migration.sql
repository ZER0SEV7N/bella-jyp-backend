-- Migración: EPS (crédito 2.25 %) y SCTR Salud/Pensión (4.4/4.5).
--
-- Contexto:
--  * EPS divide el 9 % en 6.75 % EsSalud + 2.25 % Crédito EPS.
--  * SCTR Salud y Pensión son coberturas independientes, 100 % a cargo del empleador.
--  * Solo se agregan columnas con defaults; no se eliminan índices ni triggers.

BEGIN;

ALTER TABLE "dato_financiero"
  ADD COLUMN "sctr_salud" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "sctr_salud_condicion" VARCHAR(10),
  ADD COLUMN "sctr_salud_entidad" VARCHAR(100),
  ADD COLUMN "sctr_salud_tasa" DECIMAL(8, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN "sctr_pension" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "sctr_pension_condicion" VARCHAR(10),
  ADD COLUMN "sctr_pension_entidad" VARCHAR(100),
  ADD COLUMN "sctr_pension_tasa" DECIMAL(8, 4) NOT NULL DEFAULT 0.0000;

ALTER TABLE "historial_planillas"
  ADD COLUMN "credito_eps" DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN "aporte_sctr_salud" DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN "aporte_sctr_pension" DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN "sctr_salud_condicion" VARCHAR(10),
  ADD COLUMN "sctr_pension_condicion" VARCHAR(10),
  ADD COLUMN "sctr_salud_entidad" VARCHAR(100),
  ADD COLUMN "sctr_pension_entidad" VARCHAR(100);

COMMIT;
