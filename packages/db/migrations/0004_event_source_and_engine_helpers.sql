-- 0004: telemetry vs AI-claim separation is enforced by the database (SSC-ARC-001 §15).
-- Events inserted by a worker session (sscorps_runtime) are always 'claim', whatever the writer supplied.
-- Only the gateway and control plane can record 'telemetry' (platform-observed facts).
CREATE OR REPLACE FUNCTION exec.chain_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, exec AS
$$
DECLARE last_hash text; last_seq int;
BEGIN
  IF session_user = 'sscorps_runtime' THEN
    NEW.source := 'claim';
    NEW.actor_kind := 'employee';
    NEW.actor_id := coalesce(nullif(current_setting('app.actor_id', true), ''), NEW.actor_id);
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.stream_id::text, 0));
  SELECT e.hash, e.seq INTO last_hash, last_seq FROM exec.events e WHERE e.stream_id = NEW.stream_id ORDER BY e.seq DESC LIMIT 1;
  NEW.seq := coalesce(last_seq, 0) + 1;
  NEW.prev_hash := coalesce(last_hash, repeat('0', 64));
  NEW.created_at := now();
  NEW.hash := encode(sha256(convert_to(NEW.prev_hash || NEW.event_type || NEW.actor_kind || NEW.actor_id || NEW.source || NEW.payload::text, 'UTF8')), 'hex');
  RETURN NEW;
END $$;
ALTER FUNCTION exec.chain_event() OWNER TO sscorps_definer;
REVOKE ALL ON FUNCTION exec.chain_event() FROM PUBLIC;

-- Lease heartbeat by the leasing worker itself (it cannot otherwise update attempts).
CREATE FUNCTION exec.renew_lease(p_attempt uuid, p_seconds int) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS
$$
DECLARE a exec.attempt; new_exp timestamptz;
BEGIN
  IF p_seconds NOT BETWEEN 5 AND 300 THEN PERFORM sec.fail('INVALID_REQUEST', 'lease seconds'); END IF;
  SELECT * INTO a FROM exec.attempt WHERE id = p_attempt FOR UPDATE;
  IF NOT FOUND OR a.status <> 'ACTIVE' OR a.lease_expires_at < now() THEN PERFORM sec.fail('LEASE_LOST', 'attempt is not an active lease'); END IF;
  IF sec.actor_kind() IS DISTINCT FROM 'employee' OR sec.actor_id() IS DISTINCT FROM a.employee_id THEN
    PERFORM sec.fail('DENIED', 'only the leasing employee may renew');
  END IF;
  new_exp := now() + make_interval(secs => p_seconds);
  UPDATE exec.attempt SET lease_expires_at = new_exp WHERE id = a.id;
  RETURN new_exp;
END $$;
ALTER FUNCTION exec.renew_lease(uuid, int) OWNER TO sscorps_definer;
REVOKE ALL ON FUNCTION exec.renew_lease(uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION exec.renew_lease(uuid, int) TO sscorps_runtime;
GRANT UPDATE (lease_expires_at) ON exec.attempt TO sscorps_definer;
