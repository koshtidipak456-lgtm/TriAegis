"""Production Readiness Tests: Env Validation, Auth Hardening, Vercel Blob & Postgres Adapter."""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


def test_production_env_validation() -> None:
    """Verify startup fails fast in Production when required secrets/storage vars are missing."""
    code = (
        "import os; os.environ['VERCEL_ENV']='production'; "
        "import backend.config"
    )
    proc = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, cwd=str(ROOT))
    assert proc.returncode != 0, "Production boot must fail when DATABASE_URL / BLOB_READ_WRITE_TOKEN / keys are unset"
    assert "Missing required Production environment variable(s)" in proc.stderr
    print("  [PASS] Production env fail-fast validation verified")


def test_vercel_blob_fernet_roundtrip() -> None:
    """Verify put_encrypted_document encrypts before uploading to Vercel Blob and decrypts on get."""
    import backend.storage as st

    uploaded: dict[str, bytes] = {}

    class _FakeResp:
        def __init__(self, status_code=200, json_data=None, content=b""):
            self.status_code = status_code
            self._json = json_data or {}
            self.content = content

        def raise_for_status(self):
            if self.status_code >= 400:
                raise RuntimeError(f"HTTP {self.status_code}")

        def json(self):
            return self._json

    class _FakeClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def put(self, url, content=b"", headers=None):
            assert headers and "Bearer test-blob-token" in headers.get("Authorization", "")
            assert headers.get("x-vercel-blob-access") == "private"
            assert not content.startswith(b"%PDF-"), "Plaintext PDF must NEVER be uploaded to Blob!"
            blob_url = "https://example.private.blob.vercel-storage.com/doc.enc"
            uploaded[blob_url] = content
            return _FakeResp(200, {"url": blob_url})

        def get(self, url, headers=None, follow_redirects=True):
            if url not in uploaded:
                return _FakeResp(404)
            return _FakeResp(200, content=uploaded[url])

    sample_pdf = b"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n"
    with patch.object(st, "BLOB_READ_WRITE_TOKEN", "test-blob-token"), patch.object(st.httpx, "Client", _FakeClient):
        ref = st.put_encrypted_document("test-doc.enc", sample_pdf)
        assert ref.startswith("https://")
        decrypted = st.get_decrypted_document(ref)
        assert decrypted == sample_pdf
        assert st.get_decrypted_document("https://example.public.blob.vercel-storage.com/missing.enc") is None
    print("  [PASS] Vercel Blob Fernet-encrypted upload & download round-trip verified")


def test_postgres_adapter_and_schema() -> None:
    """Verify HybridRow, SQL placeholder translation, and schema_postgres.sql completeness."""
    from backend.db import HybridRow, _PgCompatConnection

    row = HybridRow(["id", "cnt"], ("org-1", 42))
    assert row["id"] == "org-1" and row[0] == "org-1"
    assert row["cnt"] == 42 and row[1] == 42
    assert dict(row) == {"id": "org-1", "cnt": 42}

    adapted = _PgCompatConnection._adapt_sql("SELECT * FROM users WHERE id = ? AND is_active = TRUE")
    assert adapted == "SELECT * FROM users WHERE id = %s AND is_active = TRUE"

    schema_sql = (ROOT / "backend" / "schema_postgres.sql").read_text(encoding="utf-8")
    for tbl in (
        "organizations", "institutions", "users", "sessions", "controls",
        "documents", "access_requests", "access_grants", "notifications", "audit_events",
    ):
        assert f"CREATE TABLE IF NOT EXISTS {tbl}" in schema_sql, f"Missing table {tbl} in schema_postgres.sql"
    assert "prevent_audit_mutation" in schema_sql
    print("  [PASS] PostgreSQL adapter (HybridRow, placeholder translation, schema_postgres.sql) verified")


if __name__ == "__main__":
    print("\n=== RUNNING PRODUCTION READINESS TESTS ===")
    test_production_env_validation()
    test_vercel_blob_fernet_roundtrip()
    test_postgres_adapter_and_schema()
    print("=== ALL PRODUCTION READINESS TESTS PASSED ===\n")
