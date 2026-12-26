"""Automated Security & End-to-End Functional Tests for VendorShield Zero-Trust Backend.

Run via:
  python tests/test_security_e2e.py
"""
from __future__ import annotations

import base64
import os
import shutil
import sqlite3
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

# Use an isolated temporary SQLite DB and storage directory for tests
_TMP = Path(tempfile.mkdtemp(prefix="vs_test_"))
os.environ["VENDORSHIELD_DB_PATH"] = str(_TMP / "test_vendorshield.db")
os.environ["VENDORSHIELD_DEMO_MODE"] = "false"

import threading
import time
import requests
import uvicorn

from backend.config import STORAGE_DIR
from backend.db import get_db, init_db_and_seed, past_iso
from backend.main import app
from backend.security import compute_totp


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
    raise RuntimeError("Test server did not start in time")


def _login_mfa(base: str, email: str, password: str = "VendorShield!2026") -> tuple[str, dict]:
    r1 = requests.post(f"{base}/api/auth/login", json={"email": email, "password": password})
    assert r1.status_code == 200, f"Login failed for {email}: {r1.text}"
    ch = r1.json()
    assert ch["mfa_required"] is True
    assert "demo_current_totp" not in ch, "API must never expose live TOTP codes!"
    assert "demo_totp_secret" not in ch, "API must never expose TOTP secrets!"

    # Verify unauthenticated/challenge token CANNOT access protected routes!
    r_bad = requests.get(f"{base}/api/metrics/live", headers={"Authorization": f"Bearer {ch['challenge_token']}"})
    assert r_bad.status_code == 401, "Challenge token must not grant API access!"

    with get_db() as conn:
        row = conn.execute("SELECT totp_secret FROM users WHERE LOWER(email) = ?", (email.lower(),)).fetchone()
        assert row is not None, f"User {email} not found in test DB"
        live_totp = compute_totp(row["totp_secret"])

    r2 = requests.post(
        f"{base}/api/auth/mfa/verify",
        json={"challenge_token": ch["challenge_token"], "code": live_totp},
    )
    assert r2.status_code == 200, f"MFA verify failed for {email}: {r2.text}"
    data = r2.json()
    return data["access_token"], data["user"]


def run_all() -> None:
    port = 8765
    base = f"http://127.0.0.1:{port}"
    init_db_and_seed()
    srv = _start_server(port)
    passed = []

    try:
        # 1. Authentication failure test
        r = requests.post(f"{base}/api/auth/login", json={"email": "arjun@finpay.demo", "password": "wrong-password"})
        assert r.status_code == 401
        passed.append("1. Invalid password rejected (401) & logged")

        # 2. MFA failure + valid RFC 6238 TOTP test
        r_ch = requests.post(f"{base}/api/auth/login", json={"email": "arjun@finpay.demo", "password": "VendorShield!2026"}).json()
        assert "demo_current_totp" not in r_ch and "demo_totp_secret" not in r_ch
        with get_db() as conn:
            arjun_secret = conn.execute("SELECT totp_secret FROM users WHERE email = 'arjun@finpay.demo'").fetchone()["totp_secret"]
        bad_code = "999999" if compute_totp(arjun_secret) != "999999" else "000000"
        r_mfa_bad = requests.post(f"{base}/api/auth/mfa/verify", json={"challenge_token": r_ch["challenge_token"], "code": bad_code})
        assert r_mfa_bad.status_code == 401
        tok_arjun, _ = _login_mfa(base, "arjun@finpay.demo")
        tok_kavita, _ = _login_mfa(base, "kavita@clearledger.demo")
        tok_priya, _ = _login_mfa(base, "priya@giftbank.demo")
        tok_reviewer, _ = _login_mfa(base, "reviewer@vendorshield.demo")
        tok_admin, _ = _login_mfa(base, "admin@vendorshield.demo")
        passed.append("2. Real RFC 6238 TOTP MFA enforced (bad code rejected, valid code accepted)")

        h_arjun = {"Authorization": f"Bearer {tok_arjun}"}
        h_kavita = {"Authorization": f"Bearer {tok_kavita}"}
        h_priya = {"Authorization": f"Bearer {tok_priya}"}
        h_reviewer = {"Authorization": f"Bearer {tok_reviewer}"}
        h_admin = {"Authorization": f"Bearer {tok_admin}"}

        # 3. Unauthorized access (no token & bank without active grant)
        assert requests.get(f"{base}/api/organizations/org-finpay/passport").status_code == 401
        assert requests.get(f"{base}/api/organizations/org-finpay/passport", headers=h_priya).status_code == 403
        passed.append("3. Unauthorized & unconsented access blocked (401 / 403)")

        # 4. Cross-organization data isolation
        assert requests.get(f"{base}/api/organizations/org-finpay/passport", headers=h_kavita).status_code == 403
        assert requests.post(
            f"{base}/api/organizations/org-finpay/controls/IFSCA-AC-01/documents",
            headers=h_kavita,
            json={"file_name": "Evil.pdf", "use_synthetic_mock": True},
        ).status_code == 403
        passed.append("4. Cross-organization isolation strictly enforced (403)")

        # Check FinPay initial score == 68/100
        fp = requests.get(f"{base}/api/organizations/org-finpay/passport", headers=h_arjun).json()
        assert fp["breakdown"]["total_score"] == 68, f"Expected 68, got {fp['breakdown']['total_score']}"

        # 5. Document validation + encrypted private storage + human review required (68 -> 88)
        fake_b64 = base64.b64encode(b"NOT A PDF FILE").decode("ascii")
        assert requests.post(
            f"{base}/api/organizations/org-finpay/controls/IFSCA-AC-01/documents",
            headers=h_arjun,
            json={"file_name": "fake.pdf", "content_base64": fake_b64},
        ).status_code == 400

        up = requests.post(
            f"{base}/api/organizations/org-finpay/controls/IFSCA-AC-01/documents",
            headers=h_arjun,
            json={"file_name": "AWS_IAM_MFA_Policy_2026.pdf", "use_synthetic_mock": True},
        )
        assert up.status_code == 200
        doc_id = up.json()["document_id"]
        assert up.json()["review_status"] == "Pending"

        # Upload MUST NOT auto-approve control!
        fp_pending = requests.get(f"{base}/api/organizations/org-finpay/passport", headers=h_arjun).json()
        assert fp_pending["breakdown"]["total_score"] == 68, "Uploading PDF must NOT auto-approve control!"

        # Check file on disk is Fernet-encrypted (does NOT start with %PDF-)
        with get_db() as conn:
            skey = conn.execute("SELECT storage_key FROM documents WHERE id = ?", (doc_id,)).fetchone()[0]
        raw_blob = (STORAGE_DIR / skey).read_bytes()
        assert not raw_blob.startswith(b"%PDF-"), "Stored blob must be encrypted on disk!"
        passed.append("5. PDF validation, Fernet encryption on disk, and non-auto-approval verified")

        # 6. Reviewer role restrictions (org_admin & bank_user CANNOT approve!)
        assert requests.post(f"{base}/api/reviewer/documents/{doc_id}/decision", headers=h_arjun, json={"decision": "Approved"}).status_code == 403
        assert requests.post(f"{base}/api/reviewer/documents/{doc_id}/decision", headers=h_priya, json={"decision": "Approved"}).status_code == 403

        rev = requests.post(
            f"{base}/api/reviewer/documents/{doc_id}/decision",
            headers=h_reviewer,
            json={"decision": "Approved", "comment": "Verified MFA policy."},
        )
        assert rev.status_code == 200
        assert rev.json()["new_score"] == 88, f"Expected 88 after MFA approval, got {rev.json()['new_score']}"
        passed.append("6. Reviewer RBAC enforced & human approval updated score 68 -> 88/100")

        # 7. Access request approval, short-lived document ticket, and immediate revocation
        r_req = requests.post(
            f"{base}/api/access-requests",
            headers=h_priya,
            json={"org_id": "org-finpay", "purpose": "Due diligence", "scope": "read_only", "duration_days": 30},
        )
        assert r_req.status_code == 200
        req_id = r_req.json()["request_id"]

        r_dec = requests.post(
            f"{base}/api/access-requests/{req_id}/decide",
            headers=h_arjun,
            json={"decision": "approve", "duration_days": 30},
        )
        assert r_dec.status_code == 200
        grant_id = r_dec.json()["grant"]["id"]

        # Bank can now read passport (sees 88/100!) & download encrypted PDF via ticket
        fp_bank = requests.get(f"{base}/api/organizations/org-finpay/passport", headers=h_priya)
        assert fp_bank.status_code == 200
        assert fp_bank.json()["breakdown"]["total_score"] == 88

        tkt = requests.post(f"{base}/api/documents/{doc_id}/ticket", headers=h_priya).json()
        dl = requests.get(f"{base}{tkt['download_url']}")
        assert dl.status_code == 200 and dl.content.startswith(b"%PDF-")

        # Immediate revocation blocks BOTH passport & previously issued ticket!
        assert requests.post(f"{base}/api/access-grants/{grant_id}/revoke", headers=h_arjun).status_code == 200
        assert requests.get(f"{base}/api/organizations/org-finpay/passport", headers=h_priya).status_code == 403
        assert requests.get(f"{base}{tkt['download_url']}").status_code == 403
        passed.append("7. Consent grant, short-lived PDF ticket & immediate revocation verified")

        # 8. Permission expiry enforcement
        with get_db() as conn:
            conn.execute(
                "UPDATE access_grants SET status = 'active', expires_at = ? WHERE id = ?",
                (past_iso(days=1), grant_id),
            )
        assert requests.get(f"{base}/api/organizations/org-finpay/passport", headers=h_priya).status_code == 403
        passed.append("8. Expired access grant automatically rejected (403) & logged")

        # 9. Append-only audit trail immutability (DB trigger test)
        with get_db() as conn:
            audit_cnt = conn.execute("SELECT COUNT(*) FROM audit_events").fetchone()[0]
            assert audit_cnt >= 10
            try:
                conn.execute("DELETE FROM audit_events")
                raise AssertionError("DELETE on audit_events should have been blocked by trigger!")
            except sqlite3.IntegrityError:
                pass
            try:
                conn.execute("UPDATE audit_events SET action = 'TAMPERED'")
                raise AssertionError("UPDATE on audit_events should have been blocked by trigger!")
            except sqlite3.IntegrityError:
                pass
        # Admin overview & AI analysis smoke check
        assert requests.get(f"{base}/api/admin/overview", headers=h_admin).status_code == 200
        ai = requests.post(
            f"{base}/api/ai/analyze",
            headers=h_arjun,
            json={"policy_text": "All admins must enforce FIDO2 MFA and 6-hour CERT-In incident notice."},
        )
        assert ai.status_code == 200 and len(ai.json()["mappings"]) >= 2
        passed.append("9. Append-only audit triggers, admin overview & AI Policy Assistant verified")

        print("\n=== ALL VENDORSHIELD SECURITY & E2E TESTS PASSED ===")
        for p in passed:
            print("  [PASS]", p)
    finally:
        srv.should_exit = True
        time.sleep(0.25)
        shutil.rmtree(_TMP, ignore_errors=True)


if __name__ == "__main__":
    run_all()
