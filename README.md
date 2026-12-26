# VendorShield — Real-Time Cyber Passport & Zero-Trust Access Platform (GIFT IFSC)

> *"Check a vendor once, prove it many times."*

**VendorShield** is a full-stack, zero-trust Cyber Passport and real-time access management platform built for fintech vendors, banks, financial institutions, and regulated entities operating in **GIFT IFSC (India)**.

![Stack](https://img.shields.io/badge/Backend-FastAPI%20%2B%20WebSockets-0B1220)
![Frontend](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Tailwind%20CSS-2563EB)
![Security](https://img.shields.io/badge/Auth-PBKDF2%20%2B%20TOTP%20MFA-059669)
![Storage](https://img.shields.io/badge/Storage-Fernet%20Encrypted%20PDFs-475569)
![Demo](https://img.shields.io/badge/Data-SYNTHETIC%20DEMO%20DATA-D97706)

> **Important Notice:** All organizations, institutions, documents, and compliance statuses seeded by default are **SYNTHETIC DEMO DATA**. AI policy mapping is strictly assistive and cannot certify an organization — final compliance approval always requires an authorized human Compliance Reviewer.

---

## Key Features

### 4 Role-Based Environments
| Role | Capabilities |
|---|---|
| **Organization Admin** | Digital Cyber Passport (`68 → 88 / 100`), encrypted PDF evidence upload (`Pending` until reviewed), incoming access request inbox, approve/reject sharing, active grants + **immediate revocation**, AI Policy Assistant, immutable audit trail |
| **Bank / Financial Institution** | Discover authorized organizations (scores hidden until consent is granted), submit purpose/scope/duration access requests, read-only Passport viewer, short-lived encrypted PDF preview, real-time revocation lock banner, onboarding decisions |
| **Compliance Reviewer** | Pending compliance evidence review queue across organizations, ticketed PDF preview, **Approve / Reject** workflow with comments pushing live score updates over WebSockets |
| **Platform Administrator** | Registered organizations & institutions, users & active session management (force revoke/disable), security alerts (`DENY` / critical events), platform-wide append-only audit log |

### Backend-Enforced Zero-Trust Security
- **Authentication & MFA:** PBKDF2-SHA256 password hashing (120,000 iterations) + real **RFC 6238 TOTP MFA** before issuing session tokens.
- **Default-Deny RBAC + ABAC:** Every protected API checks role, org/institution ownership, active grant status, scope (`read_only`, `document_specific`, `organization_specific`), and expiration TTL.
- **Cross-Organization Isolation:** Enforced server-side on all passport, document, request, grant, and AI endpoints.
- **Private Encrypted Document Vault:** `%PDF-` binary validation, **Fernet** encryption at rest, SHA-256 integrity fingerprints, version history, and **120-second HMAC-signed download tickets** (no predictable public URLs).
- **Append-Only Audit Trail:** Enforced by database `BEFORE UPDATE` / `BEFORE DELETE` triggers in both SQLite (`backend/db.py`) and PostgreSQL (`backend/schema_postgres.sql`).
- **Real-Time Sync:** Scoped WebSocket hub (`/ws/events`) with automatic **3-second Live Sync polling fallback** for serverless hosts like Vercel.
- **AI Policy Assistant:** Extracts policy requirements, maps to **IFSCA Cyber Guidelines (March 2025)** + secondary **RBI CSF** tags, flags missing evidence hints, and supports optional Gemini integration (`GEMINI_API_KEY`).

---

## Architecture

```text
├── index.html                   # Offline zero-CDN React 18 shell
├── offline-tailwind.css         # Precompiled utility stylesheet (zero external CDN needed)
├── styles.css                   # Institutional theme, animations, print brief styles
├── icons.js                     # Inline Lucide SVG icon set
├── api.js                       # Authenticated REST client + WebSocket/polling manager
├── data.js                      # Shared synthetic snippets & deterministic data helpers
├── app.js                       # Full 4-role dashboard SPA + TOTP MFA flow
├── api/index.py                 # Vercel serverless ASGI entrypoint
├── vercel.json                  # Vercel routing & security headers
├── requirements.txt             # Python dependencies
├── backend/
│   ├── config.py                # Env config, local/Vercel /tmp storage, key management
│   ├── security.py              # PBKDF2, HMAC tokens, RFC 6238 TOTP, Fernet, PDF builder
│   ├── db.py                    # SQLite WAL schema, append-only triggers, DEMO DATA seed
│   ├── schema_postgres.sql      # Production PostgreSQL / Supabase migration schema
│   ├── realtime.py              # Scoped WebSocket connection manager
│   ├── ai_assistant.py          # Policy extraction & IFSCA mapping engine
│   └── main.py                  # FastAPI REST + WebSocket application
├── tests/
│   └── test_security_e2e.py     # 9 automated security & E2E functional tests
└── vite-app/                    # Optional standalone Vite + React + Tailwind scaffold
```

---

## Quick Start (Local)

```bash
pip install -r requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

- **App:** `http://127.0.0.1:8000`
- **API Docs (Swagger):** `http://127.0.0.1:8000/docs`

### Synthetic Demo Accounts
All accounts use password **`VendorShield!2026`** + TOTP MFA (use **`Reveal & Fill Live Code`** on the MFA screen while `VENDORSHIELD_DEMO_MODE=true`):

| Role | Name | Email | Entity |
|---|---|---|---|
| Organization Admin | Arjun Mehta | `arjun@finpay.demo` | FinPay Tech Pvt. Ltd. (`68 → 88/100`) |
| Organization Admin | Kavita Sharma | `kavita@clearledger.demo` | ClearLedger Analytics Pvt. Ltd. |
| Bank / Institution | Priya Nair | `priya@giftbank.demo` | GIFT IFSC Global Bank |
| Bank / Institution | Siddharth Rao | `siddharth@aurelia.demo` | Aurelia Capital IFSC |
| Compliance Reviewer | Vikram Deshmukh | `reviewer@vendorshield.demo` | VendorShield Assurance Desk |
| Platform Administrator | Ananya Verma | `admin@vendorshield.demo` | VendorShield Platform |

---

## Automated Security & E2E Tests

```bash
python tests/test_security_e2e.py
```

Covers:
1. Invalid password rejection (`401`) & audit logging
2. RFC 6238 TOTP MFA enforcement (bad code rejected, valid code accepted)
3. Unauthorized & unconsented access blocking (`401` / `403`)
4. Cross-organization isolation (`403`)
5. PDF magic-header validation, Fernet encryption at rest, and non-auto-approval (`Pending`)
6. Reviewer RBAC enforcement & live score update (`68 → 88 / 100`)
7. Consent grant, short-lived PDF ticket & immediate revocation
8. Automatic permission expiry enforcement (`403`)
9. Append-only audit triggers (`UPDATE`/`DELETE` blocked), admin overview & AI assistant

---

## Deploy to Vercel

1. Import this repository at **https://vercel.com/new**.
2. Set Environment Variables in Vercel Project Settings:
   - `VENDORSHIELD_DEMO_MODE` = `true`
   - `VENDORSHIELD_SECRET_KEY` = strong random secret
   - `VENDORSHIELD_FERNET_KEY` = output of `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`
   - *(Optional)* `GEMINI_API_KEY` = Gemini API key for live LLM summaries
3. Deploy — Vercel automatically picks up `vercel.json`, `api/index.py`, and `requirements.txt`.

> For persistent cloud database storage beyond serverless `/tmp`, apply `backend/schema_postgres.sql` to **Supabase PostgreSQL** or **Neon** and see [SETUP_AND_DEPLOY.md](SETUP_AND_DEPLOY.md).

---

## License

Built for demonstration and competition presentation purposes. All seeded entities and evidence documents are synthetic **DEMO DATA**.
