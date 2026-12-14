-- Migración: evidencia adjunta en la marcación manual de asistencia (ASI-M8).
--
-- Contexto:
--  * RRHH registra marcaciones manuales desde el panel y solo podía justificar con texto.
--  * Se permite adjuntar una imagen (JPG/PNG/WEBP) o un PDF de hasta 5 MB mediante FileStorageUtil.
--  * Se agregan columnas opcionales; no se eliminan índices ni triggers existentes.

BEGIN;

ALTER TABLE "asistencia_marcacion"
  ADD COLUMN "evidencia_url" VARCHAR(255),
  ADD COLUMN "evidencia_nombre" VARCHAR(150);

COMMENT ON COLUMN "asistencia_marcacion"."evidencia_url" IS 'Ruta relativa (/archivos/marcaciones/...) de la evidencia de la marcación manual.';
COMMENT ON COLUMN "asistencia_marcacion"."evidencia_nombre" IS 'Nombre original del archivo de evidencia, solo para mostrarlo al usuario.';

COMMIT;
