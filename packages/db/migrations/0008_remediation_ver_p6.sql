-- 0008: remediation of SSC-VAL-P6-001 (VER-P6-001, 003, 004, 005, 006, 007, 013).

-- ---------------------------------------------------------------- VER-P6-001 effect tier registry (fail closed)
-- Changing a tier is a governance change (SSC-GOV-002): Human CEO approval and CLO/CISO review.
CREATE TABLE org.effect_type (
  effect_type text PRIMARY KEY,
  tier int NOT NULL CHECK (tier BETWEEN 0 AND 4),
  description text NOT NULL
);
INSERT INTO org.effect_type (effect_type, tier, description) VALUES
  ('repo.commit', 3, 'Commit to the project repository (local sandbox connector in the MVP)'),
  ('content.draft', 2, 'Save an internal, unpublished draft');
CREATE FUNCTION sec.effect_tier(p_type text) RETURNS int LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$ SELECT coalesce((SELECT tier FROM org.effect_type WHERE effect_type = p_type), 4) $$;
GRANT SELECT ON org.effect_type TO sscorps_definer, sscorps_control, sscorps_runtime, sscorps_gateway, sscorps_verifier, sscorps_audit_ro;
GRANT EXECUTE ON FUNCTION sec.effect_tier(text) TO sscorps_definer, sscorps_control, sscorps_runtime, sscorps_gateway, sscorps_verifier;
REVOKE ALL ON FUNCTION sec.effect_tier(text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION exec.record_side_effect_intent(p_task uuid, p_attempt uuid, p_effect_type text, p_target text,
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
  IF sec.actor_kind() IS DISTINCT FROM 'employee' OR sec.actor_id() IS DISTINCT FROM a.employee_id THEN
    PERFORM sec.fail('DENIED', 'only the leasing employee may record intents');
  END IF;
  -- VER-P6-001: only effects named in the approved plan may be recorded (type, target and payload all match).
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(t.spec->'effects', '[]'::jsonb)) pe
                 WHERE pe->>'type' = p_effect_type AND pe->>'target' = p_target AND pe->'payload' = p_payload) THEN
    PERFORM sec.fail('DENIED', 'effect is not in the approved plan');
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
                 AND v.overall = 'pass' AND v.verifier_id NOT IN (coalesce(t.maker_id, ''), coalesce(t.senior_reviewer_id, ''))) THEN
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

-- ---------------------------------------------------------------- VER-P6-003 database context bound to a verified credential
-- Worker and verifier sessions no longer choose their own tenant or actor: each transaction binds a
-- workload credential that the database verifies (HMAC-SHA256, key readable only by sscorps_definer).
-- Control plane and gateway are trusted zones that verify credentials themselves and keep using GUCs.
CREATE TABLE sec.binding_key (id int PRIMARY KEY CHECK (id = 1), key text NOT NULL CHECK (length(key) >= 32));
CREATE TABLE sec.session_binding (
  pid int PRIMARY KEY,
  tx_start timestamptz NOT NULL,
  tenant_id uuid NOT NULL,
  actor_id text NOT NULL
);
REVOKE ALL ON sec.binding_key, sec.session_binding FROM PUBLIC;
GRANT SELECT ON sec.binding_key TO sscorps_definer;
GRANT SELECT, INSERT, UPDATE ON sec.session_binding TO sscorps_definer;
GRANT USAGE ON SCHEMA public TO sscorps_definer;
GRANT EXECUTE ON FUNCTION public.hmac(text, text, text) TO sscorps_definer;

CREATE FUNCTION sec.is_bound_session() RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$ SELECT NOT coalesce((SELECT rolsuper FROM pg_roles WHERE rolname = session_user), false)
      AND (pg_has_role(session_user, 'sscorps_runtime', 'MEMBER') OR pg_has_role(session_user, 'sscorps_verifier', 'MEMBER')) $$;

CREATE FUNCTION sec.current_binding() RETURNS sec.session_binding LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS
$$ SELECT * FROM sec.session_binding WHERE pid = pg_backend_pid() AND tx_start = now() $$;

CREATE FUNCTION sec.bind_workload(p_cred text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE body text := split_part(p_cred, '.', 1); sig text := split_part(p_cred, '.', 2); k text; claims jsonb; want text;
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
  IF claims->>'kind' IS DISTINCT FROM 'workload' OR claims->>'role' IS DISTINCT FROM want
     OR (claims->>'exp')::numeric <= extract(epoch FROM now()) OR claims->>'tenant_id' IS NULL THEN
    PERFORM sec.fail('AUTH_FAILED', 'workload credential not valid for this role or expired');
  END IF;
  INSERT INTO sec.session_binding (pid, tx_start, tenant_id, actor_id)
  VALUES (pg_backend_pid(), now(), (claims->>'tenant_id')::uuid, claims->>'sub')
  ON CONFLICT (pid) DO UPDATE SET tx_start = EXCLUDED.tx_start, tenant_id = EXCLUDED.tenant_id, actor_id = EXCLUDED.actor_id;
  RETURN claims->>'sub';
END $$;
ALTER FUNCTION sec.current_binding() OWNER TO sscorps_definer;
ALTER FUNCTION sec.bind_workload(text) OWNER TO sscorps_definer;
REVOKE ALL ON FUNCTION sec.current_binding(), sec.bind_workload(text), sec.is_bound_session() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sec.current_binding(), sec.is_bound_session() TO sscorps_definer, sscorps_control, sscorps_runtime, sscorps_gateway, sscorps_verifier, sscorps_audit_ro;
GRANT EXECUTE ON FUNCTION sec.bind_workload(text) TO sscorps_runtime, sscorps_verifier;

CREATE OR REPLACE FUNCTION sec.tenant_id() RETURNS uuid LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$ SELECT CASE WHEN sec.is_bound_session() THEN (sec.current_binding()).tenant_id
               ELSE nullif(current_setting('app.tenant_id', true), '')::uuid END $$;
CREATE OR REPLACE FUNCTION sec.actor_id() RETURNS text LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$ SELECT CASE WHEN sec.is_bound_session() THEN (sec.current_binding()).actor_id
               ELSE nullif(current_setting('app.actor_id', true), '') END $$;
CREATE OR REPLACE FUNCTION sec.actor_kind() RETURNS text LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$ SELECT CASE WHEN sec.is_bound_session() THEN 'employee' ELSE nullif(current_setting('app.actor_kind', true), '') END $$;

-- VER-P6-013: claim forcing by role membership, actor from the verified binding.
CREATE OR REPLACE FUNCTION exec.chain_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, exec AS
$$
DECLARE last_hash text; last_seq int;
BEGIN
  IF sec.is_bound_session() THEN
    NEW.source := 'claim';
    NEW.actor_kind := 'employee';
    NEW.actor_id := coalesce(sec.actor_id(), 'unbound');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.stream_id::text, 0));
  SELECT e.hash, e.seq INTO last_hash, last_seq FROM exec.events e WHERE e.stream_id = NEW.stream_id ORDER BY e.seq DESC LIMIT 1;
  NEW.seq := coalesce(last_seq, 0) + 1;
  NEW.prev_hash := coalesce(last_hash, repeat('0', 64));
  NEW.created_at := now();
  NEW.hash := encode(sha256(convert_to(NEW.prev_hash || NEW.event_type || NEW.actor_kind || NEW.actor_id || NEW.source || NEW.payload::text, 'UTF8')), 'hex');
  RETURN NEW;
END $$;

-- ---------------------------------------------------------------- VER-P6-004 / VER-P6-005 grants
-- Untrusted zones cannot write audit rows, outbox rows or idempotency results.
REVOKE INSERT ON audit.audit_event FROM sscorps_runtime, sscorps_verifier;
REVOKE INSERT ON exec.idempotency_key, exec.outbox FROM sscorps_runtime;

-- ---------------------------------------------------------------- VER-P6-006 rework cycles
ALTER TABLE work.task ADD COLUMN rework_cycle int NOT NULL DEFAULT 0 CHECK (rework_cycle >= 0);
ALTER TABLE exec.checkpoint ADD COLUMN cycle int NOT NULL DEFAULT 0 CHECK (cycle >= 0);
ALTER TABLE exec.checkpoint DROP CONSTRAINT checkpoint_task_id_step_seq_key;
ALTER TABLE exec.checkpoint ADD CONSTRAINT checkpoint_task_cycle_step_key UNIQUE (task_id, cycle, step_seq);

-- ---------------------------------------------------------------- VER-P6-007 stale dispatch → UNKNOWN (control plane)
CREATE FUNCTION exec.mark_dispatch_unknown(p_effect uuid, p_older_than interval) RETURNS exec.side_effect
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE e exec.side_effect;
BEGIN
  IF p_older_than < interval '1 minute' THEN PERFORM sec.fail('INVALID_REQUEST', 'stale threshold too short'); END IF;
  SELECT * INTO e FROM exec.side_effect WHERE id = p_effect FOR UPDATE;
  IF NOT FOUND THEN PERFORM sec.fail('NOT_FOUND', 'side effect'); END IF;
  IF e.status <> 'DISPATCHED' OR e.updated_at >= now() - p_older_than THEN
    PERFORM sec.fail('INVALID_REQUEST', 'effect is not a stale dispatch');
  END IF;
  UPDATE exec.side_effect SET status = 'UNKNOWN', external_ref = 'no result recorded after dispatch', updated_at = now()
   WHERE id = e.id RETURNING * INTO e;
  INSERT INTO audit.audit_event (tenant_id, project_id, actor_kind, actor_id, action, subject_type, subject_id, decision)
  VALUES (e.tenant_id, e.project_id, 'system', 'control-plane', 'MarkDispatchUnknown', 'side_effect', e.id::text, 'UNKNOWN');
  RETURN e;
END $$;
ALTER FUNCTION exec.mark_dispatch_unknown(uuid, interval) OWNER TO sscorps_definer;
REVOKE ALL ON FUNCTION exec.mark_dispatch_unknown(uuid, interval) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION exec.mark_dispatch_unknown(uuid, interval) TO sscorps_control;

-- ---------------------------------------------------------------- VER-P6-013 tenant-scoped emergency stops
-- VER-P6R-005: never lift an active stop by migrating. Stops cannot be assigned to a tenant safely.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM org.runtime_control WHERE stopped) THEN
    RAISE EXCEPTION 'active emergency stops exist; lift or record them before migrating (fail closed)';
  END IF;
END $$;
DELETE FROM org.runtime_control;
ALTER TABLE org.runtime_control ADD COLUMN tenant_id uuid NOT NULL;
ALTER TABLE org.runtime_control DROP CONSTRAINT runtime_control_pkey;
ALTER TABLE org.runtime_control ADD PRIMARY KEY (tenant_id, scope, scope_id);
ALTER TABLE org.runtime_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE org.runtime_control FORCE ROW LEVEL SECURITY;
CREATE POLICY scope ON org.runtime_control USING (sec.in_scope(tenant_id, NULL)) WITH CHECK (sec.in_scope(tenant_id, NULL));
