-- Migración: registrar los minutos nocturnos de la incidencia mensual (4.1).
--
-- Contexto:
--  * El motor de planilla necesita los minutos trabajados entre las 22:00 y las 06:00.
--  * Solo se agrega una columna con default; no se eliminan índices ni triggers.

BEGIN;

ALTER TABLE "incidencias_mes"
  ADD COLUMN "minutos_nocturnos" INTEGER NOT NULL DEFAULT 0;

COMMIT;
