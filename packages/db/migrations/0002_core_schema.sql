-- 0002: core Company OS schema (SSC-ARC-004 §2–4). MVP subset; columns follow the data architecture.
-- Isolation: every tenant table has ENABLE + FORCE RLS keyed on UUID tenant_id/project_id (§3).
-- Privileged functions are owned by the non-login role sscorps_definer (B5-12), never by a superuser.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sscorps_definer') THEN
    CREATE ROLE sscorps_definer NOLOGIN;
  END IF;
  ALTER ROLE sscorps_definer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
END $$;

-- ---------------------------------------------------------------- scope helpers
-- Session context (SSC-ARC-004 §3.3), always set with SET LOCAL from a verified session or token:
--   app.tenant_id, app.project_ids (comma-separated UUIDs), app.actor_id, app.actor_kind (human|employee|system),
--   app.actor_role, app.department_id, app.clearance, app.step_up_at (humans only).
CREATE SCHEMA IF NOT EXISTS sec;
REVOKE ALL ON SCHEMA sec FROM PUBLIC;

CREATE FUNCTION sec.tenant_id() RETURNS uuid LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;
CREATE FUNCTION sec.project_ids() RETURNS uuid[] LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$ SELECT CASE WHEN coalesce(current_setting('app.project_ids', true), '') = '' THEN NULL
              ELSE string_to_array(current_setting('app.project_ids', true), ',')::uuid[] END $$;
CREATE FUNCTION sec.actor_kind() RETURNS text LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$ SELECT nullif(current_setting('app.actor_kind', true), '') $$;
CREATE FUNCTION sec.actor_id() RETURNS text LANGUAGE sql STABLE SET search_path = pg_catalog AS
$$ SELECT nullif(current_setting('app.actor_id', true), '') $$;
-- Fresh step-up: a human session that re-authenticated within the last 5 minutes (SSC-ARC-003 §4, B5-18).
CREATE FUNCTION sec.has_fresh_step_up() RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, sec AS
$$ SELECT coalesce(sec.actor_kind() = 'human'
     AND nullif(current_setting('app.step_up_at', true), '') IS NOT NULL
     AND now() - current_setting('app.step_up_at', true)::timestamptz BETWEEN interval '0' AND interval '5 minutes', false) $$;
-- Row visible when tenant matches and (no project scope set, or project is in scope). Missing tenant ⇒ no rows.
CREATE FUNCTION sec.in_scope(t uuid, p uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, sec AS
$$ SELECT coalesce(t = sec.tenant_id() AND (sec.project_ids() IS NULL OR p IS NULL OR p = ANY (sec.project_ids())), false) $$;

-- ---------------------------------------------------------------- org (operator-wide registry)
CREATE TABLE org.department (
  id text PRIMARY KEY,
  name text NOT NULL,
  lead_employee_id text
);
CREATE TABLE org.employee (
  id text PRIMARY KEY,
  department_id text NOT NULL REFERENCES org.department(id),
  title text NOT NULL,
  role_class text NOT NULL CHECK (role_class IN ('executive','lead','maker','senior_reviewer','verifier')),
  spec_version int NOT NULL DEFAULT 1 CHECK (spec_version >= 1),
  ai_tier int NOT NULL DEFAULT 1 CHECK (ai_tier BETWEEN 0 AND 3),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','retired'))
);
-- Emergency stop / pause switches (SSC-ARC-001 §17; lifting a global stop is human_ceo only — enforced by PDP).
CREATE TABLE org.runtime_control (
  scope text NOT NULL CHECK (scope IN ('global','employee','integration','project')),
  scope_id text NOT NULL DEFAULT '*',
  stopped boolean NOT NULL,
  changed_by text NOT NULL,
  reason text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, scope_id)
);

-- ---------------------------------------------------------------- work
CREATE TABLE work.tenant (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('internal','client')),
  tenant_id uuid GENERATED ALWAYS AS (id) STORED
);
CREATE TABLE work.project (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES work.tenant(id),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived','erasing')),
  project_id uuid GENERATED ALWAYS AS (id) STORED
);
CREATE TABLE work.directive (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES work.project(id),
  objective text NOT NULL CHECK (length(objective) BETWEEN 1 AND 4000),
  budget_ceiling numeric(12,4) NOT NULL CHECK (budget_ceiling >= 0),
  created_by text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','planned','completed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE work.task (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES work.project(id),
  directive_id uuid NOT NULL REFERENCES work.directive(id),
  department_id text NOT NULL REFERENCES org.department(id),
  title text NOT NULL,
  spec jsonb NOT NULL DEFAULT '{}',
  state text NOT NULL DEFAULT 'PLANNED' CHECK (state IN ('PLANNED','READY','RUNNING','WAITING_DEPENDENCY','WAITING_APPROVAL','PAUSED','SUBMITTED','IN_REVIEW','IN_VERIFICATION','AWAITING_HUMAN','EXECUTING_EFFECTS','RECONCILING','ON_HOLD','FAILED','COMPLETED','CANCELLED')),
  paused_by_kind text CHECK (paused_by_kind IN ('human','employee','system')),
  paused_by_id text,
  pre_pause_state text,
  maker_id text REFERENCES org.employee(id),
  senior_reviewer_id text REFERENCES org.employee(id),
  verifier_id text REFERENCES org.employee(id),
  requires_tier4 boolean NOT NULL DEFAULT false,
  required_offices text[] NOT NULL DEFAULT '{}',
  depends_on uuid[] NOT NULL DEFAULT '{}',
  attempts int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 10),
  effects_dispatched boolean NOT NULL DEFAULT false,
  artifact_digest text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Separation of duties in the database (SSC-ARC-004 §3.5).
  CONSTRAINT verifier_independent CHECK (verifier_id IS NULL OR (verifier_id IS DISTINCT FROM maker_id AND verifier_id IS DISTINCT FROM senior_reviewer_id)),
  CONSTRAINT reviewer_not_maker CHECK (senior_reviewer_id IS NULL OR senior_reviewer_id IS DISTINCT FROM maker_id),
  CONSTRAINT offices_known CHECK (required_offices <@ ARRAY['CISO','CLO','CQO']::text[])
);
CREATE INDEX task_ready_idx ON work.task (state, department_id) WHERE state IN ('READY','RUNNING','EXECUTING_EFFECTS');
CREATE TABLE work.artifact (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  task_id uuid NOT NULL REFERENCES work.task(id),
  version int NOT NULL,
  digest text NOT NULL CHECK (digest ~ '^sha256:[0-9a-f]{64}$'),
  content jsonb NOT NULL,
  claims jsonb NOT NULL DEFAULT '[]',
  proposed_effects jsonb NOT NULL DEFAULT '[]',
  open_risks jsonb NOT NULL DEFAULT '[]',
  untested_scope jsonb NOT NULL DEFAULT '[]',
  submitted_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (task_id, version),
  UNIQUE (task_id, digest)
);

-- ---------------------------------------------------------------- exec (durable engine)
CREATE TABLE exec.attempt (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  task_id uuid NOT NULL REFERENCES work.task(id),
  employee_id text NOT NULL REFERENCES org.employee(id),
  spec_version int NOT NULL,
  lease_owner text NOT NULL,
  lease_expires_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUBMITTED','ABANDONED','FAILED','CANCELLED')),
  error_code text,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE UNIQUE INDEX one_active_attempt ON exec.attempt (task_id) WHERE status = 'ACTIVE';
CREATE TABLE exec.checkpoint (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  task_id uuid NOT NULL REFERENCES work.task(id),
  attempt_id uuid NOT NULL REFERENCES exec.attempt(id),
  step_seq int NOT NULL CHECK (step_seq >= 0),
  state_json jsonb NOT NULL,
  state_schema_version text NOT NULL,
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (task_id, step_seq)
);
-- Hash-chained, insert-only event log (§4.1). prev_hash/hash are computed by trigger, never by the writer.
CREATE TABLE exec.events (
  id bigserial PRIMARY KEY,
  event_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  tenant_id uuid NOT NULL,
  project_id uuid,
  stream_id uuid NOT NULL,
  seq int NOT NULL,
  event_type text NOT NULL,
  actor_kind text NOT NULL CHECK (actor_kind IN ('human','employee','system')),
  actor_id text NOT NULL,
  -- 'telemetry' = recorded by the platform; 'claim' = reported by an AI (shown separately, SSC-ARC-001 §15).
  source text NOT NULL CHECK (source IN ('telemetry','claim')),
  payload jsonb NOT NULL,
  prev_hash text NOT NULL,
  hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (stream_id, seq)
);
CREATE TABLE exec.idempotency_key (
  tenant_id uuid NOT NULL,
  project_id uuid,
  scope text NOT NULL,
  key text NOT NULL CHECK (length(key) BETWEEN 8 AND 200),
  result_digest text NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, scope, key)
);
CREATE TABLE exec.side_effect (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  task_id uuid NOT NULL REFERENCES work.task(id),
  attempt_id uuid NOT NULL REFERENCES exec.attempt(id),
  effect_type text NOT NULL,
  target text NOT NULL,
  payload jsonb NOT NULL,
  payload_digest text NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  -- Single ledger status set (B5-02). COMPENSATED is set only by a separately approved compensation task.
  status text NOT NULL DEFAULT 'INTENT_RECORDED' CHECK (status IN ('INTENT_RECORDED','DISPATCHED','COMMITTED','FAILED','UNKNOWN','CANCELLED_BEFORE_COMMIT','COMPENSATED')),
  dispatched_digest text,
  external_ref text,
  resolved_by text,
  resolution_evidence text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE exec.outbox (
  seq bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL,
  project_id uuid,
  topic text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- assurance
CREATE TABLE assurance.review (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  task_id uuid NOT NULL REFERENCES work.task(id),
  artifact_digest text NOT NULL,
  reviewer_id text NOT NULL REFERENCES org.employee(id),
  decision text NOT NULL CHECK (decision IN ('pass','changes_requested')),
  findings jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE assurance.verification_record (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  task_id uuid NOT NULL REFERENCES work.task(id),
  artifact_digest text NOT NULL,
  verifier_id text NOT NULL REFERENCES org.employee(id),
  per_claim jsonb NOT NULL,
  overall text NOT NULL CHECK (overall IN ('pass','fail')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE assurance.gate_record (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  gate_kind text NOT NULL CHECK (gate_kind IN ('executive_signoff','assurance_clearance','human_approval','counsel_attestation')),
  subject_type text NOT NULL,
  subject_id uuid NOT NULL,
  subject_digest text NOT NULL,
  office text CHECK (office IN ('CISO','CLO','CQO')),
  maker_id text NOT NULL,
  decided_by text NOT NULL,
  decided_by_kind text NOT NULL CHECK (decided_by_kind IN ('human','employee')),
  decision text NOT NULL CHECK (decision IN ('approved','rejected','changes_requested')),
  step_up_at timestamptz,
  counsel_reference text,
  decided_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT maker_is_not_decider CHECK (decided_by <> maker_id),
  CONSTRAINT human_gates_are_human CHECK (gate_kind NOT IN ('human_approval','counsel_attestation') OR (decided_by_kind = 'human' AND step_up_at IS NOT NULL)),
  CONSTRAINT clearance_has_office CHECK (gate_kind <> 'assurance_clearance' OR office IS NOT NULL)
);
CREATE TABLE assurance.approval_request (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  task_id uuid NOT NULL REFERENCES work.task(id),
  kind text NOT NULL CHECK (kind IN ('human_approval','budget','scope','tool')),
  subject_digest text NOT NULL,
  tier int NOT NULL CHECK (tier BETWEEN 1 AND 4),
  summary text NOT NULL,
  requested_by text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','changes_requested','superseded')),
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE assurance.hold (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  hold_type text NOT NULL CHECK (hold_type IN ('security','legal','quality')),
  subject_type text NOT NULL CHECK (subject_type IN ('task','project')),
  subject_id uuid NOT NULL,
  placed_by_office text NOT NULL CHECK (placed_by_office IN ('CISO','CLO','CQO','HUMAN_CEO')),
  placed_by text NOT NULL,
  reason text NOT NULL,
  placed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  released_at timestamptz,
  released_by text,
  released_by_kind text CHECK (released_by_kind = 'human'),
  CONSTRAINT release_complete CHECK ((released_at IS NULL) = (released_by IS NULL) AND (released_at IS NULL) = (released_by_kind IS NULL))
);
CREATE TABLE assurance.hold_task (
  hold_id uuid NOT NULL REFERENCES assurance.hold(id),
  task_id uuid NOT NULL REFERENCES work.task(id),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  pre_hold_state text NOT NULL CHECK (pre_hold_state NOT IN ('ON_HOLD','COMPLETED','CANCELLED')),
  placed_at timestamptz NOT NULL,
  PRIMARY KEY (hold_id, task_id)
);

-- ---------------------------------------------------------------- finops, knowledge, audit
CREATE TABLE finops.budget (
  tenant_id uuid NOT NULL,
  project_id uuid PRIMARY KEY REFERENCES work.project(id),
  ceiling numeric(12,4) NOT NULL CHECK (ceiling >= 0),
  spent numeric(12,4) NOT NULL DEFAULT 0 CHECK (spent >= 0)
);
CREATE TABLE finops.usage_record (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  task_id uuid REFERENCES work.task(id),
  employee_id text NOT NULL,
  model_id text NOT NULL,
  input_tokens int NOT NULL CHECK (input_tokens >= 0),
  output_tokens int NOT NULL CHECK (output_tokens >= 0),
  cost numeric(12,6) NOT NULL CHECK (cost >= 0),
  latency_ms int NOT NULL CHECK (latency_ms >= 0),
  source text NOT NULL DEFAULT 'provider_reported' CHECK (source = 'provider_reported'),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Bounded, non-authoritative runtime memory behind MemoryAdapter (ADR: Mem0-style, never task state).
CREATE TABLE knowledge.runtime_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  employee_id text NOT NULL,
  content text NOT NULL CHECK (length(content) <= 4000),
  embedding vector(64) NOT NULL,
  source_task_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE audit.audit_event (
  id bigserial PRIMARY KEY,
  tenant_id uuid,
  project_id uuid,
  actor_kind text NOT NULL CHECK (actor_kind IN ('human','employee','system')),
  actor_id text NOT NULL,
  action text NOT NULL,
  subject_type text NOT NULL,
  subject_id text NOT NULL,
  decision text,
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- immutability and hash chain
CREATE FUNCTION sec.forbid_mutation() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS
$$ BEGIN RAISE EXCEPTION 'INTEGRITY_FAILURE: % is insert-only', TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME; END $$;
CREATE TRIGGER events_insert_only BEFORE UPDATE OR DELETE ON exec.events FOR EACH ROW EXECUTE FUNCTION sec.forbid_mutation();
CREATE TRIGGER audit_insert_only BEFORE UPDATE OR DELETE ON audit.audit_event FOR EACH ROW EXECUTE FUNCTION sec.forbid_mutation();
CREATE TRIGGER gate_insert_only BEFORE UPDATE OR DELETE ON assurance.gate_record FOR EACH ROW EXECUTE FUNCTION sec.forbid_mutation();
CREATE TRIGGER verification_insert_only BEFORE UPDATE OR DELETE ON assurance.verification_record FOR EACH ROW EXECUTE FUNCTION sec.forbid_mutation();
CREATE TRIGGER review_insert_only BEFORE UPDATE OR DELETE ON assurance.review FOR EACH ROW EXECUTE FUNCTION sec.forbid_mutation();
CREATE TRIGGER checkpoint_insert_only BEFORE UPDATE OR DELETE ON exec.checkpoint FOR EACH ROW EXECUTE FUNCTION sec.forbid_mutation();

-- seq, prev_hash and hash are always computed here; writer-supplied values are overwritten.
CREATE FUNCTION exec.chain_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, exec AS
$$
DECLARE last_hash text; last_seq int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.stream_id::text, 0));
  SELECT e.hash, e.seq INTO last_hash, last_seq FROM exec.events e WHERE e.stream_id = NEW.stream_id ORDER BY e.seq DESC LIMIT 1;
  NEW.seq := coalesce(last_seq, 0) + 1;
  NEW.prev_hash := coalesce(last_hash, repeat('0', 64));
  NEW.created_at := now();
  NEW.hash := encode(sha256(convert_to(NEW.prev_hash || NEW.event_type || NEW.actor_kind || NEW.actor_id || NEW.source || NEW.payload::text, 'UTF8')), 'hex');
  RETURN NEW;
END $$;
CREATE TRIGGER events_chain BEFORE INSERT ON exec.events FOR EACH ROW EXECUTE FUNCTION exec.chain_event();

-- Verify a stream's chain; returns the first broken seq or NULL when intact.
CREATE FUNCTION exec.verify_stream(p_stream uuid) RETURNS int LANGUAGE plpgsql STABLE SET search_path = pg_catalog, exec AS
$$
DECLARE r record; expected_prev text := repeat('0', 64);
BEGIN
  FOR r IN SELECT * FROM exec.events WHERE stream_id = p_stream ORDER BY seq LOOP
    IF r.prev_hash <> expected_prev OR r.hash <> encode(sha256(convert_to(r.prev_hash || r.event_type || r.actor_kind || r.actor_id || r.source || r.payload::text, 'UTF8')), 'hex') THEN
      RETURN r.seq;
    END IF;
    expected_prev := r.hash;
  END LOOP;
  RETURN NULL;
END $$;

-- ---------------------------------------------------------------- RLS
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['work.tenant','work.project','work.directive','work.task','work.artifact',
    'exec.attempt','exec.checkpoint','exec.events','exec.idempotency_key','exec.side_effect','exec.outbox',
    'assurance.review','assurance.verification_record','assurance.gate_record','assurance.approval_request',
    'assurance.hold','assurance.hold_task','finops.budget','finops.usage_record','knowledge.runtime_memory'] LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scope ON %s USING (sec.in_scope(tenant_id, %s)) WITH CHECK (sec.in_scope(tenant_id, %s))', t,
      CASE WHEN t = 'work.tenant' THEN 'NULL' ELSE 'project_id' END,
      CASE WHEN t = 'work.tenant' THEN 'NULL' ELSE 'project_id' END);
  END LOOP;
END $$;
-- Audit rows may be operator-wide (tenant_id NULL); readers still see only their tenant's rows.
ALTER TABLE audit.audit_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit.audit_event FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_read ON audit.audit_event FOR SELECT USING (tenant_id IS NULL OR sec.in_scope(tenant_id, project_id));
CREATE POLICY audit_insert ON audit.audit_event FOR INSERT WITH CHECK (tenant_id IS NULL OR sec.in_scope(tenant_id, project_id));
