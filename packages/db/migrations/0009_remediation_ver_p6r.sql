-- 0009: remediation of SSC-VAL-P6-002 (VER-P6R-001, 003, 006). Bound sessions act only as
-- themselves, only in the projects their credential names, only inside one transaction.

-- ---------------------------------------------------------------- VER-P6R-006 / 003 binding
ALTER TABLE sec.session_binding ADD COLUMN xid xid8;
ALTER TABLE sec.session_binding ADD COLUMN project_ids uuid[] NOT NULL DEFAULT '{}';
GRANT SELECT ON org.employee, work.project TO sscorps_definer;

CREATE OR REPLACE FUNCTION sec.current_binding() RETURNS sec.session_binding LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS
$$ SELECT * FROM sec.session_binding WHERE pid = pg_backend_pid() AND xid = pg_current_xact_id_if_assigned() $$;

CREATE OR REPLACE FUNCTION sec.bind_workload(p_cred text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE body text := split_part(p_cred, '.', 1); sig text := split_part(p_cred, '.', 2); k text; claims jsonb; want text;
        emp record; projects uuid[]; visible int;
BEGIN
  IF body = '' OR sig = '' OR split_part(p_cred, '.', 3) <> '' THEN PERFORM sec.fail('AUTH_FAILED', 'malformed workload credential'); END IF;
  SELECT key INTO k FROM sec.binding_key WHERE id = 1;
  IF k IS NULL THEN PERFORM sec.fail('AUTH_FAILED', 'binding key not configured'); END IF;
  IF rtrim(translate(encode(public.hmac(body, k, 'sha256'), 'base64'), '+/', '-_'), '=') <> sig THEN
    PERFORM sec.fail('AUTH_FAILED', 'bad workload credential signature');
  END IF;
  claims := convert_from(decode(rpad(translate(body, '-_', '+/'), ((length(body) + 3) / 4) * 4, '='), 'base64'), 'UTF8')::jsonb;
  want := CASE WHEN pg_has_role(session_user, 'sscorps_runtime', 'MEMBER') THEN 'worker'
               WHEN pg_has_role(session_user, 'sscorps_verifier', 'MEMBER') THEN 'verifier' END;
  IF want IS NULL OR claims->>'kind' IS DISTINCT FROM 'workload' OR claims->>'role' IS DISTINCT FROM want
     OR jsonb_typeof(claims->'exp') IS DISTINCT FROM 'number' OR (claims->>'exp')::numeric <= extract(epoch FROM now())
     OR claims->>'tenant_id' IS NULL OR jsonb_typeof(claims->'project_ids') IS DISTINCT FROM 'array'
     OR jsonb_array_length(claims->'project_ids') NOT BETWEEN 1 AND 50 THEN
    PERFORM sec.fail('AUTH_FAILED', 'workload credential not valid for this role, expired or incomplete');
  END IF;
  -- The subject must be an active AI employee whose role class fits the credential role.
  SELECT role_class, status INTO emp FROM org.employee WHERE id = claims->>'sub';
  IF NOT FOUND OR emp.status <> 'active'
     OR (want = 'verifier' AND emp.role_class <> 'verifier')
     OR (want = 'worker' AND emp.role_class NOT IN ('maker', 'senior_reviewer', 'lead')) THEN
    PERFORM sec.fail('AUTH_FAILED', 'credential subject is not an active employee in this role');
  END IF;
  SELECT array_agg(value::uuid) INTO projects FROM jsonb_array_elements_text(claims->'project_ids');
  INSERT INTO sec.session_binding (pid, tx_start, xid, tenant_id, actor_id, project_ids)
  VALUES (pg_backend_pid(), now(), pg_current_xact_id(), (claims->>'tenant_id')::uuid, claims->>'sub', projects)
  ON CONFLICT (pid) DO UPDATE SET tx_start = EXCLUDED.tx_start, xid = EXCLUDED.xid, tenant_id = EXCLUDED.tenant_id,
    actor_id = EXCLUDED.actor_id, project_ids = EXCLUDED.project_ids;
  -- Every named project must belong to the credential's tenant (RLS now scopes to the binding).
  SELECT count(*) INTO visible FROM work.project WHERE id = ANY (projects);
  IF visible <> cardinality(projects) THEN PERFORM sec.fail('AUTH_FAILED', 'credential names a project outside its tenant'); END IF;
  RETURN claims->>'sub';
END $$;

-- Bound sessions get the projects of their credential; the process cannot widen or change them.
CREATE OR REPLACE FUNCTION sec.project_ids() RETURNS uuid[] LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$ SELECT CASE WHEN sec.is_bound_session() THEN coalesce((sec.current_binding()).project_ids, '{}'::uuid[])
               WHEN coalesce(current_setting('app.project_ids', true), '') = '' THEN NULL
               ELSE string_to_array(current_setting('app.project_ids', true), ',')::uuid[] END $$;

-- ---------------------------------------------------------------- VER-P6R-001 writes carry the bound actor
CREATE FUNCTION sec.guard_bound_write() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE actor text := sec.actor_id();
BEGIN
  IF NOT sec.is_bound_session() THEN RETURN coalesce(NEW, OLD); END IF;
  IF TG_TABLE_NAME = 'verification_record' THEN
    IF TG_OP <> 'INSERT' OR NEW.verifier_id IS DISTINCT FROM actor OR NOT EXISTS (
         SELECT 1 FROM work.task t WHERE t.id = NEW.task_id AND t.verifier_id = actor AND t.state = 'IN_VERIFICATION'
           AND t.artifact_digest = NEW.artifact_digest) THEN
      PERFORM sec.fail('DENIED', 'a verifier records only its own verdict on its assigned task');
    END IF;
  ELSIF TG_TABLE_NAME = 'checkpoint' THEN
    IF TG_OP <> 'INSERT' OR NOT EXISTS (
         SELECT 1 FROM exec.attempt a WHERE a.id = NEW.attempt_id AND a.task_id = NEW.task_id AND a.employee_id = actor
           AND a.status = 'ACTIVE' AND a.lease_expires_at > now()) THEN
      PERFORM sec.fail('DENIED', 'checkpoints are written only under the writer''s own active lease');
    END IF;
  ELSIF TG_TABLE_NAME = 'runtime_memory' THEN
    IF (TG_OP IN ('INSERT', 'UPDATE') AND NEW.employee_id IS DISTINCT FROM actor)
       OR (TG_OP IN ('UPDATE', 'DELETE') AND OLD.employee_id IS DISTINCT FROM actor) THEN
      PERFORM sec.fail('DENIED', 'an employee writes only its own memory');
    END IF;
  END IF;
  RETURN coalesce(NEW, OLD);
END $$;
ALTER FUNCTION sec.guard_bound_write() OWNER TO sscorps_definer;
REVOKE ALL ON FUNCTION sec.guard_bound_write() FROM PUBLIC;
CREATE TRIGGER guard_bound_write BEFORE INSERT OR UPDATE OR DELETE ON assurance.verification_record
  FOR EACH ROW EXECUTE FUNCTION sec.guard_bound_write();
CREATE TRIGGER guard_bound_write BEFORE INSERT OR UPDATE OR DELETE ON exec.checkpoint
  FOR EACH ROW EXECUTE FUNCTION sec.guard_bound_write();
CREATE TRIGGER guard_bound_write BEFORE INSERT OR UPDATE OR DELETE ON knowledge.runtime_memory
  FOR EACH ROW EXECUTE FUNCTION sec.guard_bound_write();

-- ---------------------------------------------------------------- VER-P6R-001 dispatch needs the ASSIGNED verifier's pass
CREATE OR REPLACE FUNCTION exec.begin_dispatch(p_effect uuid) RETURNS exec.side_effect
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
                 AND v.overall = 'pass' AND v.verifier_id = t.verifier_id
                 AND v.verifier_id NOT IN (coalesce(t.maker_id, ''), coalesce(t.senior_reviewer_id, ''))) THEN
    PERFORM sec.fail('GATE_RECHECK_FAILED', 'no passing independent verification on digest');
  END IF;
  FOREACH v_office IN ARRAY t.required_offices LOOP
    IF NOT EXISTS (SELECT 1 FROM assurance.gate_record g WHERE g.subject_id = t.id AND g.subject_digest = art.digest
                   AND g.gate_kind = 'assurance_clearance' AND g.office = v_office AND g.decision = 'approved') THEN
      PERFORM sec.fail('GATE_RECHECK_FAILED', 'missing ' || v_office || ' clearance on digest');
    END IF;
  END LOOP;
  -- VER-P6-001: the tier of the effect actually recorded decides; unregistered types are Tier 4 (fail closed).
  IF (t.requires_tier4 OR sec.effect_tier(e.effect_type) >= 4) AND NOT EXISTS (SELECT 1 FROM assurance.gate_record g WHERE g.subject_id = t.id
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

-- ---------------------------------------------------------------- VER-P6R-007 gateway claims a key before calling the provider
GRANT UPDATE (result, result_digest), DELETE ON exec.idempotency_key TO sscorps_gateway;
