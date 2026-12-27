# TriAegis — Setup, Testing & Vercel Deployment Guide

AI-Powered Third-Party Cyber Risk Management, Cyber Defense Readiness & Cyber Insurance Connect Platform (**Verify Once. Defend Always. Insure Smarter.**).

> **Important:** All organizations, institutions, documents, and compliance statuses in the default seed are clearly marked **SYNTHETIC DEMO DATA**. AI analysis is assistive only — final compliance approval always requires an authorized human Compliance Reviewer.

## 1. Run Locally (Full-Stack FastAPI + WebSockets + SQLite)

```bash
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open **`http://localhost:8000`** in your browser.
- API docs (OpenAPI/Swagger): `http://localhost:8000/docs`
- WebSocket stream: `ws://localhost:8000/ws/events?token=<session_token>`

### Synthetic Demo Accounts (All use password `VendorShield!2026` + Real TOTP MFA)

| Role | Name | Email | Entity |
|---|---|---|---|
| Organization Admin | Arjun Mehta | `arjun@finpay.demo` | FinPay Tech Pvt. Ltd. (`68 → 88/100`) |
| Organization Admin | Kavita Sharma | `kavita@clearledger.demo` | ClearLedger Analytics Pvt. Ltd. |
| Bank / Institution | Priya Nair | `priya@giftbank.demo` | GIFT IFSC Global Bank |
| Bank / Institution | Siddharth Rao | `siddharth@aurelia.demo` | Aurelia Capital IFSC |
| Compliance Reviewer | Vikram Deshmukh | `reviewer@vendorshield.demo` | VendorShield Assurance Desk |
| Platform Administrator | Ananya Verma | `admin@vendorshield.demo` | VendorShield Platform |

On the Step 2 MFA screen, click **`Reveal & Fill Live Code`** (shown only when `VENDORSHIELD_DEMO_MODE=true`) or scan/enter the Base32 TOTP secret in any authenticator app.

## 2. Run Automated Security & Functionality Tests

```bash
python tests/test_security_e2e.py
```

Verifies all 9 controls: invalid passwords, TOTP MFA enforcement, unauthenticated/unconsented `401`/`403`, cross-organization isolation, PDF magic-header validation + Fernet disk encryption + non-auto-approval, reviewer RBAC + `68 → 88/100` score update, short-lived document ticket + immediate revocation, automatic permission expiry, and DB-trigger append-only audit immutability.

## 3. Competition Demo Script (2-Tab Live Real-Time Showcase)

1. **Tab 1:** Sign in as **Arjun Mehta (`arjun@finpay.demo`)** → view FinPay Tech's Cyber Passport (`68/100`, MFA `Missing`).
2. **Tab 2:** Sign in as **Priya Nair (`priya@giftbank.demo`)** → notice FinPay Tech shows **No Access** (score hidden). Submit an access request (or use pre-seeded `REQ-2026-002`).
3. **Tab 1 (Arjun):** Click **Access Requests** → **Approve Access** → Tab 2 receives a live **WebSocket toast** and unlocks FinPay Tech without refreshing!
4. **Tab 1 (Arjun):** Open **MFA (`IFSCA-AC-01`)** → **Upload Synthetic Demo PDF** (or real `.pdf`). Notice score stays **`68/100`** (`Pending Review` — upload never auto-approves!).
5. **Tab 3 (Reviewer — `reviewer@vendorshield.demo`):** Open **Review Queue** → preview decrypted PDF via short-lived ticket → click **Approve**. Both Org & Bank dashboards jump live to **`88/100`**!
6. **Tab 1 (Arjun):** Open **Shared Permissions** → click **Revoke Immediately** → Tab 2 immediately displays the red revocation banner and locks the passport (`403 Forbidden` on any retry).

## 4. Deploy to Vercel (`vercel.json` + `api/index.py`)

This repo includes `vercel.json`, `api/index.py`, and `requirements.txt` for Vercel Python serverless deployment:

1. Push the folder to a GitHub repository.
2. Import the repo in **Vercel** (`vercel.com/new`).
3. Add environment variables in Vercel Project Settings:
   - `VENDORSHIELD_DEMO_MODE=true`
   - `VENDORSHIELD_SECRET_KEY=<random-64-char-secret>`
   - `VENDORSHIELD_FERNET_KEY=<generated-fernet-key>`
   - *(Optional)* `GEMINI_API_KEY=<your-key>` to enable live Gemini policy summaries inside AI Policy Assistant.
4. Click **Deploy**.

> **Production Note for Vercel Serverless:** Serverless functions use ephemeral `/tmp` storage and do not hold persistent WebSockets; the frontend automatically switches to **3-second Live Sync polling** whenever WebSockets aren't available. For permanent cloud database persistence across cold starts, apply **`backend/schema_postgres.sql`** to **Supabase PostgreSQL** or **Neon** and connect `DATABASE_URL` (or host the FastAPI backend on Render/Railway/Fly.io for persistent native WebSockets).
