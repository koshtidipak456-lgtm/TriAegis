"""AI Policy Mapping Assistant — deterministic retrieval + optional Gemini API enhancement.

IMPORTANT: AI NEVER certifies an organization or approves regulatory compliance.
Final approval strictly requires an authorized human Compliance Reviewer.
"""
from __future__ import annotations

import json
import re
from typing import Any

from backend.config import GEMINI_API_KEY

RULES: list[dict[str, Any]] = [
    {
        "control_id": "IFSCA-AC-01",
        "keywords": ["mfa", "multi-factor", "fido2", "totp", "hardware", "2fa", "authenticator", "iam", "conditional access", "break-glass"],
        "required_hints": [("break-glass", "Explicitly state zero exemptions for break-glass/root accounts."), ("fido2|totp|hardware", "Specify phishing-resistant factor type (FIDO2/TOTP).")],
    },
    {
        "control_id": "IFSCA-CR-02",
        "keywords": ["aes-256", "aes256", "encrypt", "kms", "hsm", "fips", "tls 1.3", "key rotation", "at rest", "in transit", "cmk"],
        "required_hints": [("rotat|365|annual", "Include automated annual key rotation frequency."), ("tls 1\\.3|in transit", "Reference TLS 1.3 enforcement for data in transit.")],
    },
    {
        "control_id": "IFSCA-IR-03",
        "keywords": ["incident", "cert-in", "6 hour", "6-hour", "breach", "escalation", "tabletop", "playbook", "containment", "notify", "ifsca"],
        "required_hints": [("6[- ]hour|cert-in", "Explicitly embed the CERT-In 6-hour notification SLA."), ("tabletop|drill|simulation", "Attach semi-annual tabletop exercise evidence.")],
    },
    {
        "control_id": "IFSCA-AC-04",
        "keywords": ["rbac", "least privilege", "maker-checker", "segregation", "access review", "recertification", "role-based", "jit"],
        "required_hints": [("quarter|recertif|review", "Specify quarterly access recertification cadence."), ("maker-checker|segregation", "Document developer vs. production separation of duties.")],
    },
    {
        "control_id": "IFSCA-VM-05",
        "keywords": ["vapt", "penetration", "pen test", "vulnerability", "cert-in empanelled", "black-box", "grey-box", "retest", "cve", "owasp"],
        "required_hints": [("empanelled|independent|external", "Confirm testing by an independent CERT-In empanelled auditor."), ("30 day|retest|closure", "Document remediation SLA for critical/high findings.")],
    },
    {
        "control_id": "IFSCA-DL-06",
        "keywords": ["mumbai", "hyderabad", "ap-south-1", "ap-south-2", "localization", "residency", "india", "sovereign", "cross-border", "region"],
        "required_hints": [("dr|replica|hyderabad|ap-south-2", "Confirm DR replica residency strictly within India."), ("scp|geo|block", "Reference technical guardrails blocking offshore replication.")],
    },
    {
        "control_id": "IFSCA-LG-07",
        "keywords": ["siem", "log", "retention", "180", "cloudtrail", "worm", "ntp", "tamper", "immutable", "object lock", "audit trail"],
        "required_hints": [("180|365|retention", "Specify minimum 180-day tamper-evident retention duration."), ("ntp|sync", "Confirm NTP clock synchronization to authoritative Indian time source.")],
    },
    {
        "control_id": "IFSCA-TP-08",
        "keywords": ["sbom", "cyclonedx", "sub-processor", "subprocessor", "outsourced", "outsourcing", "vendor", "supply chain", "right-to-audit", "dpa"],
        "required_hints": [("audit|right-to-audit", "Include right-to-audit clauses in vendor DPAs."), ("sbom|cyclonedx", "Document automated SBOM generation per release.")],
    },
]


def extract_text_from_pdf_bytes(raw: bytes) -> str:
    """Lightweight PDF text extractor for simple text-based PDFs (stdlib only)."""
    decoded = raw.decode("latin-1", errors="ignore")
    chunks = re.findall(r"\(([^()]{3,200})\)\s*Tj", decoded)
    if chunks:
        return "\n".join(c.replace("\\(", "(").replace("\\)", ")") for c in chunks)
    # Fallback: printable ASCII sequences
    ascii_words = re.findall(r"[A-Za-z0-9\-_.,:/() ]{10,}", decoded)
    return " ".join(ascii_words[:100])


def analyze_policy_text(
    text: str,
    controls: list[dict[str, Any]],
    source_name: str = "Submitted Policy Excerpt",
) -> dict[str, Any]:
    clean = (text or "").strip()
    lower = clean.lower()
    ctrl_by_id = {c["id"]: c for c in controls}

    mappings: list[dict[str, Any]] = []
    for rule in RULES:
        matched_kws = [kw for kw in rule["keywords"] if kw in lower]
        if not matched_kws:
            continue
        ctrl = ctrl_by_id.get(rule["control_id"])
        if not ctrl:
            continue
        confidence = min(98, 52 + len(matched_kws) * 9)
        gaps: list[str] = []
        for pattern, hint in rule["required_hints"]:
            if not re.search(pattern, clean, re.I):
                gaps.append(hint)
        explanation = (
            f"Detected {len(matched_kws)} domain indicator(s) ({', '.join(matched_kws[:4])}) "
            f"referencing {ctrl['ifsca_clause']}."
        )
        mappings.append({
            "control_id": ctrl["id"],
            "title": ctrl["title"],
            "domain": ctrl["domain"],
            "ifsca_clause": ctrl["ifsca_clause"],
            "rbi_tag": ctrl["rbi_tag"],
            "current_status": ctrl["review_status"],
            "confidence": confidence,
            "matched_keywords": matched_kws[:8],
            "missing_evidence_hints": gaps,
            "explanation": explanation,
            "source_reference": source_name,
        })

    mappings.sort(key=lambda m: m["confidence"], reverse=True)

    # Identify unmapped controls across the organization's baseline
    matched_ids = {m["control_id"] for m in mappings}
    unaddressed_controls = [
        {"id": c["id"], "title": c["title"], "review_status": c["review_status"]}
        for c in controls
        if c["id"] not in matched_ids and c["review_status"] in ("Missing", "Self-Declared", "Rejected")
    ]

    llm_summary = None
    mode = "deterministic_rules"
    if GEMINI_API_KEY and clean:
        try:
            import urllib.request
            api_url = (
                "https://generativelanguage.googleapis.com/v1beta/models/"
                f"gemini-1.5-flash:generateContent?key={GEMINI_API_KEY}"
            )
            prompt = (
                "You are an IFSCA Cyber Guidelines (March 2025) compliance assistant. "
                "Summarize the key obligations and potential evidence gaps in this policy excerpt in 3 concise bullet points. "
                "Do NOT certify compliance.\n\n" + clean[:4000]
            )
            req = urllib.request.Request(
                api_url,
                data=json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            cand = data.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text")
            if cand:
                llm_summary = str(cand).strip()
                mode = "gemini_assisted"
        except Exception:
            llm_summary = None

    preliminary_report = {
        "source": source_name,
        "engine_mode": mode,
        "matched_control_count": len(mappings),
        "coverage_summary": (
            f"Policy excerpt maps to {len(mappings)} of {len(controls)} IFSCA controls. "
            f"{len(unaddressed_controls)} gap control(s) are not addressed by this document."
        ),
        "executive_note": llm_summary or (
            "Preliminary mapping completed via deterministic IFSCA clause matcher. "
            "Upload supporting artifacts for each suggested control and await authorized human reviewer verification."
        ),
        "disclaimer": (
            "AI-assisted preliminary analysis only. AI cannot certify an organization or approve regulatory compliance. "
            "Final approval remains strictly with an authorized human Compliance Reviewer."
        ),
    }

    return {
        "mappings": mappings,
        "unaddressed_controls": unaddressed_controls,
        "preliminary_report": preliminary_report,
    }
