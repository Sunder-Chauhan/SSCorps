-- 0011: tamper-evident audit log and a stronger event chain (VER-P8-CISO-003, VER-P8-CISO-005, PILOT-003).
--
-- Both chains now use a keyed hash (HMAC-SHA-256) over an unambiguous JSON array of every field, including
-- tenant, project, sequence and time. The key sits in sec.chain_key, readable only by sscorps_definer, so no
-- application role (control, gateway, runtime, verifier) can compute a valid hash for a forged or moved row.
-- The audit log also records the database role that wrote each row (session_user), set by the database:
-- a row that claims a human actor but was written by sscorps_gateway is visible as such.
-- Residual (documented, not hidden): the database owner can read the key and re-chain. Detecting that needs
-- the chain head anchored outside the database (`sscorps audit verify` prints it for the operator to record).

CREATE TABLE sec.chain_key (id int PRIMARY KEY CHECK (id = 1), key bytea NOT NULL CHECK (length(key) >= 32));
INSERT INTO sec.chain_key VALUES (1, gen_random_bytes(32));
REVOKE ALL ON sec.chain_key FROM PUBLIC;
GRANT SELECT ON sec.chain_key TO sscorps_definer;

GRANT EXECUTE ON FUNCTION public.hmac(bytea, bytea, text) TO sscorps_definer;  -- only this overload (as 0008)

-- Hash helper: HMAC over the JSON text of the fields (JSON arrays are self-delimiting).
CREATE FUNCTION sec.chain_hmac(p_fields jsonb) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT encode(hmac(convert_to(p_fields::text, 'UTF8'), (SELECT key FROM sec.chain_key WHERE id = 1), 'sha256'), 'hex') $$;
ALTER FUNCTION sec.chain_hmac(jsonb) OWNER TO sscorps_definer;
REVOKE ALL ON FUNCTION sec.chain_hmac(jsonb) FROM PUBLIC;

-- ------------------------------------------------------------------ audit log chain
ALTER TABLE audit.audit_event
  ADD COLUMN writer_role text,
  ADD COLUMN seq bigint UNIQUE,
  ADD COLUMN prev_hash text,
  ADD COLUMN hash text;

-- One chain across the whole log. Its head lives in a table without RLS so the trigger sees the true head
-- whatever the writer's scope; the row lock serialises appends.
CREATE TABLE sec.audit_head (id int PRIMARY KEY CHECK (id = 1), seq bigint NOT NULL, hash text NOT NULL);
INSERT INTO sec.audit_head VALUES (1, 0, repeat('0', 64));
REVOKE ALL ON sec.audit_head FROM PUBLIC;
GRANT SELECT, UPDATE ON sec.audit_head TO sscorps_definer;

CREATE FUNCTION audit.audit_fields(a audit.audit_event) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS
$$ SELECT jsonb_build_array(a.prev_hash, a.seq, a.tenant_id, a.project_id, (extract(epoch FROM a.created_at) * 1000000)::bigint,
     a.writer_role, a.actor_kind, a.actor_id, a.action, a.subject_type, a.subject_id, a.decision, a.detail) $$;

GRANT EXECUTE ON FUNCTION audit.audit_fields(audit.audit_event) TO sscorps_definer;

CREATE FUNCTION audit.chain_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE h sec.audit_head;
BEGIN
  SELECT * INTO h FROM sec.audit_head WHERE id = 1 FOR UPDATE;
  NEW.writer_role := session_user;   -- the login role, whatever the writer supplied
  NEW.created_at := clock_timestamp();
  NEW.seq := h.seq + 1;
  NEW.prev_hash := h.hash;
  NEW.hash := sec.chain_hmac(audit.audit_fields(NEW));
  UPDATE sec.audit_head SET seq = NEW.seq, hash = NEW.hash WHERE id = 1;
  RETURN NEW;
END $$;
ALTER FUNCTION audit.chain_audit() OWNER TO sscorps_definer;
REVOKE ALL ON FUNCTION audit.chain_audit() FROM PUBLIC;
CREATE TRIGGER audit_chain BEFORE INSERT ON audit.audit_event FOR EACH ROW EXECUTE FUNCTION audit.chain_audit();

-- Returns the first sequence number whose link or hash is wrong (or a gap), else NULL. Run as the owner,
-- which sees every row; the operator compares the returned head with the last anchored head.
CREATE FUNCTION audit.verify_chain(OUT broken_seq bigint, OUT head_seq bigint, OUT head_hash text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE r audit.audit_event; expected_prev text := repeat('0', 64); expected_seq bigint := 1;
BEGIN
  FOR r IN SELECT * FROM audit.audit_event WHERE seq IS NOT NULL ORDER BY seq LOOP
    IF r.seq <> expected_seq OR r.prev_hash <> expected_prev OR r.hash <> sec.chain_hmac(audit.audit_fields(r)) THEN
      broken_seq := r.seq; RETURN;
    END IF;
    expected_prev := r.hash; expected_seq := r.seq + 1;
  END LOOP;
  SELECT h.seq, h.hash INTO head_seq, head_hash FROM sec.audit_head h WHERE id = 1;
  IF head_seq <> expected_seq - 1 OR head_hash <> expected_prev THEN broken_seq := expected_seq; END IF; -- truncated tail
END $$;
ALTER FUNCTION audit.verify_chain() OWNER TO sscorps_definer;
REVOKE ALL ON FUNCTION audit.verify_chain() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION audit.verify_chain() TO sscorps_audit_ro;
-- The definer must see every audit row to verify the whole chain.
GRANT SELECT ON audit.audit_event TO sscorps_definer;
CREATE POLICY audit_verify ON audit.audit_event FOR SELECT TO sscorps_definer USING (true);

-- ------------------------------------------------------------------ event chain v2
ALTER TABLE exec.events ADD COLUMN hash_v smallint NOT NULL DEFAULT 1;
ALTER TABLE exec.events ALTER COLUMN hash_v SET DEFAULT 2;

CREATE FUNCTION exec.event_fields(e exec.events) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS
$$ SELECT jsonb_build_array(e.prev_hash, e.tenant_id, e.project_id, e.stream_id, e.seq, (extract(epoch FROM e.created_at) * 1000000)::bigint,
     e.event_type, e.actor_kind, e.actor_id, e.source, e.payload) $$;

GRANT EXECUTE ON FUNCTION exec.event_fields(exec.events) TO sscorps_definer;

CREATE OR REPLACE FUNCTION exec.chain_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, exec AS
$$
DECLARE last_hash text; last_seq int;
BEGIN
  -- As 0008 (VER-P6): a bound workload session always writes claims as itself.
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
  NEW.hash_v := 2;
  NEW.hash := sec.chain_hmac(exec.event_fields(NEW));
  RETURN NEW;
END $$;

-- Verifies v1 rows (pre-0011) by the old formula and v2 rows by the keyed one; needs the key, so it runs as
-- the definer, still bound by the caller's scope through RLS.
CREATE OR REPLACE FUNCTION exec.verify_stream(p_stream uuid) RETURNS int LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, exec AS
$$
DECLARE r exec.events; expected_prev text := repeat('0', 64); expected_seq int := 1; ok boolean;
BEGIN
  FOR r IN SELECT * FROM exec.events WHERE stream_id = p_stream ORDER BY seq LOOP
    ok := r.seq = expected_seq AND r.prev_hash = expected_prev AND CASE r.hash_v
      WHEN 2 THEN r.hash = sec.chain_hmac(exec.event_fields(r))
      ELSE r.hash = encode(sha256(convert_to(r.prev_hash || r.event_type || r.actor_kind || r.actor_id || r.source || r.payload::text, 'UTF8')), 'hex')
    END;
    IF NOT ok THEN RETURN r.seq; END IF;
    expected_prev := r.hash; expected_seq := r.seq + 1;
  END LOOP;
  RETURN NULL;
END $$;
ALTER FUNCTION exec.verify_stream(uuid) OWNER TO sscorps_definer;
