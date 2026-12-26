"""Durable encrypted blob storage (Vercel Blob in cloud, local STORAGE_DIR in dev/test)."""
from __future__ import annotations

import httpx

from backend.config import BLOB_READ_WRITE_TOKEN, IS_PRODUCTION, STORAGE_DIR
from backend.security import decrypt_bytes, encrypt_bytes

VERCEL_BLOB_API = "https://blob.vercel-storage.com"


def put_encrypted_document(storage_key: str, plaintext_pdf: bytes) -> str:
    """Encrypt PDF bytes with Fernet and store ciphertext durably. Returns stored key/URL."""
    ciphertext = encrypt_bytes(plaintext_pdf)
    if BLOB_READ_WRITE_TOKEN:
        pathname = storage_key.lstrip("/")
        url = f"{VERCEL_BLOB_API}/?pathname={pathname}"
        headers = {
            "Authorization": f"Bearer {BLOB_READ_WRITE_TOKEN}",
            "x-api-version": "12",
            "x-vercel-blob-access": "private",
            "x-content-type": "application/octet-stream",
            "x-add-random-suffix": "0",
        }
        with httpx.Client(timeout=20.0) as client:
            resp = client.put(url, content=ciphertext, headers=headers)
            resp.raise_for_status()
            data = resp.json()
            return str(data.get("url") or url)

    if IS_PRODUCTION:
        raise RuntimeError("BLOB_READ_WRITE_TOKEN is required for Production document storage.")

    target = STORAGE_DIR / storage_key
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(ciphertext)
    return storage_key


def get_decrypted_document(storage_key_or_url: str) -> bytes | None:
    """Fetch encrypted blob and decrypt with Fernet. Returns None if not found."""
    if storage_key_or_url.startswith("https://"):
        headers = {"x-api-version": "12"}
        if BLOB_READ_WRITE_TOKEN:
            headers["Authorization"] = f"Bearer {BLOB_READ_WRITE_TOKEN}"
        with httpx.Client(timeout=20.0) as client:
            resp = client.get(storage_key_or_url, headers=headers, follow_redirects=True)
            if resp.status_code == 404:
                return None
            resp.raise_for_status()
            return decrypt_bytes(resp.content)

    enc_path = STORAGE_DIR / storage_key_or_url
    if not enc_path.exists():
        return None
    return decrypt_bytes(enc_path.read_bytes())
