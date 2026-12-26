"""VendorShield backend core configuration."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path
from cryptography.fernet import Fernet

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent

# On Vercel serverless only /tmp (tempdir) is writable.
IS_VERCEL = bool(os.environ.get("VERCEL"))
DATA_DIR = (Path(tempfile.gettempdir()) / "vendorshield") if IS_VERCEL else (BASE_DIR / "runtime_data")
STORAGE_DIR = DATA_DIR / "encrypted_docs"
DB_PATH = Path(os.environ.get("VENDORSHIELD_DB_PATH", str(DATA_DIR / "vendorshield.db")))

DATA_DIR.mkdir(parents=True, exist_ok=True)
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# Cryptographic keys (persist locally for restart continuity; override via env in prod!)
_KEY_FILE = DATA_DIR / ".keys.env"


def _load_or_create_keys() -> tuple[str, bytes]:
    import base64
    import hashlib
    import secrets

    secret_env = os.environ.get("VENDORSHIELD_SECRET_KEY", "").strip()
    fernet_env = os.environ.get("VENDORSHIELD_FERNET_KEY", "").strip()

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


SECRET_KEY, FERNET_KEY = _load_or_create_keys()
FERNET = Fernet(FERNET_KEY)

SESSION_TTL_HOURS = int(os.environ.get("VENDORSHIELD_SESSION_TTL_HOURS", "12"))
MFA_CHALLENGE_TTL_SECONDS = 300
DOWNLOAD_TICKET_TTL_SECONDS = 120
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
DEMO_MODE = os.environ.get("VENDORSHIELD_DEMO_MODE", "true").lower() in ("1", "true", "yes")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
