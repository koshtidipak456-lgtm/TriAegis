"""Synthetic DEMO DATA generator for the 5 independent VendorShield demo organizations."""
from __future__ import annotations

import json
import uuid
from typing import Any

from backend.security import generate_totp_secret, hash_password

DEMO_CUSTOMER_PASSWORD = "Demo@VendorShield2026"

FIVE_DEMO_ORGS: list[dict[str, Any]] = [
    {
        "id": "org-apex",
        "name": "Apex Financial Services",
        "short_name": "Apex Financial",
        "initials": "AF",
        "category": "Banking and Financial Services",
        "location": "Mumbai & GIFT City, India",
        "cin": "U65990MH2019PLC321001",
        "passport_id": "VS-CUST-2026-APEX",
        "primary_contact": "Rohan Kulkarni · CISO",
        "email": "admin@apex.demo",
        "admin_name": "Rohan Kulkarni",
        "admin_title": "Chief Information Security Officer",
        "employees": "1,420 employees",
        "cloud_region": "AWS ap-south-1 (Mumbai)",
        "verification_status": "verified",
        "valid_until": "31 Dec 2027",
        "controls": {
            "IFSCA-AC-01": "Approved",
            "IFSCA-CR-02": "Approved",
            "IFSCA-IR-03": "Approved",
            "IFSCA-AC-04": "Approved",
            "IFSCA-VM-05": "Pending",
            "IFSCA-DL-06": "Approved",
            "IFSCA-LG-07": "Self-Declared",
            "IFSCA-TP-08": "Missing",
        },
        "vendors": [
            ("PayCore Clearing Ltd", "Payment Rail", "Critical", "Restricted PII", "Neha Joshi", "neha@paycore.demo", 86, "Low", 92, "2027-03-15"),
            ("SwiftLedger HSM", "Cryptography & KMS", "Critical", "PCI / Key Material", "Vikram Bhat", "vikram@swiftledger.demo", 91, "Low", 100, "2027-06-01"),
            ("FinTrace AML Cloud", "Compliance SaaS", "High", "Confidential", "Anjali Rao", "anjali@fintrace.demo", 72, "Medium", 78, "2027-02-20"),
            ("ShieldNet WAF", "Network Security", "High", "Internal", "Karan Desai", "karan@shieldnet.demo", 64, "Medium", 70, "2027-04-10"),
            ("VaultCore Backup", "Backup & DR", "Critical", "Restricted PII", "Sonal Patil", "sonal@vaultcore.demo", 48, "High", 55, "2027-01-25"),
            ("KYCVerify India", "Identity Verification", "High", "Restricted PII", "Amit Shah", "amit@kycverify.demo", 38, "Critical", 40, "2027-01-12"),
            ("TreasuryPulse API", "Treasury Analytics", "Medium", "Confidential", "Meera Nair", "meera@treasurypulse.demo", 79, "Low", 85, "2027-05-18"),
            ("DocuSignet Archive", "Document Archival", "Medium", "Confidential", "Tarun Verma", "tarun@docusignet.demo", 68, "Medium", 75, "2027-07-01"),
            ("PulseSOC Managed", "Managed SIEM/SOC", "Critical", "Security Logs", "Deepak Iyer", "deepak@pulsesoc.demo", 84, "Low", 90, "2027-08-12"),
        ],
    },
    {
        "id": "org-novatech",
        "name": "NovaTech Solutions",
        "short_name": "NovaTech",
        "initials": "NT",
        "category": "IT and Technology",
        "location": "Bengaluru, India",
        "cin": "U72900KA2020PTC441002",
        "passport_id": "VS-CUST-2026-NOVA",
        "primary_contact": "Sneha Iyer · VP Security",
        "email": "admin@novatech.demo",
        "admin_name": "Sneha Iyer",
        "admin_title": "VP, Cloud Security & Compliance",
        "employees": "680 employees",
        "cloud_region": "GCP asia-south1 (Mumbai)",
        "verification_status": "verified",
        "valid_until": "15 Nov 2027",
        "controls": {
            "IFSCA-AC-01": "Approved",
            "IFSCA-CR-02": "Approved",
            "IFSCA-IR-03": "Self-Declared",
            "IFSCA-AC-04": "Approved",
            "IFSCA-VM-05": "Approved",
            "IFSCA-DL-06": "Pending",
            "IFSCA-LG-07": "Approved",
            "IFSCA-TP-08": "Self-Declared",
        },
        "vendors": [
            ("KubeScale Cloud", "Container Platform", "Critical", "Production Telemetry", "Arvind Menon", "arvind@kubescale.demo", 88, "Low", 94, "2027-04-22"),
            ("CodeGuard SAST", "AppSec Tooling", "High", "Source Code", "Pooja Hegde", "pooja@codeguard.demo", 82, "Low", 88, "2027-05-30"),
            ("AuthOrbit SSO", "Identity Provider", "Critical", "Auth Credentials", "Nikhil Kapur", "nikhil@authorbit.demo", 90, "Low", 96, "2027-06-15"),
            ("LogStream Observability", "SIEM & Logging", "High", "System Logs", "Divya Krishnan", "divya@logstream.demo", 67, "Medium", 72, "2027-02-14"),
            ("DevPipeline CI", "CI/CD Runner", "High", "Build Artifacts", "Rishi Malhotra", "rishi@devpipeline.demo", 44, "High", 50, "2027-01-19"),
            ("EdgeCDN Global", "CDN & DNS", "Medium", "Public / Edge", "Tara Sen", "tara@edgecdn.demo", 76, "Low", 82, "2027-07-10"),
            ("HelpDeskAI SaaS", "Customer Support", "Medium", "Customer PII", "Varun Bose", "varun@helpdeskai.demo", 35, "Critical", 38, "2027-01-08"),
            ("PeopleOps HR", "HRIS & Payroll", "High", "Employee PII", "Shreya Das", "shreya@peopleops.demo", 61, "Medium", 66, "2027-03-28"),
        ],
    },
    {
        "id": "org-globalretail",
        "name": "Global Retail Group",
        "short_name": "Global Retail",
        "initials": "GR",
        "category": "Retail and E-commerce",
        "location": "Gurugram, India",
        "cin": "U52100HR2018PLC092003",
        "passport_id": "VS-CUST-2026-GRET",
        "primary_contact": "Manish Khanna · Head of InfoSec",
        "email": "admin@globalretail.demo",
        "admin_name": "Manish Khanna",
        "admin_title": "Head of Information Security",
        "employees": "2,150 employees",
        "cloud_region": "AWS ap-south-1 (Mumbai)",
        "verification_status": "conditional",
        "valid_until": "20 Oct 2027",
        "controls": {
            "IFSCA-AC-01": "Approved",
            "IFSCA-CR-02": "Self-Declared",
            "IFSCA-IR-03": "Missing",
            "IFSCA-AC-04": "Approved",
            "IFSCA-VM-05": "Rejected",
            "IFSCA-DL-06": "Approved",
            "IFSCA-LG-07": "Pending",
            "IFSCA-TP-08": "Missing",
        },
        "vendors": [
            ("CartPay Gateway", "Checkout Payments", "Critical", "PCI Cardholder", "Sandeep Gill", "sandeep@cartpay.demo", 78, "Low", 84, "2027-04-05"),
            ("OmniShip Logistics", "Fulfillment API", "High", "Customer Addresses", "Ritu Sharma", "ritu@omniship.demo", 59, "Medium", 64, "2027-02-11"),
            ("LoyaltyCloud CRM", "Marketing & Loyalty", "High", "Customer PII", "Gaurav Jain", "gaurav@loyaltycloud.demo", 42, "High", 46, "2027-01-21"),
            ("POSConnect Retail", "Point of Sale", "Critical", "Transaction Data", "Nitin Arora", "nitin@posconnect.demo", 69, "Medium", 74, "2027-03-19"),
            ("PromoEngine SaaS", "Dynamic Pricing", "Medium", "Internal", "Kavya Bansal", "kavya@promoengine.demo", 81, "Low", 86, "2027-06-25"),
            ("WarehouseIoT Sync", "Inventory Sensors", "Medium", "Operational", "Harsh Vardhan", "harsh@warehouseiot.demo", 36, "Critical", 40, "2027-01-14"),
            ("FraudShield AI", "Fraud Detection", "High", "Transaction Logs", "Pallavi Roy", "pallavi@fraudshield.demo", 74, "Medium", 80, "2027-05-02"),
            ("CatalogCDN Media", "Digital Assets", "Low", "Public", "Zubin Mehta", "zubin@catalogcdn.demo", 89, "Low", 95, "2027-09-01"),
        ],
    },
    {
        "id": "org-medcore",
        "name": "MedCore Healthcare",
        "short_name": "MedCore",
        "initials": "MC",
        "category": "Healthcare",
        "location": "Hyderabad, India",
        "cin": "U85110TG2019PTC133004",
        "passport_id": "VS-CUST-2026-MEDC",
        "primary_contact": "Dr. Nandini Rao · Chief Risk Officer",
        "email": "admin@medcore.demo",
        "admin_name": "Dr. Nandini Rao",
        "admin_title": "Chief Risk & Privacy Officer",
        "employees": "940 employees",
        "cloud_region": "Azure Central India (Pune)",
        "verification_status": "verified",
        "valid_until": "10 Dec 2027",
        "controls": {
            "IFSCA-AC-01": "Approved",
            "IFSCA-CR-02": "Approved",
            "IFSCA-IR-03": "Approved",
            "IFSCA-AC-04": "Self-Declared",
            "IFSCA-VM-05": "Approved",
            "IFSCA-DL-06": "Approved",
            "IFSCA-LG-07": "Missing",
            "IFSCA-TP-08": "Pending",
        },
        "vendors": [
            ("ClinVault EHR", "Electronic Health Records", "Critical", "PHI / Medical", "Dr. Sameer Joshi", "sameer@clinvault.demo", 92, "Low", 96, "2027-07-18"),
            ("DiagnoPACS Cloud", "Medical Imaging", "Critical", "PHI / DICOM", "Aarti Kulkarni", "aarti@diagnopacs.demo", 83, "Low", 88, "2027-05-12"),
            ("LabLink HL7", "Diagnostics Integration", "High", "PHI / Lab Results", "Prakash Nair", "prakash@lablink.demo", 63, "Medium", 70, "2027-02-28"),
            ("TeleMed Video", "Telehealth Platform", "High", "PHI / Audio-Video", "Swati Deshmukh", "swati@telemed.demo", 47, "High", 52, "2027-01-29"),
            ("PharmaSupply ERP", "Pharmacy Inventory", "Medium", "Confidential", "Rajeshwari Iyer", "raji@pharmasupply.demo", 77, "Low", 82, "2027-06-09"),
            ("ClaimBridge TPA", "Insurance Claims", "High", "PHI / Financial", "Mohan Krishnan", "mohan@claimbridge.demo", 39, "Critical", 42, "2027-01-11"),
            ("BioBackup Vault", "Immutable Backup", "Critical", "PHI Backups", "Lata Menon", "lata@biobackup.demo", 85, "Low", 90, "2027-08-21"),
            ("PatientPortal App", "Patient Engagement", "High", "PHI / Mobile", "Kishore Reddy", "kishore@patientportal.demo", 58, "Medium", 65, "2027-03-14"),
        ],
    },
    {
        "id": "org-vertex",
        "name": "Vertex Manufacturing",
        "short_name": "Vertex Mfg",
        "initials": "VM",
        "category": "Manufacturing",
        "location": "Pune, India",
        "cin": "U29100PN2017PLC170005",
        "passport_id": "VS-CUST-2026-VRTX",
        "primary_contact": "Suresh Deshpande · OT/IT Security Lead",
        "email": "admin@vertex.demo",
        "admin_name": "Suresh Deshpande",
        "admin_title": "Director, OT & Enterprise Security",
        "employees": "1,850 employees",
        "cloud_region": "AWS ap-south-2 (Hyderabad)",
        "verification_status": "conditional",
        "valid_until": "30 Sep 2027",
        "controls": {
            "IFSCA-AC-01": "Self-Declared",
            "IFSCA-CR-02": "Approved",
            "IFSCA-IR-03": "Pending",
            "IFSCA-AC-04": "Approved",
            "IFSCA-VM-05": "Missing",
            "IFSCA-DL-06": "Approved",
            "IFSCA-LG-07": "Approved",
            "IFSCA-TP-08": "Rejected",
        },
        "vendors": [
            ("SCADAShield OT", "OT/ICS Monitoring", "Critical", "Plant Telemetry", "Vinayak Patil", "vinayak@scadashield.demo", 74, "Medium", 80, "2027-04-17"),
            ("CADVault PLM", "Engineering IP", "Critical", "Trade Secrets / CAD", "Ashwini Gokhale", "ashwini@cadvault.demo", 84, "Low", 90, "2027-06-22"),
            ("SupplyChainEDI", "Vendor EDI", "High", "Commercial Contracts", "Pranav Joshi", "pranav@supplychainedi.demo", 55, "Medium", 60, "2027-02-09"),
            ("RoboticTelemetry", "Robotics Cloud", "High", "OT Telemetry", "Nitin Kulkarni", "nitin@robotictelemetry.demo", 41, "High", 48, "2027-01-22"),
            ("FactoryERP Suite", "Manufacturing ERP", "Critical", "Financial & Inventory", "Madhuri Rao", "madhuri@factoryerp.demo", 79, "Low", 85, "2027-05-27"),
            ("FleetTrack IoT", "Logistics GPS", "Medium", "Operational", "Omkar Shinde", "omkar@fleettrack.demo", 68, "Medium", 75, "2027-07-15"),
            ("QualityInspect AI", "Vision QA", "Medium", "Plant Images", "Tejaswini Kale", "tejaswini@qualityai.demo", 37, "Critical", 42, "2027-01-16"),
            ("PlantAccess Badge", "Physical Access", "High", "Employee Biometrics", "Sagar Bhosale", "sagar@plantaccess.demo", 62, "Medium", 68, "2027-03-30"),
        ],
    },
]


def seed_five_demo_customers(conn, *, base_controls: list[dict[str, Any]], store_pdf_fn, append_audit_fn, add_notification_fn, now: str, past_iso_fn, future_iso_fn) -> None:
    """Seed the 5 independent demo customer organizations, their admins, vendors, controls, docs, and remediations."""
    demo_pw_hash = hash_password(DEMO_CUSTOMER_PASSWORD)

    for idx, org in enumerate(FIVE_DEMO_ORGS):
        conn.execute(
            """
            INSERT INTO organizations (
              id, name, short_name, initials, category, location, cin, passport_id,
              primary_contact, email, employees, cloud_region, verification_status,
              valid_until, is_demo, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)
            """,
            (
                org["id"], org["name"], org["short_name"], org["initials"],
                org["category"], org["location"], org["cin"], org["passport_id"],
                org["primary_contact"], org["email"], org["employees"],
                org["cloud_region"], org["verification_status"], org["valid_until"], now,
            ),
        )

        admin_uid = f"usr-demo-{org['id'].replace('org-', '')}"
        conn.execute(
            """
            INSERT INTO users (
              id, email, password_hash, full_name, title, role, org_id, institution_id,
              totp_secret, mfa_enabled, is_active, failed_login_count, created_at
            ) VALUES (?, ?, ?, ?, ?, 'org_admin', ?, NULL, ?, TRUE, TRUE, 0, ?)
            """,
            (admin_uid, org["email"], demo_pw_hash, org["admin_name"], org["admin_title"], org["id"], generate_totp_secret(), now),
        )

        # Controls + Evidence Documents with expiry dates
        for c_idx, ctrl in enumerate(base_controls):
            st = org["controls"].get(ctrl["id"], "Missing")
            ver_by = "Vikram Deshmukh · Lead Compliance Reviewer" if st == "Approved" else None
            ver_at = past_iso_fn(days=5 + idx) if st == "Approved" else None
            conn.execute(
                """
                INSERT INTO controls (
                  id, org_id, title, domain, weight, ifsca_clause, rbi_tag, requirement,
                  evidence_hint, review_status, verification_mode, verified_by, verified_at,
                  reviewer_note, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'human_review', ?, ?, ?, ?)
                """,
                (
                    ctrl["id"], org["id"], ctrl["title"], ctrl["domain"], ctrl["weight"],
                    ctrl["ifsca_clause"], ctrl["rbi_tag"], ctrl["requirement"], ctrl["evidence_hint"],
                    st, ver_by, ver_at,
                    "Verified by VendorShield Assurance Desk." if st == "Approved" else ("Evidence rejected: missing auditor sign-off." if st == "Rejected" else ""),
                    now,
                ),
            )
            if st in ("Approved", "Pending", "Rejected"):
                fname = f"{org['short_name'].replace(' ', '_')}_{ctrl['id']}_Evidence.pdf"
                pts = [f"{ctrl['title']} attestation for {org['name']}", f"Control status: {st} (DEMO DATA)"]
                storage_key, digest, size_b = store_pdf_fn(fname, [f"Organization: {org['name']}", f"Control: {ctrl['id']} - {ctrl['title']}", *pts])
                doc_id = f"DOC-{org['id'].replace('org-', '').upper()}-{ctrl['id'][-2:]}"
                expiry = "2027-02-15" if c_idx % 3 == 0 else "2027-09-30"
                conn.execute(
                    """
                    INSERT INTO documents (
                      id, org_id, control_id, version, file_name, content_type, size_bytes,
                      sha256, storage_key, uploaded_by, uploaded_at, review_status,
                      reviewer_id, reviewer_comment, reviewed_at, summary_points_json, expiry_date, is_demo
                    ) VALUES (?, ?, ?, 1, ?, 'application/pdf', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)
                    """,
                    (
                        doc_id, org["id"], ctrl["id"], fname, size_b, digest, storage_key,
                        admin_uid, past_iso_fn(days=7 + c_idx), st,
                        "usr-reviewer" if st in ("Approved", "Rejected") else None,
                        "Approved against control checklist." if st == "Approved" else ("Missing independent auditor signature." if st == "Rejected" else ""),
                        ver_at, json.dumps(pts), expiry,
                    ),
                )

        # Vendors per organization
        for v_idx, (v_name, v_cat, v_crit, v_class, c_name, c_email, r_score, r_lvl, prog, next_re) in enumerate(org["vendors"], start=1):
            vid = f"VND-{org['id'].replace('org-', '').upper()}-{v_idx:02d}"
            v_pass = f"VS-VND-{org['id'].replace('org-', '').upper()}-{v_idx:03d}"
            conn.execute(
                """
                INSERT INTO vendors (
                  id, org_id, name, category, criticality, data_classification,
                  contact_name, contact_email, risk_score, risk_level,
                  assessment_progress, next_reassessment, passport_id, status, is_demo, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', TRUE, ?)
                """,
                (vid, org["id"], v_name, v_cat, v_crit, v_class, c_name, c_email, r_score, r_lvl, prog, next_re, v_pass, now),
            )

        # Remediation tasks for missing/rejected/high-risk items
        rem_items = [
            (f"REM-{org['id'].replace('org-', '').upper()}-01", f"VND-{org['id'].replace('org-', '').upper()}-05", "IFSCA-VM-05", "Submit independent VAPT closure report", org["admin_name"], "High", "2027-01-20", "Open", "Awaiting CERT-In empanelled auditor re-test."),
            (f"REM-{org['id'].replace('org-', '').upper()}-02", f"VND-{org['id'].replace('org-', '').upper()}-06", "IFSCA-TP-08", "Upload signed sub-processor register & SBOM", org["admin_name"], "Critical", "2027-01-10", "Overdue", "Critical third-party risk gap flagged during onboarding."),
            (f"REM-{org['id'].replace('org-', '').upper()}-03", f"VND-{org['id'].replace('org-', '').upper()}-03", "IFSCA-LG-07", "Enable 180-day immutable SIEM log retention", org["admin_name"], "Medium", "2027-02-05", "In Progress", "Log archival bucket policy drafted."),
        ]
        for rid, vid, cid, title, owner, prio, due, rst, rcomm in rem_items:
            conn.execute(
                """
                INSERT INTO remediation_tasks (
                  id, org_id, vendor_id, control_id, title, owner, priority, due_date, status, comments, is_demo, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?)
                """,
                (rid, org["id"], vid, cid, title, owner, prio, due, rst, rcomm, now, now),
            )

        add_notification_fn(
            conn,
            org_id=org["id"],
            severity="warning",
            title=f"{org['short_name']} · Remediation Action Due",
            message=f"Critical vendor risk remediation pending for {org['vendors'][5][0]} (DEMO DATA).",
        )
        append_audit_fn(
            conn,
            user_id=admin_uid, user_email=org["email"], role="org_admin",
            org_id=org["id"], action="ORG_DEMO_INITIALIZED", resource=f"org:{org['id']}",
            purpose="Isolated demo environment setup", outcome="INFO", severity="info",
            details=f"Seeded {len(org['vendors'])} vendors and 8 controls for {org['name']} (DEMO DATA).",
        )

    # Dedicated Demo Role Accounts: Platform Owner & Vendor User
    conn.execute(
        """
        INSERT INTO users (
          id, email, password_hash, full_name, title, role, org_id, institution_id,
          totp_secret, mfa_enabled, is_active, failed_login_count, created_at
        ) VALUES (?, ?, ?, ?, ?, 'admin', NULL, NULL, ?, TRUE, TRUE, 0, ?)
        """,
        ("usr-demo-owner", "owner@vendorshield.demo", demo_pw_hash, "Siddharth Nair", "Platform Owner (Demo)", generate_totp_secret(), now),
    )
    conn.execute(
        """
        INSERT INTO users (
          id, email, password_hash, full_name, title, role, org_id, institution_id,
          totp_secret, mfa_enabled, is_active, failed_login_count, created_at
        ) VALUES (?, ?, ?, ?, ?, 'vendor_user', 'org-apex', NULL, ?, TRUE, TRUE, 0, ?)
        """,
        ("usr-demo-vendor", "vendor@apex.demo", demo_pw_hash, "Neha Joshi", "Vendor Security Lead · PayCore (Demo)", generate_totp_secret(), now),
    )


READINESS_CONTROLS_TEMPLATE: list[dict[str, Any]] = [
    ("RC-MFA-01", "MFA & Privileged Access Security", "Enforce phishing-resistant MFA on all admin, VPN, cloud, and email accounts.", "Prevents credential-stuffing and unauthorized lateral movement.", 15, "IAM MFA enforcement export & privileged access review"),
    ("RC-VAPT-02", "VAPT & Vulnerability Management", "Regular external/internal vulnerability scanning and annual penetration testing.", "Identifies exploitable perimeter and application weaknesses early.", 15, "Latest VAPT attestation & critical patch SLA report"),
    ("RC-BCP-03", "Backup & Disaster Recovery", "Immutable, offline/air-gapped backups with tested restoration drills.", "Critical defence against ransomware encryption and data loss.", 15, "Immutable backup policy & latest DR restoration test log"),
    ("RC-EDR-04", "Endpoint Protection (EDR/XDR)", "Managed EDR/antivirus deployed across all corporate workstations and servers.", "Detects and isolates malware and anomalous endpoint execution.", 10, "EDR agent coverage report (>95% endpoints)"),
    ("RC-ENC-05", "Data Encryption & Protection", "AES-256 encryption at rest and TLS 1.2+/1.3 in transit with managed keys.", "Limits data-breach impact if storage or traffic is intercepted.", 10, "KMS encryption snapshot & TLS configuration scan"),
    ("RC-IR-06", "Incident Response Preparedness", "Documented 24x7 incident response plan and CERT-In 6-hour escalation playbook.", "Accelerates containment and reduces business interruption losses.", 10, "Signed Incident Response Plan & tabletop drill summary"),
    ("RC-BCM-07", "Business Continuity Management", "Defined RTO/RPO targets and continuity runbooks for critical services.", "Minimizes operational downtime during cyber disruptions.", 10, "Business Continuity Plan (BCP) & RTO/RPO matrix"),
    ("RC-POL-08", "Security Policies & Staff Awareness", "Annual cybersecurity awareness training and phishing simulations for staff.", "Reduces human-factor phishing and social-engineering exposure.", 5, "Training completion log & phishing simulation metrics"),
    ("RC-TPR-09", "Third-Party & Vendor Risk", "Structured vendor security assessments and contractual security clauses.", "Mitigates supply-chain and fourth-party concentration risk.", 10, "Active vendor risk register & critical vendor passports"),
]


def seed_readiness_for_org(conn, org_id: str, org_name: str, is_demo: bool, now: str) -> None:
    """Idempotently seed Cyber Insurance Readiness controls (and demo policy/incident sample for demo orgs)."""
    demo_statuses = ["Evidence Checked", "Evidence Checked", "Self-Declared", "Evidence Checked", "Evidence Checked", "Pending Review", "Self-Declared", "Evidence Checked", "Missing"]
    for i, (cid, title, desc, imp, weight, ev_req) in enumerate(READINESS_CONTROLS_TEMPLATE):
        st = demo_statuses[i % len(demo_statuses)] if is_demo else "Missing"
        ver = "Verified" if st == "Evidence Checked" else ("Awaiting Analyst" if st == "Pending Review" else "Unverified")
        miss = "" if st == "Evidence Checked" else f"Upload {ev_req.lower()} to strengthen readiness."
        rec = "Maintain quarterly review cadence." if st == "Evidence Checked" else f"Complete {title} evidence submission."
        conn.execute(
            """
            INSERT INTO cyber_readiness_controls (
              id, org_id, title, description, importance, weight, evidence_required,
              evidence_status, verification_status, missing_info, recommendation, review_date, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2027-06-30', ?)
            """,
            (cid, org_id, title, desc, imp, weight, ev_req, st, ver, miss, rec, now),
        )

    if is_demo:
        pol_cnt = conn.execute("SELECT COUNT(*) FROM insurance_policy_records WHERE org_id = ?", (org_id,)).fetchone()[0]
        if pol_cnt == 0:
            conn.execute(
                """
                INSERT INTO insurance_policy_records (
                  id, org_id, insurer_name, policy_ref, coverage_period, expiry_date, renewal_date,
                  coverage_categories, policy_notes, file_name, status, is_demo, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Expiring Soon', TRUE, ?)
                """,
                (
                    f"POL-{org_id.replace('org-', '').upper()}-01", org_id,
                    "Sample Insurer (DEMO DATA)", f"DEMO-CYB-{org_id.replace('org-', '').upper()}-2026",
                    "2026-04-01 to 2027-03-31", "2027-03-31", "2027-02-28",
                    json.dumps(["Cyber Extortion & Ransomware", "Data Breach & Privacy Liability", "Incident Response"]),
                    f"Synthetic demonstration policy record for {org_name}. Not an actual insurance contract.",
                    f"{org_id}_Sample_Policy_Summary_DEMO.pdf", now,
                ),
            )
        inc_cnt = conn.execute("SELECT COUNT(*) FROM incident_readiness_records WHERE org_id = ?", (org_id,)).fetchone()[0]
        if inc_cnt == 0:
            conn.execute(
                """
                INSERT INTO incident_readiness_records (
                  id, org_id, category, discovered_at, affected_systems, affected_vendors, affected_services,
                  business_impact, summary, response_actions, evidence_checklist, timeline, owner,
                  status, outstanding_docs, is_demo, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Progress', ?, TRUE, ?)
                """,
                (
                    f"INC-{org_id.replace('org-', '').upper()}-01", org_id,
                    "Simulated Third-Party API Credential Probe", "2026-12-20T09:30:00Z",
                    "API Gateway & Vendor Webhook", "External Payment/API Vendor", "Partner Webhook Ingestion",
                    "Potential temporary throttling; no confirmed customer data exfiltration (DEMO DATA).",
                    "Simulated readiness drill to organize forensic logs, vendor notifications, and claim checklist.",
                    "1. Rotated API keys; 2. Enabled WAF rate limit; 3. Notified vendor security contact.",
                    json.dumps(["API Gateway access logs", "Key rotation timestamp", "Vendor incident confirmation"]),
                    "09:30 UTC Alert detected -> 09:45 UTC Keys rotated -> 10:15 UTC Vendor contacted",
                    "Security Operations Lead", "Final forensic sign-off memo", now,
                ),
            )

