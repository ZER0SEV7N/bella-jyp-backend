-- Migración: soportar trabajo en día de descanso en la incidencia mensual (ASI-F5).
--
-- Contexto:
--  * El detalle diario ya puede guardar TRABAJO_DESCANSO y sus minutos extra.
--  * La planilla necesita los días pagados sin descanso sustitutorio para aplicar el pago triple.
--  * Solo se agregan columnas con default; no se eliminan índices ni triggers.

BEGIN;

ALTER TABLE "incidencias_mes"
  ADD COLUMN "dias_descanso_pagados" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "dias_descanso_sustitutorio" INTEGER NOT NULL DEFAULT 0;

COMMIT;
