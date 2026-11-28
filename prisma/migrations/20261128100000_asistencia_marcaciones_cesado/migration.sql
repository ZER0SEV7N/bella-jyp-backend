-- Migración: admitir marcaciones de un colaborador cesado dentro de su vínculo (ASI-F6).
--
-- Contexto:
--  * La rama de `asistencia_marcacion` de `asistencia_proteger_fuentes()` exigía
--    `deleted_at IS NULL`. Al cesar se llena `deleted_at`, así que el trigger rechazaba
--    marcaciones de días anteriores al cese aunque el vínculo cubriera esos días.
--  * Se conserva el criterio D3: `fecha_cese` es el último día trabajado y la marca
--    debe caer entre `fecha_inicio` y `fecha_cese` (o no tener cese).
--  * Solo se reemplaza la función. No se eliminan índices parciales como
--    `uq_novedad_dso_aprobada` ni `uq_contrato_vigente`.

BEGIN;

CREATE OR REPLACE FUNCTION asistencia_proteger_fuentes() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE datos jsonb; anterior jsonb; emp uuid; mes text; desde text; fila record;
BEGIN
    IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'ASISTENCIA_BLOQUEADA: las fuentes no se borran físicamente.' USING ERRCODE = '23514'; END IF;
    datos := to_jsonb(NEW);
    IF TG_OP = 'UPDATE' THEN anterior := to_jsonb(OLD); END IF;
    emp := (datos->>'empleado_id')::uuid;
    IF TG_TABLE_NAME = 'asistencia_marcacion' THEN
        IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'ASISTENCIA_BLOQUEADA: registre una decisión para corregir la marca original.' USING ERRCODE = '23514'; END IF;
        IF NOT EXISTS (SELECT 1 FROM empleados WHERE id = emp AND fecha_inicio IS NOT NULL
            AND ((datos->>'fecha_hora')::timestamptz AT TIME ZONE 'America/Lima')::date >= fecha_inicio
            AND (fecha_cese IS NULL OR ((datos->>'fecha_hora')::timestamptz AT TIME ZONE 'America/Lima')::date <= fecha_cese)) THEN
            RAISE EXCEPTION 'ASISTENCIA_BLOQUEADA: la marca está fuera del vínculo laboral.' USING ERRCODE = '23514';
        END IF;
        mes := to_char((datos->>'fecha_hora')::timestamptz AT TIME ZONE 'America/Lima', 'YYYY-MM');
        PERFORM asistencia_invalidar(emp, mes);
    ELSIF TG_TABLE_NAME = 'asistencia_decision' THEN
        IF TG_OP = 'UPDATE' AND (NEW.empleado_id <> OLD.empleado_id OR NEW.fecha <> OLD.fecha OR NEW.tipo <> OLD.tipo) THEN
            RAISE EXCEPTION 'ASISTENCIA_BLOQUEADA: una decisión no puede trasladarse a otro día o colaborador.' USING ERRCODE = '23514';
        END IF;
        PERFORM asistencia_invalidar(emp, substr(datos->>'fecha', 1, 7));
    ELSIF TG_TABLE_NAME = 'solicitud' THEN
        IF datos->>'tipo' NOT IN ('VACACIONES','LICENCIA_MEDICA','PERMISO','JUSTIFICACION_ASISTENCIA') THEN RETURN NEW; END IF;
        IF TG_OP = 'UPDATE' AND (anterior - ARRAY['observacion','responsable_id','updated_at','fecha_limite','sustento_url','sustento_nombre']) = (datos - ARRAY['observacion','responsable_id','updated_at','fecha_limite','sustento_url','sustento_nombre']) THEN RETURN NEW; END IF;
        IF datos->>'fecha_inicio' IS NULL OR datos->>'fecha_fin' IS NULL THEN
            IF datos->>'estado' = 'APROBADA' THEN RAISE EXCEPTION 'La solicitud de asistencia aprobada requiere ambas fechas.' USING ERRCODE = '23514'; END IF;
            RETURN NEW;
        END IF;
        IF (datos->>'fecha_fin')::date - (datos->>'fecha_inicio')::date > 366 THEN RAISE EXCEPTION 'El intervalo excede el alcance de un año.' USING ERRCODE = '23514'; END IF;
        FOR fila IN SELECT DISTINCT to_char(d, 'YYYY-MM') AS periodo FROM generate_series((datos->>'fecha_inicio')::date, (datos->>'fecha_fin')::date, interval '1 day') d ORDER BY 1 LOOP
            PERFORM asistencia_invalidar(emp, fila.periodo);
        END LOOP;
        IF TG_OP = 'UPDATE' AND anterior->>'fecha_inicio' IS NOT NULL AND anterior->>'fecha_fin' IS NOT NULL THEN
            FOR fila IN SELECT DISTINCT to_char(d, 'YYYY-MM') AS periodo FROM generate_series((anterior->>'fecha_inicio')::date, (anterior->>'fecha_fin')::date, interval '1 day') d ORDER BY 1 LOOP
                PERFORM asistencia_invalidar((anterior->>'empleado_id')::uuid, fila.periodo);
            END LOOP;
        END IF;
    ELSIF TG_TABLE_NAME = 'asistencia_jornada' THEN
        IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'La asignación histórica se conserva; registre otra vigencia.' USING ERRCODE = '23514'; END IF;
        PERFORM pg_advisory_xact_lock(hashtextextended('asistencia:' || emp::text, 0));
        FOR fila IN SELECT periodo FROM incidencias_mes WHERE empleado_id = emp AND periodo >= substr(datos->>'desde', 1, 7)
            UNION SELECT periodo FROM historial_planillas WHERE empleado_id = emp AND periodo >= substr(datos->>'desde', 1, 7) ORDER BY periodo LOOP
            PERFORM asistencia_invalidar(emp, fila.periodo);
        END LOOP;
    ELSIF TG_TABLE_NAME = 'asistencia_calendario' THEN
        IF TG_OP = 'UPDATE' AND NEW.fecha <> OLD.fecha THEN RAISE EXCEPTION 'No se puede trasladar un descanso a otra fecha.' USING ERRCODE = '23514'; END IF;
        mes := substr(datos->>'fecha', 1, 7);
        FOR fila IN SELECT empleado_id FROM incidencias_mes WHERE periodo = mes UNION SELECT empleado_id FROM historial_planillas WHERE periodo = mes ORDER BY empleado_id LOOP
            PERFORM asistencia_invalidar(fila.empleado_id, mes);
        END LOOP;
    END IF;
    RETURN NEW;
END $$;

COMMIT;
