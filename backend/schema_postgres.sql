-- VendorShield — Production PostgreSQL / Supabase Migration Schema
-- Mirrors backend/db.py SQLite schema with strict append-only audit triggers and RLS readiness.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  initials TEXT NOT NULL,
  category TEXT NOT NULL,
  location TEXT NOT NULL,
  cin TEXT NOT NULL,
  passport_id TEXT NOT NULL UNIQUE,
  primary_contact TEXT NOT NULL,
  email TEXT NOT NULL,
  employees TEXT NOT NULL,
  cloud_region TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'verified',
  valid_until TEXT NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS institutions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  initials TEXT NOT NULL,
  accent TEXT NOT NULL,
  type TEXT NOT NULL,
  location TEXT NOT NULL,
  license TEXT NOT NULL,
  reviewer_name TEXT NOT NULL,
  reviewer_title TEXT NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  title TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('org_admin', 'bank_user', 'reviewer', 'admin', 'vendor_user', 'insurance_partner')),
  org_id TEXT REFERENCES organizations(id),
  institution_id TEXT REFERENCES institutions(id),
  totp_secret TEXT NOT NULL,
  mfa_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  mfa_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS controls (
  id TEXT NOT NULL,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  title TEXT NOT NULL,
  domain TEXT NOT NULL,
  weight INTEGER NOT NULL,
  ifsca_clause TEXT NOT NULL,
  rbi_tag TEXT NOT NULL,
  requirement TEXT NOT NULL,
  evidence_hint TEXT NOT NULL,
  review_status TEXT NOT NULL CHECK (review_status IN ('Missing', 'Pending', 'Approved', 'Rejected', 'Self-Declared')),
  verification_mode TEXT NOT NULL DEFAULT 'human_review',
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  reviewer_note TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, id)
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  control_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  review_status TEXT NOT NULL DEFAULT 'Pending' CHECK (review_status IN ('Pending', 'Approved', 'Rejected')),
  reviewer_id TEXT REFERENCES users(id),
  reviewer_comment TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  summary_points_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  expiry_date TEXT NOT NULL DEFAULT '2027-06-30',
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (org_id, control_id) REFERENCES controls(org_id, id)
);

CREATE TABLE IF NOT EXISTS access_requests (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  institution_id TEXT NOT NULL REFERENCES institutions(id),
  requested_by TEXT NOT NULL REFERENCES users(id),
  purpose TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('read_only', 'document_specific', 'organization_specific')),
  allowed_document_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  duration_days INTEGER NOT NULL DEFAULT 90,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  decision_by TEXT REFERENCES users(id),
  decision_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS access_grants (
  id TEXT PRIMARY KEY,
  request_id TEXT REFERENCES access_requests(id),
  org_id TEXT NOT NULL REFERENCES organizations(id),
  institution_id TEXT NOT NULL REFERENCES institutions(id),
  scope TEXT NOT NULL CHECK (scope IN ('read_only', 'document_specific', 'organization_specific')),
  allowed_document_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  purpose TEXT NOT NULL,
  granted_by TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_by TEXT REFERENCES users(id),
  revoked_at TIMESTAMPTZ,
  onboarding_status TEXT NOT NULL DEFAULT 'pending' CHECK (onboarding_status IN ('pending', 'accepted', 'info_requested')),
  onboarding_note TEXT NOT NULL DEFAULT '',
  onboarding_updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  org_id TEXT REFERENCES organizations(id),
  institution_id TEXT REFERENCES institutions(id),
  target_role TEXT,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'critical')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  event_id TEXT PRIMARY KEY,
  user_id TEXT,
  user_email TEXT,
  role TEXT,
  org_id TEXT,
  institution_id TEXT,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL CHECK (outcome IN ('ALLOW', 'DENY', 'INFO')),
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'critical')),
  details TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce strict append-only immutability on audit_events
CREATE OR REPLACE FUNCTION prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is strictly append-only; UPDATE and DELETE are prohibited';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_no_update ON audit_events;
CREATE TRIGGER trg_audit_no_update
  BEFORE UPDATE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_audit_no_delete ON audit_events;
CREATE TRIGGER trg_audit_no_delete
  BEFORE DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

CREATE TABLE IF NOT EXISTS vendors (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  criticality TEXT NOT NULL CHECK (criticality IN ('Critical', 'High', 'Medium', 'Low')),
  data_classification TEXT NOT NULL DEFAULT 'Confidential',
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  risk_score INTEGER NOT NULL DEFAULT 50,
  risk_level TEXT NOT NULL DEFAULT 'Medium' CHECK (risk_level IN ('Low', 'Medium', 'High', 'Critical')),
  assessment_progress INTEGER NOT NULL DEFAULT 0,
  next_reassessment TEXT NOT NULL,
  passport_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS remediation_tasks (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  vendor_id TEXT REFERENCES vendors(id),
  control_id TEXT,
  document_id TEXT,
  title TEXT NOT NULL,
  owner TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Resolved', 'Overdue')),
  comments TEXT NOT NULL DEFAULT '',
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invitations (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('org_admin', 'bank_user', 'reviewer', 'admin', 'vendor_user', 'insurance_partner')),
  org_id TEXT REFERENCES organizations(id),
  invited_by TEXT REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_resets (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cyber_readiness_controls (
  id TEXT NOT NULL,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  importance TEXT NOT NULL,
  weight INTEGER NOT NULL,
  evidence_required TEXT NOT NULL,
  evidence_status TEXT NOT NULL DEFAULT 'Missing' CHECK (evidence_status IN ('Evidence Checked', 'Self-Declared', 'Pending Review', 'Missing')),
  verification_status TEXT NOT NULL DEFAULT 'Unverified',
  missing_info TEXT NOT NULL DEFAULT '',
  recommendation TEXT NOT NULL DEFAULT '',
  review_date TEXT NOT NULL DEFAULT '2027-06-30',
  document_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, id)
);

CREATE TABLE IF NOT EXISTS insurance_enquiries (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  org_name TEXT NOT NULL,
  org_type TEXT NOT NULL,
  business_email TEXT NOT NULL,
  business_contact TEXT NOT NULL,
  business_size TEXT NOT NULL,
  areas_of_interest JSONB NOT NULL DEFAULT '[]'::jsonb,
  security_concerns TEXT NOT NULL DEFAULT '',
  include_readiness_report BOOLEAN NOT NULL DEFAULT TRUE,
  partner_name TEXT NOT NULL,
  shared_sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  consent_accepted BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'Simulated Enquiry Recorded',
  created_by TEXT REFERENCES users(id),
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS insurance_policy_records (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  insurer_name TEXT NOT NULL,
  policy_ref TEXT NOT NULL,
  coverage_period TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  renewal_date TEXT NOT NULL,
  coverage_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  policy_notes TEXT NOT NULL DEFAULT '',
  storage_key TEXT,
  file_name TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Expiring Soon', 'Renewal Due', 'Awaiting Update')),
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incident_readiness_records (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  category TEXT NOT NULL,
  discovered_at TEXT NOT NULL,
  affected_systems TEXT NOT NULL,
  affected_vendors TEXT NOT NULL DEFAULT '',
  affected_services TEXT NOT NULL DEFAULT '',
  business_impact TEXT NOT NULL,
  summary TEXT NOT NULL,
  response_actions TEXT NOT NULL DEFAULT '',
  evidence_checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  timeline TEXT NOT NULL DEFAULT '',
  owner TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'In Progress' CHECK (status IN ('In Progress', 'Documentation Ready', 'Closed')),
  outstanding_docs TEXT NOT NULL DEFAULT '',
  storage_key TEXT,
  file_name TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS insurance_consent_records (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  recipient_name TEXT NOT NULL,
  recipient_email TEXT NOT NULL DEFAULT 'partner@triaegis.demo',
  purpose TEXT NOT NULL,
  shared_sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  granted_by TEXT REFERENCES users(id),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_events(created_at DESC);

-- Backward-compatible constraint migrations for existing databases
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('org_admin', 'bank_user', 'reviewer', 'admin', 'vendor_user', 'insurance_partner'));
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS invitations_role_check;
ALTER TABLE invitations ADD CONSTRAINT invitations_role_check CHECK (role IN ('org_admin', 'bank_user', 'reviewer', 'admin', 'vendor_user', 'insurance_partner'));
CREATE INDEX IF NOT EXISTS idx_audit_org ON audit_events(org_id);
CREATE INDEX IF NOT EXISTS idx_vendors_org ON vendors(org_id);
CREATE INDEX IF NOT EXISTS idx_remediation_org ON remediation_tasks(org_id);
CREATE INDEX IF NOT EXISTS idx_grants_lookup ON access_grants(org_id, institution_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_docs_org_ctrl ON documents(org_id, control_id, version DESC);
