-- 0007: grants the Phase 6 runtime needs.
-- The gateway stores model-call results under an idempotency key so a retried call replays, never re-bills.
GRANT SELECT, INSERT ON exec.idempotency_key TO sscorps_gateway;
-- The gateway returns the id of the telemetry event it records (evidence reference for claims).
GRANT SELECT (event_id) ON exec.events TO sscorps_gateway;
-- pgvector lives in schema public (PUBLIC has no access there). The runtime needs only the vector
-- type and operators for its bounded memory; USAGE grants no CREATE.
GRANT USAGE ON SCHEMA public TO sscorps_runtime;
-- EXECUTE only on functions that belong to the vector extension (casts, distance operators); not pgcrypto.
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT d.objid::regprocedure FROM pg_depend d JOIN pg_extension e ON e.oid = d.refobjid
           WHERE e.extname = 'vector' AND d.classid = 'pg_proc'::regclass AND d.deptype = 'e' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO sscorps_runtime', f);
  END LOOP;
END $$;
