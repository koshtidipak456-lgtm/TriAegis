# TriAegis

**Verify Once. Defend Always. Insure Smarter.**

[![Live Production](https://img.shields.io/badge/Live%20Platform-triaegis.vercel.app-06B6D4?style=for-the-badge)](https://triaegis.vercel.app/)
[![Backend](https://img.shields.io/badge/Backend-FastAPI%20%2B%20Python%203.12-0F172A?style=for-the-badge)](https://fastapi.tiangolo.com/)
[![Database](https://img.shields.io/badge/Database-Neon%20PostgreSQL-10B981?style=for-the-badge)](https://neon.tech/)
[![Storage](https://img.shields.io/badge/Vault-Private%20Vercel%20Blob%20%2B%20Fernet-6366F1?style=for-the-badge)](https://vercel.com/docs/storage/vercel-blob)

---

## 1. Project Overview

**TriAegis** is an AI-powered **Third-Party Cyber Risk Management, Cyber Defense Readiness, and Cyber Insurance Connect** platform built for India's financial and technology ecosystem—including commercial banks, NBFCs, fintech companies, technology service providers, and regulated entities in **GIFT IFSC**.

TriAegis unifies vendor security assessments, human-verified compliance evidence, consent-based **Vendor Cyber Passports**, remediation tracking, and organisational **Cyber Insurance Connect** workflows in one multi-tenant enterprise SaaS platform.

> **Live Application:** [https://triaegis.vercel.app/](https://triaegis.vercel.app/)

---

## 2. Real-World Problem Statement

1. **Expanding Third-Party Attack Surface:** Banks, NBFCs, and fintechs rely on dozens of external cloud, payment, KYC, and API vendors. A single vulnerable supplier can expose an entire institution to data breaches, downtime, and regulatory scrutiny.
2. **Fragmented Evidence & Spreadsheets:** Vendor questionnaires, security PDFs, analyst reviews, and remediation tracking are scattered across emails and static spreadsheets without a continuous audit trail.
3. **Opaque Cyber Insurance Readiness:** Leadership teams lack clear visibility into which internal controls are verified, which gaps remain open, and what documentation is required before engaging authorised cyber insurance providers.
4. **Regulatory Scrutiny in India & GIFT IFSC:** Financial institutions face strict governance expectations across RBI IT Governance & Outsourcing Directions, IFSCA Cyber Security & Resilience Guidelines, CERT-In Directions, SEBI CSCRF, and the DPDP Act/Rules.

---

## 3. Why TriAegis Is Needed

Financial institutions and their technology vendors both lose time to repetitive, disconnected compliance reviews. TriAegis replaces ad-hoc spreadsheets with a single source of truth where:
- Vendors **verify once** and share their **Cyber Passport** under explicit, revocable consent.
- Institutions **defend always** with continuous vendor risk visibility, fourth-party dependency mapping, and remediation tracking.
- Businesses **insure smarter** by measuring independent cyber insurance readiness, exploring coverage categories, organising policies, and preparing incident documentation.

---

## 4. Our Solution — Three Connected Pillars

![TriAegis Three Connected Pillars](docs/screenshots/00_three_pillars.png)

| Pillar | Focus | Core Capabilities |
| :--- | :--- | :--- |
| **01 • VERIFY** | Third-Party Assurance | Vendor Risk Management, Security Questionnaires, Encrypted Evidence Collection, AI Risk Assessment, Vendor Cyber Passport |
| **02 • DEFEND** | Continuous Cyber Governance | Continuous Risk Visibility, Remediation Tracking, AI Security Assistant, Tamper-Evident Audit Trails, Fourth-Party Exposure Mapping |
| **03 • INSURE SMARTER** | Cyber Insurance Connect | 9-Domain Insurance Readiness Score, Smart Coverage Explorer, Potential Partner Directory (Demo), Simulated Enquiries, Policy Vault & Renewals, Incident & Claims Readiness |

---

## 5. Key Features & Modules

### A. Core Third-Party Risk & Compliance Platform
- **Executive Dashboard:** Live organisation metrics across active vendors, pending reviews, open remediations, and cyber insurance readiness indicators.
- **Vendor Management Workflow:** Onboard suppliers, assign criticality tiers, track assessment status, and monitor risk posture.
- **AI Risk Assessment & Security Assistant:** Preliminary policy-to-control mapping (deterministic fallback when `GEMINI_API_KEY` is unconfigured, with human Risk Analyst sign-off required).
- **Security Questionnaires & Evidence Management:** Vendors upload PDF evidence into private storage encrypted at rest with **Fernet (AES-128-CBC + HMAC-SHA256)**.
- **Risk Analyst Review Desk:** Independent human reviewers inspect evidence and record formal `Approved` or `Rejected` decisions.
- **Vendor Cyber Passport & Consent-Based Sharing:** Verified controls and risk profiles packaged into a portable passport; vendors grant time-bound, scope-limited access (`passport_only`, `document_specific`, or `full`) with instant revocation.
- **Remediation Centre:** Create, assign, and track remediation actions through closure.
- **Security Analytics & Audit Trail:** Real-time analytics and append-only audit logs for every upload, ticket issuance, decision, and consent event.
- **India Regulatory Intelligence:** Reference mapping across IFSCA March 2025 Guidelines, RBI IT Governance & Outsourcing Directions, DPDP Act 2023 / Rules 2025, CERT-In 2022 Directions, and SEBI CSCRF.

### B. Cyber Insurance Connect (6 Integrated Modules)
1. **Insurance Readiness:** Independent 100-point Business Cyber Insurance Readiness Indicator across 9 weighted domains (MFA & Privileged Access, VAPT, Backup & DR, Endpoint Protection, Encryption, Incident Response, Business Continuity, Security Policies, and Third-Party Risk).
2. **Coverage Explorer:** Interactive educational guide across 8 cyber insurance categories (Data Breach & Privacy, Network Security, Cyber Extortion & Ransomware, Business Interruption, Digital Forensics, Legal Defence, Data Restoration, Third-Party Liability).
3. **Potential Insurance Partner Directory:** Demonstration directory of Indian insurance-market participants (Tata AIG, ICICI Lombard, HDFC ERGO, Bajaj Allianz, Raheja QBE, Royal Sundaram) clearly labelled as `POTENTIAL PARTNER / DEMONSTRATION DIRECTORY`.
4. **Simulated Insurance Enquiries:** Consent-gated enquiry workflow producing local demonstration records with explicit confirmation: `DEMO ENQUIRY CREATED SUCCESSFULLY — NO INSURER OR BROKER HAS BEEN CONTACTED.`
5. **Policy Vault & Renewals:** Private policy document storage (PDFs), renewal date tracking, and expiry alerts restricted to authorised organisation users.
6. **Incident & Claims Readiness:** Structured incident timeline, affected systems/vendors, evidence checklist, and downloadable **Incident Summary PDF** generator.

---

## 6. Live Application Screenshots

| Login & Demo Access Account | Executive Dashboard |
| :---: | :---: |
| ![TriAegis Login](docs/screenshots/01_login_page.png) | ![Executive Dashboard](docs/screenshots/02_executive_dashboard.png) |

| Vendor Management | AI Security & Risk Assessment |
| :---: | :---: |
| ![Vendor Management](docs/screenshots/03_vendor_management.png) | ![AI Risk Assessment](docs/screenshots/04_ai_risk_assessment.png) |

| Vendor Cyber Passport | Cyber Insurance Readiness |
| :---: | :---: |
| ![Vendor Cyber Passport](docs/screenshots/05_cyber_passport.png) | ![Cyber Insurance Readiness](docs/screenshots/06_cyber_insurance_readiness.png) |

| Coverage Explorer | Policy Vault & Renewals |
| :---: | :---: |
| ![Coverage Explorer](docs/screenshots/07_coverage_explorer.png) | ![Policy Vault & Renewals](docs/screenshots/08_policy_vault_renewals.png) |

---

## 7. System Architecture

```mermaid
flowchart LR
    UI["TriAegis Web App<br/>React 18 + Tailwind + Cyber Insurance UI"] -->|HTTPS + Bearer JWT| API["FastAPI Backend<br/>Vercel Serverless (backend/main.py)"]
    API --> AUTH["Argon2id Auth + HMAC Tokens<br/>RBAC / ABAC & Tenant Isolation"]
    API --> INS["Cyber Insurance Connect<br/>(backend/insurance.py)"]
    API --> AI["AI Policy Assistant<br/>(backend/ai_assistant.py)"]
    API --> DB[("Neon PostgreSQL<br/>(SQLite fallback for local dev)")]
    API --> BLOB["Private Vercel Blob Store<br/>+ Fernet Encryption (backend/storage.py)"]
```

### Application Workflow

```mermaid
flowchart TD
    A["1. Login / Demo Access Account"] --> B["2. Onboard Vendor & Collect Questionnaire"]
    B --> C["3. Upload Encrypted PDF Evidence"]
    C --> D["4. Human Risk Analyst Review & Approval"]
    D --> E["5. Update Vendor Risk Score & Cyber Passport"]
    E --> F["6. Consent-Based Sharing & Instant Revocation"]
    E --> G["7. Business Cyber Insurance Readiness & Coverage Explorer"]
    G --> H["8. Simulated Partner Enquiry / Policy Vault / Incident Summary PDF"]
```

---

## 8. Technology Stack

- **Frontend:** Vanilla React 18 (UMD), Tailwind CSS (`offline-tailwind.css` + `styles.css`), custom SVG geometric shield logo, `insurance_ui.js`.
- **Backend:** Python 3.12, FastAPI, Pydantic, Uvicorn.
- **Database:** Neon PostgreSQL (`psycopg` v3) in Production/Preview; SQLite fallback for local development.
- **Security & Encryption:** Argon2id password hashing (`argon2-cffi`), HMAC-SHA256 signed session & short-lived download tickets, Fernet (`cryptography`) document encryption.
- **Document Storage:** Private Vercel Blob (`@vercel/blob` / REST API via `BLOB_READ_WRITE_TOKEN`), with local encrypted fallback in `backend/runtime_data/`.
- **Deployment:** Vercel (`dk15/triaegis`) serving static assets and Python serverless API at `https://triaegis.vercel.app/`.

---

## 9. Installation & Local Setup

### Prerequisites
- Python `3.10+`
- `pip`

### Steps
```bash
git clone https://github.com/koshtidipak456-lgtm/TriAegis.git
cd TriAegis
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn backend.main:app --reload --port 8000
```
Open `http://127.0.0.1:8000/` in your browser.

### Running Automated Tests
```bash
pytest -q
```

---

## 10. Environment Variable Configuration

> **Compatibility Note:** Internal environment variable names retain `VENDORSHIELD_*` prefixes to preserve backward compatibility with existing Production secrets.

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | Production | Neon PostgreSQL connection string (SQLite used locally if unset) |
| `BLOB_READ_WRITE_TOKEN` | Production | Private Vercel Blob read/write token for encrypted PDFs |
| `VENDORSHIELD_SECRET_KEY` | Yes (Prod) | 64+ char secret for HMAC-signed session and download tokens |
| `VENDORSHIELD_FERNET_KEY` | Yes (Prod) | Base64 Fernet key for encrypting stored PDF evidence & policies |
| `VENDORSHIELD_DEMO_MODE` | Optional | Enables isolated `Demo Access Account` sandbox (`true` / `false`) |
| `ALLOWED_ORIGINS` | Production | Comma-separated CORS origins (`https://triaegis.vercel.app,...`) |
| `GEMINI_API_KEY` | Optional | Enables live Gemini LLM mapping in AI Assistant (deterministic fallback if unset) |

---

## 11. Demo Environment & Sample Accounts

TriAegis provides an isolated **Demo Access Account** sandbox on the login screen containing **5 sample organisations** (e.g., *Apex Financial Services*, *NovaTech Solutions*, *Global Retail Group*, *MedCore Healthcare*, *Vertex Manufacturing*) and **4 dedicated demo roles**:
- **Platform Owner** (`admin`) — Manage the demonstration environment (strictly isolated from real customer orgs).
- **Risk Analyst** (`reviewer`) — Review submitted security evidence and record approvals/rejections.
- **Vendor User** (`vendor_user`) — Complete questionnaires, upload evidence, and control Cyber Passport sharing.
- **Insurance Partner (Demo)** (`insurance_partner`) — View only explicitly consented readiness & enquiry records.

All demo records are tagged `DEMO DATA` and enforced server-side against cross-tenant or real-customer access.

---

## 12. Security & Privacy Considerations

- **Strict Tenant Isolation:** Every organisation read, document ticket, policy download, and insurance record validates `org_id` and role permissions on the backend.
- **Private Encrypted Storage:** Uploaded PDFs are encrypted with Fernet before upload to Private Vercel Blob and served only via short-lived HMAC-signed download tickets (`120s` TTL).
- **Password Security:** Real customer accounts use Argon2id hashing, single-use email invitations, expiry windows, and session revocation; platform owners can never view customer passwords.

---

## 13. Important Limitations & Disclaimers

- **Not an Insurer or Broker:** *TriAegis does not directly underwrite, issue, or sell insurance.* TriAegis provides cybersecurity assessment, readiness, and information-management technology. All quotations, policy terms, underwriting, coverage, and claims decisions remain the responsibility of authorised insurance providers.
- **Demonstration Directory & Simulated Enquiries:** Organisations listed in the Potential Insurance Partner Directory are shown for demonstration and research purposes only—no official partnership, API integration, or endorsement is implied. Simulated enquiries do not contact any external insurer or broker.
- **Independent Readiness Indicator:** The Business Cyber Insurance Readiness Indicator is a platform-generated educational score and is not insurer underwriting approval or a guarantee of coverage or pricing.
- **Regulatory Reference:** Regulatory intelligence entries are informational and do not constitute legal or compliance certification.

---

## 14. Future Scope

- Authorised API integrations with licensed Indian insurers and brokers (subject to IRDAI regulatory review and formal partner agreements).
- Automated SIEM/EDR/cloud posture connectors for continuous control verification.
- Expanded multi-entity GIFT IFSC group compliance reporting.

---

## 15. Project Credits & Contact

- **Product:** TriAegis — *Verify Once. Defend Always. Insure Smarter.*
- **Live Platform:** [https://triaegis.vercel.app/](https://triaegis.vercel.app/)
- **Maintainer:** `koshtidipak456-lgtm`
