-- Migración: anulación controlada de la entrega de un adelanto (PLA-F16).
--
-- Contexto:
--  * Se conserva la entrega original y se registra su anulación con motivo, responsable y fecha.
--  * El trigger permite únicamente esa transición de anulación, bloquea el resto de cambios y
--    rechaza anular/modificar entregas de períodos con planilla cerrada.
--  * El trigger de auditoría ahora registra INSERT y UPDATE para dejar trazabilidad de la anulación.
--  * No se eliminan índices parciales como uq_novedad_dso_aprobada ni se tocan otros triggers.

BEGIN;

ALTER TABLE "adelanto_desembolso"
ADD COLUMN "anulado_en" TIMESTAMPTZ(6),
ADD COLUMN "anulado_por" UUID,
ADD COLUMN "motivo_anulacion" VARCHAR(1000);

ALTER TABLE "adelanto_desembolso"
ADD CONSTRAINT "fk_desembolso_anulador" FOREIGN KEY ("anulado_por") REFERENCES "usuarios" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE OR REPLACE FUNCTION payroll_proteger_desembolso() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pedido solicitud;
BEGIN
    IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'PLANILLA_BLOQUEADA: el desembolso conserva la entrega original.' USING ERRCODE = '23514'; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('asistencia:' || NEW.empleado_id::text, 0));
    IF EXISTS (SELECT 1 FROM historial_planillas WHERE empleado_id = NEW.empleado_id AND periodo = NEW.periodo_descuento AND upper(estado::text) <> 'ABIERTO') THEN
        IF TG_OP = 'UPDATE' THEN
            RAISE EXCEPTION 'PLANILLA_BLOQUEADA: no puede anularse un desembolso de ese período.' USING ERRCODE = '23514';
        END IF;
        RAISE EXCEPTION 'PLANILLA_BLOQUEADA: no puede agregarse un desembolso a ese período.' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF OLD.anulado_en IS NOT NULL THEN
            RAISE EXCEPTION 'El desembolso ya fue anulado.' USING ERRCODE = '23514';
        END IF;
        IF NEW.anulado_en IS NULL OR NEW.anulado_por IS NULL OR NEW.motivo_anulacion IS NULL OR length(trim(NEW.motivo_anulacion)) < 5 THEN
            RAISE EXCEPTION 'La anulación del desembolso requiere motivo y responsable.' USING ERRCODE = '23514';
        END IF;
        IF (to_jsonb(NEW) - ARRAY['anulado_en','anulado_por','motivo_anulacion']) <> (to_jsonb(OLD) - ARRAY['anulado_en','anulado_por','motivo_anulacion']) THEN
            RAISE EXCEPTION 'El desembolso conserva la entrega original; solo se admite su anulación.' USING ERRCODE = '23514';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM usuarios WHERE id = NEW.anulado_por AND rol::text = 'CONTADOR' AND activo AND deleted_at IS NULL) THEN
            RAISE EXCEPTION 'La anulación de un desembolso corresponde a un contador activo.' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;
    IF NEW.anulado_en IS NOT NULL OR NEW.anulado_por IS NOT NULL OR NEW.motivo_anulacion IS NOT NULL THEN
        RAISE EXCEPTION 'El desembolso no puede nacer anulado.' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO pedido FROM solicitud WHERE id = NEW.solicitud_id;
    IF pedido.id IS NULL OR pedido.tipo::text <> 'ADELANTO_SUELDO' OR pedido.estado::text <> 'APROBADA' OR pedido.empleado_id <> NEW.empleado_id OR pedido.monto <> NEW.monto THEN
        RAISE EXCEPTION 'El desembolso debe corresponder al monto y colaborador de un adelanto aprobado.' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_payroll_desembolso ON adelanto_desembolso;
CREATE TRIGGER trg_payroll_desembolso BEFORE INSERT OR UPDATE OR DELETE ON adelanto_desembolso FOR EACH ROW EXECUTE FUNCTION payroll_proteger_desembolso();

DROP TRIGGER IF EXISTS trg_asistencia_auditoria ON adelanto_desembolso;
CREATE TRIGGER trg_asistencia_auditoria AFTER INSERT OR UPDATE ON adelanto_desembolso FOR EACH ROW EXECUTE FUNCTION asistencia_auditar();

COMMIT;
