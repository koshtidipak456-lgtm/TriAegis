"""PostgreSQL (psycopg v3) & SQLite database layer, append-only audit triggers, and demo seeding."""
from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Iterator

from backend.config import BASE_DIR, DATABASE_URL, DB_PATH, DEMO_MODE, IS_PRODUCTION
from backend.security import (
    generate_totp_secret,
    hash_password,
    make_synthetic_pdf,
    sha256_hex,
)
from backend.storage import put_encrypted_document

USE_POSTGRES = bool(DATABASE_URL)
_DB_LOCK = threading.RLock()


class HybridRow(dict):
    """Row mapping supporting both column-name dict access and positional tuple indexing."""

    def __init__(self, columns: list[str], values: tuple[Any, ...]):
        super().__init__(zip(columns, values))
        self._values = tuple(values)

    def __getitem__(self, key: str | int) -> Any:
        if isinstance(key, int):
            return self._values[key]
        return super().__getitem__(key)


def _pg_row_factory(cursor):
    if cursor.description is None:
        return lambda values: values
    cols = [d.name for d in cursor.description]
    return lambda values: HybridRow(cols, values)


class _PgCompatConnection:
    """Thin wrapper around psycopg.Connection providing sqlite3-compatible .execute/.executemany."""

    def __init__(self, pg_conn):
        self._conn = pg_conn

    @staticmethod
    def _adapt_sql(sql: str) -> str:
        return sql.replace("?", "%s")

    def execute(self, sql: str, params: tuple[Any, ...] | list[Any] = ()):
        cur = self._conn.cursor()
        if params:
            cur.execute(self._adapt_sql(sql), params)
        else:
            cur.execute(sql)
        return cur

    def executemany(self, sql: str, seq):
        cur = self._conn.cursor()
        cur.executemany(self._adapt_sql(sql), seq)
        return cur

    def executescript(self, sql: str) -> None:
        with self._conn.cursor() as cur:
            cur.execute(sql)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def future_iso(days: int = 0, hours: int = 0, minutes: int = 0) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days, hours=hours, minutes=minutes)).replace(microsecond=0).isoformat()


def past_iso(days: int = 0, hours: int = 0) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days, hours=hours)).replace(microsecond=0).isoformat()


def connect():
    if USE_POSTGRES:
        import psycopg

        pg_conn = psycopg.connect(
            DATABASE_URL,
            autocommit=False,
            connect_timeout=10,
            prepare_threshold=None,
            row_factory=_pg_row_factory,
        )
        return _PgCompatConnection(pg_conn)

    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


class _NoopLock:
    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False


@contextmanager
def get_db() -> Iterator[Any]:
    lock = _DB_LOCK if not USE_POSTGRES else _NoopLock()
    with lock:
        conn = connect()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


SCHEMA_SQL = """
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
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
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
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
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
  mfa_enabled INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  last_login_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  mfa_verified INTEGER NOT NULL DEFAULT 0,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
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
  verified_at TEXT,
  reviewer_note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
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
  uploaded_at TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'Pending' CHECK (review_status IN ('Pending', 'Approved', 'Rejected')),
  reviewer_id TEXT REFERENCES users(id),
  reviewer_comment TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  summary_points_json TEXT NOT NULL DEFAULT '[]',
  expiry_date TEXT NOT NULL DEFAULT '2027-06-30',
  is_demo INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (org_id, control_id) REFERENCES controls(org_id, id)
);

CREATE TABLE IF NOT EXISTS access_requests (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  institution_id TEXT NOT NULL REFERENCES institutions(id),
  requested_by TEXT NOT NULL REFERENCES users(id),
  purpose TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('read_only', 'document_specific', 'organization_specific')),
  allowed_document_ids TEXT NOT NULL DEFAULT '[]',
  duration_days INTEGER NOT NULL DEFAULT 90,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  decision_by TEXT REFERENCES users(id),
  decision_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS access_grants (
  id TEXT PRIMARY KEY,
  request_id TEXT REFERENCES access_requests(id),
  org_id TEXT NOT NULL REFERENCES organizations(id),
  institution_id TEXT NOT NULL REFERENCES institutions(id),
  scope TEXT NOT NULL CHECK (scope IN ('read_only', 'document_specific', 'organization_specific')),
  allowed_document_ids TEXT NOT NULL DEFAULT '[]',
  purpose TEXT NOT NULL,
  granted_by TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  granted_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_by TEXT REFERENCES users(id),
  revoked_at TEXT,
  onboarding_status TEXT NOT NULL DEFAULT 'pending' CHECK (onboarding_status IN ('pending', 'accepted', 'info_requested')),
  onboarding_note TEXT NOT NULL DEFAULT '',
  onboarding_updated_at TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  org_id TEXT REFERENCES organizations(id),
  institution_id TEXT REFERENCES institutions(id),
  target_role TEXT,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'critical')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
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
  created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS trg_audit_no_update
BEFORE UPDATE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit_events is strictly append-only; UPDATE prohibited');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_no_delete
BEFORE DELETE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit_events is strictly append-only; DELETE prohibited');
END;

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
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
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
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invitations (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('org_admin', 'bank_user', 'reviewer', 'admin', 'vendor_user', 'insurance_partner')),
  org_id TEXT REFERENCES organizations(id),
  invited_by TEXT REFERENCES users(id),
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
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
  updated_at TEXT NOT NULL,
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
  areas_of_interest TEXT NOT NULL DEFAULT '[]',
  security_concerns TEXT NOT NULL DEFAULT '',
  include_readiness_report INTEGER NOT NULL DEFAULT 1,
  partner_name TEXT NOT NULL,
  shared_sections TEXT NOT NULL DEFAULT '[]',
  consent_accepted INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'Simulated Enquiry Recorded',
  created_by TEXT REFERENCES users(id),
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS insurance_policy_records (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  insurer_name TEXT NOT NULL,
  policy_ref TEXT NOT NULL,
  coverage_period TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  renewal_date TEXT NOT NULL,
  coverage_categories TEXT NOT NULL DEFAULT '[]',
  policy_notes TEXT NOT NULL DEFAULT '',
  storage_key TEXT,
  file_name TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Expiring Soon', 'Renewal Due', 'Awaiting Update')),
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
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
  evidence_checklist TEXT NOT NULL DEFAULT '[]',
  timeline TEXT NOT NULL DEFAULT '',
  owner TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'In Progress' CHECK (status IN ('In Progress', 'Documentation Ready', 'Closed')),
  outstanding_docs TEXT NOT NULL DEFAULT '',
  storage_key TEXT,
  file_name TEXT,
  is_demo INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS insurance_consent_records (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  recipient_name TEXT NOT NULL,
  recipient_email TEXT NOT NULL DEFAULT 'partner@triaegis.demo',
  purpose TEXT NOT NULL,
  shared_sections TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  expires_at TEXT NOT NULL,
  granted_by TEXT REFERENCES users(id),
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vendors_org ON vendors(org_id);
CREATE INDEX IF NOT EXISTS idx_remediation_org ON remediation_tasks(org_id);
CREATE INDEX IF NOT EXISTS idx_grants_lookup ON access_grants(org_id, institution_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_docs_org_ctrl ON documents(org_id, control_id, version DESC);
"""


BASE_CONTROLS: list[dict[str, Any]] = [
    {
        "id": "IFSCA-AC-01",
        "title": "Multi-Factor Authentication (MFA)",
        "domain": "Identity & Access",
        "weight": 20,
        "ifsca_clause": "Section 4.2 · Strong Customer & Privileged Access",
        "rbi_tag": "RBI CSF · Access Control",
        "requirement": "Enforce phishing-resistant MFA (FIDO2 / hardware key or TOTP) across 100% of privileged IAM users, cloud consoles, production VPNs, and administrative database interfaces with zero exemptions for break-glass accounts.",
        "evidence_hint": "Upload current cloud IAM enforcement policy PDF, MFA enrollment report, or SSO conditional access export dated within 90 days.",
    },
    {
        "id": "IFSCA-CR-02",
        "title": "Data Encryption at Rest (AES-256)",
        "domain": "Cryptography",
        "weight": 14,
        "ifsca_clause": "Section 5.1 · Data Protection & Key Management",
        "rbi_tag": "RBI CSF · Cryptography",
        "requirement": "Encrypt customer PII, settlement payloads, backups, and object storage at rest using AES-256 (FIPS 140-2 validated HSM/KMS) with annual customer-managed key rotation and TLS 1.3 in transit.",
        "evidence_hint": "Provide KMS key rotation configuration report and database storage encryption snapshot.",
    },
    {
        "id": "IFSCA-IR-03",
        "title": "Incident Response & Breach Notification",
        "domain": "Cyber Resilience",
        "weight": 12,
        "ifsca_clause": "Section 7.3 · Incident Reporting (6-Hour SLA)",
        "rbi_tag": "RBI CSF · CERT-In 6h",
        "requirement": "Maintain a documented cyber incident response playbook aligned with CERT-In 6-hour and IFSCA reporting timelines, conduct semi-annual tabletop drills, and designate a 24x7 escalation lead.",
        "evidence_hint": "Upload signed Incident Response Playbook and latest tabletop exercise report.",
    },
    {
        "id": "IFSCA-AC-04",
        "title": "Role-Based Access Control (RBAC)",
        "domain": "Identity & Access",
        "weight": 12,
        "ifsca_clause": "Section 4.4 · Least Privilege & Segregation",
        "rbi_tag": "RBI CSF · Least Privilege",
        "requirement": "Enforce least-privilege access with strict maker-checker segregation between developers and production deployers, supported by quarterly access recertification signed off by system owners.",
        "evidence_hint": "Upload quarterly user access review export and RBAC permission matrix.",
    },
    {
        "id": "IFSCA-VM-05",
        "title": "Vulnerability Assessment & Pen Testing (VAPT)",
        "domain": "Application Security",
        "weight": 14,
        "ifsca_clause": "Section 6.1 · Independent CERT-In VAPT",
        "rbi_tag": "RBI CSF · VAPT Annual",
        "requirement": "Conduct annual external black-box and grey-box VAPT through a CERT-In empanelled auditor covering web apps, APIs, and cloud perimeter, with critical/high findings closed within 30 days.",
        "evidence_hint": "Upload executive attestation letter from a CERT-In empanelled auditor and closure tracker.",
    },
    {
        "id": "IFSCA-DL-06",
        "title": "Cloud Data Localization",
        "domain": "Data Governance",
        "weight": 10,
        "ifsca_clause": "Section 5.4 · India Residency & Sovereign DR",
        "rbi_tag": "RBI · Payment Data Residency",
        "requirement": "Store primary financial transaction data, customer records, and disaster recovery replicas exclusively within Indian cloud regions (ap-south-1 / ap-south-2) with geo-fenced SCP controls.",
        "evidence_hint": "Upload cloud region SCP policy export and DR architecture diagram.",
    },
    {
        "id": "IFSCA-LG-07",
        "title": "Security Logging & SIEM Retention",
        "domain": "Monitoring & Audit",
        "weight": 10,
        "ifsca_clause": "Section 7.1 · Tamper-Evident Logs (180 Days)",
        "rbi_tag": "RBI CSF · Log Retention",
        "requirement": "Aggregate authentication, API gateway, and privileged change logs in an immutable central SIEM with NTP-synchronized timestamps and minimum 180-day hot/archive retention inside India.",
        "evidence_hint": "Upload SIEM retention policy screenshot and immutable WORM bucket configuration.",
    },
    {
        "id": "IFSCA-TP-08",
        "title": "Third-Party & Supply Chain Risk (SBOM)",
        "domain": "Third-Party Risk",
        "weight": 8,
        "ifsca_clause": "Section 8.2 · Outsourcing & Software Supply Chain",
        "rbi_tag": "RBI CSF · IT Outsourcing",
        "requirement": "Maintain a current inventory of critical sub-processors and fourth-party SaaS dependencies, generate automated CycloneDX SBOMs on production releases, and bind vendors to right-to-audit clauses.",
        "evidence_hint": "Upload signed sub-processor register and latest release SBOM summary.",
    },
]


def _store_encrypted_pdf(file_title: str, lines: list[str]) -> tuple[str, str, int]:
    pdf_bytes = make_synthetic_pdf(file_title, lines)
    digest = sha256_hex(pdf_bytes)
    storage_key = f"{uuid.uuid4().hex}.enc"
    stored_ref = put_encrypted_document(storage_key, pdf_bytes)
    return stored_ref, digest, len(pdf_bytes)


def append_audit(
    conn: sqlite3.Connection,
    *,
    action: str,
    resource: str,
    outcome: str = "INFO",
    severity: str = "info",
    user_id: str | None = None,
    user_email: str | None = None,
    role: str | None = None,
    org_id: str | None = None,
    institution_id: str | None = None,
    purpose: str = "",
    details: str = "",
    ip_address: str = "127.0.0.1",
) -> dict[str, Any]:
    event_id = f"EVT-{uuid.uuid4().hex[:10].upper()}"
    ts = utc_now_iso()
    conn.execute(
        """
        INSERT INTO audit_events (
          event_id, user_id, user_email, role, org_id, institution_id,
          action, resource, purpose, outcome, severity, details, ip_address, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (event_id, user_id, user_email, role, org_id, institution_id, action, resource, purpose, outcome, severity, details, ip_address, ts),
    )
    return {
        "event_id": event_id,
        "user_id": user_id,
        "user_email": user_email,
        "role": role,
        "org_id": org_id,
        "institution_id": institution_id,
        "action": action,
        "resource": resource,
        "purpose": purpose,
        "outcome": outcome,
        "severity": severity,
        "details": details,
        "ip_address": ip_address,
        "created_at": ts,
    }


def add_notification(
    conn: sqlite3.Connection,
    *,
    title: str,
    message: str,
    severity: str = "info",
    org_id: str | None = None,
    institution_id: str | None = None,
    target_role: str | None = None,
) -> dict[str, Any]:
    nid = f"NTF-{uuid.uuid4().hex[:8].upper()}"
    ts = utc_now_iso()
    conn.execute(
        """
        INSERT INTO notifications (id, org_id, institution_id, target_role, severity, title, message, is_read, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, FALSE, ?)
        """,
        (nid, org_id, institution_id, target_role, severity, title, message, ts),
    )
    return {
        "id": nid,
        "org_id": org_id,
        "institution_id": institution_id,
        "target_role": target_role,
        "severity": severity,
        "title": title,
        "message": message,
        "is_read": 0,
        "created_at": ts,
    }


_DB_INITIALIZED = False


def init_db_and_seed() -> None:
    global _DB_INITIALIZED
    if _DB_INITIALIZED and USE_POSTGRES:
        return
    with get_db() as conn:
        if USE_POSTGRES:
            # Advisory lock prevents concurrent serverless cold-starts from colliding on DDL
            conn.execute("SELECT pg_advisory_xact_lock(92837465)")
            has_new = conn.execute("SELECT to_regclass('public.insurance_consent_records') IS NOT NULL").fetchone()[0]
            if not has_new:
                schema_file = BASE_DIR / "schema_postgres.sql"
                conn.executescript(schema_file.read_text(encoding="utf-8"))
        else:
            conn.executescript(SCHEMA_SQL)

        if IS_PRODUCTION and not DEMO_MODE:
            _DB_INITIALIZED = True
            return

        # Seed Cyber Insurance Readiness controls for any org missing them
        from backend.demo_seed import seed_readiness_for_org
        all_orgs = conn.execute("SELECT id, name, is_demo FROM organizations").fetchall()
        for o in all_orgs:
            rc_cnt = conn.execute("SELECT COUNT(*) FROM cyber_readiness_controls WHERE org_id = ?", (o["id"],)).fetchone()[0]
            if rc_cnt == 0:
                seed_readiness_for_org(conn, o["id"], o["name"], bool(o["is_demo"]), utc_now_iso())

        # Ensure Insurance Partner demo user exists when demo orgs exist
        count = conn.execute("SELECT COUNT(*) FROM organizations WHERE is_demo = TRUE").fetchone()[0]
        if count > 0:
            ip_exists = conn.execute("SELECT COUNT(*) FROM users WHERE email = 'partner@triaegis.demo'").fetchone()[0]
            if not ip_exists:
                from backend.demo_seed import DEMO_CUSTOMER_PASSWORD
                conn.execute(
                    """
                    INSERT INTO users (
                      id, email, password_hash, full_name, title, role, org_id, institution_id,
                      totp_secret, mfa_enabled, is_active, failed_login_count, created_at
                    ) VALUES (?, ?, ?, ?, ?, 'insurance_partner', NULL, NULL, ?, TRUE, TRUE, 0, ?)
                    """,
                    ("usr-demo-partner", "partner@triaegis.demo", hash_password(DEMO_CUSTOMER_PASSWORD), "Aarav Kapoor", "Insurance Partner Analyst (Demo)", generate_totp_secret(), utc_now_iso()),
                )
            _DB_INITIALIZED = True
            return

        now = utc_now_iso()

        # 3 Synthetic Organizations (DEMO DATA)
        orgs = [
            (
                "org-finpay", "FinPay Tech Pvt. Ltd.", "FinPay Tech", "FP",
                "Payments & Treasury API Infrastructure", "Bengaluru & GIFT City, India",
                "U72900KA2021PTC148209", "VS-IFSC-2026-0419", "Arjun Mehta · Co-Founder & CISO",
                "arjun@finpay.demo", "42 employees", "AWS ap-south-1 (Mumbai) · DR ap-south-2 (Hyderabad)",
                "verified", "26 Dec 2027", True, now,
            ),
            (
                "org-clearledger", "ClearLedger Analytics Pvt. Ltd.", "ClearLedger", "CL",
                "Reconciliation & AML Risk Engine", "Mumbai & GIFT City, India",
                "U67190MH2022PTC381014", "VS-IFSC-2026-0522", "Kavita Sharma · Head of Security",
                "kavita@clearledger.demo", "68 employees", "AWS ap-south-1 (Mumbai) · GCP asia-south1",
                "verified", "14 Nov 2027", True, now,
            ),
            (
                "org-vaultbridge", "VaultBridge Custody Tech", "VaultBridge", "VB",
                "Digital Tokenization & Key Custody", "Hyderabad, India",
                "U72200TG2023PTC172940", "VS-IFSC-2026-0603", "Raghav Menon · CTO",
                "raghav@vaultbridge.demo", "29 employees", "Azure Central India (Pune)",
                "pending_review", "30 Sep 2027", True, now,
            ),
        ]
        conn.executemany(
            """
            INSERT INTO organizations (
              id, name, short_name, initials, category, location, cin, passport_id,
              primary_contact, email, employees, cloud_region, verification_status,
              valid_until, is_demo, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            orgs,
        )

        # 2 Synthetic GIFT IFSC Financial Institutions (DEMO DATA)
        institutions = [
            (
                "inst-gift-bank", "GIFT IFSC Global Bank", "GG", "bg-slate-900 text-white",
                "IFSC Banking Unit (IBU)", "Tower 1, GIFT City, Gandhinagar",
                "IFSC/BU/2023-0041", "Priya Nair", "VP, Third-Party Risk Management", True, now,
            ),
            (
                "inst-aurelia", "Aurelia Capital IFSC", "AC", "bg-blue-700 text-white",
                "Broker-Dealer & Fund Management", "Brigade IFC, GIFT City",
                "IFSC/BD/2024-0118", "Siddharth Rao", "Chief Compliance Officer", True, now,
            ),
        ]
        conn.executemany(
            """
            INSERT INTO institutions (
              id, name, initials, accent, type, location, license,
              reviewer_name, reviewer_title, is_demo, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            institutions,
        )

        # 6 Demo Users (Real PBKDF2 passwords + deterministic-for-demo valid Base32 TOTP secrets)
        demo_pw = hash_password("VendorShield!2026")
        users = [
            ("usr-arjun", "arjun@finpay.demo", demo_pw, "Arjun Mehta", "Co-Founder & CISO", "org_admin", "org-finpay", None, generate_totp_secret()),
            ("usr-kavita", "kavita@clearledger.demo", demo_pw, "Kavita Sharma", "Head of Security", "org_admin", "org-clearledger", None, generate_totp_secret()),
            ("usr-priya", "priya@giftbank.demo", demo_pw, "Priya Nair", "VP, Third-Party Risk", "bank_user", None, "inst-gift-bank", generate_totp_secret()),
            ("usr-siddharth", "siddharth@aurelia.demo", demo_pw, "Siddharth Rao", "Chief Compliance Officer", "bank_user", None, "inst-aurelia", generate_totp_secret()),
            ("usr-reviewer", "reviewer@vendorshield.demo", demo_pw, "Vikram Deshmukh", "Lead Compliance Reviewer", "reviewer", None, None, generate_totp_secret()),
            ("usr-admin", "admin@vendorshield.demo", demo_pw, "Ananya Verma", "Platform Administrator", "admin", None, None, generate_totp_secret()),
        ]
        for uid, email, pwh, fname, title, role, oid, iid, totp_sec in users:
            conn.execute(
                """
                INSERT INTO users (
                  id, email, password_hash, full_name, title, role, org_id, institution_id,
                  totp_secret, mfa_enabled, is_active, failed_login_count, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, TRUE, 0, ?)
                """,
                (uid, email, pwh, fname, title, role, oid, iid, totp_sec, now),
            )

        # Status profiles per org:
        # FinPay starts at EXACTLY 68/100 (MFA Missing 0/20 -> Approved 20/20 = 88/100)
        org_control_states: dict[str, dict[str, str]] = {
            "org-finpay": {
                "IFSCA-AC-01": "Missing",
                "IFSCA-CR-02": "Approved",
                "IFSCA-IR-03": "Approved",
                "IFSCA-AC-04": "Approved",
                "IFSCA-VM-05": "Self-Declared",
                "IFSCA-DL-06": "Approved",
                "IFSCA-LG-07": "Self-Declared",
                "IFSCA-TP-08": "Approved",
            },
            "org-clearledger": {
                "IFSCA-AC-01": "Approved",
                "IFSCA-CR-02": "Approved",
                "IFSCA-IR-03": "Approved",
                "IFSCA-AC-04": "Approved",
                "IFSCA-VM-05": "Pending",
                "IFSCA-DL-06": "Approved",
                "IFSCA-LG-07": "Approved",
                "IFSCA-TP-08": "Approved",
            },
            "org-vaultbridge": {
                "IFSCA-AC-01": "Pending",
                "IFSCA-CR-02": "Approved",
                "IFSCA-IR-03": "Self-Declared",
                "IFSCA-AC-04": "Approved",
                "IFSCA-VM-05": "Missing",
                "IFSCA-DL-06": "Approved",
                "IFSCA-LG-07": "Missing",
                "IFSCA-TP-08": "Self-Declared",
            },
        }

        doc_meta_map: dict[tuple[str, str], tuple[str, list[str]]] = {
            ("org-finpay", "IFSCA-CR-02"): (
                "KMS_AES256_KeyRotation_Report.pdf",
                [
                    "All RDS PostgreSQL clusters and S3 buckets enforced with AWS KMS CMK (AES-256-GCM).",
                    "Automatic 365-day key rotation verified active on 14 production encryption keys.",
                    "TLS 1.3 enforced at API gateway; legacy TLS 1.0/1.1 disabled.",
                ],
            ),
            ("org-finpay", "IFSCA-IR-03"): (
                "IR_Playbook_Tabletop_Drill_Q4_2026.pdf",
                [
                    "P1/P2 escalation matrix explicitly embeds CERT-In 6-hour & IFSCA notice templates.",
                    "Q4 2026 ransomware tabletop drill completed 05 Dec 2026 (MTTR containment: 38 min).",
                    "On-call CISO and Legal Counsel contact roster verified quarterly.",
                ],
            ),
            ("org-finpay", "IFSCA-AC-04"): (
                "RBAC_Access_Review_Matrix_Dec2026.pdf",
                [
                    "Production DB write access restricted to 2 JIT break-glass roles (4-hour TTL).",
                    "Q4 recertification revoked 3 stale contractor accounts within 24 hours.",
                    "Maker-checker separation enforced between CI/CD authors and approvers.",
                ],
            ),
            ("org-finpay", "IFSCA-DL-06"): (
                "AWS_RegionLock_Residency_Diagram_2026.pdf",
                [
                    "AWS Organization SCP blocks resource creation outside ap-south-1 and ap-south-2.",
                    "Encrypted DR backups remain strictly within sovereign Indian regions.",
                    "Zero offshore SaaS processors receive raw PAN, Aadhaar, or account numbers.",
                ],
            ),
            ("org-finpay", "IFSCA-TP-08"): (
                "Subprocessor_Register_SBOM_Q4_2026.pdf",
                [
                    "Automated CycloneDX SBOM generated per container release; 0 critical CVEs.",
                    "Register lists 4 infrastructure vendors, all under DPA with 24h breach SLA.",
                ],
            ),
            ("org-clearledger", "IFSCA-AC-01"): (
                "ClearLedger_Okta_FIDO2_MFA_Report.pdf",
                [
                    "FIDO2 hardware security keys enforced across 100% of 68 workforce accounts.",
                    "Conditional access denies console login without hardware-bound MFA.",
                ],
            ),
            ("org-clearledger", "IFSCA-VM-05"): (
                "ClearLedger_CERTIn_VAPT_2026_Pending.pdf",
                [
                    "External API & web VAPT conducted by CERT-In empanelled auditor (pending reviewer sign-off).",
                    "0 Critical and 0 High open vulnerabilities reported post-retest.",
                ],
            ),
            ("org-vaultbridge", "IFSCA-AC-01"): (
                "VaultBridge_IAM_MFA_Draft_v1.pdf",
                [
                    "TOTP enabled for engineering admins; awaiting reviewer check on break-glass exemption policy.",
                ],
            ),
        }

        for org_id, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _ in orgs:
            states = org_control_states[org_id]
            for ctrl in BASE_CONTROLS:
                st = states[ctrl["id"]]
                ver_by = "Vikram Deshmukh (VendorShield Assurance Desk)" if st == "Approved" else None
                ver_at = past_iso(days=6) if st == "Approved" else None
                note = (
                    "Human reviewer verified uploaded PDF against IFSCA Cyber Guidelines (March 2025)."
                    if st == "Approved"
                    else ("Uploaded evidence queued for authorized human reviewer." if st == "Pending" else "")
                )
                conn.execute(
                    """
                    INSERT INTO controls (
                      id, org_id, title, domain, weight, ifsca_clause, rbi_tag, requirement,
                      evidence_hint, review_status, verification_mode, verified_by, verified_at,
                      reviewer_note, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'human_review', ?, ?, ?, ?)
                    """,
                    (
                        ctrl["id"], org_id, ctrl["title"], ctrl["domain"], ctrl["weight"],
                        ctrl["ifsca_clause"], ctrl["rbi_tag"], ctrl["requirement"],
                        ctrl["evidence_hint"], st, ver_by, ver_at, note, ver_at or now,
                    ),
                )

                # Seed real encrypted PDF document when mapped
                key = (org_id, ctrl["id"])
                if key in doc_meta_map:
                    fname, summary_pts = doc_meta_map[key]
                    storage_key, digest, size_b = _store_encrypted_pdf(
                        f"{org_id.upper()} | {ctrl['id']} | {ctrl['title']}",
                        [
                            "Classification: SYNTHETIC DEMO DATA — GIFT IFSC Compliance Evidence",
                            f"Framework: IFSCA Cyber Guidelines (March 2025) - {ctrl['ifsca_clause']}",
                            f"Mapped Secondary Tag: {ctrl['rbi_tag']}",
                            f"Control Status: {st}",
                            "",
                            "Extracted Control Assertions:",
                            *[f"  * {p}" for p in summary_pts],
                        ],
                    )
                    doc_id = f"DOC-{org_id.replace('org-', '')[:3].upper()}-{ctrl['id'][-2:]}-V1"
                    uploader = "usr-arjun" if org_id == "org-finpay" else ("usr-kavita" if org_id == "org-clearledger" else "usr-arjun")
                    rev_id = "usr-reviewer" if st == "Approved" else None
                    rev_at = past_iso(days=6) if st == "Approved" else None
                    rev_comment = "Verified against IFSCA clause checklist. Approved." if st == "Approved" else ""
                    conn.execute(
                        """
                        INSERT INTO documents (
                          id, org_id, control_id, version, file_name, content_type, size_bytes,
                          sha256, storage_key, uploaded_by, uploaded_at, review_status,
                          reviewer_id, reviewer_comment, reviewed_at, summary_points_json, is_demo
                        ) VALUES (?, ?, ?, 1, ?, 'application/pdf', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)
                        """,
                        (
                            doc_id, org_id, ctrl["id"], fname, size_b, digest, storage_key,
                            uploader, past_iso(days=8), "Approved" if st == "Approved" else "Pending",
                            rev_id, rev_comment, rev_at, json.dumps(summary_pts),
                        ),
                    )

        # Seed Access Requests & Active Grants
        # 1) Active grant: Aurelia Capital IFSC -> FinPay Tech (already approved)
        conn.execute(
            """
            INSERT INTO access_requests (
              id, org_id, institution_id, requested_by, purpose, scope,
              allowed_document_ids, duration_days, status, decision_by, decision_note,
              created_at, decided_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?)
            """,
            (
                "REQ-2026-001", "org-finpay", "inst-aurelia", "usr-siddharth",
                "Annual IFSC vendor onboarding & cyber due diligence",
                "read_only", "[]", 120, "usr-arjun",
                "Approved read-only Cyber Passport sharing for Q1-Q2 review.",
                past_iso(days=7), past_iso(days=6),
            ),
        )
        conn.execute(
            """
            INSERT INTO access_grants (
              id, request_id, org_id, institution_id, scope, allowed_document_ids,
              purpose, granted_by, status, granted_at, expires_at,
              onboarding_status, onboarding_note, onboarding_updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, 'accepted', ?, ?)
            """,
            (
                "GRT-2026-001", "REQ-2026-001", "org-finpay", "inst-aurelia",
                "read_only", "[]",
                "Annual IFSC vendor onboarding & cyber due diligence",
                "usr-arjun", past_iso(days=6), future_iso(days=114),
                "Accepted under conditional quarterly VAPT follow-up.", past_iso(days=5),
            ),
        )

        # 2) Pending request: GIFT IFSC Global Bank -> FinPay Tech (ready for live real-time approval!)
        conn.execute(
            """
            INSERT INTO access_requests (
              id, org_id, institution_id, requested_by, purpose, scope,
              allowed_document_ids, duration_days, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
            """,
            (
                "REQ-2026-002", "org-finpay", "inst-gift-bank", "usr-priya",
                "Pre-onboarding IFSCA March 2025 cyber risk assessment",
                "read_only", "[]", 90, past_iso(hours=2),
            ),
        )

        # 3) Active grant: GIFT IFSC Global Bank -> ClearLedger
        conn.execute(
            """
            INSERT INTO access_grants (
              id, request_id, org_id, institution_id, scope, allowed_document_ids,
              purpose, granted_by, status, granted_at, expires_at, onboarding_status
            ) VALUES (?, NULL, ?, ?, ?, '[]', ?, ?, 'active', ?, ?, 'pending')
            """,
            (
                "GRT-2026-002", "org-clearledger", "inst-gift-bank",
                "read_only", "Ongoing AML vendor surveillance review",
                "usr-kavita", past_iso(days=12), future_iso(days=78),
            ),
        )

        # Seed Notifications
        add_notification(
            conn,
            org_id="org-finpay",
            severity="warning",
            title="New Access Request Pending",
            message="GIFT IFSC Global Bank requested read-only access to your Cyber Passport (90 days).",
        )
        add_notification(
            conn,
            target_role="reviewer",
            severity="info",
            title="2 Documents Awaiting Verification",
            message="ClearLedger VAPT attestation and VaultBridge MFA draft are queued for human review.",
        )

        from backend.demo_seed import seed_five_demo_customers
        seed_five_demo_customers(
            conn,
            base_controls=BASE_CONTROLS,
            store_pdf_fn=_store_encrypted_pdf,
            append_audit_fn=append_audit,
            add_notification_fn=add_notification,
            now=now,
            past_iso_fn=past_iso,
            future_iso_fn=future_iso,
        )

        # Seed initial append-only Audit Events
        append_audit(
            conn,
            user_id="usr-priya", user_email="priya@giftbank.demo", role="bank_user",
            org_id="org-finpay", institution_id="inst-gift-bank",
            action="ACCESS_REQUEST_CREATED", resource="passport:org-finpay",
            purpose="Pre-onboarding IFSCA March 2025 cyber risk assessment",
            outcome="INFO", severity="info",
            details="REQ-2026-002 submitted requesting 90-day read-only access.",
        )
        append_audit(
            conn,
            user_id="usr-siddharth", user_email="siddharth@aurelia.demo", role="bank_user",
            org_id="org-finpay", institution_id="inst-aurelia",
            action="ONBOARDING_ACCEPTED", resource="org:org-finpay",
            purpose="Vendor onboarding decision",
            outcome="ALLOW", severity="success",
            details="Aurelia Capital IFSC accepted FinPay Tech for conditional onboarding.",
        )
        append_audit(
            conn,
            user_id="usr-reviewer", user_email="reviewer@vendorshield.demo", role="reviewer",
            org_id="org-finpay",
            action="CONTROL_APPROVED", resource="control:org-finpay:IFSCA-AC-04",
            purpose="Compliance assurance review",
            outcome="ALLOW", severity="success",
            details="Human reviewer verified RBAC_Access_Review_Matrix_Dec2026.pdf (+12 pts).",
        )
        append_audit(
            conn,
            user_id="usr-arjun", user_email="arjun@finpay.demo", role="org_admin",
            org_id="org-finpay", institution_id="inst-aurelia",
            action="ACCESS_GRANTED", resource="grant:GRT-2026-001",
            purpose="Consent-based passport sharing",
            outcome="ALLOW", severity="success",
            details="FinPay Tech approved read-only access for Aurelia Capital IFSC (120 days).",
        )
        append_audit(
            conn,
            user_id=None, user_email="unknown@external.demo", role=None,
            org_id="org-vaultbridge",
            action="UNAUTHORIZED_ACCESS", resource="document:DOC-VAU-01-V1",
            purpose="Unauthenticated download attempt blocked",
            outcome="DENY", severity="critical",
            details="Blocked request without valid MFA session token.",
            ip_address="198.51.100.42",
        )
