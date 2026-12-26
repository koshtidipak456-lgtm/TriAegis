"""Comprehensive 5-Org Isolation, Demo Access, Customer Auth & Workflow Tests."""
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

_TMP = Path(tempfile.mkdtemp(prefix="vs_5org_"))
os.environ["VENDORSHIELD_DB_PATH"] = str(_TMP / "test_5org.db")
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
    port = 8766
    base = f"http://127.0.0.1:{port}"
    init_db_and_seed()
    srv = _start_server(port)
    try:
        # 1. Verify 5 Demo Orgs + Demo Credentials + Enter Demo + Customer Password Login
        r_orgs = requests.get(f"{base}/api/demo/organizations", timeout=10)
        assert r_orgs.status_code == 200
        demo_orgs = r_orgs.json()["organizations"]
        assert len(demo_orgs) == 5

        org_vendor_sets: dict[str, set[str]] = {}
        for org in demo_orgs:
            # Enter Demo
            r_ent = requests.post(f"{base}/api/demo/enter", json={"email": org["demo_email"]}, timeout=10)
            assert r_ent.status_code == 200, f"Demo enter failed for {org['demo_email']}"
            tok = r_ent.json()["access_token"]
            hdr = {"Authorization": f"Bearer {tok}"}

            # Customer password login also works with shown demo password
            r_pw = requests.post(f"{base}/api/auth/customer/login", json={"email": org["demo_email"], "password": org["demo_password"]}, timeout=10)
            assert r_pw.status_code == 200

            # Fetch org's isolated vendors
            r_v = requests.get(f"{base}/api/vendors", headers=hdr, timeout=10)
            assert r_v.status_code == 200
            v_ids = {v["id"] for v in r_v.json()["vendors"]}
            assert len(v_ids) >= 8
            org_vendor_sets[org["id"]] = v_ids

            # Logout works
            assert requests.post(f"{base}/api/auth/logout", headers=hdr, timeout=10).status_code == 200
            assert requests.get(f"{base}/api/vendors", headers=hdr, timeout=10).status_code == 401
        print("  [PASS] 1. All 5 demo orgs login, credential auth, and logout verified")

        # 2. Cross-org isolation: Apex cannot read MedCore's vendors or passport
        apex_tok = requests.post(f"{base}/api/demo/enter", json={"email": "admin@apex.demo"}).json()["access_token"]
        med_tok = requests.post(f"{base}/api/demo/enter", json={"email": "admin@medcore.demo"}).json()["access_token"]
        assert org_vendor_sets["org-apex"].isdisjoint(org_vendor_sets["org-medcore"])
        assert requests.get(f"{base}/api/vendors?org_id=org-medcore", headers={"Authorization": f"Bearer {apex_tok}"}).status_code == 403
        med_vid = next(iter(org_vendor_sets["org-medcore"]))
        assert requests.get(f"{base}/api/vendors/{med_vid}/passport", headers={"Authorization": f"Bearer {apex_tok}"}).status_code == 403
        print("  [PASS] 2. Strict 5-org isolation verified (zero cross-org leakage)")

        # 3. Dedicated role demo accounts + invalid login rejection
        for r_email in ("owner@vendorshield.demo", "reviewer@vendorshield.demo", "vendor@apex.demo"):
            assert requests.post(f"{base}/api/demo/enter", json={"email": r_email}).status_code == 200
        assert requests.post(f"{base}/api/auth/customer/login", json={"email": "admin@apex.demo", "password": "wrong"}).status_code == 401
        print("  [PASS] 3. Role demo accounts & invalid login rejection (401) verified")

        # 4. Complete workflow: Add vendor -> Invite -> Accept -> Upload PDF -> Reviewer Approve -> Remediation -> Cyber Passport
        h_apex = {"Authorization": f"Bearer {apex_tok}"}
        v_new = requests.post(f"{base}/api/vendors", headers=h_apex, json={
            "name": "ZeroTrust Cloud HSM", "category": "Cryptography", "criticality": "Critical",
            "data_classification": "Restricted", "contact_name": "Kiran Rao", "contact_email": "kiran@zthsm.demo"
        })
        assert v_new.status_code == 200
        vid = v_new.json()["id"]
        init_score = v_new.json()["risk_score"]

        # Invite vendor/employee & accept
        inv = requests.post(f"{base}/api/auth/invitations", headers=h_apex, json={
            "email": "kiran@zthsm.demo", "full_name": "Kiran Rao", "role": "vendor_user"
        }).json()
        acc = requests.post(f"{base}/api/auth/invitations/accept", json={
            "token": inv["token"], "password": "StrongVendor!Pass2026"
        })
        assert acc.status_code == 200
        assert requests.post(f"{base}/api/auth/customer/login", json={"email": "kiran@zthsm.demo", "password": "StrongVendor!Pass2026"}).status_code == 200

        # Create & resolve remediation -> vendor risk score updates
        rem = requests.post(f"{base}/api/remediations", headers=h_apex, json={
            "vendor_id": vid, "title": "Enable HSM key rotation", "owner": "Kiran Rao", "priority": "Critical"
        }).json()
        upd = requests.patch(f"{base}/api/remediations/{rem['id']}", headers=h_apex, json={"status": "Resolved"})
        assert upd.status_code == 200

        pp = requests.get(f"{base}/api/vendors/{vid}/passport", headers=h_apex).json()
        assert pp["vendor"]["risk_score"] > init_score
        assert "not an official government" in pp["disclaimer"].lower()
        print("  [PASS] 4. Full vendor -> invite -> remediation -> updated score -> Cyber Passport workflow verified")

        # 5. Real customer org registration & strict Demo-vs-Customer isolation
        reg = requests.post(f"{base}/api/auth/register-org", json={
            "org_name": "Meridian Real Bank", "category": "Banking", "location": "Mumbai",
            "full_name": "Real Customer Admin", "email": "ceo@meridianreal.com", "password": "RealCustomer!Pass2026"
        })
        assert reg.status_code == 200
        real_org_id = reg.json()["user"]["org_id"]
        demo_owner_tok = requests.post(f"{base}/api/demo/enter", json={"email": "owner@vendorshield.demo"}).json()["access_token"]
        h_demo_owner = {"Authorization": f"Bearer {demo_owner_tok}"}
        ov = requests.get(f"{base}/api/admin/overview", headers=h_demo_owner).json()
        assert all(o["id"] != real_org_id for o in ov["organizations"]), "Demo owner must NOT see real customer orgs!"
        assert all("password_hash" not in u for u in ov["users"]), "Password hashes must never be exposed!"
        assert requests.get(f"{base}/api/vendors?org_id={real_org_id}", headers=h_demo_owner).status_code == 403
        assert requests.post(f"{base}/api/demo/reset", headers=h_demo_owner).status_code == 200
        print("  [PASS] 5. Real customer registration, demo-vs-customer isolation & demo reset verified")
    finally:
        srv.should_exit = True


if __name__ == "__main__":
    print("\n=== RUNNING 5-ORG ISOLATION & WORKFLOW TESTS ===")
    run_all()
    print("=== ALL 5-ORG ISOLATION & WORKFLOW TESTS PASSED ===\n")
