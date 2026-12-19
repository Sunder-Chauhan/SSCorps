-- 0006: baseline AI organization registry (SSC-ORG-001/003, SSC-HR-001). Operator-wide, not tenant data.
-- Spec content (tools, model assignment, KPIs) lives in versioned employee specs; this is the runtime registry.
INSERT INTO org.department (id, name) VALUES
  ('executive', 'Executive Office'), ('engineering', 'Engineering'), ('marketing', 'Marketing & Growth'),
  ('quality', 'Quality Assurance (CQO office)'), ('legal', 'Legal & Compliance (CLO office)'), ('security', 'Security (CISO office)')
ON CONFLICT (id) DO NOTHING;
INSERT INTO org.employee (id, department_id, title, role_class, ai_tier) VALUES
  ('ai-ceo', 'executive', 'AI CEO (orchestrator)', 'executive', 2),
  ('eng-lead-01', 'engineering', 'Engineering Lead', 'lead', 2),
  ('eng-maker-01', 'engineering', 'Software Engineer', 'maker', 1),
  ('eng-reviewer-01', 'engineering', 'Senior Engineer (reviewer)', 'senior_reviewer', 2),
  ('mkt-lead-01', 'marketing', 'Marketing Lead', 'lead', 2),
  ('mkt-maker-01', 'marketing', 'Content Writer', 'maker', 1),
  ('mkt-reviewer-01', 'marketing', 'Senior Editor (reviewer)', 'senior_reviewer', 2),
  ('cqo-verifier-01', 'quality', 'Independent Verifier', 'verifier', 2),
  ('cqo-verifier-02', 'quality', 'Independent Verifier', 'verifier', 2)
ON CONFLICT (id) DO NOTHING;
UPDATE org.department SET lead_employee_id = 'ai-ceo' WHERE id = 'executive';
UPDATE org.department SET lead_employee_id = 'eng-lead-01' WHERE id = 'engineering';
UPDATE org.department SET lead_employee_id = 'mkt-lead-01' WHERE id = 'marketing';
