-- Migración: configuración de empresa editable por ADMIN (PLA-M7).
--
-- Contexto:
--  * Guarda un registro único con id fijo para razón social, RUC, dirección, régimen laboral y
--    cuenta de cargo; si no existe, la aplicación mantiene el respaldo de las variables EMPRESA_*.
--  * No sustituye todavía la tabla multiempresa del SaaS: es el paso previo editable por API.
--  * No modifica parámetros legales, triggers existentes ni índices parciales.

BEGIN;

CREATE TYPE "regimen_laboral_empresa_enum" AS ENUM ('GENERAL', 'PEQUENA_EMPRESA', 'MICROEMPRESA');

CREATE TABLE "configuracion_empresa" (
    "id" UUID NOT NULL,
    "razon_social" VARCHAR(200) NOT NULL,
    "ruc" VARCHAR(11) NOT NULL,
    "direccion" VARCHAR(255) NOT NULL,
    "regimen_laboral" "regimen_laboral_empresa_enum" NOT NULL DEFAULT 'GENERAL',
    "cuenta_cargo" VARCHAR(20),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "configuracion_empresa_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_configuracion_empresa_ruc" CHECK ("ruc" ~ '^[0-9]{11}$'),
    CONSTRAINT "ck_configuracion_empresa_cuenta_cargo" CHECK ("cuenta_cargo" IS NULL OR "cuenta_cargo" ~ '^[0-9]{13}$')
);

COMMENT ON TABLE "configuracion_empresa" IS 'Datos de la empresa editables por ADMIN (PLA-M7): razón social, RUC, dirección, régimen laboral y cuenta de cargo bancaria.';

COMMENT ON COLUMN "configuracion_empresa"."regimen_laboral" IS 'Régimen laboral aplicado por el motor de planillas: GENERAL, PEQUENA_EMPRESA o MICROEMPRESA.';

COMMENT ON COLUMN "configuracion_empresa"."cuenta_cargo" IS 'Cuenta bancaria de cargo de 13 dígitos para las exportaciones; NULL si no está configurada.';

COMMIT;
