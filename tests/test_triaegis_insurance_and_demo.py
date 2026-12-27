"""TriAegis Regression & Cyber Insurance Connect Tests."""
from __future__ import annotations

import os
import sys
import tempfile
import threading
import time
from pathlib import Path

import requests
import uvicorn

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

_TMP = Path(tempfile.mkdtemp(prefix="ta_test_"))
os.environ["VENDORSHIELD_DB_PATH"] = str(_TMP / "test_triaegis.db")
os.environ["VENDORSHIELD_DEMO_MODE"] = "true"

from backend.db import init_db_and_seed  # noqa: E402
from backend.main import app  # noqa: E402


def _start_server(port: int) -> uvicorn.Server:
    cfg = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning")
    srv = uvicorn.Server(cfg)
    t = threading.Thread(target=srv.run, daemon=True)
    t.start()
    for _ in range(50):
        try:
            r = requests.get(f"http://127.0.0.1:{port}/api/health", timeout=0.5)
            if r.status_code == 200:
                return srv
        except Exception:
            time.sleep(0.1)
    raise RuntimeError("Server did not start")


def run_all() -> None:
    port = 8768
    base = f"http://127.0.0.1:{port}"
    init_db_and_seed()
    srv = _start_server(port)
    try:
        # 1. Repeated Demo Login Regression across all 5 orgs + all 4 roles
        demo = requests.get(f"{base}/api/demo/organizations", timeout=10).json()
        assert len(demo["organizations"]) == 5
        assert len(demo["roles"]) == 4

        for _ in range(2):
            for acc in demo["organizations"] + demo["roles"]:
                em = acc.get("demo_email") or acc["email"]
                r = requests.post(f"{base}/api/demo/enter", json={"email": em}, timeout=10)
                assert r.status_code == 200, f"Demo enter failed for {em}: {r.text}"
                tok = r.json()["access_token"]
                assert requests.get(f"{base}/api/auth/me", headers={"Authorization": f"Bearer {tok}"}, timeout=10).status_code == 200
                assert requests.post(f"{base}/api/auth/logout", headers={"Authorization": f"Bearer {tok}"}, timeout=10).status_code == 200
        print("  [PASS] 1. Repeated Demo Login regression (5 orgs + 4 roles + logout) passed")

        # 2. Readiness Assessment & Separation from Vendor Risk Score
        apex_tok = requests.post(f"{base}/api/demo/enter", json={"email": "admin@apex.demo"}).json()["access_token"]
        h_apex = {"Authorization": f"Bearer {apex_tok}"}
        rev_tok = requests.post(f"{base}/api/demo/enter", json={"email": "reviewer@vendorshield.demo"}).json()["access_token"]
        h_rev = {"Authorization": f"Bearer {rev_tok}"}

        vendors_before = requests.get(f"{base}/api/vendors", headers=h_apex).json()["vendors"]
        rd_before = requests.get(f"{base}/api/insurance/readiness", headers=h_apex).json()
        score_before = rd_before["summary"]["readiness_score"]

        # Org admin cannot self-approve Evidence Checked
        assert requests.patch(f"{base}/api/insurance/readiness/RC-TPR-09", headers=h_apex, json={"evidence_status": "Evidence Checked"}).status_code == 403
        # Org admin can set Self-Declared -> score updates
        upd_sd = requests.patch(f"{base}/api/insurance/readiness/RC-TPR-09", headers=h_apex, json={"evidence_status": "Self-Declared"})
        assert upd_sd.status_code == 200 and upd_sd.json()["summary"]["readiness_score"] > score_before
        # Risk Analyst can set Evidence Checked -> score updates further
        upd_ec = requests.patch(f"{base}/api/insurance/readiness/RC-TPR-09?org_id=org-apex", headers=h_rev, json={"evidence_status": "Evidence Checked"})
        assert upd_ec.status_code == 200 and upd_ec.json()["summary"]["readiness_score"] >= upd_sd.json()["summary"]["readiness_score"]
        # Vendor risk scores remain untouched
        vendors_after = requests.get(f"{base}/api/vendors", headers=h_apex).json()["vendors"]
        assert [(v["id"], v["risk_score"]) for v in vendors_before] == [(v["id"], v["risk_score"]) for v in vendors_after]
        print("  [PASS] 2. Readiness assessment scoring & strict separation from Vendor Risk Score verified")

        # 3. Coverage Explorer, Partner Directory, Simulated Enquiry
        cov = requests.post(f"{base}/api/insurance/coverage-explorer", headers=h_apex, json={"org_type": "Bank", "ransomware_exposure": "Critical"}).json()
        assert len(cov["categories"]) == 8 and "educational information" in cov["notice"].lower()
        pts = requests.get(f"{base}/api/insurance/partners", headers=h_apex).json()
        assert pts["label"] == "POTENTIAL PARTNER / DEMONSTRATION DIRECTORY" and len(pts["partners"]) == 6
        enq = requests.post(f"{base}/api/insurance/enquiries", headers=h_apex, json={
            "org_name": "Apex Financial Services", "org_type": "Bank", "business_email": "admin@apex.demo",
            "business_contact": "+91-9000000000", "partner_name": "Tata AIG", "consent_accepted": True,
            "security_concerns": "Third-party API resilience",
        })
        assert enq.status_code == 200 and "NO INSURER OR BROKER HAS BEEN CONTACTED" in enq.json()["confirmation"]
        print("  [PASS] 3. Coverage Explorer, Partner Directory & Simulated Enquiry verified")

        # 4. Policy Vault & Incident Summary PDF
        pol = requests.post(f"{base}/api/insurance/policies", headers=h_apex, json={
            "insurer_name": "Sample Insurer", "policy_ref": "TEST-POL-2026",
        }).json()
        pol_dl = requests.get(f"{base}/api/insurance/policies/{pol['id']}/download", headers=h_apex)
        assert pol_dl.status_code == 200 and pol_dl.content.startswith(b"%PDF-")
        # Cross-org block
        med_tok = requests.post(f"{base}/api/demo/enter", json={"email": "admin@medcore.demo"}).json()["access_token"]
        assert requests.get(f"{base}/api/insurance/policies/{pol['id']}/download", headers={"Authorization": f"Bearer {med_tok}"}).status_code == 403

        inc = requests.post(f"{base}/api/insurance/incidents", headers=h_apex, json={
            "category": "API Probe", "discovered_at": "2026-12-27T10:00:00Z",
            "affected_systems": "Gateway", "business_impact": "Low", "summary": "Contained",
        }).json()
        inc_pdf = requests.get(f"{base}/api/insurance/incidents/{inc['id']}/summary-pdf", headers=h_apex)
        assert inc_pdf.status_code == 200 and inc_pdf.content.startswith(b"%PDF-")
        print("  [PASS] 4. Policy Vault PDF, cross-org isolation & Incident Summary PDF verified")

        # 5. Insurance Partner Consent Sharing & Revocation
        part_tok = requests.post(f"{base}/api/demo/enter", json={"email": "partner@triaegis.demo"}).json()["access_token"]
        h_part = {"Authorization": f"Bearer {part_tok}"}
        # Partner cannot access unrelated org vendors
        assert requests.get(f"{base}/api/vendors?org_id=org-apex", headers=h_part).status_code == 403
        cons = requests.post(f"{base}/api/insurance/consents", headers=h_apex, json={
            "recipient_name": "Tata AIG Demo", "purpose": "Readiness preview",
            "shared_sections": ["Business Cyber Insurance Readiness Indicator", "Vendor Cyber Passport"],
        }).json()
        shared1 = requests.get(f"{base}/api/insurance/partner-shared", headers=h_part).json()["shared_records"]
        assert any(s["consent_id"] == cons["id"] for s in shared1)
        assert requests.post(f"{base}/api/insurance/consents/{cons['id']}/revoke", headers=h_apex).status_code == 200
        shared2 = requests.get(f"{base}/api/insurance/partner-shared", headers=h_part).json()["shared_records"]
        assert all(s["consent_id"] != cons["id"] for s in shared2)
        print("  [PASS] 5. Insurance Partner consent sharing, isolation & immediate revocation verified")

        # 6. Regulatory Intelligence (India)
        reg_in = requests.get(f"{base}/api/regulatory/india", headers=h_apex).json()
        assert len(reg_in["frameworks"]) >= 6
        print("  [PASS] 6. Regulatory Intelligence (India) verified")
    finally:
        srv.should_exit = True


if __name__ == "__main__":
    print("\n=== RUNNING TRIAEGIS INSURANCE & DEMO REGRESSION TESTS ===")
    run_all()
    print("=== ALL TRIAEGIS TESTS PASSED ===\n")
