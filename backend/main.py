"""VendorShield — FastAPI Zero-Trust Cyber Passport & Real-Time Access Platform."""
from __future__ import annotations

import base64
import json
import re
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field

from backend.ai_assistant import analyze_policy_text, extract_text_from_pdf_bytes
from backend.config import (
    ALLOWED_ORIGINS,
    DEMO_MODE,
    DOWNLOAD_TICKET_TTL_SECONDS,
    ENABLE_API_DOCS,
    IS_PRODUCTION,
    MAX_UPLOAD_BYTES,
    MFA_CHALLENGE_TTL_SECONDS,
    ROOT_DIR,
    SESSION_TTL_HOURS,
)
from backend.db import (
    add_notification,
    append_audit,
    future_iso,
    get_db,
    init_db_and_seed,
    utc_now_iso,
)
from backend.realtime import ConnectedClient, hub
from backend.security import (
    compute_totp,
    generate_totp_secret,
    hash_password,
    make_synthetic_pdf,
    sha256_hex,
    sign_token,
    verify_password,
    verify_token,
    verify_totp,
)
from backend.storage import get_decrypted_document, put_encrypted_document


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db_and_seed()
    yield


app = FastAPI(
    title="TriAegis API",
    description="Verify Once. Defend Always. Insure Smarter. — Third-Party Cyber Risk & Cyber Insurance Readiness Platform",
    version="2.0.0",
    lifespan=lifespan,
    docs_url="/docs" if ENABLE_API_DOCS else None,
    redoc_url="/redoc" if ENABLE_API_DOCS else None,
    openapi_url="/openapi.json" if ENABLE_API_DOCS else None,
)

# Ensure DB exists even under serverless cold imports where lifespan might differ.
init_db_and_seed()

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


# ---------------------------------------------------------------------------
# Helpers & Score Engine
# ---------------------------------------------------------------------------

def _client_ip(request: Request) -> str:
    return (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "127.0.0.1")).split(",")[0].strip()


def _parse_iso(ts: str | datetime | None) -> datetime | None:
    if not ts:
        return None
    if isinstance(ts, datetime):
        return ts if ts.tzinfo is not None else ts.replace(tzinfo=timezone.utc)
    try:
        dt = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def _parse_json_col(val: Any, default: Any = None) -> Any:
    if val is None:
        return [] if default is None else default
    if isinstance(val, (list, dict)):
        return val
    try:
        return json.loads(val or "[]")
    except Exception:
        return [] if default is None else default


def _expire_stale_grants(conn) -> list[dict[str, Any]]:
    now_iso = utc_now_iso()
    rows = conn.execute(
        "SELECT * FROM access_grants WHERE status = 'active' AND expires_at <= ?",
        (now_iso,),
    ).fetchall()
    expired = []
    for r in rows:
        conn.execute("UPDATE access_grants SET status = 'expired' WHERE id = ?", (r["id"],))
        append_audit(
            conn,
            org_id=r["org_id"],
            institution_id=r["institution_id"],
            action="ACCESS_EXPIRED",
            resource=f"grant:{r['id']}",
            purpose=r["purpose"],
            outcome="INFO",
            severity="warning",
            details=f"Time-limited access grant {r['id']} expired automatically.",
        )
        add_notification(
            conn,
            org_id=r["org_id"],
            institution_id=r["institution_id"],
            severity="warning",
            title="Access Permission Expired",
            message=f"Grant {r['id']} expired automatically per zero-trust TTL policy.",
        )
        expired.append(dict(r))
    return expired


def compute_score_breakdown(controls: list[dict[str, Any]]) -> dict[str, Any]:
    total_weight = 0
    checked_pts = 0
    self_earned = 0
    self_gap = 0
    missing_pts = 0
    checked_cnt = 0
    pending_cnt = 0
    self_cnt = 0
    missing_cnt = 0
    rejected_cnt = 0

    for c in controls:
        w = int(c["weight"])
        st = c["review_status"]
        total_weight += w
        if st == "Approved":
            checked_pts += w
            checked_cnt += 1
        elif st == "Self-Declared":
            half = round(w * 0.5)
            self_earned += half
            self_gap += w - half
            self_cnt += 1
        elif st == "Pending":
            missing_pts += w
            pending_cnt += 1
        elif st == "Rejected":
            missing_pts += w
            rejected_cnt += 1
        else:
            missing_pts += w
            missing_cnt += 1

    return {
        "total_weight": total_weight,
        "total_score": checked_pts + self_earned,
        "checked_points": checked_pts,
        "self_declared_earned": self_earned,
        "self_declared_gap": self_gap,
        "missing_points": missing_pts,
        "approved_count": checked_cnt,
        "pending_count": pending_cnt,
        "self_declared_count": self_cnt,
        "missing_count": missing_cnt,
        "rejected_count": rejected_cnt,
    }


def _earned_points(status: str, weight: int) -> int:
    if status == "Approved":
        return weight
    if status == "Self-Declared":
        return round(weight * 0.5)
    return 0


def _sanitize_user(row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "email": row["email"],
        "full_name": row["full_name"],
        "title": row["title"],
        "role": row["role"],
        "org_id": row["org_id"],
        "institution_id": row["institution_id"],
        "mfa_enabled": bool(row["mfa_enabled"]),
        "is_active": bool(row["is_active"]),
    }


def get_current_user(request: Request) -> dict[str, Any]:
    auth = request.headers.get("authorization") or ""
    if not auth.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")
    raw_token = auth.split(" ", 1)[1].strip()
    payload = verify_token(raw_token)
    if not payload or payload.get("typ") != "session":
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")

    sid = payload.get("sid")
    uid = payload.get("sub")
    with get_db() as conn:
        _expire_stale_grants(conn)
        sess = conn.execute("SELECT * FROM sessions WHERE id = ? AND user_id = ?", (sid, uid)).fetchone()
        if not sess or sess["revoked_at"] is not None:
            raise HTTPException(status_code=401, detail="Session has been revoked.")
        exp_dt = _parse_iso(sess["expires_at"])
        if not exp_dt or exp_dt <= datetime.now(timezone.utc):
            raise HTTPException(status_code=401, detail="Session has expired.")
        if not sess["mfa_verified"]:
            raise HTTPException(status_code=403, detail="MFA verification required before accessing protected resources.")

        user = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        if not user or not user["is_active"]:
            raise HTTPException(status_code=403, detail="User account is disabled.")

        u = _sanitize_user(user)
        u["session_id"] = sid
        u["mfa_verified"] = True
        return u


def _active_grant_for(conn, org_id: str, institution_id: str):
    now_iso = utc_now_iso()
    return conn.execute(
        """
        SELECT * FROM access_grants
        WHERE org_id = ? AND institution_id = ? AND status = 'active' AND expires_at > ?
        ORDER BY granted_at DESC LIMIT 1
        """,
        (org_id, institution_id, now_iso),
    ).fetchone()


def _authorize_org_read(conn, user: dict[str, Any], org_id: str, request: Request) -> tuple[bool, dict[str, Any] | None]:
    """Default-deny RBAC + ABAC enforcement for reading an organization's Cyber Passport."""
    role = user["role"]
    if role == "admin" or role == "reviewer":
        return True, None
    if role in ("org_admin", "vendor_user") and user["org_id"] == org_id:
        return True, None
    if role == "bank_user" and user["institution_id"]:
        grant = _active_grant_for(conn, org_id, user["institution_id"])
        if grant:
            return True, dict(grant)
        append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=role,
            org_id=org_id, institution_id=user["institution_id"],
            action="UNAUTHORIZED_ACCESS", resource=f"passport:{org_id}",
            purpose="Missing/revoked/expired consent grant",
            outcome="DENY", severity="critical",
            details=f"Denied bank_user {user['email']} access to {org_id} (no active grant).",
            ip_address=_client_ip(request),
        )
        add_notification(
            conn, target_role="admin", severity="critical",
            title="Unauthorized Passport Access Blocked",
            message=f"{user['email']} attempted to access {org_id} without an active grant.",
        )
        raise HTTPException(status_code=403, detail="Access denied: no active, unexpired consent grant from this organization.")

    # Cross-organization isolation violation
    append_audit(
        conn,
        user_id=user["id"], user_email=user["email"], role=role,
        org_id=org_id, institution_id=user.get("institution_id"),
        action="CROSS_ORG_ACCESS_BLOCKED", resource=f"passport:{org_id}",
        purpose="Default-deny isolation policy",
        outcome="DENY", severity="critical",
        details=f"Cross-organization access blocked for {user['email']} ({user.get('org_id')}) -> {org_id}.",
        ip_address=_client_ip(request),
    )
    raise HTTPException(status_code=403, detail="Access denied by cross-organization isolation policy.")


def _document_allowed_by_grant(doc_id: str, grant: dict[str, Any] | None) -> bool:
    if grant is None:
        return True
    if grant["scope"] == "document_specific":
        allowed = _parse_json_col(grant.get("allowed_document_ids"), [])
        return doc_id in allowed
    return True


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------

class LoginRequest(BaseModel):
    email: str
    password: str


class MfaVerifyRequest(BaseModel):
    challenge_token: str
    code: str


class AccessRequestCreate(BaseModel):
    org_id: str
    purpose: str = Field(..., min_length=4, max_length=240)
    scope: str = Field(default="read_only", pattern="^(read_only|document_specific|organization_specific)$")
    allowed_document_ids: list[str] = Field(default_factory=list)
    duration_days: int = Field(default=90, ge=1, le=365)


class AccessRequestDecision(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject)$")
    note: str = ""
    duration_days: int | None = Field(default=None, ge=1, le=365)
    scope: str | None = Field(default=None, pattern="^(read_only|document_specific|organization_specific)$")
    allowed_document_ids: list[str] | None = None


class OnboardingDecision(BaseModel):
    status: str = Field(..., pattern="^(accepted|info_requested)$")
    note: str = ""


class DocumentUploadRequest(BaseModel):
    file_name: str = Field(..., min_length=3, max_length=160)
    content_base64: str | None = None
    use_synthetic_mock: bool = False
    summary_note: str = ""


class ReviewDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(Approved|Rejected)$")
    comment: str = ""


class AiAnalyzeRequest(BaseModel):
    org_id: str | None = None
    document_id: str | None = None
    policy_text: str = ""
    source_name: str = "Submitted Policy Excerpt"


class CreateOrgRequest(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    category: str = Field(default="Fintech Infrastructure")
    location: str = Field(default="GIFT City, India")
    cin: str = Field(default="U72900GJ2026PTC000000")
    cloud_region: str = Field(default="AWS ap-south-1 (Mumbai)")


# ---------------------------------------------------------------------------
# Health & Public Demo Metadata
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "TriAegis Zero-Trust & Cyber Insurance Readiness API",
        "brand": "TriAegis",
        "demo_mode": DEMO_MODE,
        "ws_clients": hub.count_active(),
        "timestamp": utc_now_iso(),
    }


@app.get("/api/auth/demo-accounts")
def list_demo_accounts():
    """Preview-only role directory — never exposes passwords, TOTP secrets, or live codes."""
    if not DEMO_MODE or IS_PRODUCTION:
        return {"demo_mode": False, "accounts": []}
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT u.email, u.full_name, u.title, u.role, u.org_id, u.institution_id,
                   o.short_name AS org_name, i.name AS inst_name
            FROM users u
            LEFT JOIN organizations o ON o.id = u.org_id
            LEFT JOIN institutions i ON i.id = u.institution_id
            ORDER BY CASE u.role
              WHEN 'org_admin' THEN 1
              WHEN 'bank_user' THEN 2
              WHEN 'reviewer' THEN 3
              ELSE 4
            END, u.email
            """
        ).fetchall()
    return {
        "demo_mode": True,
        "accounts": [dict(r) for r in rows],
    }


# ---------------------------------------------------------------------------
# Authentication + Real RFC 6238 TOTP MFA
# ---------------------------------------------------------------------------

@app.post("/api/auth/login")
async def login(body: LoginRequest, request: Request):
    ip = _client_ip(request)
    email = body.email.strip().lower()
    with get_db() as conn:
        user = conn.execute("SELECT * FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
        if not user or not user["is_active"] or not verify_password(body.password, user["password_hash"]):
            if user:
                conn.execute("UPDATE users SET failed_login_count = failed_login_count + 1 WHERE id = ?", (user["id"],))
            ev = append_audit(
                conn,
                user_id=user["id"] if user else None,
                user_email=email,
                role=user["role"] if user else None,
                org_id=user["org_id"] if user else None,
                institution_id=user["institution_id"] if user else None,
                action="LOGIN_FAILED",
                resource="auth:password",
                purpose="User authentication",
                outcome="DENY",
                severity="warning",
                details="Invalid email or password submitted.",
                ip_address=ip,
            )
            await hub.broadcast("audit.created", ev, roles=("admin",))
            raise HTTPException(status_code=401, detail="Invalid credentials.")

        challenge_token = sign_token({
            "typ": "mfa_challenge",
            "sub": user["id"],
            "exp": int(time.time()) + MFA_CHALLENGE_TTL_SECONDS,
        })
        resp: dict[str, Any] = {
            "mfa_required": True,
            "challenge_token": challenge_token,
            "expires_in_seconds": MFA_CHALLENGE_TTL_SECONDS,
            "user_preview": {
                "email": user["email"],
                "full_name": user["full_name"],
                "role": user["role"],
                "title": user["title"],
            },
        }
        if DEMO_MODE and not IS_PRODUCTION:
            resp["demo_current_totp"] = compute_totp(user["totp_secret"])
        return resp


@app.post("/api/auth/mfa/verify")
async def verify_mfa(body: MfaVerifyRequest, request: Request):
    ip = _client_ip(request)
    payload = verify_token(body.challenge_token)
    if not payload or payload.get("typ") != "mfa_challenge":
        raise HTTPException(status_code=401, detail="MFA challenge expired or invalid.")

    uid = payload["sub"]
    with get_db() as conn:
        user = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        if not user or not user["is_active"]:
            raise HTTPException(status_code=403, detail="Account unavailable.")

        if not verify_totp(user["totp_secret"], body.code, window=1):
            ev = append_audit(
                conn,
                user_id=user["id"], user_email=user["email"], role=user["role"],
                org_id=user["org_id"], institution_id=user["institution_id"],
                action="MFA_FAILED", resource="auth:totp",
                purpose="RFC 6238 TOTP verification",
                outcome="DENY", severity="critical",
                details="Invalid 6-digit TOTP verification code rejected.",
                ip_address=ip,
            )
            add_notification(
                conn, target_role="admin", severity="warning",
                title="MFA Failure Detected",
                message=f"Failed TOTP verification attempt for {user['email']} from {ip}.",
            )
            await hub.broadcast("audit.created", ev, roles=("admin",))
            raise HTTPException(status_code=401, detail="Invalid 6-digit MFA code.")

        sid = f"SES-{uuid.uuid4().hex[:12].upper()}"
        expires = future_iso(hours=SESSION_TTL_HOURS)
        conn.execute(
            """
            INSERT INTO sessions (id, user_id, mfa_verified, ip_address, user_agent, created_at, expires_at)
            VALUES (?, ?, TRUE, ?, ?, ?, ?)
            """,
            (sid, user["id"], ip, (request.headers.get("user-agent") or "")[:180], utc_now_iso(), expires),
        )
        conn.execute("UPDATE users SET last_login_at = ?, failed_login_count = 0 WHERE id = ?", (utc_now_iso(), user["id"]))
        ev = append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=user["org_id"], institution_id=user["institution_id"],
            action="LOGIN_MFA_SUCCESS", resource=f"session:{sid}",
            purpose="Authenticated session established",
            outcome="ALLOW", severity="success",
            details="Password + TOTP MFA verified successfully.",
            ip_address=ip,
        )
        token = sign_token({
            "typ": "session",
            "sub": user["id"],
            "sid": sid,
            "role": user["role"],
            "exp": int(time.time()) + SESSION_TTL_HOURS * 3600,
        })
        sanitized = _sanitize_user(user)
        sanitized["session_id"] = sid
        await hub.broadcast("audit.created", ev, roles=("admin",))
        return {"access_token": token, "token_type": "bearer", "expires_at": expires, "user": sanitized}


@app.post("/api/auth/logout")
def logout(user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        conn.execute("UPDATE sessions SET revoked_at = ? WHERE id = ?", (utc_now_iso(), user["session_id"]))
        append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=user["org_id"], institution_id=user["institution_id"],
            action="LOGOUT", resource=f"session:{user['session_id']}",
            purpose="Session terminated", outcome="INFO", severity="info",
            details="User signed out and revoked session token.",
        )
    return {"status": "logged_out"}


@app.get("/api/auth/me")
def me(user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        org = conn.execute("SELECT * FROM organizations WHERE id = ?", (user["org_id"],)).fetchone() if user["org_id"] else None
        inst = conn.execute("SELECT * FROM institutions WHERE id = ?", (user["institution_id"],)).fetchone() if user["institution_id"] else None
    return {
        "user": user,
        "organization": dict(org) if org else None,
        "institution": dict(inst) if inst else None,
    }


# ---------------------------------------------------------------------------
# Live Indicators & Dashboard Metrics (DB-derived!)
# ---------------------------------------------------------------------------

@app.get("/api/metrics/live")
def live_metrics(user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        _expire_stale_grants(conn)
        now_iso = utc_now_iso()
        total_orgs = conn.execute("SELECT COUNT(*) FROM organizations").fetchone()[0]
        verified_orgs = conn.execute("SELECT COUNT(*) FROM organizations WHERE verification_status = 'verified'").fetchone()[0]
        total_insts = conn.execute("SELECT COUNT(*) FROM institutions").fetchone()[0]
        active_grants = conn.execute("SELECT COUNT(*) FROM access_grants WHERE status = 'active' AND expires_at > ?", (now_iso,)).fetchone()[0]
        pending_reqs = conn.execute("SELECT COUNT(*) FROM access_requests WHERE status = 'pending'").fetchone()[0]
        pending_reviews = conn.execute("SELECT COUNT(*) FROM documents WHERE review_status = 'Pending'").fetchone()[0]
        docs_awaiting = conn.execute("SELECT COUNT(*) FROM controls WHERE review_status IN ('Missing', 'Pending')").fetchone()[0]
        security_alerts = conn.execute("SELECT COUNT(*) FROM audit_events WHERE outcome = 'DENY' OR severity = 'critical'").fetchone()[0]
        active_sessions = conn.execute("SELECT COUNT(*) FROM sessions WHERE revoked_at IS NULL AND expires_at > ?", (now_iso,)).fetchone()[0]

        recent_raw = conn.execute("SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 8").fetchall()
        # Scope recent activity preview cleanly
        if user["role"] in ("org_admin", "vendor_user"):
            recent_raw = conn.execute("SELECT * FROM audit_events WHERE org_id = ? OR user_id = ? ORDER BY created_at DESC LIMIT 8", (user["org_id"], user["id"])).fetchall()
        elif user["role"] == "bank_user":
            recent_raw = conn.execute("SELECT * FROM audit_events WHERE institution_id = ? OR user_id = ? ORDER BY created_at DESC LIMIT 8", (user["institution_id"], user["id"])).fetchall()

        # Tenant-scoped vendor & remediation analytics
        v_org = user["org_id"] if user["role"] in ("org_admin", "vendor_user") else None
        v_rows = (
            conn.execute("SELECT * FROM vendors WHERE org_id = ?", (v_org,)).fetchall()
            if v_org else conn.execute("SELECT * FROM vendors").fetchall()
        )
        r_rows = (
            conn.execute("SELECT * FROM remediation_tasks WHERE org_id = ?", (v_org,)).fetchall()
            if v_org else conn.execute("SELECT * FROM remediation_tasks").fetchall()
        )
        d_rows = (
            conn.execute("SELECT * FROM documents WHERE org_id = ?", (v_org,)).fetchall()
            if v_org else conn.execute("SELECT * FROM documents").fetchall()
        )

    risk_dist = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    cat_dist: dict[str, int] = {}
    total_prog = 0
    for v in v_rows:
        rl = v["risk_level"]
        risk_dist[rl] = risk_dist.get(rl, 0) + 1
        cat_dist[v["category"]] = cat_dist.get(v["category"], 0) + 1
        total_prog += int(v["assessment_progress"] or 0)

    ev_dist = {"Approved": 0, "Pending": 0, "Rejected": 0}
    expiring_docs = []
    for d in d_rows:
        st = d["review_status"]
        ev_dist[st] = ev_dist.get(st, 0) + 1
        if dict(d).get("expiry_date"):
            expiring_docs.append({
                "id": d["id"],
                "file_name": d["file_name"],
                "control_id": d["control_id"],
                "expiry_date": d["expiry_date"],
                "review_status": d["review_status"],
            })
    expiring_docs.sort(key=lambda x: x["expiry_date"])

    open_rem = sum(1 for r in r_rows if r["status"] in ("Open", "In Progress", "Overdue"))
    overdue_rem = sum(1 for r in r_rows if r["status"] == "Overdue")

    return {
        "as_of": now_iso,
        "data_freshness": "LIVE_DB",
        "demo_data": DEMO_MODE,
        "ws_connected_clients": hub.count_active(),
        "indicators": {
            "total_organizations": total_orgs,
            "verified_organizations": verified_orgs,
            "registered_institutions": total_insts,
            "active_access_permissions": active_grants,
            "pending_access_requests": pending_reqs,
            "pending_compliance_reviews": pending_reviews,
            "documents_awaiting_verification": docs_awaiting,
            "security_alerts": security_alerts,
            "active_sessions": active_sessions,
        },
        "vendor_stats": {
            "total_vendors": len(v_rows),
            "risk_distribution": risk_dist,
            "category_distribution": cat_dist,
            "avg_completion": round(total_prog / len(v_rows)) if v_rows else 0,
            "open_remediations": open_rem,
            "overdue_remediations": overdue_rem,
            "evidence_distribution": ev_dist,
            "upcoming_expiry": expiring_docs[:6],
        },
        "recent_activity": [dict(r) for r in recent_raw],
    }


# ---------------------------------------------------------------------------
# Organizations & Digital Cyber Passport
# ---------------------------------------------------------------------------

@app.get("/api/organizations")
def list_organizations(q: str = "", user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        _expire_stale_grants(conn)
        rows = conn.execute("SELECT * FROM organizations ORDER BY name").fetchall()
        result = []
        for r in rows:
            if q and q.lower() not in r["name"].lower() and q.lower() not in r["category"].lower():
                continue
            ctrls = [dict(c) for c in conn.execute("SELECT * FROM controls WHERE org_id = ?", (r["id"],)).fetchall()]
            bd = compute_score_breakdown(ctrls)
            item = dict(r)
            item["score"] = bd["total_score"]
            item["approved_count"] = bd["approved_count"]
            item["total_controls"] = len(ctrls)

            if user["role"] in ("org_admin", "vendor_user") and r["id"] != user["org_id"]:
                # Strict cross-org isolation: only return minimal directory notice or omit private score
                continue
            if user["role"] == "bank_user":
                grant = _active_grant_for(conn, r["id"], user["institution_id"])
                pending_req = conn.execute(
                    "SELECT id, status, created_at FROM access_requests WHERE org_id = ? AND institution_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
                    (r["id"], user["institution_id"]),
                ).fetchone()
                item["has_access"] = bool(grant)
                item["grant"] = dict(grant) if grant else None
                item["pending_request"] = dict(pending_req) if pending_req else None
                if not grant:
                    # Hide compliance score & controls until consent granted!
                    item["score"] = None
                    item["approved_count"] = None
            result.append(item)
    return {"organizations": result, "demo_data": True}


@app.get("/api/organizations/{org_id}/passport")
def get_passport(org_id: str, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        _expire_stale_grants(conn)
        org = conn.execute("SELECT * FROM organizations WHERE id = ?", (org_id,)).fetchone()
        if not org:
            raise HTTPException(status_code=404, detail="Organization not found.")

        _allowed, grant = _authorize_org_read(conn, user, org_id, request)

        controls_raw = conn.execute("SELECT * FROM controls WHERE org_id = ? ORDER BY id", (org_id,)).fetchall()
        docs_raw = conn.execute(
            """
            SELECT d.id, d.org_id, d.control_id, d.version, d.file_name, d.content_type,
                   d.size_bytes, d.sha256, d.uploaded_by, d.uploaded_at, d.review_status,
                   d.reviewer_id, d.reviewer_comment, d.reviewed_at, d.summary_points_json, d.is_demo,
                   u.full_name AS uploaded_by_name, rv.full_name AS reviewer_name
            FROM documents d
            LEFT JOIN users u ON u.id = d.uploaded_by
            LEFT JOIN users rv ON rv.id = d.reviewer_id
            WHERE d.org_id = ?
            ORDER BY d.version DESC, d.uploaded_at DESC
            """,
            (org_id,),
        ).fetchall()

        # Filter documents if grant is document_specific!
        docs_by_ctrl: dict[str, list[dict[str, Any]]] = {}
        for d in docs_raw:
            if not _document_allowed_by_grant(d["id"], grant):
                continue
            dd = dict(d)
            dd["summary_points"] = _parse_json_col(dd.pop("summary_points_json", None), [])
            docs_by_ctrl.setdefault(dd["control_id"], []).append(dd)

        controls = []
        for c in controls_raw:
            cd = dict(c)
            cd["earned_points"] = _earned_points(cd["review_status"], int(cd["weight"]))
            cd["documents"] = docs_by_ctrl.get(cd["id"], [])
            cd["latest_document"] = cd["documents"][0] if cd["documents"] else None
            controls.append(cd)

        breakdown = compute_score_breakdown(controls)

        # Log authorized bank reads into audit trail (keeps trail comprehensive!)
        if user["role"] == "bank_user":
            append_audit(
                conn,
                user_id=user["id"], user_email=user["email"], role=user["role"],
                org_id=org_id, institution_id=user["institution_id"],
                action="PASSPORT_VIEWED", resource=f"passport:{org_id}",
                purpose=(grant or {}).get("purpose", "Authorized read-only review"),
                outcome="ALLOW", severity="info",
                details=f"Viewed Cyber Passport via active grant {(grant or {}).get('id')}.",
                ip_address=_client_ip(request),
            )

        # Domain readiness summary
        domains: dict[str, dict[str, Any]] = {}
        for c in controls:
            dm = c["domain"]
            domains.setdefault(dm, {"domain": dm, "earned": 0, "max": 0})
            domains[dm]["earned"] += c["earned_points"]
            domains[dm]["max"] += c["weight"]
        domain_readiness = [
            {**v, "pct": round((v["earned"] / v["max"]) * 100) if v["max"] else 0}
            for v in domains.values()
        ]

        return {
            "organization": dict(org),
            "grant": grant,
            "breakdown": breakdown,
            "domain_readiness": domain_readiness,
            "controls": controls,
            "retrieved_at": utc_now_iso(),
            "disclaimer": "Dated assessment — not a security guarantee. Client retains final risk decision.",
            "verification_notice": "Simulated DEMO DATA environment. Human reviewer approval required for all controls.",
        }


# ---------------------------------------------------------------------------
# Secure Private Encrypted Document Upload, Tickets & Preview/Download
# ---------------------------------------------------------------------------

@app.post("/api/organizations/{org_id}/controls/{control_id}/documents")
async def upload_document(
    org_id: str,
    control_id: str,
    body: DocumentUploadRequest,
    request: Request,
    user: dict[str, Any] = Depends(get_current_user),
):
    if user["role"] not in ("org_admin", "admin"):
        raise HTTPException(status_code=403, detail="Only organization administrators can upload compliance documents.")
    if user["role"] == "org_admin" and user["org_id"] != org_id:
        raise HTTPException(status_code=403, detail="Cross-organization upload denied.")

    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", body.file_name.strip())
    if not safe_name.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF documents (.pdf) are allowed.")

    if body.use_synthetic_mock:
        pdf_bytes = make_synthetic_pdf(
            f"{org_id.upper()} | {control_id} | {safe_name}",
            [
                "Classification: SYNTHETIC DEMO DATA — Uploaded Evidence",
                f"Uploaded by: {user['full_name']} ({user['email']})",
                f"Control Reference: {control_id}",
                f"Uploaded at: {utc_now_iso()}",
                "",
                "Key Policy Enforcement Assertions:",
                "  * 100% privileged IAM & console access protected by FIDO2/TOTP MFA.",
                "  * SCP Deny-Without-MFA policy enforced with zero break-glass exemptions.",
                "  * IAM Identity Center session TTL capped at 4 hours.",
                "  * Zero active legacy static access keys in production accounts.",
            ],
        )
        summary_pts = [
            "100% IAM root & privileged role enforcement via SCP Deny-Without-MFA policy.",
            "FIDO2 hardware security keys mandated for all production infrastructure admins.",
            "Session TTL capped at 4 hours with step-up re-authentication.",
            "Zero legacy static access keys active in production account.",
        ]
    else:
        if not body.content_base64:
            raise HTTPException(status_code=400, detail="No PDF content provided.")
        try:
            raw_b64 = body.content_base64.split(",", 1)[-1]
            pdf_bytes = base64.b64decode(raw_b64, validate=True)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid base64 document payload.")
        if len(pdf_bytes) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="File exceeds 10 MB maximum limit.")
        if not pdf_bytes.startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="File validation failed: payload is not a valid PDF binary.")
        summary_pts = [body.summary_note.strip()] if body.summary_note.strip() else ["Uploaded PDF artifact queued for authorized human compliance review."]

    digest = sha256_hex(pdf_bytes)
    storage_key = f"{uuid.uuid4().hex}.enc"
    stored_ref = put_encrypted_document(storage_key, pdf_bytes)

    with get_db() as conn:
        ctrl = conn.execute("SELECT * FROM controls WHERE org_id = ? AND id = ?", (org_id, control_id)).fetchone()
        if not ctrl:
            raise HTTPException(status_code=404, detail="Control not found for organization.")
        next_ver = conn.execute(
            "SELECT COALESCE(MAX(version), 0) + 1 FROM documents WHERE org_id = ? AND control_id = ?",
            (org_id, control_id),
        ).fetchone()[0]
        doc_id = f"DOC-{uuid.uuid4().hex[:8].upper()}"
        now = utc_now_iso()

        conn.execute(
            """
            INSERT INTO documents (
              id, org_id, control_id, version, file_name, content_type, size_bytes,
              sha256, storage_key, uploaded_by, uploaded_at, review_status, summary_points_json, is_demo
            ) VALUES (?, ?, ?, ?, ?, 'application/pdf', ?, ?, ?, ?, ?, 'Pending', ?, ?)
            """,
            (doc_id, org_id, control_id, next_ver, safe_name, len(pdf_bytes), digest, stored_ref, user["id"], now, json.dumps(summary_pts), not IS_PRODUCTION),
        )
        # Uploading a document sets control to Pending — NEVER auto-approved!
        conn.execute(
            "UPDATE controls SET review_status = 'Pending', updated_at = ? WHERE org_id = ? AND id = ?",
            (now, org_id, control_id),
        )
        ev = append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=org_id, action="DOCUMENT_UPLOADED", resource=f"document:{doc_id}",
            purpose=f"Evidence submission for {control_id}",
            outcome="ALLOW", severity="info",
            details=f"Encrypted PDF {safe_name} (v{next_ver}, {len(pdf_bytes)} bytes, SHA256:{digest[:12]}) queued for human review.",
            ip_address=_client_ip(request),
        )
        ntf = add_notification(
            conn, target_role="reviewer", severity="info",
            title=f"New Evidence Pending: {control_id}",
            message=f"{safe_name} (v{next_ver}) uploaded for {org_id} awaiting compliance review.",
        )

    await hub.broadcast("document.uploaded", {"org_id": org_id, "control_id": control_id, "doc_id": doc_id, "notification": ntf, "audit": ev}, org_id=org_id, roles=("reviewer", "admin"))
    return {
        "document_id": doc_id,
        "version": next_ver,
        "file_name": safe_name,
        "size_bytes": len(pdf_bytes),
        "sha256": digest,
        "review_status": "Pending",
        "message": "Document encrypted & stored privately. Control remains Pending until an authorized human reviewer approves it.",
    }


@app.post("/api/documents/{doc_id}/ticket")
def create_download_ticket(doc_id: str, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    """Issues a short-lived HMAC-signed download ticket (120s TTL) after full backend RBAC/ABAC verification."""
    with get_db() as conn:
        _expire_stale_grants(conn)
        doc = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found.")

        _, grant = _authorize_org_read(conn, user, doc["org_id"], request)
        if not _document_allowed_by_grant(doc_id, grant):
            append_audit(
                conn,
                user_id=user["id"], user_email=user["email"], role=user["role"],
                org_id=doc["org_id"], institution_id=user.get("institution_id"),
                action="DOCUMENT_SCOPE_DENIED", resource=f"document:{doc_id}",
                purpose="Document not permitted under document_specific grant",
                outcome="DENY", severity="critical",
                details=f"Denied ticket for {doc['file_name']} under grant {(grant or {}).get('id')}.",
                ip_address=_client_ip(request),
            )
            raise HTTPException(status_code=403, detail="Access denied: document is outside your approved document scope.")

        exp = int(time.time()) + DOWNLOAD_TICKET_TTL_SECONDS
        ticket = sign_token({
            "typ": "doc_ticket",
            "doc_id": doc_id,
            "sub": user["id"],
            "sid": user["session_id"],
            "exp": exp,
        })
        append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=doc["org_id"], institution_id=user.get("institution_id"),
            action="DOCUMENT_TICKET_ISSUED", resource=f"document:{doc_id}",
            purpose=(grant or {}).get("purpose", "Authorized preview/download"),
            outcome="ALLOW", severity="info",
            details=f"Short-lived download ticket issued (TTL {DOWNLOAD_TICKET_TTL_SECONDS}s) for {doc['file_name']}.",
            ip_address=_client_ip(request),
        )
    return {"ticket": ticket, "expires_in_seconds": DOWNLOAD_TICKET_TTL_SECONDS, "download_url": f"/api/documents/download?ticket={ticket}"}


@app.get("/api/documents/download")
def download_document(ticket: str = Query(...), request: Request = None):
    payload = verify_token(ticket)
    if not payload or payload.get("typ") != "doc_ticket":
        raise HTTPException(status_code=403, detail="Invalid or expired download ticket.")

    doc_id = payload["doc_id"]
    uid = payload["sub"]
    sid = payload["sid"]
    with get_db() as conn:
        _expire_stale_grants(conn)
        sess = conn.execute("SELECT * FROM sessions WHERE id = ? AND user_id = ? AND revoked_at IS NULL", (sid, uid)).fetchone()
        if not sess:
            raise HTTPException(status_code=403, detail="Underlying session is no longer active.")
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        if not user_row or not user_row["is_active"]:
            raise HTTPException(status_code=403, detail="User is disabled.")
        doc = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found.")

        u = _sanitize_user(user_row)
        _, grant = _authorize_org_read(conn, u, doc["org_id"], request)
        if not _document_allowed_by_grant(doc_id, grant):
            raise HTTPException(status_code=403, detail="Document access revoked or out of scope.")

        pdf_bytes = get_decrypted_document(doc["storage_key"])
        if pdf_bytes is None:
            raise HTTPException(status_code=404, detail="Encrypted blob missing from private storage.")

        append_audit(
            conn,
            user_id=u["id"], user_email=u["email"], role=u["role"],
            org_id=doc["org_id"], institution_id=u.get("institution_id"),
            action="DOCUMENT_ACCESSED", resource=f"document:{doc_id}",
            purpose=(grant or {}).get("purpose", "Authorized PDF view"),
            outcome="ALLOW", severity="info",
            details=f"Decrypted and served {doc['file_name']} (v{doc['version']}) via short-lived ticket.",
            ip_address=_client_ip(request) if request else "127.0.0.1",
        )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="{doc["file_name"]}"',
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "X-Content-Type-Options": "nosniff",
        },
    )


# ---------------------------------------------------------------------------
# Compliance Reviewer Dashboard & Decisions
# ---------------------------------------------------------------------------

@app.get("/api/reviewer/queue")
def reviewer_queue(user: dict[str, Any] = Depends(get_current_user)):
    if user["role"] not in ("reviewer", "admin"):
        raise HTTPException(status_code=403, detail="Only authorized Compliance Reviewers can access the review queue.")
    with get_db() as conn:
        pending_docs = conn.execute(
            """
            SELECT d.*, o.name AS org_name, o.short_name AS org_short_name,
                   c.title AS control_title, c.ifsca_clause, c.weight,
                   u.full_name AS uploaded_by_name, rv.full_name AS reviewer_name
            FROM documents d
            JOIN organizations o ON o.id = d.org_id
            JOIN controls c ON c.org_id = d.org_id AND c.id = d.control_id
            LEFT JOIN users u ON u.id = d.uploaded_by
            LEFT JOIN users rv ON rv.id = d.reviewer_id
            ORDER BY CASE d.review_status WHEN 'Pending' THEN 0 ELSE 1 END, d.uploaded_at DESC
            """
        ).fetchall()
        docs = []
        for r in pending_docs:
            dd = dict(r)
            dd.pop("storage_key", None)
            dd["summary_points"] = _parse_json_col(dd.pop("summary_points_json", None), [])
            docs.append(dd)
    return {"documents": docs}


@app.post("/api/reviewer/documents/{doc_id}/decision")
async def review_document(
    doc_id: str,
    body: ReviewDecisionRequest,
    request: Request,
    user: dict[str, Any] = Depends(get_current_user),
):
    if user["role"] not in ("reviewer", "admin"):
        with get_db() as conn:
            append_audit(
                conn,
                user_id=user["id"], user_email=user["email"], role=user["role"],
                action="REVIEWER_ROLE_DENIED", resource=f"document:{doc_id}",
                purpose="Unauthorized attempt to approve/reject compliance evidence",
                outcome="DENY", severity="critical",
                details=f"Role '{user['role']}' cannot issue compliance verification decisions.",
                ip_address=_client_ip(request),
            )
        raise HTTPException(status_code=403, detail="Only authorized Compliance Reviewers can approve or reject evidence.")

    with get_db() as conn:
        doc = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found.")
        now = utc_now_iso()
        comment = body.comment.strip() or (
            "Verified against IFSCA Cyber Guidelines (March 2025) evidence checklist."
            if body.decision == "Approved"
            else "Insufficient evidence detail. Please upload an updated signed PDF."
        )
        conn.execute(
            """
            UPDATE documents
            SET review_status = ?, reviewer_id = ?, reviewer_comment = ?, reviewed_at = ?
            WHERE id = ?
            """,
            (body.decision, user["id"], comment, now, doc_id),
        )
        conn.execute(
            """
            UPDATE controls
            SET review_status = ?, verified_by = ?, verified_at = ?, reviewer_note = ?, updated_at = ?
            WHERE org_id = ? AND id = ?
            """,
            (
                body.decision,
                f"{user['full_name']} (VendorShield Assurance Desk)" if body.decision == "Approved" else None,
                now if body.decision == "Approved" else None,
                comment,
                now,
                doc["org_id"],
                doc["control_id"],
            ),
        )
        ctrls = [dict(c) for c in conn.execute("SELECT * FROM controls WHERE org_id = ?", (doc["org_id"],)).fetchall()]
        bd = compute_score_breakdown(ctrls)
        ev = append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=doc["org_id"],
            action=f"CONTROL_{body.decision.upper()}",
            resource=f"control:{doc['org_id']}:{doc['control_id']}",
            purpose="Authorized human compliance review",
            outcome="ALLOW",
            severity="success" if body.decision == "Approved" else "warning",
            details=f"{body.decision} {doc['file_name']} (v{doc['version']}). Updated score: {bd['total_score']}/100. Note: {comment}",
            ip_address=_client_ip(request),
        )
        ntf = add_notification(
            conn, org_id=doc["org_id"],
            severity="success" if body.decision == "Approved" else "warning",
            title=f"{doc['control_id']} {body.decision}",
            message=f"{user['full_name']} marked {doc['file_name']} as {body.decision}. Score: {bd['total_score']}/100.",
        )

    await hub.broadcast(
        "control.reviewed",
        {
            "org_id": doc["org_id"],
            "control_id": doc["control_id"],
            "doc_id": doc_id,
            "decision": body.decision,
            "score": bd["total_score"],
            "notification": ntf,
            "audit": ev,
        },
        org_id=doc["org_id"],
        roles=("bank_user", "reviewer", "admin"),
    )
    return {"status": body.decision, "doc_id": doc_id, "control_id": doc["control_id"], "new_score": bd["total_score"], "comment": comment}


# ---------------------------------------------------------------------------
# Real-Time Access Request & Zero-Trust Permission Grant Engine
# ---------------------------------------------------------------------------

@app.get("/api/access-requests")
def list_access_requests(user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        _expire_stale_grants(conn)
        base_sql = """
            SELECT r.*, o.name AS org_name, o.short_name AS org_short_name,
                   i.name AS institution_name, i.initials AS inst_initials,
                   u.full_name AS requested_by_name, u.email AS requested_by_email,
                   du.full_name AS decided_by_name
            FROM access_requests r
            JOIN organizations o ON o.id = r.org_id
            JOIN institutions i ON i.id = r.institution_id
            LEFT JOIN users u ON u.id = r.requested_by
            LEFT JOIN users du ON du.id = r.decision_by
        """
        if user["role"] == "admin":
            rows = conn.execute(base_sql + " ORDER BY r.created_at DESC").fetchall()
        elif user["role"] == "org_admin":
            rows = conn.execute(base_sql + " WHERE r.org_id = ? ORDER BY r.created_at DESC", (user["org_id"],)).fetchall()
        elif user["role"] == "bank_user":
            rows = conn.execute(base_sql + " WHERE r.institution_id = ? ORDER BY r.created_at DESC", (user["institution_id"],)).fetchall()
        else:
            rows = []
    return {"requests": [dict(r) for r in rows]}


@app.post("/api/access-requests")
async def create_access_request(
    body: AccessRequestCreate,
    request: Request,
    user: dict[str, Any] = Depends(get_current_user),
):
    if user["role"] != "bank_user" or not user["institution_id"]:
        raise HTTPException(status_code=403, detail="Only verified financial institution users can request Cyber Passport access.")

    with get_db() as conn:
        org = conn.execute("SELECT * FROM organizations WHERE id = ?", (body.org_id,)).fetchone()
        if not org:
            raise HTTPException(status_code=404, detail="Organization not found.")
        inst = conn.execute("SELECT * FROM institutions WHERE id = ?", (user["institution_id"],)).fetchone()
        req_id = f"REQ-{uuid.uuid4().hex[:8].upper()}"
        now = utc_now_iso()
        conn.execute(
            """
            INSERT INTO access_requests (
              id, org_id, institution_id, requested_by, purpose, scope,
              allowed_document_ids, duration_days, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
            """,
            (req_id, body.org_id, user["institution_id"], user["id"], body.purpose.strip(), body.scope, json.dumps(body.allowed_document_ids), body.duration_days, now),
        )
        ev = append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=body.org_id, institution_id=user["institution_id"],
            action="ACCESS_REQUEST_CREATED", resource=f"passport:{body.org_id}",
            purpose=body.purpose.strip(), outcome="INFO", severity="info",
            details=f"{inst['name']} requested {body.scope} access for {body.duration_days} days ({req_id}).",
            ip_address=_client_ip(request),
        )
        ntf = add_notification(
            conn, org_id=body.org_id, severity="warning",
            title=f"Access Request from {inst['name']}",
            message=f"{user['full_name']} requested {body.scope.replace('_', ' ')} access ({body.duration_days}d): {body.purpose.strip()}",
        )

    await hub.broadcast(
        "access.requested",
        {"request_id": req_id, "org_id": body.org_id, "institution_id": user["institution_id"], "notification": ntf, "audit": ev},
        org_id=body.org_id,
        institution_id=user["institution_id"],
        roles=("admin",),
    )
    return {"request_id": req_id, "status": "pending"}


@app.post("/api/access-requests/{request_id}/decide")
async def decide_access_request(
    request_id: str,
    body: AccessRequestDecision,
    request: Request,
    user: dict[str, Any] = Depends(get_current_user),
):
    if user["role"] not in ("org_admin", "admin"):
        raise HTTPException(status_code=403, detail="Only authorized organization administrators can approve or reject sharing requests.")

    with get_db() as conn:
        req_row = conn.execute("SELECT * FROM access_requests WHERE id = ?", (request_id,)).fetchone()
        if not req_row:
            raise HTTPException(status_code=404, detail="Access request not found.")
        if user["role"] == "org_admin" and req_row["org_id"] != user["org_id"]:
            raise HTTPException(status_code=403, detail="Cross-organization approval denied.")
        if req_row["status"] != "pending":
            raise HTTPException(status_code=409, detail=f"Request is already {req_row['status']}.")

        inst = conn.execute("SELECT * FROM institutions WHERE id = ?", (req_row["institution_id"],)).fetchone()
        now = utc_now_iso()
        new_status = "approved" if body.decision == "approve" else "rejected"
        conn.execute(
            "UPDATE access_requests SET status = ?, decision_by = ?, decision_note = ?, decided_at = ? WHERE id = ?",
            (new_status, user["id"], body.note.strip(), now, request_id),
        )

        grant_payload = None
        if new_status == "approved":
            grant_id = f"GRT-{uuid.uuid4().hex[:8].upper()}"
            dur = body.duration_days or req_row["duration_days"]
            scope = body.scope or req_row["scope"]
            allowed_docs = body.allowed_document_ids if body.allowed_document_ids is not None else _parse_json_col(req_row["allowed_document_ids"], [])
            expires_at = future_iso(days=dur)
            conn.execute(
                """
                INSERT INTO access_grants (
                  id, request_id, org_id, institution_id, scope, allowed_document_ids,
                  purpose, granted_by, status, granted_at, expires_at, onboarding_status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, 'pending')
                """,
                (grant_id, request_id, req_row["org_id"], req_row["institution_id"], scope, json.dumps(allowed_docs), req_row["purpose"], user["id"], now, expires_at),
            )
            grant_payload = {"id": grant_id, "expires_at": expires_at, "scope": scope}
            ev = append_audit(
                conn,
                user_id=user["id"], user_email=user["email"], role=user["role"],
                org_id=req_row["org_id"], institution_id=req_row["institution_id"],
                action="ACCESS_GRANTED", resource=f"grant:{grant_id}",
                purpose=req_row["purpose"], outcome="ALLOW", severity="success",
                details=f"Approved {scope} access for {inst['name']} until {expires_at[:10]}.",
                ip_address=_client_ip(request),
            )
            ntf = add_notification(
                conn, institution_id=req_row["institution_id"], severity="success",
                title="Cyber Passport Access Approved",
                message=f"You now have {scope.replace('_', ' ')} access to {req_row['org_id']} until {expires_at[:10]}.",
            )
        else:
            ev = append_audit(
                conn,
                user_id=user["id"], user_email=user["email"], role=user["role"],
                org_id=req_row["org_id"], institution_id=req_row["institution_id"],
                action="ACCESS_REJECTED", resource=f"request:{request_id}",
                purpose=req_row["purpose"], outcome="DENY", severity="warning",
                details=f"Rejected access request from {inst['name']}. {body.note.strip()}",
                ip_address=_client_ip(request),
            )
            ntf = add_notification(
                conn, institution_id=req_row["institution_id"], severity="warning",
                title="Access Request Rejected",
                message=f"Request {request_id} was rejected by {user['full_name']}.",
            )

    await hub.broadcast(
        f"access.{new_status}",
        {"request_id": request_id, "org_id": req_row["org_id"], "institution_id": req_row["institution_id"], "grant": grant_payload, "notification": ntf, "audit": ev},
        org_id=req_row["org_id"],
        institution_id=req_row["institution_id"],
        roles=("admin",),
    )
    return {"request_id": request_id, "status": new_status, "grant": grant_payload}


@app.get("/api/access-grants")
def list_access_grants(user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        _expire_stale_grants(conn)
        sql = """
            SELECT g.*, o.name AS org_name, o.short_name AS org_short_name, o.passport_id,
                   i.name AS institution_name, i.initials AS inst_initials, i.type AS institution_type,
                   gu.full_name AS granted_by_name
            FROM access_grants g
            JOIN organizations o ON o.id = g.org_id
            JOIN institutions i ON i.id = g.institution_id
            LEFT JOIN users gu ON gu.id = g.granted_by
        """
        if user["role"] == "admin":
            rows = conn.execute(sql + " ORDER BY g.granted_at DESC").fetchall()
        elif user["role"] == "org_admin":
            rows = conn.execute(sql + " WHERE g.org_id = ? ORDER BY g.granted_at DESC", (user["org_id"],)).fetchall()
        elif user["role"] == "bank_user":
            rows = conn.execute(sql + " WHERE g.institution_id = ? ORDER BY g.granted_at DESC", (user["institution_id"],)).fetchall()
        else:
            rows = []
    return {"grants": [dict(r) for r in rows]}


@app.post("/api/access-grants/{grant_id}/revoke")
async def revoke_grant(grant_id: str, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    if user["role"] not in ("org_admin", "admin"):
        raise HTTPException(status_code=403, detail="Only organization administrators or platform admins can revoke access.")
    with get_db() as conn:
        grant = conn.execute("SELECT * FROM access_grants WHERE id = ?", (grant_id,)).fetchone()
        if not grant:
            raise HTTPException(status_code=404, detail="Grant not found.")
        if user["role"] == "org_admin" and grant["org_id"] != user["org_id"]:
            raise HTTPException(status_code=403, detail="Cross-organization revocation denied.")
        inst = conn.execute("SELECT name FROM institutions WHERE id = ?", (grant["institution_id"],)).fetchone()
        now = utc_now_iso()
        conn.execute(
            "UPDATE access_grants SET status = 'revoked', revoked_by = ?, revoked_at = ? WHERE id = ?",
            (user["id"], now, grant_id),
        )
        ev = append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=grant["org_id"], institution_id=grant["institution_id"],
            action="ACCESS_REVOKED", resource=f"grant:{grant_id}",
            purpose="Immediate zero-trust permission revocation",
            outcome="ALLOW", severity="critical",
            details=f"Immediately revoked {inst['name']} access to {grant['org_id']}.",
            ip_address=_client_ip(request),
        )
        ntf = add_notification(
            conn, institution_id=grant["institution_id"], severity="critical",
            title="Access Permission Revoked",
            message=f"Your access to {grant['org_id']} ({grant_id}) was revoked immediately.",
        )

    await hub.broadcast(
        "access.revoked",
        {"grant_id": grant_id, "org_id": grant["org_id"], "institution_id": grant["institution_id"], "notification": ntf, "audit": ev},
        org_id=grant["org_id"],
        institution_id=grant["institution_id"],
        roles=("admin",),
    )
    return {"grant_id": grant_id, "status": "revoked", "revoked_at": now}


@app.post("/api/access-grants/{grant_id}/onboarding")
async def update_onboarding_status(
    grant_id: str,
    body: OnboardingDecision,
    request: Request,
    user: dict[str, Any] = Depends(get_current_user),
):
    if user["role"] != "bank_user":
        raise HTTPException(status_code=403, detail="Only financial institution users can record onboarding decisions.")
    with get_db() as conn:
        _expire_stale_grants(conn)
        grant = conn.execute("SELECT * FROM access_grants WHERE id = ?", (grant_id,)).fetchone()
        if not grant or grant["institution_id"] != user["institution_id"]:
            raise HTTPException(status_code=404, detail="Active grant not found for your institution.")
        if grant["status"] != "active" or grant["expires_at"] <= utc_now_iso():
            raise HTTPException(status_code=403, detail="Grant is revoked or expired.")
        now = utc_now_iso()
        conn.execute(
            "UPDATE access_grants SET onboarding_status = ?, onboarding_note = ?, onboarding_updated_at = ? WHERE id = ?",
            (body.status, body.note.strip(), now, grant_id),
        )
        ev = append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=grant["org_id"], institution_id=grant["institution_id"],
            action=f"ONBOARDING_{body.status.upper()}", resource=f"org:{grant['org_id']}",
            purpose="Institution risk decision",
            outcome="ALLOW", severity="success" if body.status == "accepted" else "warning",
            details=body.note.strip() or f"Marked onboarding status as {body.status}.",
            ip_address=_client_ip(request),
        )
        ntf = add_notification(
            conn, org_id=grant["org_id"],
            severity="success" if body.status == "accepted" else "warning",
            title=f"Onboarding {body.status.replace('_', ' ').title()}",
            message=body.note.strip() or f"Bank updated onboarding decision to {body.status}.",
        )
    await hub.broadcast(
        "onboarding.updated",
        {"grant_id": grant_id, "org_id": grant["org_id"], "institution_id": grant["institution_id"], "status": body.status, "notification": ntf, "audit": ev},
        org_id=grant["org_id"],
        institution_id=grant["institution_id"],
        roles=("admin",),
    )
    return {"grant_id": grant_id, "onboarding_status": body.status}


# ---------------------------------------------------------------------------
# AI Policy Assistant (controlled document retrieval + human-in-the-loop)
# ---------------------------------------------------------------------------

@app.post("/api/ai/analyze")
def ai_analyze(body: AiAnalyzeRequest, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    target_org = body.org_id or user.get("org_id") or "org-finpay"
    text = body.policy_text
    source_name = body.source_name

    with get_db() as conn:
        if body.document_id:
            doc = conn.execute("SELECT * FROM documents WHERE id = ?", (body.document_id,)).fetchone()
            if not doc:
                raise HTTPException(status_code=404, detail="Document not found.")
            _, grant = _authorize_org_read(conn, user, doc["org_id"], request)
            if not _document_allowed_by_grant(doc["id"], grant):
                raise HTTPException(status_code=403, detail="Document not permitted under your active grant.")
            pdf_bytes = get_decrypted_document(doc["storage_key"])
            if pdf_bytes is not None:
                text = extract_text_from_pdf_bytes(pdf_bytes)
                source_name = doc["file_name"]
                target_org = doc["org_id"]
        else:
            if user["role"] == "org_admin" and target_org != user["org_id"]:
                target_org = user["org_id"]

        controls = [dict(c) for c in conn.execute("SELECT * FROM controls WHERE org_id = ? ORDER BY id", (target_org,)).fetchall()]
        result = analyze_policy_text(text, controls, source_name=source_name)
        append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=target_org, institution_id=user.get("institution_id"),
            action="AI_POLICY_ANALYSIS", resource=f"policy:{source_name[:40]}",
            purpose="Preliminary control mapping (non-certifying)",
            outcome="INFO", severity="info",
            details=f"Mapped {len(result['mappings'])} control(s) via {result['preliminary_report']['engine_mode']}.",
            ip_address=_client_ip(request),
        )
    return result


# ---------------------------------------------------------------------------
# Audit Logs, Notifications & Admin Console
# ---------------------------------------------------------------------------

@app.get("/api/audit")
def get_audit(limit: int = Query(default=60, ge=1, le=200), user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        if user["role"] == "admin":
            rows = conn.execute("SELECT * FROM audit_events ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
        elif user["role"] == "org_admin":
            rows = conn.execute("SELECT * FROM audit_events WHERE org_id = ? OR user_id = ? ORDER BY created_at DESC LIMIT ?", (user["org_id"], user["id"], limit)).fetchall()
        elif user["role"] == "bank_user":
            rows = conn.execute("SELECT * FROM audit_events WHERE institution_id = ? OR user_id = ? ORDER BY created_at DESC LIMIT ?", (user["institution_id"], user["id"], limit)).fetchall()
        else:  # reviewer
            rows = conn.execute("SELECT * FROM audit_events WHERE role = 'reviewer' OR action LIKE 'CONTROL_%' OR action = 'DOCUMENT_UPLOADED' OR user_id = ? ORDER BY created_at DESC LIMIT ?", (user["id"], limit)).fetchall()
    return {"events": [dict(r) for r in rows], "append_only": True}


@app.get("/api/notifications")
def get_notifications(user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        if user["role"] == "admin":
            rows = conn.execute("SELECT * FROM notifications ORDER BY created_at DESC LIMIT 25").fetchall()
        elif user["role"] == "org_admin":
            rows = conn.execute("SELECT * FROM notifications WHERE org_id = ? OR target_role = 'org_admin' ORDER BY created_at DESC LIMIT 25", (user["org_id"],)).fetchall()
        elif user["role"] == "bank_user":
            rows = conn.execute("SELECT * FROM notifications WHERE institution_id = ? OR target_role = 'bank_user' ORDER BY created_at DESC LIMIT 25", (user["institution_id"],)).fetchall()
        else:
            rows = conn.execute("SELECT * FROM notifications WHERE target_role = 'reviewer' ORDER BY created_at DESC LIMIT 25").fetchall()
    return {"notifications": [dict(r) for r in rows]}


@app.post("/api/notifications/{notif_id}/read")
def mark_notification_read(notif_id: str, user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        conn.execute("UPDATE notifications SET is_read = TRUE WHERE id = ?", (notif_id,))
    return {"ok": True}


def _is_demo_user(user: dict[str, Any]) -> bool:
    return str(user.get("email") or "").lower().endswith(".demo")


def _assert_demo_isolation(conn, user: dict[str, Any], target_org_id: str) -> None:
    """Demo accounts can NEVER access real customer (is_demo = FALSE) organizations."""
    if not _is_demo_user(user):
        return
    row = conn.execute("SELECT is_demo FROM organizations WHERE id = ?", (target_org_id,)).fetchone()
    if row and not bool(row["is_demo"]):
        raise HTTPException(status_code=403, detail="Demo isolation enforced: demo accounts cannot access real customer organizations.")


@app.get("/api/admin/overview")
def admin_overview(user: dict[str, Any] = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Platform Administrator role required.")
    is_demo = _is_demo_user(user)
    with get_db() as conn:
        _expire_stale_grants(conn)
        if is_demo:
            orgs = [dict(r) for r in conn.execute("SELECT * FROM organizations WHERE is_demo = TRUE ORDER BY created_at DESC").fetchall()]
            insts = [dict(r) for r in conn.execute("SELECT * FROM institutions WHERE is_demo = TRUE ORDER BY created_at DESC").fetchall()]
            users = [
                dict(r)
                for r in conn.execute(
                    "SELECT id, email, full_name, title, role, org_id, institution_id, mfa_enabled, is_active, failed_login_count, last_login_at FROM users WHERE LOWER(email) LIKE ? ORDER BY role, email",
                    ("%.demo",),
                ).fetchall()
            ]
            sessions = [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT s.id, s.user_id, s.mfa_verified, s.ip_address, s.created_at, s.expires_at, s.revoked_at,
                           u.email, u.full_name, u.role
                    FROM sessions s JOIN users u ON u.id = s.user_id
                    WHERE LOWER(u.email) LIKE ?
                    ORDER BY s.created_at DESC LIMIT 30
                    """,
                    ("%.demo",),
                ).fetchall()
            ]
            security_events = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM audit_events WHERE (outcome = 'DENY' OR severity IN ('critical', 'warning')) AND (LOWER(COALESCE(user_email, '')) LIKE ? OR org_id IN (SELECT id FROM organizations WHERE is_demo = TRUE)) ORDER BY created_at DESC LIMIT 30",
                    ("%.demo",),
                ).fetchall()
            ]
        else:
            orgs = [dict(r) for r in conn.execute("SELECT * FROM organizations ORDER BY created_at DESC").fetchall()]
            insts = [dict(r) for r in conn.execute("SELECT * FROM institutions ORDER BY created_at DESC").fetchall()]
            users = [
                dict(r)
                for r in conn.execute(
                    "SELECT id, email, full_name, title, role, org_id, institution_id, mfa_enabled, is_active, failed_login_count, last_login_at FROM users ORDER BY role, email"
                ).fetchall()
            ]
            sessions = [
                dict(r)
                for r in conn.execute(
                    """
                    SELECT s.id, s.user_id, s.mfa_verified, s.ip_address, s.created_at, s.expires_at, s.revoked_at,
                           u.email, u.full_name, u.role
                    FROM sessions s JOIN users u ON u.id = s.user_id
                    ORDER BY s.created_at DESC LIMIT 30
                    """
                ).fetchall()
            ]
            security_events = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM audit_events WHERE outcome = 'DENY' OR severity IN ('critical', 'warning') ORDER BY created_at DESC LIMIT 30"
                ).fetchall()
            ]
    return {
        "organizations": orgs,
        "institutions": insts,
        "users": users,
        "sessions": sessions,
        "security_events": security_events,
    }


@app.post("/api/admin/users/{target_user_id}/toggle")
def admin_toggle_user(target_user_id: str, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Platform Administrator role required.")
    if target_user_id == user["id"]:
        raise HTTPException(status_code=400, detail="Cannot disable your own admin account.")
    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (target_user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found.")
        if _is_demo_user(user) and not str(row["email"]).lower().endswith(".demo"):
            raise HTTPException(status_code=403, detail="Demo Platform Owner cannot modify real customer users.")
        next_state = not bool(row["is_active"])
        conn.execute("UPDATE users SET is_active = ? WHERE id = ?", (next_state, target_user_id))
        if not next_state:
            conn.execute("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL", (utc_now_iso(), target_user_id))
        append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            action="USER_ENABLED" if next_state else "USER_DISABLED",
            resource=f"user:{target_user_id}", purpose="Platform administration",
            outcome="ALLOW", severity="warning" if not next_state else "info",
            details=f"Set {row['email']} active={bool(next_state)}.",
            ip_address=_client_ip(request),
        )
    return {"user_id": target_user_id, "is_active": bool(next_state)}


class RoleUpdateRequest(BaseModel):
    role: str = Field(..., pattern="^(org_admin|vendor_user|reviewer|bank_user|admin)$")


@app.patch("/api/admin/users/{target_user_id}/role")
def admin_update_user_role(target_user_id: str, body: RoleUpdateRequest, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Platform Administrator role required.")
    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (target_user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found.")
        if _is_demo_user(user) and not str(row["email"]).lower().endswith(".demo"):
            raise HTTPException(status_code=403, detail="Demo Platform Owner cannot modify real customer roles.")
        conn.execute("UPDATE users SET role = ? WHERE id = ?", (body.role, target_user_id))
        append_audit(
            conn, user_id=user["id"], user_email=user["email"], role=user["role"],
            action="USER_ROLE_UPDATED", resource=f"user:{target_user_id}",
            purpose="Role governance", outcome="ALLOW", severity="info",
            details=f"Updated {row['email']} role -> {body.role}.",
            ip_address=_client_ip(request),
        )
    return {"user_id": target_user_id, "role": body.role}


@app.post("/api/admin/sessions/{session_id}/revoke")
def admin_revoke_session(session_id: str, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Platform Administrator role required.")
    with get_db() as conn:
        if _is_demo_user(user):
            sess_u = conn.execute("SELECT u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?", (session_id,)).fetchone()
            if sess_u and not str(sess_u["email"]).lower().endswith(".demo"):
                raise HTTPException(status_code=403, detail="Demo Platform Owner cannot revoke real customer sessions.")
        conn.execute("UPDATE sessions SET revoked_at = ? WHERE id = ?", (utc_now_iso(), session_id))
        append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            action="SESSION_REVOKED", resource=f"session:{session_id}",
            purpose="Administrative forced sign-out", outcome="ALLOW", severity="warning",
            details=f"Admin terminated session {session_id}.",
            ip_address=_client_ip(request),
        )
    return {"session_id": session_id, "revoked": True}


@app.post("/api/admin/organizations")
def admin_create_org(body: CreateOrgRequest, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Platform Administrator role required.")
    is_demo_org = _is_demo_user(user)
    slug = re.sub(r"[^a-z0-9]+", "-", body.name.lower()).strip("-")[:18]
    org_id = f"org-{slug}-{uuid.uuid4().hex[:4]}"
    initials = "".join(w[0] for w in body.name.split()[:2]).upper() or "VS"
    passport_id = f"VS-CUST-2026-{uuid.uuid4().hex[:4].upper()}"
    now = utc_now_iso()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO organizations (
              id, name, short_name, initials, category, location, cin, passport_id,
              primary_contact, email, employees, cloud_region, verification_status,
              valid_until, is_demo, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending Assignment', ?, '—', ?, 'pending_review', '26 Dec 2027', ?, ?)
            """,
            (org_id, body.name.strip(), body.name.split()[0], initials, body.category, body.location, body.cin, passport_id, f"security@{slug}.com", body.cloud_region, is_demo_org, now),
        )
        from backend.db import BASE_CONTROLS
        from backend.demo_seed import seed_readiness_for_org
        for ctrl in BASE_CONTROLS:
            conn.execute(
                """
                INSERT INTO controls (
                  id, org_id, title, domain, weight, ifsca_clause, rbi_tag, requirement,
                  evidence_hint, review_status, verification_mode, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Missing', 'human_review', ?)
                """,
                (ctrl["id"], org_id, ctrl["title"], ctrl["domain"], ctrl["weight"], ctrl["ifsca_clause"], ctrl["rbi_tag"], ctrl["requirement"], ctrl["evidence_hint"], now),
            )
        seed_readiness_for_org(conn, org_id, body.name.strip(), is_demo_org, now)
        append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=org_id, action="ORG_REGISTERED", resource=f"org:{org_id}",
            purpose="Organization onboarding", outcome="ALLOW", severity="info",
            details=f"Registered synthetic DEMO organization {body.name.strip()} ({passport_id}).",
            ip_address=_client_ip(request),
        )
    return {"id": org_id, "name": body.name.strip(), "passport_id": passport_id}


# ---------------------------------------------------------------------------
# Real-Time WebSocket Stream (authenticated via MFA session token)
# ---------------------------------------------------------------------------

@app.websocket("/ws/events")
async def ws_events(websocket: WebSocket, token: str = Query(...)):
    payload = verify_token(token)
    if not payload or payload.get("typ") != "session":
        await websocket.close(code=4401)
        return
    with get_db() as conn:
        sess = conn.execute("SELECT * FROM sessions WHERE id = ? AND user_id = ? AND revoked_at IS NULL AND mfa_verified = TRUE", (payload["sid"], payload["sub"])).fetchone()
        user_row = conn.execute("SELECT * FROM users WHERE id = ? AND is_active = TRUE", (payload["sub"],)).fetchone()
    if not sess or not user_row:
        await websocket.close(code=4403)
        return

    await websocket.accept()
    client = ConnectedClient(
        websocket=websocket,
        user_id=user_row["id"],
        role=user_row["role"],
        org_id=user_row["org_id"],
        institution_id=user_row["institution_id"],
    )
    await hub.connect(client)
    try:
        await websocket.send_text(json.dumps({"type": "ws.connected", "payload": {"user_id": user_row["id"], "role": user_row["role"], "ts": utc_now_iso()}}))
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text(json.dumps({"type": "pong", "ts": utc_now_iso()}))
    except WebSocketDisconnect:
        await hub.disconnect(websocket)
    except Exception:
        await hub.disconnect(websocket)


# ---------------------------------------------------------------------------
# Hackathon Demo Access (5 Isolated Organizations + Role Demo Accounts)
# ---------------------------------------------------------------------------

_AUTH_RATE_BUCKETS: dict[str, list[float]] = {}


def _check_rate_limit(key: str, limit: int = 20, window_s: int = 60) -> None:
    now_t = time.time()
    hits = [t for t in _AUTH_RATE_BUCKETS.get(key, []) if now_t - t < window_s]
    if len(hits) >= limit:
        raise HTTPException(status_code=429, detail="Too many authentication attempts. Please wait a minute.")
    hits.append(now_t)
    _AUTH_RATE_BUCKETS[key] = hits


class DemoEnterRequest(BaseModel):
    email: str


class CustomerLoginRequest(BaseModel):
    email: str
    password: str


class RegisterOrgRequest(BaseModel):
    org_name: str = Field(..., min_length=2, max_length=120)
    category: str = "Financial / Cloud SaaS"
    location: str = "India"
    full_name: str = Field(..., min_length=2, max_length=100)
    email: str
    password: str = Field(..., min_length=8, max_length=128)


class InvitationCreateRequest(BaseModel):
    email: str
    full_name: str
    role: str = Field("org_admin", pattern="^(org_admin|vendor_user|reviewer|bank_user)$")
    org_id: str | None = None


class InvitationAcceptRequest(BaseModel):
    token: str
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str | None = None


class PasswordResetRequest(BaseModel):
    email: str


class PasswordResetConfirmRequest(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8, max_length=128)


class VendorCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    category: str = "Cloud SaaS"
    criticality: str = Field("High", pattern="^(Critical|High|Medium|Low)$")
    data_classification: str = "Confidential"
    contact_name: str = "Security Lead"
    contact_email: str = "security@vendor.example"
    org_id: str | None = None


class VendorUpdateRequest(BaseModel):
    criticality: str | None = Field(None, pattern="^(Critical|High|Medium|Low)$")
    data_classification: str | None = None
    assessment_progress: int | None = Field(None, ge=0, le=100)
    risk_score: int | None = Field(None, ge=0, le=100)
    status: str | None = None


class RemediationCreateRequest(BaseModel):
    vendor_id: str | None = None
    control_id: str | None = None
    document_id: str | None = None
    title: str = Field(..., min_length=3, max_length=200)
    owner: str = "Security Team"
    priority: str = Field("High", pattern="^(Critical|High|Medium|Low)$")
    due_date: str = "2027-02-15"
    comments: str = ""
    org_id: str | None = None


class RemediationUpdateRequest(BaseModel):
    status: str | None = Field(None, pattern="^(Open|In Progress|Resolved|Overdue)$")
    priority: str | None = Field(None, pattern="^(Critical|High|Medium|Low)$")
    owner: str | None = None
    due_date: str | None = None
    comments: str | None = None


def _issue_session_for_user(conn, user_row, ip: str, user_agent: str, action: str, details: str) -> dict[str, Any]:
    sid = f"SES-{uuid.uuid4().hex[:12].upper()}"
    expires = future_iso(hours=SESSION_TTL_HOURS)
    conn.execute(
        """
        INSERT INTO sessions (id, user_id, mfa_verified, ip_address, user_agent, created_at, expires_at)
        VALUES (?, ?, TRUE, ?, ?, ?, ?)
        """,
        (sid, user_row["id"], ip, user_agent[:180], utc_now_iso(), expires),
    )
    conn.execute("UPDATE users SET last_login_at = ?, failed_login_count = 0 WHERE id = ?", (utc_now_iso(), user_row["id"]))
    append_audit(
        conn,
        user_id=user_row["id"], user_email=user_row["email"], role=user_row["role"],
        org_id=user_row["org_id"], institution_id=user_row["institution_id"],
        action=action, resource=f"session:{sid}",
        purpose="Authenticated session established",
        outcome="ALLOW", severity="success",
        details=details, ip_address=ip,
    )
    token = sign_token({
        "typ": "session",
        "sub": user_row["id"],
        "sid": sid,
        "role": user_row["role"],
        "exp": int(time.time()) + SESSION_TTL_HOURS * 3600,
    })
    sanitized = _sanitize_user(user_row)
    sanitized["session_id"] = sid
    return {"access_token": token, "token_type": "bearer", "expires_at": expires, "user": sanitized}


def _resolve_scoped_org(user: dict[str, Any], requested_org_id: str | None) -> str:
    if user["role"] == "insurance_partner":
        raise HTTPException(status_code=403, detail="Insurance Partner role can only access explicitly consented shared records.")
    if user["role"] in ("org_admin", "vendor_user"):
        if requested_org_id and requested_org_id != user["org_id"]:
            raise HTTPException(status_code=403, detail="Cross-organization access denied.")
        return user["org_id"]
    if requested_org_id:
        return requested_org_id
    return "org-apex"


@app.get("/api/demo/organizations")
def list_demo_organizations():
    """Returns the 5 independent demo organizations & role accounts when DEMO_MODE is enabled."""
    if not DEMO_MODE:
        return {"demo_mode": False, "organizations": [], "roles": []}

    from backend.demo_seed import DEMO_CUSTOMER_PASSWORD, FIVE_DEMO_ORGS

    with get_db() as conn:
        orgs_out = []
        for cfg in FIVE_DEMO_ORGS:
            v_cnt = conn.execute("SELECT COUNT(*) FROM vendors WHERE org_id = ?", (cfg["id"],)).fetchone()[0]
            orgs_out.append({
                "id": cfg["id"],
                "name": cfg["name"],
                "industry": cfg["category"],
                "location": cfg["location"],
                "vendor_count": v_cnt,
                "demo_email": cfg["email"],
                "demo_password": DEMO_CUSTOMER_PASSWORD,
                "admin_name": cfg["admin_name"],
                "is_demo": True,
            })
        roles_out = [
            {"role": "admin", "label": "Platform Owner", "desc": "Manage the demonstration environment.", "email": "owner@vendorshield.demo", "password": DEMO_CUSTOMER_PASSWORD, "scope": "Demo Organizations Only"},
            {"role": "reviewer", "label": "Risk Analyst", "desc": "Review security assessments and supporting evidence.", "email": "reviewer@vendorshield.demo", "password": DEMO_CUSTOMER_PASSWORD, "scope": "Demo Compliance Desk"},
            {"role": "vendor_user", "label": "Vendor User", "desc": "Submit security information and manage sharing permissions.", "email": "vendor@apex.demo", "password": DEMO_CUSTOMER_PASSWORD, "scope": "Apex Financial Services"},
            {"role": "insurance_partner", "label": "Insurance Partner (Demo)", "desc": "View only explicitly shared readiness & enquiry records.", "email": "partner@triaegis.demo", "password": DEMO_CUSTOMER_PASSWORD, "scope": "Consented Sharing Only"},
        ]
    return {"demo_mode": True, "organizations": orgs_out, "roles": roles_out}


@app.post("/api/demo/enter")
def enter_demo_session(body: DemoEnterRequest, request: Request):
    """One-click demo access via backend-validated demo session (strictly .demo accounts)."""
    if not DEMO_MODE:
        raise HTTPException(status_code=403, detail="Demo mode is disabled.")
    email = body.email.strip().lower()
    if not email.endswith(".demo"):
        raise HTTPException(status_code=403, detail="One-click demo access is restricted to isolated .demo accounts.")
    ip = _client_ip(request)
    with get_db() as conn:
        user = conn.execute("SELECT * FROM users WHERE LOWER(email) = ? AND is_active = TRUE", (email,)).fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="Demo account not found.")
        return _issue_session_for_user(
            conn, user, ip, request.headers.get("user-agent") or "",
            "DEMO_SESSION_STARTED", f"Isolated demo session started for {email} (DEMO DATA).",
        )


@app.post("/api/demo/reset")
def reset_demo_workspace(user: dict[str, Any] = Depends(get_current_user)):
    """Safely resets only demo-added vendors/remediations without touching real customer data or audit logs."""
    if not DEMO_MODE:
        raise HTTPException(status_code=403, detail="Demo reset is disabled.")
    if not _is_demo_user(user) and user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Demo reset requires a demo or admin session.")
    with get_db() as conn:
        conn.execute("UPDATE remediation_tasks SET status = 'Open' WHERE is_demo = TRUE AND id LIKE 'REM-%' AND status = 'Resolved'")
        append_audit(
            conn, user_id=user["id"], user_email=user["email"], role=user["role"],
            action="DEMO_DATA_RESET", resource="demo:sandbox",
            purpose="Hackathon demo reset", outcome="INFO", severity="info",
            details="Reset demo remediation states; real customer records untouched.",
        )
    return {"status": "ok", "message": "Demo sandbox reset (real customer data untouched)."}


@app.post("/api/auth/customer/login")
def customer_login(body: CustomerLoginRequest, request: Request):
    """Standard email/password customer authentication (Argon2id/PBKDF2 verified, rate-limited)."""
    ip = _client_ip(request)
    _check_rate_limit(f"login:{ip}")
    email = body.email.strip().lower()
    with get_db() as conn:
        user = conn.execute("SELECT * FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
        if not user or not user["is_active"] or not verify_password(body.password, user["password_hash"]):
            if user:
                conn.execute("UPDATE users SET failed_login_count = failed_login_count + 1 WHERE id = ?", (user["id"],))
            append_audit(
                conn,
                user_id=user["id"] if user else None,
                user_email=email,
                role=user["role"] if user else None,
                org_id=user["org_id"] if user else None,
                action="CUSTOMER_LOGIN_FAILED", resource="auth:customer",
                purpose="Customer authentication", outcome="DENY", severity="warning",
                details="Invalid customer email or password.", ip_address=ip,
            )
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        return _issue_session_for_user(
            conn, user, ip, request.headers.get("user-agent") or "",
            "CUSTOMER_LOGIN_SUCCESS", f"Customer authenticated via password ({email}).",
        )


@app.post("/api/auth/register-org")
def register_customer_org(body: RegisterOrgRequest, request: Request):
    """Self-service customer organization registration with Argon2id password hashing."""
    ip = _client_ip(request)
    _check_rate_limit(f"reg:{ip}", limit=10)
    email = body.email.strip().lower()
    now = utc_now_iso()
    slug = re.sub(r"[^a-z0-9]+", "-", body.org_name.lower()).strip("-")[:18] or "customer"
    org_id = f"org-{slug}-{uuid.uuid4().hex[:4]}"
    uid = f"usr-{uuid.uuid4().hex[:8]}"
    initials = "".join(w[0] for w in body.org_name.split()[:2]).upper() or "VS"
    passport_id = f"VS-CUST-2026-{uuid.uuid4().hex[:4].upper()}"
    pw_hash = hash_password(body.password)

    with get_db() as conn:
        existing = conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        conn.execute(
            """
            INSERT INTO organizations (
              id, name, short_name, initials, category, location, cin, passport_id,
              primary_contact, email, employees, cloud_region, verification_status,
              valid_until, is_demo, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '—', 'AWS ap-south-1 (Mumbai)', 'pending_review', '31 Dec 2027', FALSE, ?)
            """,
            (org_id, body.org_name.strip(), body.org_name.split()[0], initials, body.category, body.location, f"CUST-{uuid.uuid4().hex[:6].upper()}", passport_id, body.full_name.strip(), email, now),
        )
        from backend.db import BASE_CONTROLS
        from backend.demo_seed import seed_readiness_for_org
        for ctrl in BASE_CONTROLS:
            conn.execute(
                """
                INSERT INTO controls (
                  id, org_id, title, domain, weight, ifsca_clause, rbi_tag, requirement,
                  evidence_hint, review_status, verification_mode, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Missing', 'human_review', ?)
                """,
                (ctrl["id"], org_id, ctrl["title"], ctrl["domain"], ctrl["weight"], ctrl["ifsca_clause"], ctrl["rbi_tag"], ctrl["requirement"], ctrl["evidence_hint"], now),
            )
        conn.execute(
            """
            INSERT INTO users (
              id, email, password_hash, full_name, title, role, org_id, institution_id,
              totp_secret, mfa_enabled, is_active, failed_login_count, created_at
            ) VALUES (?, ?, ?, ?, 'Organization Administrator', 'org_admin', ?, NULL, ?, FALSE, TRUE, 0, ?)
            """,
            (uid, email, pw_hash, body.full_name.strip(), org_id, generate_totp_secret(), now),
        )
        from backend.demo_seed import seed_readiness_for_org
        seed_readiness_for_org(conn, org_id, body.org_name.strip(), False, now)
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        return _issue_session_for_user(
            conn, user_row, ip, request.headers.get("user-agent") or "",
            "CUSTOMER_ORG_REGISTERED", f"Registered organization {body.org_name.strip()} ({passport_id}).",
        )


@app.get("/api/auth/invitations")
def list_invitations(user: dict[str, Any] = Depends(get_current_user)):
    if user["role"] not in ("admin", "org_admin"):
        raise HTTPException(status_code=403, detail="Authorization required.")
    with get_db() as conn:
        if user["role"] == "admin" and not _is_demo_user(user):
            rows = conn.execute("SELECT token, email, full_name, role, org_id, expires_at, accepted_at, created_at FROM invitations ORDER BY created_at DESC LIMIT 30").fetchall()
        else:
            target_org = _resolve_scoped_org(user, user.get("org_id"))
            rows = conn.execute("SELECT token, email, full_name, role, org_id, expires_at, accepted_at, created_at FROM invitations WHERE org_id = ? ORDER BY created_at DESC LIMIT 30", (target_org,)).fetchall()
    return {"invitations": [dict(r) for r in rows]}


@app.delete("/api/auth/invitations/{token}")
def revoke_invitation(token: str, user: dict[str, Any] = Depends(get_current_user)):
    if user["role"] not in ("admin", "org_admin"):
        raise HTTPException(status_code=403, detail="Authorization required.")
    with get_db() as conn:
        inv = conn.execute("SELECT * FROM invitations WHERE token = ?", (token,)).fetchone()
        if not inv:
            raise HTTPException(status_code=404, detail="Invitation not found.")
        if user["role"] != "admin" and inv["org_id"] != user["org_id"]:
            raise HTTPException(status_code=403, detail="Cross-organization revocation denied.")
        conn.execute("DELETE FROM invitations WHERE token = ?", (token,))
    return {"revoked": True, "token": token}


@app.post("/api/auth/invitations")
def create_invitation(body: InvitationCreateRequest, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    """Create a single-use, time-limited (48h) invitation for an org admin, employee, or vendor user."""
    if user["role"] not in ("admin", "org_admin"):
        raise HTTPException(status_code=403, detail="Only Platform Owners or Organization Admins can send invitations.")
    target_org = _resolve_scoped_org(user, body.org_id)
    with get_db() as conn:
        _assert_demo_isolation(conn, user, target_org)
    email = body.email.strip().lower()
    token = f"INV-{uuid.uuid4().hex[:16].upper()}"
    expires = future_iso(hours=48)
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO invitations (token, email, full_name, role, org_id, invited_by, expires_at, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (token, email, body.full_name.strip(), body.role, target_org, user["id"], expires, utc_now_iso()),
        )
        append_audit(
            conn,
            user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=target_org, action="INVITATION_CREATED", resource=f"invite:{email}",
            purpose="Authorized user onboarding", outcome="ALLOW", severity="info",
            details=f"Issued single-use 48h invitation for {email} as {body.role}.",
            ip_address=_client_ip(request),
        )
    return {"token": token, "email": email, "role": body.role, "org_id": target_org, "expires_at": expires}


@app.post("/api/auth/invitations/accept")
def accept_invitation(body: InvitationAcceptRequest, request: Request):
    """Accept a single-use invitation and set password (hashed with Argon2id)."""
    ip = _client_ip(request)
    now = utc_now_iso()
    with get_db() as conn:
        inv = conn.execute("SELECT * FROM invitations WHERE token = ?", (body.token.strip(),)).fetchone()
        if not inv or inv["accepted_at"] is not None:
            raise HTTPException(status_code=400, detail="Invalid or already used invitation token.")
        exp_dt = _parse_iso(inv["expires_at"])
        if not exp_dt or exp_dt <= datetime.now(timezone.utc):
            raise HTTPException(status_code=400, detail="Invitation token has expired.")
        existing = conn.execute("SELECT id FROM users WHERE LOWER(email) = ?", (inv["email"].lower(),)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="User already exists for this email.")

        uid = f"usr-{uuid.uuid4().hex[:8]}"
        fname = (body.full_name or inv["full_name"]).strip()
        conn.execute(
            """
            INSERT INTO users (
              id, email, password_hash, full_name, title, role, org_id, institution_id,
              totp_secret, mfa_enabled, is_active, failed_login_count, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, FALSE, TRUE, 0, ?)
            """,
            (uid, inv["email"].lower(), hash_password(body.password), fname, role_title := inv["role"].replace("_", " ").title(), inv["role"], inv["org_id"], generate_totp_secret(), now),
        )
        conn.execute("UPDATE invitations SET accepted_at = ? WHERE token = ?", (now, inv["token"]))
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        return _issue_session_for_user(
            conn, user_row, ip, request.headers.get("user-agent") or "",
            "INVITATION_ACCEPTED", f"Accepted invitation for {inv['email']} ({role_title}).",
        )


@app.post("/api/auth/password-reset/request")
def request_password_reset(body: PasswordResetRequest, request: Request):
    ip = _client_ip(request)
    _check_rate_limit(f"pwreset:{ip}", limit=10)
    email = body.email.strip().lower()
    with get_db() as conn:
        user = conn.execute("SELECT id, email FROM users WHERE LOWER(email) = ?", (email,)).fetchone()
        if user:
            token = f"RST-{uuid.uuid4().hex[:16].upper()}"
            conn.execute(
                "INSERT INTO password_resets (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
                (token, user["id"], future_iso(minutes=30), utc_now_iso()),
            )
            append_audit(
                conn, user_id=user["id"], user_email=user["email"],
                action="PASSWORD_RESET_REQUESTED", resource=f"user:{user['id']}",
                outcome="INFO", severity="info", details="Single-use password reset token generated.", ip_address=ip,
            )
            if not IS_PRODUCTION:
                return {"status": "ok", "message": "Password reset instructions issued.", "dev_reset_token": token}
    return {"status": "ok", "message": "If an account exists for that email, reset instructions have been issued."}


@app.post("/api/auth/password-reset/confirm")
def confirm_password_reset(body: PasswordResetConfirmRequest, request: Request):
    now = utc_now_iso()
    with get_db() as conn:
        rst = conn.execute("SELECT * FROM password_resets WHERE token = ?", (body.token.strip(),)).fetchone()
        if not rst or rst["used_at"] is not None:
            raise HTTPException(status_code=400, detail="Invalid or already used reset token.")
        exp_dt = _parse_iso(rst["expires_at"])
        if not exp_dt or exp_dt <= datetime.now(timezone.utc):
            raise HTTPException(status_code=400, detail="Password reset token has expired.")
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(body.new_password), rst["user_id"]))
        conn.execute("UPDATE password_resets SET used_at = ? WHERE token = ?", (now, rst["token"]))
        conn.execute("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL", (now, rst["user_id"]))
    return {"status": "ok", "message": "Password updated successfully. Please sign in."}


@app.get("/api/vendors")
def list_vendors(org_id: str | None = None, user: dict[str, Any] = Depends(get_current_user)):
    """Tenant-isolated vendor portfolio."""
    target_org = _resolve_scoped_org(user, org_id)
    with get_db() as conn:
        _assert_demo_isolation(conn, user, target_org)
        rows = conn.execute(
            "SELECT * FROM vendors WHERE org_id = ? ORDER BY risk_score ASC, name ASC",
            (target_org,),
        ).fetchall()
    return {"org_id": target_org, "vendors": [dict(r) for r in rows]}


@app.post("/api/vendors")
def create_vendor(body: VendorCreateRequest, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    if user["role"] not in ("admin", "org_admin"):
        raise HTTPException(status_code=403, detail="Only Organization Admins or Platform Owners can add vendors.")
    target_org = _resolve_scoped_org(user, body.org_id)
    vid = f"VND-{uuid.uuid4().hex[:8].upper()}"
    passport_id = f"VS-VND-2026-{uuid.uuid4().hex[:4].upper()}"
    init_risk = "High" if body.criticality == "Critical" else ("Medium" if body.criticality == "High" else "Low")
    init_score = 45 if body.criticality == "Critical" else 65
    now = utc_now_iso()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO vendors (
              id, org_id, name, category, criticality, data_classification,
              contact_name, contact_email, risk_score, risk_level,
              assessment_progress, next_reassessment, passport_id, status, is_demo, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 20, '2027-06-30', ?, 'Active', ?, ?)
            """,
            (vid, target_org, body.name.strip(), body.category.strip(), body.criticality, body.data_classification.strip(), body.contact_name.strip(), body.contact_email.strip(), init_score, init_risk, passport_id, not IS_PRODUCTION, now),
        )
        append_audit(
            conn, user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=target_org, action="VENDOR_CREATED", resource=f"vendor:{vid}",
            purpose="Third-party vendor onboarding", outcome="ALLOW", severity="info",
            details=f"Added vendor {body.name.strip()} ({body.criticality} criticality).",
            ip_address=_client_ip(request),
        )
    return {"id": vid, "org_id": target_org, "name": body.name.strip(), "passport_id": passport_id, "risk_score": init_score, "risk_level": init_risk}


@app.patch("/api/vendors/{vendor_id}")
def update_vendor(vendor_id: str, body: VendorUpdateRequest, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        v = conn.execute("SELECT * FROM vendors WHERE id = ?", (vendor_id,)).fetchone()
        if not v:
            raise HTTPException(status_code=404, detail="Vendor not found.")
        _resolve_scoped_org(user, v["org_id"])
        crit = body.criticality or v["criticality"]
        dclass = body.data_classification or v["data_classification"]
        prog = body.assessment_progress if body.assessment_progress is not None else v["assessment_progress"]
        score = body.risk_score if body.risk_score is not None else v["risk_score"]
        r_lvl = "Low" if score >= 75 else ("Medium" if score >= 55 else ("High" if score >= 40 else "Critical"))
        st = body.status or v["status"]
        conn.execute(
            """
            UPDATE vendors SET criticality = ?, data_classification = ?, assessment_progress = ?,
            risk_score = ?, risk_level = ?, status = ? WHERE id = ?
            """,
            (crit, dclass, prog, score, r_lvl, st, vendor_id),
        )
        append_audit(
            conn, user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=v["org_id"], action="VENDOR_UPDATED", resource=f"vendor:{vendor_id}",
            purpose="Vendor risk profile update", outcome="ALLOW", severity="info",
            details=f"Updated {v['name']}: criticality={crit}, score={score}, progress={prog}%.",
            ip_address=_client_ip(request),
        )
    return {"id": vendor_id, "risk_score": score, "risk_level": r_lvl, "assessment_progress": prog}


@app.get("/api/vendors/{vendor_id}/passport")
def get_vendor_passport(vendor_id: str, user: dict[str, Any] = Depends(get_current_user)):
    """Generates a VendorShield Cyber Passport from actual DB vendor, control, evidence & remediation records."""
    with get_db() as conn:
        v = conn.execute("SELECT * FROM vendors WHERE id = ?", (vendor_id,)).fetchone()
        if not v:
            raise HTTPException(status_code=404, detail="Vendor not found.")
        _resolve_scoped_org(user, v["org_id"])
        org = conn.execute("SELECT * FROM organizations WHERE id = ?", (v["org_id"],)).fetchone()
        ctrls = [dict(c) for c in conn.execute("SELECT * FROM controls WHERE org_id = ? ORDER BY id", (v["org_id"],)).fetchall()]
        docs = [dict(d) for d in conn.execute("SELECT id, control_id, file_name, review_status, reviewer_comment, expiry_date, reviewed_at FROM documents WHERE org_id = ? ORDER BY uploaded_at DESC", (v["org_id"],)).fetchall()]
        rems = [dict(r) for r in conn.execute("SELECT * FROM remediation_tasks WHERE org_id = ? AND (vendor_id = ? OR vendor_id IS NULL) ORDER BY created_at DESC", (v["org_id"], vendor_id)).fetchall()]

    score_bd = compute_score_breakdown(ctrls)
    unresolved = [c for c in ctrls if c["review_status"] in ("Missing", "Rejected", "Self-Declared")]
    return {
        "passport_id": v["passport_id"],
        "disclaimer": "TriAegis-generated third-party risk profile. Not an official government or regulatory certification.",
        "vendor": dict(v),
        "organization": dict(org) if org else None,
        "score_breakdown": score_bd,
        "controls": ctrls,
        "evidence": docs,
        "unresolved_findings": [{"control_id": c["id"], "title": c["title"], "status": c["review_status"]} for c in unresolved],
        "remediations": rems,
    }


@app.get("/api/remediations")
def list_remediations(org_id: str | None = None, user: dict[str, Any] = Depends(get_current_user)):
    target_org = _resolve_scoped_org(user, org_id)
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM remediation_tasks WHERE org_id = ? ORDER BY CASE status WHEN 'Overdue' THEN 0 WHEN 'Open' THEN 1 WHEN 'In Progress' THEN 2 ELSE 3 END, due_date ASC",
            (target_org,),
        ).fetchall()
    return {"org_id": target_org, "remediations": [dict(r) for r in rows]}


@app.post("/api/remediations")
def create_remediation(body: RemediationCreateRequest, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    target_org = _resolve_scoped_org(user, body.org_id)
    rid = f"REM-{uuid.uuid4().hex[:8].upper()}"
    now = utc_now_iso()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO remediation_tasks (
              id, org_id, vendor_id, control_id, document_id, title, owner, priority,
              due_date, status, comments, is_demo, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?, ?, ?)
            """,
            (rid, target_org, body.vendor_id, body.control_id, body.document_id, body.title.strip(), body.owner.strip(), body.priority, body.due_date, body.comments.strip(), not IS_PRODUCTION, now, now),
        )
        append_audit(
            conn, user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=target_org, action="REMEDIATION_CREATED", resource=f"remediation:{rid}",
            purpose="Corrective action tracking", outcome="ALLOW", severity="info",
            details=f"Created remediation {rid}: {body.title.strip()} ({body.priority}).",
            ip_address=_client_ip(request),
        )
    return {"id": rid, "org_id": target_org, "status": "Open"}


@app.patch("/api/remediations/{task_id}")
def update_remediation(task_id: str, body: RemediationUpdateRequest, request: Request, user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as conn:
        t = conn.execute("SELECT * FROM remediation_tasks WHERE id = ?", (task_id,)).fetchone()
        if not t:
            raise HTTPException(status_code=404, detail="Remediation task not found.")
        _resolve_scoped_org(user, t["org_id"])
        st = body.status or t["status"]
        prio = body.priority or t["priority"]
        owner = body.owner or t["owner"]
        due = body.due_date or t["due_date"]
        comm = body.comments if body.comments is not None else t["comments"]
        conn.execute(
            "UPDATE remediation_tasks SET status = ?, priority = ?, owner = ?, due_date = ?, comments = ?, updated_at = ? WHERE id = ?",
            (st, prio, owner, due, comm, utc_now_iso(), task_id),
        )
        # If remediation resolved and linked to a vendor, bump vendor risk score cleanly
        if st == "Resolved" and t["vendor_id"]:
            conn.execute(
                "UPDATE vendors SET risk_score = MIN(100, risk_score + 8), assessment_progress = MIN(100, assessment_progress + 10) WHERE id = ?",
                (t["vendor_id"],),
            )
        append_audit(
            conn, user_id=user["id"], user_email=user["email"], role=user["role"],
            org_id=t["org_id"], action="REMEDIATION_UPDATED", resource=f"remediation:{task_id}",
            purpose="Remediation workflow update", outcome="ALLOW", severity="success" if st == "Resolved" else "info",
            details=f"Remediation {task_id} -> {st}.",
            ip_address=_client_ip(request),
        )
    return {"id": task_id, "status": st}


from backend.insurance import register_insurance_routes

register_insurance_routes(app, get_current_user)

# ---------------------------------------------------------------------------
# Serve Upgraded Offline Frontend Assets Directly from FastAPI
# ---------------------------------------------------------------------------

ALLOWED_STATIC = {
    "": "index.html",
    "index.html": "index.html",
    "styles.css": "styles.css",
    "offline-tailwind.css": "offline-tailwind.css",
    "icons.js": "icons.js",
    "api.js": "api.js",
    "data.js": "data.js",
    "insurance_ui.js": "insurance_ui.js",
    "app.js": "app.js",
    "vendor/react.production.min.js": "vendor/react.production.min.js",
    "vendor/react-dom.production.min.js": "vendor/react-dom.production.min.js",
    "assets/showcase/01_financial_soc.png": "assets/showcase/01_financial_soc.png",
    "assets/showcase/02_vendor_network.png": "assets/showcase/02_vendor_network.png",
    "assets/showcase/03_cloud_vault.png": "assets/showcase/03_cloud_vault.png",
    "assets/showcase/04_ai_intelligence.png": "assets/showcase/04_ai_intelligence.png",
    "assets/showcase/05_remediation_ops.png": "assets/showcase/05_remediation_ops.png",
    "assets/showcase/06_cyber_insurance.png": "assets/showcase/06_cyber_insurance.png",
}


@app.get("/")
def serve_index():
    return FileResponse(ROOT_DIR / "index.html")


@app.get("/{asset_path:path}")
def serve_asset(asset_path: str):
    if asset_path.startswith("api/") or asset_path.startswith("ws/"):
        raise HTTPException(status_code=404, detail="API endpoint not found.")
    if asset_path in ALLOWED_STATIC:
        fp = ROOT_DIR / ALLOWED_STATIC[asset_path]
        if fp.exists():
            return FileResponse(fp)
    raise HTTPException(status_code=404, detail="Resource not found.")
