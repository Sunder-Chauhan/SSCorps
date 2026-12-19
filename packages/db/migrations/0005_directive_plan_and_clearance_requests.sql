-- 0005: directive plan lifecycle and assurance-clearance requests.
ALTER TABLE work.directive DROP CONSTRAINT directive_status_check;
ALTER TABLE work.directive ADD CONSTRAINT directive_status_check
  CHECK (status IN ('open','planned','active','completed','cancelled'));
-- The AI CEO's proposed plan, stored verbatim with its digest; a human approves it before any task runs.
ALTER TABLE work.directive ADD COLUMN plan jsonb, ADD COLUMN plan_digest text, ADD COLUMN plan_approved_by text;
ALTER TABLE assurance.approval_request DROP CONSTRAINT approval_request_kind_check;
ALTER TABLE assurance.approval_request ADD CONSTRAINT approval_request_kind_check
  CHECK (kind IN ('human_approval','assurance_clearance','plan','budget','scope','tool'));
ALTER TABLE assurance.approval_request ADD COLUMN office text CHECK (office IN ('CISO','CLO','CQO'));
ALTER TABLE assurance.approval_request ALTER COLUMN task_id DROP NOT NULL;
ALTER TABLE assurance.approval_request ADD COLUMN directive_id uuid REFERENCES work.directive(id);
ALTER TABLE assurance.approval_request ADD CONSTRAINT approval_subject
  CHECK ((task_id IS NOT NULL) <> (directive_id IS NOT NULL));
