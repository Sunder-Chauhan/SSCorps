-- 0001: application roles and schemas (SSC-ARC-004 §1, §3).
-- Roles are created NOLOGIN here; login credentials are set per environment outside migrations
-- (local: `pnpm db:dev-roles`; production: secret vault, OQ-ARC-05). No role has BYPASSRLS.

DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['sscorps_control','sscorps_runtime','sscorps_gateway','sscorps_verifier','sscorps_audit_ro'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', r);
    END IF;
    -- Always reset attributes: a pre-existing role must not keep SUPERUSER, BYPASSRLS or LOGIN (VER-P5-011).
    EXECUTE format('ALTER ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT', r);
  END LOOP;
END $$;

-- Nobody gets default privileges through PUBLIC.
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON DATABASE sscorps FROM PUBLIC;
GRANT CONNECT ON DATABASE sscorps TO sscorps_control, sscorps_runtime, sscorps_gateway, sscorps_verifier, sscorps_audit_ro;

CREATE SCHEMA IF NOT EXISTS org;
CREATE SCHEMA IF NOT EXISTS iam;
CREATE SCHEMA IF NOT EXISTS work;
CREATE SCHEMA IF NOT EXISTS exec;
CREATE SCHEMA IF NOT EXISTS knowledge;
CREATE SCHEMA IF NOT EXISTS assurance;
CREATE SCHEMA IF NOT EXISTS privacy;
CREATE SCHEMA IF NOT EXISTS finops;
CREATE SCHEMA IF NOT EXISTS telemetry;
CREATE SCHEMA IF NOT EXISTS audit;

-- Functions are never executable by PUBLIC by default (B5-12 / VER-P34M-007).
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
DO $$
DECLARE s text;
BEGIN
  FOREACH s IN ARRAY ARRAY['org','iam','work','exec','knowledge','assurance','privacy','finops','telemetry','audit'] LOOP
    EXECUTE format('REVOKE ALL ON SCHEMA %I FROM PUBLIC', s);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC', s);
  END LOOP;
END $$;

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
