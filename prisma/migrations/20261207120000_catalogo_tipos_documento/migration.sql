-- Migración: completar el catálogo dinámico de tipos de documento (CAT-M3).
--
-- Contexto:
--  * `tipo_documento` ya era una tabla, no un enum, pero solo guardaba el código.
--  * El catálogo de `core` necesita nombre legible, longitudes y estado activo.
--  * No se renombra `tipo_documento` para no romper empleados ni derechohabientes.
--  * Solo se agregan columnas y se completan datos: no se eliminan índices.

BEGIN;

ALTER TABLE "tipo_documento"
  ADD COLUMN "nombre" VARCHAR(150),
  ADD COLUMN "longitud_min" SMALLINT,
  ADD COLUMN "longitud_max" SMALLINT,
  ADD COLUMN "activo" BOOLEAN NOT NULL DEFAULT true;

UPDATE "tipo_documento"
SET
  "nombre" = CASE UPPER(TRIM("tipo_documento"))
    WHEN 'DNI' THEN 'Documento Nacional de Identidad'
    WHEN 'CE' THEN 'Carné de Extranjería'
    WHEN 'PASAPORTE' THEN 'Pasaporte'
    ELSE TRIM("tipo_documento")
  END,
  "longitud_min" = CASE UPPER(TRIM("tipo_documento"))
    WHEN 'DNI' THEN 8
    WHEN 'CE' THEN 9
    WHEN 'PASAPORTE' THEN 9
    ELSE 1
  END,
  "longitud_max" = CASE UPPER(TRIM("tipo_documento"))
    WHEN 'DNI' THEN 8
    WHEN 'CE' THEN 12
    WHEN 'PASAPORTE' THEN 12
    ELSE 20
  END
WHERE "nombre" IS NULL;

COMMIT;
