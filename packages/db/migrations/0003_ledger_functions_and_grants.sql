-- 0003: side-effect ledger functions and per-role grants.
-- B5-12: every privileged function is SECURITY DEFINER owned by NOLOGIN sscorps_definer (no BYPASSRLS, so RLS
--        still applies with the caller's scope), has a pinned search_path, EXECUTE revoked from PUBLIC and is
--        granted to exactly one role.
-- B5-09: begin_dispatch re-checks every gate and marks DISPATCHED in one transaction under FOR SHARE on the
--        task; hold placement takes FOR UPDATE on the task, so a hold and a dispatch cannot interleave.
-- B5-13: per-table grants; the worker cannot write task state, assurance records or the ledger directly.
-- B5-14: human NOT_COMMITTED resolution maps to effect FAILED.  B5-18: resolution requires a human with fresh step-up.

CREATE FUNCTION sec.fail(code text, detail text) RETURNS void LANGUAGE plpgsql SET search_path = pg_catalog AS
$$ BEGIN RAISE EXCEPTION '%: %', code, detail USING ERRCODE = 'P0001'; END $$;

-- Is anything stopping work for this task? (emergency stop, active hold on task or its project)
CREATE FUNCTION sec.task_blocked(p_task uuid) RETURNS text LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM org.runtime_control rc JOIN work.task t ON t.id = p_task
                 WHERE rc.stopped AND ((rc.scope = 'global')
                    OR (rc.scope = 'project' AND rc.scope_id = t.project_id::text)
                    OR (rc.scope = 'employee' AND rc.scope_id = t.maker_id))) THEN 'EMERGENCY_STOPPED'
    WHEN EXISTS (SELECT 1 FROM assurance.hold h JOIN work.task t ON t.id = p_task
                 WHERE h.released_at IS NULL AND ((h.subject_type = 'task' AND h.subject_id = t.id)
                    OR (h.subject_type = 'project' AND h.subject_id = t.project_id))) THEN 'HELD'
  END
$$;

-- ---------------------------------------------------------------- intent (worker, while RUNNING)
CREATE FUNCTION exec.record_side_effect_intent(p_task uuid, p_attempt uuid, p_effect_type text, p_target text,
                                               p_payload jsonb, p_idempotency_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE t work.task; a exec.attempt; existing exec.side_effect; new_id uuid;
BEGIN
  SELECT * INTO t FROM work.task WHERE id = p_task FOR SHARE;
  IF NOT FOUND THEN PERFORM sec.fail('NOT_FOUND', 'task'); END IF;
  SELECT * INTO existing FROM exec.side_effect WHERE idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF existing.task_id <> p_task THEN PERFORM sec.fail('INVALID_REQUEST', 'idempotency key belongs to another task'); END IF;
    RETURN existing.id; -- IDEMPOTENT_REPLAY
  END IF;
  IF t.state <> 'RUNNING' THEN PERFORM sec.fail('INVALID_REQUEST', 'intents are recorded only while RUNNING'); END IF;
  SELECT * INTO a FROM exec.attempt WHERE id = p_attempt AND task_id = p_task;
  IF NOT FOUND OR a.status <> 'ACTIVE' OR a.lease_expires_at < now() THEN PERFORM sec.fail('LEASE_LOST', 'attempt is not the active lease'); END IF;
  IF sec.principal_kind() IS DISTINCT FROM 'employee' OR sec.principal_id() IS DISTINCT FROM a.employee_id THEN
    PERFORM sec.fail('DENIED', 'only the leasing employee may record intents');
  END IF;
  IF length(p_effect_type) > 100 OR length(p_target) > 500 OR octet_length(p_payload::text) > 65536 THEN
    PERFORM sec.fail('INVALID_REQUEST', 'effect too large');
  END IF;
  INSERT INTO exec.side_effect (tenant_id, project_id, task_id, attempt_id, effect_type, target, payload, payload_digest, idempotency_key)
  VALUES (t.tenant_id, t.project_id, p_task, p_attempt, p_effect_type, p_target, p_payload,
          'sha256:' || encode(sha256(convert_to(p_payload::text, 'UTF8')), 'hex'), p_idempotency_key)
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;

-- ---------------------------------------------------------------- dispatch re-check (gateway)
CREATE FUNCTION exec.begin_dispatch(p_effect uuid) RETURNS exec.side_effect
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE e exec.side_effect; t work.task; art work.artifact; blocked text; v_office text;
BEGIN
  SELECT * INTO e FROM exec.side_effect WHERE id = p_effect FOR UPDATE;
  IF NOT FOUND THEN PERFORM sec.fail('NOT_FOUND', 'side effect'); END IF;
  IF e.status <> 'INTENT_RECORDED' THEN PERFORM sec.fail('GATE_RECHECK_FAILED', 'effect is ' || e.status); END IF;
  SELECT * INTO t FROM work.task WHERE id = e.task_id FOR SHARE;
  IF t.state <> 'EXECUTING_EFFECTS' THEN PERFORM sec.fail('GATE_RECHECK_FAILED', 'task is ' || t.state); END IF;
  blocked := sec.task_blocked(t.id);
  IF blocked IS NOT NULL THEN PERFORM sec.fail('GATE_RECHECK_FAILED', blocked); END IF;
  SELECT * INTO art FROM work.artifact WHERE task_id = t.id AND digest = t.artifact_digest;
  IF NOT FOUND THEN PERFORM sec.fail('GATE_RECHECK_FAILED', 'no artifact for current digest'); END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(art.proposed_effects) pe
                 WHERE pe->>'idempotency_key' = e.idempotency_key AND pe->>'payload_digest' = e.payload_digest) THEN
    PERFORM sec.fail('GATE_RECHECK_FAILED', 'effect not covered by the artifact digest');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM assurance.review r WHERE r.task_id = t.id AND r.artifact_digest = art.digest
                 AND r.decision = 'pass' AND r.reviewer_id IS DISTINCT FROM t.maker_id) THEN
    PERFORM sec.fail('GATE_RECHECK_FAILED', 'no passing senior review on digest');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM assurance.verification_record v WHERE v.task_id = t.id AND v.artifact_digest = art.digest
                 AND v.overall = 'pass' AND v.verifier_id NOT IN (coalesce(t.maker_id, ''), coalesce(t.senior_reviewer_id, ''))) THEN
    PERFORM sec.fail('GATE_RECHECK_FAILED', 'no passing independent verification on digest');
  END IF;
  FOREACH v_office IN ARRAY t.required_offices LOOP
    IF NOT EXISTS (SELECT 1 FROM assurance.gate_record g WHERE g.subject_id = t.id AND g.subject_digest = art.digest
                   AND g.gate_kind = 'assurance_clearance' AND g.office = v_office AND g.decision = 'approved') THEN
      PERFORM sec.fail('GATE_RECHECK_FAILED', 'missing ' || v_office || ' clearance on digest');
    END IF;
  END LOOP;
  IF t.requires_tier4 AND NOT EXISTS (SELECT 1 FROM assurance.gate_record g WHERE g.subject_id = t.id
        AND g.subject_digest = art.digest AND g.gate_kind = 'human_approval' AND g.decision = 'approved') THEN
    PERFORM sec.fail('GATE_RECHECK_FAILED', 'missing Tier 4 human approval on digest');
  END IF;
  UPDATE exec.side_effect SET status = 'DISPATCHED', dispatched_digest = art.digest, updated_at = now()
   WHERE id = e.id RETURNING * INTO e;
  UPDATE work.task SET effects_dispatched = true, updated_at = now() WHERE id = t.id;
  INSERT INTO audit.audit_event (tenant_id, project_id, actor_kind, actor_id, action, subject_type, subject_id, decision, detail)
  VALUES (t.tenant_id, t.project_id, 'system', 'gateway', 'DispatchSideEffect', 'side_effect', e.id::text, 'allowed',
          jsonb_build_object('digest', art.digest, 'effect_type', e.effect_type));
  RETURN e;
END $$;

-- ---------------------------------------------------------------- result (gateway only)
CREATE FUNCTION exec.record_side_effect_result(p_effect uuid, p_outcome text, p_external_ref text)
RETURNS exec.side_effect LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE e exec.side_effect;
BEGIN
  IF p_outcome NOT IN ('COMMITTED','FAILED','UNKNOWN') THEN PERFORM sec.fail('INVALID_REQUEST', 'outcome'); END IF;
  SELECT * INTO e FROM exec.side_effect WHERE id = p_effect FOR UPDATE;
  IF NOT FOUND THEN PERFORM sec.fail('NOT_FOUND', 'side effect'); END IF;
  -- DISPATCHED → any outcome; UNKNOWN → COMMITTED/FAILED via ReconcileSideEffect.
  IF NOT (e.status = 'DISPATCHED' OR (e.status = 'UNKNOWN' AND p_outcome <> 'UNKNOWN')) THEN
    PERFORM sec.fail('INVALID_REQUEST', 'cannot record ' || p_outcome || ' for ' || e.status);
  END IF;
  UPDATE exec.side_effect SET status = p_outcome, external_ref = left(p_external_ref, 500), updated_at = now()
   WHERE id = e.id RETURNING * INTO e;
  INSERT INTO audit.audit_event (tenant_id, project_id, actor_kind, actor_id, action, subject_type, subject_id, decision)
  VALUES (e.tenant_id, e.project_id, 'system', 'gateway', 'RecordSideEffectResult', 'side_effect', e.id::text, p_outcome);
  RETURN e;
END $$;

-- ---------------------------------------------------------------- human resolution (control plane, human + step-up)
CREATE FUNCTION exec.record_side_effect_resolution(p_effect uuid, p_resolution text, p_evidence text)
RETURNS exec.side_effect LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE e exec.side_effect;
BEGIN
  IF NOT sec.has_fresh_step_up() THEN PERFORM sec.fail('DENIED', 'human principal with fresh step-up required'); END IF;
  IF p_resolution NOT IN ('COMMITTED','NOT_COMMITTED') THEN PERFORM sec.fail('INVALID_REQUEST', 'resolution'); END IF;
  IF p_evidence IS NULL OR length(p_evidence) < 10 THEN PERFORM sec.fail('INSUFFICIENT_EVIDENCE', 'evidence required'); END IF;
  SELECT * INTO e FROM exec.side_effect WHERE id = p_effect FOR UPDATE;
  IF NOT FOUND THEN PERFORM sec.fail('NOT_FOUND', 'side effect'); END IF;
  IF e.status <> 'UNKNOWN' THEN PERFORM sec.fail('INVALID_REQUEST', 'only UNKNOWN effects are resolved by humans'); END IF;
  UPDATE exec.side_effect
     SET status = CASE p_resolution WHEN 'COMMITTED' THEN 'COMMITTED' ELSE 'FAILED' END,
         resolved_by = sec.principal_id(), resolution_evidence = left(p_evidence, 2000), updated_at = now()
   WHERE id = e.id RETURNING * INTO e;
  INSERT INTO audit.audit_event (tenant_id, project_id, actor_kind, actor_id, action, subject_type, subject_id, decision, detail)
  VALUES (e.tenant_id, e.project_id, 'human', sec.principal_id(), 'ResolveSideEffect', 'side_effect', e.id::text, p_resolution,
          jsonb_build_object('evidence', left(p_evidence, 2000)));
  RETURN e;
END $$;

-- ---------------------------------------------------------------- ownership and EXECUTE
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['exec.chain_event()',
    'exec.record_side_effect_intent(uuid,uuid,text,text,jsonb,text)', 'exec.begin_dispatch(uuid)',
    'exec.record_side_effect_result(uuid,text,text)', 'exec.record_side_effect_resolution(uuid,text,text)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO sscorps_definer', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['sec.tenant_id()','sec.project_id()','sec.principal_kind()','sec.principal_id()',
    'sec.has_fresh_step_up()','sec.in_scope(uuid,uuid)','sec.forbid_mutation()','sec.fail(text,text)',
    'sec.task_blocked(uuid)','exec.verify_stream(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO sscorps_definer, sscorps_control, sscorps_runtime, sscorps_gateway, sscorps_verifier, sscorps_audit_ro', f);
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION exec.record_side_effect_intent(uuid,uuid,text,text,jsonb,text) TO sscorps_runtime;
GRANT EXECUTE ON FUNCTION exec.begin_dispatch(uuid) TO sscorps_gateway;
GRANT EXECUTE ON FUNCTION exec.record_side_effect_result(uuid,text,text) TO sscorps_gateway;
GRANT EXECUTE ON FUNCTION exec.record_side_effect_resolution(uuid,text,text) TO sscorps_control;
-- The chain trigger runs for every inserting role; triggers need no EXECUTE grant on the caller.

-- ---------------------------------------------------------------- schema usage
GRANT USAGE ON SCHEMA sec, org, work, exec, assurance, finops, knowledge, audit
  TO sscorps_definer, sscorps_control, sscorps_runtime, sscorps_gateway, sscorps_verifier, sscorps_audit_ro;

-- definer: only what the four functions touch
GRANT SELECT ON org.runtime_control, work.artifact, exec.attempt, assurance.review, assurance.verification_record,
  assurance.gate_record, assurance.hold, exec.events TO sscorps_definer;
GRANT SELECT, UPDATE (effects_dispatched, updated_at) ON work.task TO sscorps_definer;
GRANT SELECT, INSERT, UPDATE ON exec.side_effect TO sscorps_definer;
GRANT INSERT ON audit.audit_event TO sscorps_definer;
GRANT USAGE ON SEQUENCE audit.audit_event_id_seq TO sscorps_definer;

-- control plane: sole writer of task state; no ledger writes except the resolution function
GRANT SELECT, INSERT, UPDATE ON org.department, org.employee, org.runtime_control TO sscorps_control;
GRANT SELECT, INSERT, UPDATE ON work.tenant, work.project, work.directive, work.task TO sscorps_control;
GRANT SELECT, INSERT ON work.artifact TO sscorps_control;
GRANT SELECT, INSERT, UPDATE ON exec.attempt TO sscorps_control;
GRANT SELECT ON exec.checkpoint, exec.side_effect TO sscorps_control;
GRANT SELECT, INSERT ON exec.events, exec.outbox, exec.idempotency_key TO sscorps_control;
GRANT SELECT, INSERT ON assurance.review, assurance.gate_record, assurance.hold_task TO sscorps_control;
GRANT SELECT ON assurance.verification_record TO sscorps_control;
GRANT SELECT, INSERT, UPDATE ON assurance.approval_request, assurance.hold TO sscorps_control;
GRANT SELECT, INSERT, UPDATE ON finops.budget TO sscorps_control;
GRANT SELECT ON finops.usage_record, knowledge.runtime_memory TO sscorps_control;
GRANT SELECT, INSERT ON audit.audit_event TO sscorps_control;

-- worker (Z2a): reads its task, writes checkpoints/events/memory; no task-state, assurance or ledger writes
GRANT SELECT ON org.department, org.employee, org.runtime_control TO sscorps_runtime;
GRANT SELECT ON work.project, work.directive, work.task, work.artifact TO sscorps_runtime;
GRANT SELECT ON exec.attempt, exec.side_effect TO sscorps_runtime;
GRANT SELECT, INSERT ON exec.checkpoint, exec.events, exec.idempotency_key, exec.outbox TO sscorps_runtime;
GRANT SELECT, INSERT, DELETE ON knowledge.runtime_memory TO sscorps_runtime;
GRANT INSERT ON audit.audit_event TO sscorps_runtime;

-- gateway (Z2b): reads what the re-check needs, records usage and results
GRANT SELECT ON org.employee, org.runtime_control TO sscorps_gateway;
GRANT SELECT ON work.task, work.artifact, exec.attempt, exec.side_effect TO sscorps_gateway;
GRANT SELECT ON assurance.review, assurance.verification_record, assurance.gate_record, assurance.hold, assurance.hold_task TO sscorps_gateway;
GRANT SELECT, UPDATE (spent) ON finops.budget TO sscorps_gateway;
GRANT SELECT, INSERT ON finops.usage_record TO sscorps_gateway;
GRANT INSERT ON exec.events, exec.outbox TO sscorps_gateway;
GRANT INSERT ON audit.audit_event TO sscorps_gateway;

-- verifier (Z3): reads artifacts and evidence, never maker working state (no exec.checkpoint)
GRANT SELECT ON org.employee TO sscorps_verifier;
GRANT SELECT ON work.task, work.artifact, exec.events, exec.side_effect TO sscorps_verifier;
GRANT SELECT, INSERT ON assurance.verification_record TO sscorps_verifier;
GRANT INSERT ON audit.audit_event TO sscorps_verifier;

-- auditors: read everything, still RLS-bound
GRANT SELECT ON ALL TABLES IN SCHEMA org, work, exec, assurance, finops, knowledge, audit TO sscorps_audit_ro;

-- sequences for inserting roles
GRANT USAGE ON ALL SEQUENCES IN SCHEMA exec, audit TO sscorps_control, sscorps_runtime, sscorps_gateway, sscorps_verifier;
