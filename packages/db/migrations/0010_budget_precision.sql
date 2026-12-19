-- 0010: remediation of SSC-VAL-P8-002 VER-P8-CQO-003 / SSC-VAL-P8-003 VER-P8-CISO-004.
-- `spent` had 4 decimal places while `usage_record.cost` has 6, so many cheap calls rounded away.
ALTER TABLE finops.budget ALTER COLUMN spent TYPE numeric(14,6);
