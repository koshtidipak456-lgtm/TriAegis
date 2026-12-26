"""VendorShield backend core configuration & production environment validation."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path
from cryptography.fernet import Fernet

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent

IS_VERCEL = bool(os.environ.get("VERCEL"))
VERCEL_ENV = os.environ.get("VERCEL_ENV", "").strip().lower()
IS_PRODUCTION = (VERCEL_ENV == "production") or (
    os.environ.get("VENDORSHIELD_ENV", "").strip().lower() == "production"
)

# Local fallback directories (only used in local dev/test when DATABASE_URL / BLOB_READ_WRITE_TOKEN are unset)
DATA_DIR = (Path(tempfile.gettempdir()) / "vendorshield") if IS_VERCEL else (BASE_DIR / "runtime_data")
STORAGE_DIR = DATA_DIR / "encrypted_docs"
DB_PATH = Path(os.environ.get("VENDORSHIELD_DB_PATH", str(DATA_DIR / "vendorshield.db")))

if not IS_PRODUCTION:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# Database & Durable Storage configuration
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
BLOB_READ_WRITE_TOKEN = os.environ.get("BLOB_READ_WRITE_TOKEN", "").strip()

# Security & Feature Flags
# DEMO_MODE can be explicitly enabled via VENDORSHIELD_DEMO_MODE=true for isolated Hackathon Demo Access,
# while remaining strictly isolated from real customer (is_demo=FALSE) records.
_demo_default = "false" if IS_PRODUCTION else "true"
DEMO_MODE = (
    os.environ.get("VENDORSHIELD_DEMO_MODE", _demo_default).strip().lower() in ("1", "true", "yes")
)

ENABLE_API_DOCS = (
    os.environ.get("ENABLE_API_DOCS", "false" if IS_PRODUCTION else "true").strip().lower()
    in ("1", "true", "yes")
)

_raw_origins = os.environ.get("ALLOWED_ORIGINS", "").strip()
if _raw_origins:
    ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",") if o.strip()]
elif IS_PRODUCTION:
    # Default to Vercel project domain if VERCEL_PROJECT_PRODUCTION_URL is provided
    _prod_url = os.environ.get("VERCEL_PROJECT_PRODUCTION_URL", "").strip()
    ALLOWED_ORIGINS = [f"https://{_prod_url}"] if _prod_url else []
else:
    ALLOWED_ORIGINS = [
        "http://127.0.0.1:8000",
        "http://localhost:8000",
        "http://127.0.0.1:3000",
        "http://localhost:3000",
    ]
    _vercel_url = os.environ.get("VERCEL_URL", "").strip()
    if _vercel_url:
        ALLOWED_ORIGINS.append(f"https://{_vercel_url}")

_KEY_FILE = DATA_DIR / ".keys.env"


def validate_production_env() -> None:
    """Fail fast in Production if critical persistence or cryptographic env vars are missing."""
    if not IS_PRODUCTION:
        return
    missing = []
    if not os.environ.get("VENDORSHIELD_SECRET_KEY", "").strip():
        missing.append("VENDORSHIELD_SECRET_KEY")
    if not os.environ.get("VENDORSHIELD_FERNET_KEY", "").strip():
        missing.append("VENDORSHIELD_FERNET_KEY")
    if not DATABASE_URL:
        missing.append("DATABASE_URL")
    if not BLOB_READ_WRITE_TOKEN:
        missing.append("BLOB_READ_WRITE_TOKEN")
    if missing:
        raise RuntimeError(
            "Missing required Production environment variable(s): " + ", ".join(missing)
        )


def _load_or_create_keys() -> tuple[str, bytes]:
    import base64
    import hashlib
    import secrets

    secret_env = os.environ.get("VENDORSHIELD_SECRET_KEY", "").strip()
    fernet_env = os.environ.get("VENDORSHIELD_FERNET_KEY", "").strip()

    if IS_PRODUCTION:
        if not secret_env or not fernet_env:
            raise RuntimeError(
                "VENDORSHIELD_SECRET_KEY and VENDORSHIELD_FERNET_KEY must be set in Production."
            )
        Fernet(fernet_env.encode("utf-8"))
        return secret_env, fernet_env.encode("utf-8")

    if secret_env and fernet_env:
        try:
            Fernet(fernet_env.encode("utf-8"))
            return secret_env, fernet_env.encode("utf-8")
        except Exception:
            derived = base64.urlsafe_b64encode(hashlib.sha256(secret_env.encode("utf-8")).digest())
            return secret_env, derived

    if secret_env and not fernet_env:
        derived = base64.urlsafe_b64encode(hashlib.sha256(secret_env.encode("utf-8")).digest())
        return secret_env, derived

    if _KEY_FILE.exists():
        stored: dict[str, str] = {}
        for line in _KEY_FILE.read_text(encoding="utf-8").splitlines():
            if "=" in line:
                k, v = line.split("=", 1)
                stored[k.strip()] = v.strip()
        if "SECRET_KEY" in stored and "FERNET_KEY" in stored:
            return stored["SECRET_KEY"], stored["FERNET_KEY"].encode("utf-8")

    sec = secret_env or secrets.token_urlsafe(48)
    fkey = Fernet.generate_key()
    try:
        _KEY_FILE.write_text(f"SECRET_KEY={sec}\nFERNET_KEY={fkey.decode('utf-8')}\n", encoding="utf-8")
    except OSError:
        pass
    return sec, fkey


validate_production_env()
SECRET_KEY, FERNET_KEY = _load_or_create_keys()
FERNET = Fernet(FERNET_KEY)

SESSION_TTL_HOURS = int(os.environ.get("VENDORSHIELD_SESSION_TTL_HOURS", "12"))
MFA_CHALLENGE_TTL_SECONDS = 300
DOWNLOAD_TICKET_TTL_SECONDS = 120
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
