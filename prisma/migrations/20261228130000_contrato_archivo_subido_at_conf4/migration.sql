-- Migración: fecha propia de subida del PDF del contrato (CON-F4).
--
-- Contexto:
--  * Separa la fecha de carga del archivo de las observaciones escritas por el usuario.
--  * Es opcional porque los contratos existentes sin PDF o subidos antes de la migración no la tienen.
--  * No modifica triggers, índices parciales ni otras columnas de contratos.

BEGIN;

ALTER TABLE "contratos"
ADD COLUMN "archivo_subido_at" TIMESTAMPTZ(6);

COMMENT ON COLUMN "contratos"."archivo_subido_at" IS 'Fecha y hora en que se subió el PDF firmado del contrato; separa el metadato de la observación del usuario.';

COMMIT;
