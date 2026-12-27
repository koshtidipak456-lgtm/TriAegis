"""TriAegis — Cyber Insurance Connect & Regulatory Intelligence (India) API Router."""
from __future__ import annotations

import base64
import json
import re
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field

from backend.config import IS_PRODUCTION, MAX_UPLOAD_BYTES
from backend.db import append_audit, future_iso, get_db, utc_now_iso
from backend.security import make_synthetic_pdf
from backend.storage import get_decrypted_document, put_encrypted_document

router = APIRouter(prefix="/api", tags=["Cyber Insurance Connect"])

INSURANCE_DISCLAIMER = (
    "TriAegis does not directly underwrite, issue or sell insurance. TriAegis provides cybersecurity assessment, "
    "readiness and information-management technology and may facilitate a connection to appropriately authorised "
    "insurance providers or intermediaries. All insurance underwriting, quotations, pricing, policy issuance, "
    "policy terms, coverage decisions and claims decisions remain the responsibility of the relevant authorised "
    "insurance provider."
)

PARTNER_DIRECTORY = [
    {"name": "Tata AIG", "category": "General & Cyber Insurance", "enquiry_status": "Simulated Only", "integration_status": "Not Connected", "contact_status": "Research Listing", "product_info_status": "General Market Participant"},
    {"name": "ICICI Lombard", "category": "General & Cyber Insurance", "enquiry_status": "Simulated Only", "integration_status": "Not Connected", "contact_status": "Research Listing", "product_info_status": "General Market Participant"},
    {"name": "HDFC ERGO", "category": "General & Cyber Insurance", "enquiry_status": "Simulated Only", "integration_status": "Not Connected", "contact_status": "Research Listing", "product_info_status": "General Market Participant"},
    {"name": "Bajaj Allianz General Insurance", "category": "General & Cyber Insurance", "enquiry_status": "Simulated Only", "integration_status": "Not Connected", "contact_status": "Research Listing", "product_info_status": "General Market Participant"},
    {"name": "Raheja QBE", "category": "Specialty & Cyber Liability", "enquiry_status": "Simulated Only", "integration_status": "Not Connected", "contact_status": "Research Listing", "product_info_status": "General Market Participant"},
    {"name": "Royal Sundaram", "category": "General & Commercial Insurance", "enquiry_status": "Simulated Only", "integration_status": "Not Connected", "contact_status": "Research Listing", "product_info_status": "General Market Participant"},
]

COVERAGE_CATEGORIES = [
    {
        "id": "COV-BREACH",
        "title": "Data Breach and Privacy Liability",
        "tags": ["pii", "privacy", "dpdp", "healthcare", "finance", "cloud"],
        "covers": "Regulatory defence costs, customer notification, credit/identity monitoring, and third-party privacy claims.",
        "why": "Relevant when handling regulated customer PII, financial records, or health data under DPDP Act 2023.",
        "insurer_requests": "Data classification inventory, encryption-at-rest evidence, and privacy access controls.",
        "questions": "Are regulatory inquiries and DPDP penalty defence costs included? What sub-limits apply?",
        "limitations": "Prior known breaches, unencrypted portable media exclusions, and retroactive date limits.",
    },
    {
        "id": "COV-NET",
        "title": "Network Security Liability",
        "tags": ["network", "api", "cloud", "fintech", "bank", "it"],
        "covers": "Claims arising from unauthorized network access, malware transmission, or failure to prevent a cyber intrusion.",
        "why": "Protects B2B/API providers whose networks connect directly to banks, NBFCs, or enterprise clients.",
        "insurer_requests": "VAPT reports, firewall/WAF architecture, and MFA enforcement evidence.",
        "questions": "Does network security liability cover third-party API compromises and denial-of-service events?",
        "limitations": "Failure to maintain minimum security controls or unpatched known critical vulnerabilities.",
    },
    {
        "id": "COV-RANSOM",
        "title": "Cyber Extortion and Ransomware",
        "tags": ["ransomware", "extortion", "backup", "critical"],
        "covers": "Extortion negotiation specialists, forensic containment, and decryption/recovery support.",
        "why": "Ransomware remains the highest-severity operational threat across financial, healthcare, and manufacturing firms.",
        "insurer_requests": "Immutable/offline backup verification, EDR coverage, and MFA on remote access.",
        "questions": "Is there a co-insurance or sub-limit on ransomware, and which incident response panel must be used?",
        "limitations": "Strict panel-vendor requirements and compliance with sanctions/legal frameworks.",
    },
    {
        "id": "COV-BI",
        "title": "Business Interruption",
        "tags": ["interruption", "downtime", "cloud", "vendor", "manufacturing", "retail"],
        "covers": "Loss of net income and extra operating expenses caused by system downtime from a covered cyber event.",
        "why": "Quantifies financial exposure when core cloud platforms, payment rails, or ERP systems go offline.",
        "insurer_requests": "Business Continuity Plan (BCP), RTO/RPO targets, and dependent vendor concentration.",
        "questions": "What is the waiting period (e.g., 8–12 hours), and is Dependent Business Interruption (cloud/vendor outage) included?",
        "limitations": "Waiting period deductibles and exclusions for non-security infrastructure failures.",
    },
    {
        "id": "COV-IR",
        "title": "Digital Forensic and Incident Response Expenses",
        "tags": ["forensics", "ir", "cert-in", "all"],
        "covers": "Immediate 24x7 forensic investigators, containment engineers, and crisis communications.",
        "why": "Supports rapid evidence preservation and CERT-In 6-hour reporting coordination.",
        "insurer_requests": "Documented Incident Response Plan and SIEM log retention practices.",
        "questions": "Are pre-approved forensic retainers covered, and do IR costs erode the main policy limit?",
        "limitations": "Prior insurer consent requirements before engaging non-panel responders.",
    },
    {
        "id": "COV-LEGAL",
        "title": "Legal Defence Expenses",
        "tags": ["legal", "regulatory", "dpdp", "rbi", "sebi", "ifsca"],
        "covers": "External cyber counsel for breach notification obligations, contractual disputes, and regulatory inquiries.",
        "why": "Helps manage legal complexity across IFSCA, RBI, SEBI, CERT-In, and DPDP requirements.",
        "insurer_requests": "Compliance governance framework and contractual indemnity summaries.",
        "questions": "Is defence coverage provided inside or outside the aggregate policy limit?",
        "limitations": "Criminal fines or uninsurable statutory penalties.",
    },
    {
        "id": "COV-RESTORE",
        "title": "Data Restoration and Recovery",
        "tags": ["backup", "recovery", "ransomware", "data"],
        "covers": "Costs to recreate, restore, or decontaminate corrupted databases and software systems.",
        "why": "Essential when backups are partially affected or complex cloud workloads must be rebuilt.",
        "insurer_requests": "Backup frequency, air-gapped storage, and restoration drill records.",
        "questions": "Are third-party cloud recovery engineering fees covered?",
        "limitations": "Betterment exclusions (upgrades beyond pre-incident state).",
    },
    {
        "id": "COV-TP",
        "title": "Third-Party Liability",
        "tags": ["vendor", "third-party", "supply-chain", "saas"],
        "covers": "Liability claims from clients or partners impacted by a breach or outage originating in your systems or vendors.",
        "why": "Directly connects TriAegis third-party vendor risk findings to contractual liability exposure.",
        "insurer_requests": "Vendor risk management program, critical vendor list, and remediation tracking.",
        "questions": "Does the policy cover contingent liability arising from a compromised SaaS or cloud sub-processor?",
        "limitations": "Contractual liability assumptions beyond standard tort/statutory obligations.",
    },
]

REGULATORY_INDIA = [
    {
        "authority": "IFSCA",
        "document": "Guidelines on Cyber Security and Cyber Resilience for Regulated Entities in IFSCs",
        "publication_date": "March 2025",
        "category": "Regulatory Guidance",
        "entities": "IFSCA-regulated Banking Units (IBUs), FinTechs, Fund Managers, Broker-Dealers in GIFT IFSC",
        "requirement": "Governance, IAM/MFA, encryption, CERT-In 6-hour incident reporting, VAPT, India/IFSC resilience, and third-party risk.",
        "source_url": "https://ifsca.gov.in/",
        "applicability_notes": "Applies only to entities licensed/registered with IFSCA in GIFT IFSC.",
        "last_verified": "2026-12-01",
    },
    {
        "authority": "RBI",
        "document": "Master Direction on Information Technology Governance, Risk, Controls and Assurance Practices",
        "publication_date": "November 2023 (Effective April 2024)",
        "category": "Legal Requirement",
        "entities": "Scheduled Commercial Banks, NBFCs (Upper/Middle Layer), All India Financial Institutions",
        "requirement": "Board-level IT governance, business continuity, DR drills, cyber risk management, and independent assurance.",
        "source_url": "https://www.rbi.org.in/",
        "applicability_notes": "Scope depends on RBI entity tier and classification.",
        "last_verified": "2026-12-01",
    },
    {
        "authority": "RBI",
        "document": "Master Direction on Outsourcing of Information Technology Services",
        "publication_date": "April 2023 (Effective October 2023)",
        "category": "Legal Requirement",
        "entities": "RBI Regulated Entities (Banks, NBFCs, Cooperative Banks)",
        "requirement": "Due diligence on IT service providers, right-to-audit clauses, sub-contractor oversight, and exit/BCP plans.",
        "source_url": "https://www.rbi.org.in/",
        "applicability_notes": "Applies to material IT outsourcing arrangements of RBI-regulated entities.",
        "last_verified": "2026-12-01",
    },
    {
        "authority": "MeitY / Parliament of India",
        "document": "Digital Personal Data Protection Act, 2023 & DPDP Rules, 2025",
        "publication_date": "August 2023 / 2025 Rules",
        "category": "Legal Requirement",
        "entities": "Data Fiduciaries & Data Processors processing digital personal data in India",
        "requirement": "Reasonable security safeguards to prevent personal data breaches, breach intimation, and consent-based processing.",
        "source_url": "https://www.meity.gov.in/",
        "applicability_notes": "Subject to phased commencement notifications and Significant Data Fiduciary designations; review legal counsel for exact effective dates.",
        "last_verified": "2026-12-01",
    },
    {
        "authority": "CERT-In",
        "document": "Directions under sub-section (6) of section 70B of the Information Technology Act, 2000",
        "publication_date": "28 April 2022",
        "category": "Legal Requirement",
        "entities": "Service providers, intermediaries, data centres, body corporates, and government organisations in India",
        "requirement": "Mandatory reporting of specified cyber incidents within 6 hours, NTP clock sync, and 180-day log retention in India.",
        "source_url": "https://www.cert-in.org.in/",
        "applicability_notes": "Applies broadly across Indian corporate & technology entities.",
        "last_verified": "2026-12-01",
    },
    {
        "authority": "SEBI",
        "document": "Cybersecurity and Cyber Resilience Framework (CSCRF) for SEBI Regulated Entities",
        "publication_date": "August 2024",
        "category": "Legal Requirement",
        "entities": "MIIs, Qualified REs, Mid-size REs, Small-size REs, Self-certification REs (Brokers, AMCs, Depositories)",
        "requirement": "Graded compliance based on entity category, SOC onboarding, VAPT, SBOM, and Cyber Capability Index (CCI).",
        "source_url": "https://www.sebi.gov.in/",
        "applicability_notes": "Obligations vary strictly by SEBI CSCRF entity tier.",
        "last_verified": "2026-12-01",
    },
]


def _parse_json(val: Any, default: Any = None) -> Any:
    if val is None:
        return [] if default is None else default
    if isinstance(val, (list, dict)):
        return val
    try:
        return json.loads(val or "[]")
    except Exception:
        return [] if default is None else default


def _compute_readiness_score(controls: list[dict[str, Any]]) -> dict[str, Any]:
    total_weight = sum(int(c["weight"]) for c in controls) or 100
    earned = 0
    checked = 0
    self_decl = 0
    pending = 0
    missing = 0
    for c in controls:
        w = int(c["weight"])
        st = c["evidence_status"]
        if st == "Evidence Checked":
            earned += w
            checked += 1
        elif st == "Self-Declared":
            earned += round(w * 0.5)
            self_decl += 1
        elif st == "Pending Review":
            pending += 1
        else:
            missing += 1
    pct = round((earned / total_weight) * 100) if total_weight else 0
    return {
        "readiness_score": pct,
        "earned_points": earned,
        "total_weight": total_weight,
        "evidence_checked_count": checked,
        "self_declared_count": self_decl,
        "pending_review_count": pending,
        "missing_count": missing,
        "methodology": "Independent platform-generated readiness indicator: Evidence Checked = 100% weight, Self-Declared = 50% weight, Pending Review/Missing = 0%. Not insurer underwriting approval.",
    }


def _resolve_org(user: dict[str, Any], requested_org_id: str | None = None) -> str:
    if user["role"] in ("org_admin", "vendor_user"):
        if requested_org_id and requested_org_id != user["org_id"]:
            raise HTTPException(status_code=403, detail="Cross-organization access denied.")
        return user["org_id"]
    if requested_org_id:
        return requested_org_id
    return "org-apex"


def _assert_not_partner_write(user: dict[str, Any]) -> None:
    if user["role"] == "insurance_partner":
        raise HTTPException(status_code=403, detail="Insurance Partner role is read-only for explicitly consented records.")


class ReadinessUpdateRequest(BaseModel):
    evidence_status: str = Field(..., pattern="^(Evidence Checked|Self-Declared|Pending Review|Missing)$")
    recommendation: str | None = None


class CoverageExplorerRequest(BaseModel):
    org_type: str = "Fintech"
    business_size: str = "Mid-Market (50-500)"
    data_nature: str = "Financial & PII"
    data_sensitivity: str = "High"
    cloud_dependence: str = "High"
    vendor_dependence: str = "High"
    ransomware_exposure: str = "High"
    interruption_exposure: str = "High"


class EnquiryCreateRequest(BaseModel):
    org_id: str | None = None
    org_name: str = Field(..., min_length=2)
    org_type: str = "Fintech"
    business_email: str
    business_contact: str
    business_size: str = "50-250 employees"
    areas_of_interest: list[str] = []
    security_concerns: str = ""
    include_readiness_report: bool = True
    partner_name: str
    shared_sections: list[str] = []
    consent_accepted: bool


class PolicyCreateRequest(BaseModel):
    org_id: str | None = None
    insurer_name: str = Field(..., min_length=2)
    policy_ref: str = Field(..., min_length=2)
    coverage_period: str = "2026-04-01 to 2027-03-31"
    expiry_date: str = "2027-03-31"
    renewal_date: str = "2027-02-28"
    coverage_categories: list[str] = []
    policy_notes: str = ""
    file_name: str | None = None
    content_base64: str | None = None


class IncidentCreateRequest(BaseModel):
    org_id: str | None = None
    category: str = Field(..., min_length=2)
    discovered_at: str
    affected_systems: str
    affected_vendors: str = ""
    affected_services: str = ""
    business_impact: str
    summary: str
    response_actions: str = ""
    evidence_checklist: list[str] = []
    timeline: str = ""
    owner: str = "Security Operations Lead"
    outstanding_docs: str = ""


class InsuranceConsentCreateRequest(BaseModel):
    org_id: str | None = None
    recipient_name: str = Field(..., min_length=2)
    recipient_email: str = "partner@triaegis.demo"
    purpose: str = Field(..., min_length=3)
    shared_sections: list[str]
    duration_days: int = Field(30, ge=1, le=365)


def register_insurance_routes(main_app, get_current_user_dep):
    @router.get("/insurance/overview")
    def insurance_overview(org_id: str | None = None, user: dict[str, Any] = Depends(get_current_user_dep)):
        if user["role"] == "insurance_partner":
            raise HTTPException(status_code=403, detail="Insurance Partner must use consented shared views (/api/insurance/partner-shared).")
        target_org = _resolve_org(user, org_id)
        with get_db() as conn:
            org = conn.execute("SELECT * FROM organizations WHERE id = ?", (target_org,)).fetchone()
            if not org:
                raise HTTPException(status_code=404, detail="Organization not found.")
            r_ctrls = [dict(c) for c in conn.execute("SELECT * FROM cyber_readiness_controls WHERE org_id = ? ORDER BY id", (target_org,)).fetchall()]
            vendors = [dict(v) for v in conn.execute("SELECT * FROM vendors WHERE org_id = ?", (target_org,)).fetchall()]
            rems = [dict(r) for r in conn.execute("SELECT * FROM remediation_tasks WHERE org_id = ?", (target_org,)).fetchall()]
            pols = [dict(p) for p in conn.execute("SELECT * FROM insurance_policy_records WHERE org_id = ?", (target_org,)).fetchall()]
            enqs = [dict(e) for e in conn.execute("SELECT * FROM insurance_enquiries WHERE org_id = ?", (target_org,)).fetchall()]
            incs = [dict(i) for i in conn.execute("SELECT * FROM incident_readiness_records WHERE org_id = ?", (target_org,)).fetchall()]

        score_info = _compute_readiness_score(r_ctrls)
        open_gaps = score_info["pending_review_count"] + score_info["missing_count"]
        crit_vendors = sum(1 for v in vendors if v["criticality"] == "Critical")
        high_risk_vendors = sum(1 for v in vendors if v["risk_level"] in ("Critical", "High"))
        incomplete_vendors = sum(1 for v in vendors if int(v["assessment_progress"] or 0) < 80)
        rem_vendor_ids = {r["vendor_id"] for r in rems if r["status"] != "Resolved" and r.get("vendor_id")}
        approaching_renewal = sum(1 for p in pols if p["status"] in ("Expiring Soon", "Renewal Due"))

        is_demo_org = bool(org["is_demo"])
        exposure_chain = (
            [f"{org['name']} -> {v['name']} ({v['category']}) -> Cloud/Sub-processor (DEMO DATA)" for v in vendors[:3]]
            if is_demo_org else
            [f"{org['name']} -> {v['name']} ({v['category']})" for v in vendors[:3]]
        )
        alerts = [
            {
                "id": "SIM-ALT-01",
                "label": "SIMULATED DEMONSTRATION ALERT — NOT A LIVE SECURITY DETECTION",
                "category": "Ransomware Attempt via Third-Party API",
                "description": "Simulated lateral-movement probe via unverified vendor API token.",
                "impact": "Potential service disruption and data-encryption risk if immutable backups are missing.",
                "checklist": ["Verify MFA on API gateway", "Confirm immutable backup restore drill", "Check vendor incident contact"],
                "related_vendor": vendors[0]["name"] if vendors else "External API Vendor",
                "docs_needed": "API access logs & backup restoration log",
                "owner": "SOC & Vendor Risk Lead",
            },
            {
                "id": "SIM-ALT-02",
                "label": "SIMULATED DEMONSTRATION ALERT — NOT A LIVE SECURITY DETECTION",
                "category": "Credential-Stuffing Against Vendor Portal",
                "description": "Simulated elevated failed-login pattern targeting third-party support portal.",
                "impact": "Unauthorized access to shared configuration or support tickets.",
                "checklist": ["Enforce FIDO2/TOTP MFA", "Rotate shared service credentials", "Review audit trail"],
                "related_vendor": vendors[1]["name"] if len(vendors) > 1 else "Support SaaS",
                "docs_needed": "IAM conditional access export",
                "owner": "IAM Administrator",
            },
        ] if is_demo_org else []

        return {
            "org_id": target_org,
            "org_name": org["name"],
            "is_demo": is_demo_org,
            "disclaimer": INSURANCE_DISCLAIMER,
            "readiness": score_info,
            "indicators": {
                "readiness_score": score_info["readiness_score"],
                "open_readiness_gaps": open_gaps,
                "pending_enquiries": len(enqs),
                "active_policies": sum(1 for p in pols if p["status"] == "Active"),
                "policies_approaching_renewal": approaching_renewal,
                "incidents_in_progress": sum(1 for i in incs if i["status"] == "In Progress"),
                "total_active_vendors": len(vendors),
                "critical_vendors": crit_vendors,
                "high_risk_vendors": high_risk_vendors,
                "vendors_incomplete_evidence": incomplete_vendors,
                "vendors_with_remediations": len(rem_vendor_ids),
            },
            "exposure_note": "Third-party exposure indicates potential business dependency and security risk. It does not confirm that an attack has occurred.",
            "exposure_chains": exposure_chain,
            "simulated_alerts": alerts,
        }

    @router.get("/insurance/readiness")
    def get_readiness(org_id: str | None = None, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        target_org = _resolve_org(user, org_id)
        with get_db() as conn:
            rows = [dict(r) for r in conn.execute("SELECT * FROM cyber_readiness_controls WHERE org_id = ? ORDER BY id", (target_org,)).fetchall()]
        return {"org_id": target_org, "controls": rows, "summary": _compute_readiness_score(rows), "disclaimer": INSURANCE_DISCLAIMER}

    @router.patch("/insurance/readiness/{control_id}")
    def update_readiness_control(control_id: str, body: ReadinessUpdateRequest, request: Request, org_id: str | None = None, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        target_org = _resolve_org(user, org_id)
        if body.evidence_status == "Evidence Checked" and user["role"] not in ("reviewer", "admin"):
            raise HTTPException(status_code=403, detail="Only a Risk Analyst or Platform Owner can mark readiness control as Evidence Checked.")
        ver = "Verified" if body.evidence_status == "Evidence Checked" else ("Awaiting Analyst" if body.evidence_status == "Pending Review" else "Unverified")
        with get_db() as conn:
            row = conn.execute("SELECT * FROM cyber_readiness_controls WHERE org_id = ? AND id = ?", (target_org, control_id)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Readiness control not found.")
            rec = body.recommendation if body.recommendation is not None else row["recommendation"]
            conn.execute(
                "UPDATE cyber_readiness_controls SET evidence_status = ?, verification_status = ?, recommendation = ?, updated_at = ? WHERE org_id = ? AND id = ?",
                (body.evidence_status, ver, rec, utc_now_iso(), target_org, control_id),
            )
            rows = [dict(r) for r in conn.execute("SELECT * FROM cyber_readiness_controls WHERE org_id = ? ORDER BY id", (target_org,)).fetchall()]
            append_audit(
                conn, user_id=user["id"], user_email=user["email"], role=user["role"],
                org_id=target_org, action="READINESS_CONTROL_UPDATED", resource=f"readiness:{control_id}",
                purpose="Business cyber insurance readiness", outcome="ALLOW", severity="info",
                details=f"Updated {control_id} -> {body.evidence_status}.", ip_address=request.client.host if request.client else "127.0.0.1",
            )
        return {"controls": rows, "summary": _compute_readiness_score(rows)}

    @router.post("/insurance/coverage-explorer")
    def explore_coverage(body: CoverageExplorerRequest, user: dict[str, Any] = Depends(get_current_user_dep)):
        matched = []
        for cat in COVERAGE_CATEGORIES:
            relevance = "High Relevance" if (
                ("ransomware" in cat["tags"] and body.ransomware_exposure in ("High", "Critical"))
                or ("interruption" in cat["tags"] and body.interruption_exposure in ("High", "Critical"))
                or ("vendor" in cat["tags"] and body.vendor_dependence in ("High", "Critical"))
                or ("pii" in cat["tags"] and body.data_sensitivity in ("High", "Restricted"))
                or "all" in cat["tags"]
            ) else "Standard Educational Topic"
            matched.append({**cat, "relevance": relevance})
        return {
            "notice": "Coverage descriptions are general educational information. Actual coverage depends on the insurer's policy wording, limits, conditions, exclusions and underwriting assessment.",
            "disclaimer": INSURANCE_DISCLAIMER,
            "categories": matched,
        }

    @router.get("/insurance/partners")
    def get_partners(user: dict[str, Any] = Depends(get_current_user_dep)):
        return {
            "label": "POTENTIAL PARTNER / DEMONSTRATION DIRECTORY",
            "notice": "These organisations are listed as potential insurance-market participants for demonstration and research purposes. No official partnership, appointment, API integration or endorsement is implied.",
            "partners": PARTNER_DIRECTORY,
        }

    @router.get("/insurance/enquiries")
    def list_enquiries(org_id: str | None = None, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        target_org = _resolve_org(user, org_id)
        with get_db() as conn:
            rows = [dict(r) for r in conn.execute("SELECT * FROM insurance_enquiries WHERE org_id = ? ORDER BY created_at DESC", (target_org,)).fetchall()]
        for r in rows:
            r["areas_of_interest"] = _parse_json(r.get("areas_of_interest"))
            r["shared_sections"] = _parse_json(r.get("shared_sections"))
        return {"enquiries": rows, "disclaimer": INSURANCE_DISCLAIMER}

    @router.post("/insurance/enquiries")
    def create_enquiry(body: EnquiryCreateRequest, request: Request, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        if not body.consent_accepted:
            raise HTTPException(status_code=400, detail="Explicit information-sharing consent is required.")
        target_org = _resolve_org(user, body.org_id)
        eid = f"ENQ-{uuid.uuid4().hex[:8].upper()}"
        now = utc_now_iso()
        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO insurance_enquiries (
                  id, org_id, org_name, org_type, business_email, business_contact, business_size,
                  areas_of_interest, security_concerns, include_readiness_report, partner_name,
                  shared_sections, consent_accepted, status, created_by, is_demo, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, 'Simulated Enquiry Recorded', ?, ?, ?)
                """,
                (
                    eid, target_org, body.org_name.strip(), body.org_type, body.business_email.strip(),
                    body.business_contact.strip(), body.business_size, json.dumps(body.areas_of_interest),
                    body.security_concerns.strip(), bool(body.include_readiness_report), body.partner_name,
                    json.dumps(body.shared_sections), user["id"], not IS_PRODUCTION, now,
                ),
            )
            append_audit(
                conn, user_id=user["id"], user_email=user["email"], role=user["role"],
                org_id=target_org, action="INSURANCE_ENQUIRY_SIMULATED", resource=f"enquiry:{eid}",
                purpose="Simulated insurance consultation request", outcome="ALLOW", severity="info",
                details=f"Recorded simulated enquiry {eid} for {body.partner_name}. No external insurer contacted.",
            )
        return {
            "id": eid,
            "status": "Simulated Enquiry Recorded",
            "confirmation": "DEMO ENQUIRY CREATED SUCCESSFULLY — NO INSURER OR BROKER HAS BEEN CONTACTED.",
        }

    @router.get("/insurance/policies")
    def list_policies(org_id: str | None = None, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        target_org = _resolve_org(user, org_id)
        with get_db() as conn:
            rows = [dict(r) for r in conn.execute("SELECT * FROM insurance_policy_records WHERE org_id = ? ORDER BY expiry_date ASC", (target_org,)).fetchall()]
        for r in rows:
            r["coverage_categories"] = _parse_json(r.get("coverage_categories"))
            r.pop("storage_key", None)
        return {"policies": rows}

    @router.post("/insurance/policies")
    def create_policy(body: PolicyCreateRequest, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        target_org = _resolve_org(user, body.org_id)
        pid = f"POL-{uuid.uuid4().hex[:8].upper()}"
        stored_ref = None
        fname = body.file_name
        if body.content_base64:
            raw = base64.b64decode(body.content_base64.split(",", 1)[-1], validate=True)
            if len(raw) > MAX_UPLOAD_BYTES or not raw.startswith(b"%PDF-"):
                raise HTTPException(status_code=400, detail="Policy document must be a valid PDF under 10 MB.")
            stored_ref = put_encrypted_document(f"policies/{uuid.uuid4().hex}.enc", raw)
            fname = re.sub(r"[^A-Za-z0-9._-]", "_", fname or f"{pid}.pdf")
        else:
            pdf = make_synthetic_pdf(f"TriAegis Policy Record | {body.policy_ref}", [f"Insurer: {body.insurer_name}", f"Coverage: {body.coverage_period}", "SYNTHETIC DEMO DATA — Not an official policy"])
            stored_ref = put_encrypted_document(f"policies/{uuid.uuid4().hex}.enc", pdf)
            fname = fname or f"{body.policy_ref}_Summary_DEMO.pdf"

        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO insurance_policy_records (
                  id, org_id, insurer_name, policy_ref, coverage_period, expiry_date, renewal_date,
                  coverage_categories, policy_notes, storage_key, file_name, status, is_demo, created_by, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?)
                """,
                (pid, target_org, body.insurer_name.strip(), body.policy_ref.strip(), body.coverage_period, body.expiry_date, body.renewal_date, json.dumps(body.coverage_categories), body.policy_notes, stored_ref, fname, not IS_PRODUCTION, user["id"], utc_now_iso()),
            )
            append_audit(conn, user_id=user["id"], user_email=user["email"], role=user["role"], org_id=target_org, action="POLICY_RECORD_ADDED", resource=f"policy:{pid}", outcome="ALLOW", severity="info", details=f"Stored encrypted policy {body.policy_ref}.")
        return {"id": pid, "file_name": fname, "status": "Active"}

    @router.get("/insurance/policies/{policy_id}/download")
    def download_policy(policy_id: str, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        with get_db() as conn:
            p = conn.execute("SELECT * FROM insurance_policy_records WHERE id = ?", (policy_id,)).fetchone()
            if not p:
                raise HTTPException(status_code=404, detail="Policy not found.")
            _resolve_org(user, p["org_id"])
            if not p["storage_key"]:
                pdf = make_synthetic_pdf(f"TriAegis Policy Record | {p['policy_ref']}", [f"Insurer: {p['insurer_name']}", f"Period: {p['coverage_period']}", "SYNTHETIC DEMO DATA"])
            else:
                pdf = get_decrypted_document(p["storage_key"])
                if pdf is None:
                    raise HTTPException(status_code=404, detail="Encrypted policy file not found.")
        return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="{p["file_name"] or "policy.pdf"}"', "Cache-Control": "no-store"})

    @router.get("/insurance/incidents")
    def list_incidents(org_id: str | None = None, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        target_org = _resolve_org(user, org_id)
        with get_db() as conn:
            rows = [dict(r) for r in conn.execute("SELECT * FROM incident_readiness_records WHERE org_id = ? ORDER BY created_at DESC", (target_org,)).fetchall()]
        for r in rows:
            r["evidence_checklist"] = _parse_json(r.get("evidence_checklist"))
        return {"incidents": rows, "disclaimer": "TriAegis incident documentation assists with organising information. It is not a formal insurance claim submission, legal opinion, regulatory notification or confirmation of policy coverage."}

    @router.post("/insurance/incidents")
    def create_incident(body: IncidentCreateRequest, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        target_org = _resolve_org(user, body.org_id)
        iid = f"INC-{uuid.uuid4().hex[:8].upper()}"
        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO incident_readiness_records (
                  id, org_id, category, discovered_at, affected_systems, affected_vendors, affected_services,
                  business_impact, summary, response_actions, evidence_checklist, timeline, owner,
                  status, outstanding_docs, is_demo, created_by, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Progress', ?, ?, ?, ?)
                """,
                (iid, target_org, body.category, body.discovered_at, body.affected_systems, body.affected_vendors, body.affected_services, body.business_impact, body.summary, body.response_actions, json.dumps(body.evidence_checklist), body.timeline, body.owner, body.outstanding_docs, not IS_PRODUCTION, user["id"], utc_now_iso()),
            )
            append_audit(conn, user_id=user["id"], user_email=user["email"], role=user["role"], org_id=target_org, action="INCIDENT_RECORD_CREATED", resource=f"incident:{iid}", outcome="ALLOW", severity="warning", details=f"Created incident readiness dossier {iid}: {body.category}.")
        return {"id": iid, "status": "In Progress"}

    @router.get("/insurance/incidents/{incident_id}/summary-pdf")
    def download_incident_summary(incident_id: str, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        with get_db() as conn:
            inc = conn.execute("SELECT * FROM incident_readiness_records WHERE id = ?", (incident_id,)).fetchone()
            if not inc:
                raise HTTPException(status_code=404, detail="Incident record not found.")
            _resolve_org(user, inc["org_id"])
        pdf = make_synthetic_pdf(
            f"TriAegis Incident & Claims Readiness Summary ({inc['id']})",
            [
                f"Category: {inc['category']} | Discovered: {inc['discovered_at']}",
                f"Affected Systems: {inc['affected_systems']}",
                f"Affected Vendors: {inc['affected_vendors'] or 'None specified'}",
                f"Business Impact: {inc['business_impact'][:95]}",
                f"Summary: {inc['summary'][:95]}",
                f"Actions Recorded: {inc['response_actions'][:95]}",
                f"Timeline: {inc['timeline'][:95]}",
                f"Outstanding Docs: {inc['outstanding_docs'] or 'None'}",
                "NOTICE: Organising tool only; not a formal claim submission or regulatory filing.",
            ],
        )
        return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="{inc["id"]}_Summary.pdf"', "Cache-Control": "no-store"})

    @router.get("/insurance/consents")
    def list_insurance_consents(org_id: str | None = None, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        target_org = _resolve_org(user, org_id)
        with get_db() as conn:
            rows = [dict(r) for r in conn.execute("SELECT * FROM insurance_consent_records WHERE org_id = ? ORDER BY created_at DESC", (target_org,)).fetchall()]
        for r in rows:
            r["shared_sections"] = _parse_json(r.get("shared_sections"))
        return {"consents": rows}

    @router.post("/insurance/consents")
    def create_insurance_consent(body: InsuranceConsentCreateRequest, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        target_org = _resolve_org(user, body.org_id)
        cid = f"ICN-{uuid.uuid4().hex[:8].upper()}"
        exp = future_iso(days=body.duration_days)
        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO insurance_consent_records (
                  id, org_id, recipient_name, recipient_email, purpose, shared_sections,
                  status, expires_at, granted_by, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
                """,
                (cid, target_org, body.recipient_name.strip(), body.recipient_email.strip().lower(), body.purpose.strip(), json.dumps(body.shared_sections), exp, user["id"], utc_now_iso()),
            )
            append_audit(conn, user_id=user["id"], user_email=user["email"], role=user["role"], org_id=target_org, action="INSURANCE_CONSENT_GRANTED", resource=f"consent:{cid}", outcome="ALLOW", severity="info", details=f"Granted sharing to {body.recipient_name} for {body.shared_sections}.")
        return {"id": cid, "status": "active", "expires_at": exp}

    @router.post("/insurance/consents/{consent_id}/revoke")
    def revoke_insurance_consent(consent_id: str, user: dict[str, Any] = Depends(get_current_user_dep)):
        _assert_not_partner_write(user)
        with get_db() as conn:
            row = conn.execute("SELECT * FROM insurance_consent_records WHERE id = ?", (consent_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Consent record not found.")
            _resolve_org(user, row["org_id"])
            conn.execute("UPDATE insurance_consent_records SET status = 'revoked', revoked_at = ? WHERE id = ?", (utc_now_iso(), consent_id))
            append_audit(conn, user_id=user["id"], user_email=user["email"], role=user["role"], org_id=row["org_id"], action="INSURANCE_CONSENT_REVOKED", resource=f"consent:{consent_id}", outcome="ALLOW", severity="warning", details=f"Revoked insurance sharing consent {consent_id}.")
        return {"id": consent_id, "status": "revoked"}

    @router.get("/insurance/partner-shared")
    def partner_shared_view(user: dict[str, Any] = Depends(get_current_user_dep)):
        """Insurance Partner Demo Role: ONLY sees explicitly consented, non-revoked, unexpired records."""
        if user["role"] not in ("insurance_partner", "admin"):
            raise HTTPException(status_code=403, detail="Insurance Partner role required.")
        now_iso = utc_now_iso()
        with get_db() as conn:
            consents = [dict(r) for r in conn.execute("SELECT * FROM insurance_consent_records WHERE status = 'active' AND expires_at > ? ORDER BY created_at DESC", (now_iso,)).fetchall()]
            shared = []
            for c in consents:
                sections = _parse_json(c.get("shared_sections"))
                org = conn.execute("SELECT id, name, category, passport_id FROM organizations WHERE id = ?", (c["org_id"],)).fetchone()
                if not org:
                    continue
                payload: dict[str, Any] = {"consent_id": c["id"], "organization": dict(org), "purpose": c["purpose"], "expires_at": c["expires_at"], "shared_sections": sections}
                if "Business Cyber Insurance Readiness Indicator" in sections or "Insurance Readiness Summary" in sections:
                    r_ctrls = [dict(rc) for rc in conn.execute("SELECT * FROM cyber_readiness_controls WHERE org_id = ?", (c["org_id"],)).fetchall()]
                    payload["readiness_summary"] = _compute_readiness_score(r_ctrls)
                if "Vendor Cyber Passport" in sections:
                    payload["passport_id"] = org["passport_id"]
                shared.append(payload)
        return {"shared_records": shared, "disclaimer": INSURANCE_DISCLAIMER}

    @router.get("/regulatory/india")
    def get_regulatory_india(user: dict[str, Any] = Depends(get_current_user_dep)):
        return {
            "notice": "TriAegis is a software platform, not a regulator, legal adviser or official compliance-certification body.",
            "frameworks": REGULATORY_INDIA,
        }

    main_app.include_router(router)
