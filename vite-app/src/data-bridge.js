/* VendorShield — Institutional Domain Data, 8 IFSCA/RBI Controls & Deterministic Scoring Rules */
(function () {
  const VENDOR_PROFILE = {
    name: 'FinPay Tech Pvt. Ltd.',
    shortName: 'FinPay Tech',
    initials: 'FP',
    category: 'Payments & Treasury API Infrastructure',
    location: 'Bengaluru & GIFT City, India',
    cin: 'U72900KA2021PTC148209',
    passportId: 'VS-IFSC-2026-0419',
    issuedDate: '26 Dec 2026',
    validUntil: '26 Dec 2027',
    primaryContact: 'Arjun Mehta · Co-Founder & CISO',
    email: 'security@finpaytech.in',
    employees: '42 employees',
    cloudRegion: 'AWS ap-south-1 (Mumbai) · DR ap-south-2 (Hyderabad)',
    framework: 'IFSCA Cyber Guidelines (March 2025)',
    secondaryFramework: 'RBI CSF (Future Alignment)',
    integrityHash: 'sha256:9f4e2a8c1d7b...3e61',
  };

  /* 8 Controls · Weight sum = 20 + 14 + 12 + 12 + 14 + 10 + 10 + 8 = 100 pts
   * Initial earned:
   *   IFSCA-AC-01 MFA (Missing, 20):                0 pts
   *   IFSCA-CR-02 AES-256 Encryption (Checked,14): 14 pts
   *   IFSCA-IR-03 Incident Response (Checked, 12): 12 pts
   *   IFSCA-AC-04 RBAC (Checked, 12):              12 pts
   *   IFSCA-VM-05 VAPT (Self-Declared, 14):         7 pts (50% partial credit)
   *   IFSCA-DL-06 Data Localization (Checked, 10): 10 pts
   *   IFSCA-LG-07 SIEM & Logging (Self-Declared,10):5 pts (50% partial credit)
   *   IFSCA-TP-08 Third-Party & SBOM (Checked, 8):  8 pts
   * Total initial = 56 (Checked) + 12 (Self-Declared) + 0 (Missing) = 68 / 100
   * After MFA -> Evidence Checked (+20 pts):
   * Total updated = 76 (Checked) + 12 (Self-Declared) + 0 (Missing) = 88 / 100
   */
  const INITIAL_CONTROLS = [
    {
      id: 'IFSCA-AC-01',
      title: 'Multi-Factor Authentication (MFA)',
      domain: 'Identity & Access',
      weight: 20,
      status: 'Missing',
      reviewStage: 'none',
      ifscaClause: 'Section 4.2 · Strong Customer & Privileged Access',
      rbiTag: 'RBI CSF · Access Control',
      requirement:
        'Enforce phishing-resistant multi-factor authentication (FIDO2 / hardware key or TOTP) across 100% of privileged IAM users, cloud consoles, production VPNs, and administrative database interfaces with zero exemptions for break-glass accounts.',
      evidenceHint:
        'Upload current cloud IAM enforcement policy export (JSON/PDF), MFA enrollment coverage report, or SSO conditional access screenshot dated within the last 90 days.',
      mockEvidence: {
        fileName: 'AWS_IAM_MFA_Policy_2026.pdf',
        size: '248 KB',
        pages: '6 pages',
        sha256: 'e3b0c44298fc1c149afbf4c8996fb924...7a9f',
        uploadedBy: 'Arjun Mehta (CISO)',
        uploadedAt: '26 Dec 2026, 15:28 IST',
        summaryPoints: [
          '100% IAM root & privileged role enforcement via SCP Deny-Without-MFA policy.',
          'FIDO2 hardware security keys mandated for all 11 production infrastructure admins.',
          'AWS IAM Identity Center session TTL capped at 4 hours with step-up re-authentication.',
          'Zero legacy static access keys active in production account 4819-2034-8821.',
        ],
      },
      evidence: null,
      verifiedBy: null,
      verifiedAt: null,
      reviewerNote: '',
      isDemoFocus: true,
    },
    {
      id: 'IFSCA-CR-02',
      title: 'Data Encryption at Rest (AES-256)',
      domain: 'Cryptography',
      weight: 14,
      status: 'Evidence Checked',
      reviewStage: 'approved',
      ifscaClause: 'Section 5.1 · Data Protection & Key Management',
      rbiTag: 'RBI CSF · Cryptography',
      requirement:
        'Encrypt all customer PII, settlement payloads, backups, and object storage at rest using AES-256 (FIPS 140-2 validated HSM/KMS) with automated annual customer-managed key rotation and TLS 1.3 in transit.',
      evidenceHint: 'Provide KMS key rotation configuration report and database storage encryption snapshot.',
      mockEvidence: {
        fileName: 'KMS_AES256_KeyRotation_Report.pdf',
        size: '412 KB',
        pages: '9 pages',
        sha256: '7c9e6679742540de944be071f98ae13a...4b12',
        uploadedBy: 'Neha Kulkarni (Cloud Lead)',
        uploadedAt: '18 Dec 2026, 11:04 IST',
        summaryPoints: [
          'All RDS PostgreSQL clusters and S3 buckets enforced with AWS KMS CMK (AES-256-GCM).',
          'Automatic 365-day key rotation verified active on 14 production encryption keys.',
          'TLS 1.3 enforced at API gateway with deprecated TLS 1.0/1.1 cipher suites disabled.',
        ],
      },
      evidence: {
        fileName: 'KMS_AES256_KeyRotation_Report.pdf',
        size: '412 KB',
        pages: '9 pages',
        sha256: '7c9e6679742540de944be071f98ae13a...4b12',
        uploadedBy: 'Neha Kulkarni (Cloud Lead)',
        uploadedAt: '18 Dec 2026, 11:04 IST',
        summaryPoints: [
          'All RDS PostgreSQL clusters and S3 buckets enforced with AWS KMS CMK (AES-256-GCM).',
          'Automatic 365-day key rotation verified active on 14 production encryption keys.',
          'TLS 1.3 enforced at API gateway with deprecated TLS 1.0/1.1 cipher suites disabled.',
        ],
      },
      verifiedBy: 'VendorShield Assurance Desk',
      verifiedAt: '18 Dec 2026, 16:40 IST',
      reviewerNote: 'CMK policies, RDS encryption flags, and S3 bucket default encryption matched cloud export.',
    },
    {
      id: 'IFSCA-IR-03',
      title: 'Incident Response & Breach Notification',
      domain: 'Cyber Resilience',
      weight: 12,
      status: 'Evidence Checked',
      reviewStage: 'approved',
      ifscaClause: 'Section 7.3 · Incident Reporting (6-Hour SLA)',
      rbiTag: 'RBI CSF · CERT-In 6h',
      requirement:
        'Maintain a documented cyber incident response playbook aligned with CERT-In 6-hour and IFSCA reporting timelines, conduct at least semi-annual tabletop drills, and designate a 24×7 escalation lead.',
      evidenceHint: 'Upload signed Incident Response Playbook and most recent tabletop exercise report.',
      mockEvidence: {
        fileName: 'IR_Playbook_Tabletop_Drill_Q4_2026.pdf',
        size: '684 KB',
        pages: '18 pages',
        sha256: '4a1f882012cb7e3f190ab5d41099e32c...9f01',
        uploadedBy: 'Arjun Mehta (CISO)',
        uploadedAt: '12 Dec 2026, 14:15 IST',
        summaryPoints: [
          'Documented P1/P2 escalation matrix explicitly embedding CERT-In 6-hour & IFSCA notification templates.',
          'Q4 2026 ransomware tabletop drill completed on 05 Dec 2026 with MTTR containment in 38 minutes.',
          'Named on-call CISO and Legal Counsel contact roster verified quarterly.',
        ],
      },
      evidence: {
        fileName: 'IR_Playbook_Tabletop_Drill_Q4_2026.pdf',
        size: '684 KB',
        pages: '18 pages',
        sha256: '4a1f882012cb7e3f190ab5d41099e32c...9f01',
        uploadedBy: 'Arjun Mehta (CISO)',
        uploadedAt: '12 Dec 2026, 14:15 IST',
        summaryPoints: [
          'Documented P1/P2 escalation matrix explicitly embedding CERT-In 6-hour & IFSCA notification templates.',
          'Q4 2026 ransomware tabletop drill completed on 05 Dec 2026 with MTTR containment in 38 minutes.',
          'Named on-call CISO and Legal Counsel contact roster verified quarterly.',
        ],
      },
      verifiedBy: 'VendorShield Assurance Desk',
      verifiedAt: '13 Dec 2026, 10:22 IST',
      reviewerNote: 'Playbook covers IFSCA cyber incident classification & 6-hour CERT-In filing steps.',
    },
    {
      id: 'IFSCA-AC-04',
      title: 'Role-Based Access Control (RBAC)',
      domain: 'Identity & Access',
      weight: 12,
      status: 'Evidence Checked',
      reviewStage: 'approved',
      ifscaClause: 'Section 4.4 · Least Privilege & Segregation',
      rbiTag: 'RBI CSF · Least Privilege',
      requirement:
        'Enforce least-privilege access with strict maker-checker segregation between developers and production deployers, supported by quarterly user access recertification signed off by system owners.',
      evidenceHint: 'Upload quarterly user access review export and RBAC role permission matrix.',
      mockEvidence: {
        fileName: 'RBAC_Access_Review_Matrix_Dec2026.pdf',
        size: '318 KB',
        pages: '11 pages',
        sha256: 'b82d5e9910ac44f1d28e73a0c194f021...2e7c',
        uploadedBy: 'Rohan Desai (SecOps)',
        uploadedAt: '20 Dec 2026, 09:50 IST',
        summaryPoints: [
          'Production DB write privileges restricted to 2 JIT-approved break-glass roles (4-hour expiry).',
          'Q4 access recertification revoked 3 stale contractor accounts within 24 hours of contract end.',
          'Separation of duties verified between CI/CD code authors and release approvers.',
        ],
      },
      evidence: {
        fileName: 'RBAC_Access_Review_Matrix_Dec2026.pdf',
        size: '318 KB',
        pages: '11 pages',
        sha256: 'b82d5e9910ac44f1d28e73a0c194f021...2e7c',
        uploadedBy: 'Rohan Desai (SecOps)',
        uploadedAt: '20 Dec 2026, 09:50 IST',
        summaryPoints: [
          'Production DB write privileges restricted to 2 JIT-approved break-glass roles (4-hour expiry).',
          'Q4 access recertification revoked 3 stale contractor accounts within 24 hours of contract end.',
          'Separation of duties verified between CI/CD code authors and release approvers.',
        ],
      },
      verifiedBy: 'VendorShield Assurance Desk',
      verifiedAt: '20 Dec 2026, 17:05 IST',
      reviewerNote: 'Maker-checker enforcement and Q4 revocations confirmed with timestamped sign-offs.',
    },
    {
      id: 'IFSCA-VM-05',
      title: 'Vulnerability Assessment & Pen Testing (VAPT)',
      domain: 'Application Security',
      weight: 14,
      status: 'Self-Declared',
      reviewStage: 'none',
      ifscaClause: 'Section 6.1 · Independent CERT-In VAPT',
      rbiTag: 'RBI CSF · VAPT Annual',
      requirement:
        'Conduct annual external black-box and grey-box VAPT through a CERT-In empanelled auditor covering web apps, APIs, and cloud perimeter, with critical/high findings closed within 30 days.',
      evidenceHint: 'Upload executive attestation letter from a CERT-In empanelled auditor and closure tracker.',
      mockEvidence: {
        fileName: 'CERTIn_VAPT_Executive_Attestation_2026.pdf',
        size: '530 KB',
        pages: '14 pages',
        sha256: '2d71c009ef128a5c3309b4e1786521ab...8c10',
        uploadedBy: 'Rohan Desai (SecOps)',
        uploadedAt: '26 Dec 2026, 15:30 IST',
        summaryPoints: [
          'External API & web assessment performed by CERT-In empanelled firm (CyberAstra Audits).',
          '0 Critical, 0 High findings open as of retest completion on 14 Nov 2026.',
          '2 Medium findings (rate-limit header tuning) scheduled for patch release 05 Jan 2027.',
        ],
      },
      evidence: null,
      verifiedBy: null,
      verifiedAt: null,
      reviewerNote: 'Vendor self-attested completion in Nov 2026; awaiting external CERT-In summary PDF to unlock full 14/14 pts.',
    },
    {
      id: 'IFSCA-DL-06',
      title: 'Cloud Data Localization',
      domain: 'Data Governance',
      weight: 10,
      status: 'Evidence Checked',
      reviewStage: 'approved',
      ifscaClause: 'Section 5.4 · India Residency & Sovereign DR',
      rbiTag: 'RBI · Payment Data Residency',
      requirement:
        'Store primary financial transaction data, customer records, and disaster recovery replicas exclusively within Indian geographic regions (ap-south-1 / ap-south-2) with geo-fenced SCP controls.',
      evidenceHint: 'Upload cloud region SCP policy export and DR architecture diagram.',
      mockEvidence: {
        fileName: 'AWS_RegionLock_Residency_Diagram_2026.pdf',
        size: '294 KB',
        pages: '5 pages',
        sha256: 'c31e99a0b4827f1e550298c4a127d60f...1d44',
        uploadedBy: 'Neha Kulkarni (Cloud Lead)',
        uploadedAt: '15 Dec 2026, 13:10 IST',
        summaryPoints: [
          'AWS Organization SCP explicitly blocks resource creation outside ap-south-1 (Mumbai) and ap-south-2 (Hyderabad).',
          'Encrypted cross-region backups remain strictly within India sovereign boundaries.',
          'Zero third-party SaaS processors receive raw PAN, Aadhaar, or settlement account numbers.',
        ],
      },
      evidence: {
        fileName: 'AWS_RegionLock_Residency_Diagram_2026.pdf',
        size: '294 KB',
        pages: '5 pages',
        sha256: 'c31e99a0b4827f1e550298c4a127d60f...1d44',
        uploadedBy: 'Neha Kulkarni (Cloud Lead)',
        uploadedAt: '15 Dec 2026, 13:10 IST',
        summaryPoints: [
          'AWS Organization SCP explicitly blocks resource creation outside ap-south-1 (Mumbai) and ap-south-2 (Hyderabad).',
          'Encrypted cross-region backups remain strictly within India sovereign boundaries.',
          'Zero third-party SaaS processors receive raw PAN, Aadhaar, or settlement account numbers.',
        ],
      },
      verifiedBy: 'VendorShield Assurance Desk',
      verifiedAt: '16 Dec 2026, 12:30 IST',
      reviewerNote: 'Verified ap-south-1 primary & ap-south-2 DR region lock policy JSON.',
    },
    {
      id: 'IFSCA-LG-07',
      title: 'Security Logging & SIEM Retention',
      domain: 'Monitoring & Audit',
      weight: 10,
      status: 'Self-Declared',
      reviewStage: 'none',
      ifscaClause: 'Section 7.1 · Tamper-Evident Logs (180 Days)',
      rbiTag: 'RBI CSF · Log Retention',
      requirement:
        'Aggregate authentication, API gateway, and privileged change logs in an immutable central SIEM with NTP-synchronized timestamps and minimum 180-day hot/archive retention inside India.',
      evidenceHint: 'Upload SIEM retention policy screenshot and immutable WORM bucket configuration.',
      mockEvidence: {
        fileName: 'SIEM_CloudTrail_180d_Retention_Proof.pdf',
        size: '205 KB',
        pages: '4 pages',
        sha256: 'f19a33b8d2106c4e778291fa0e34b5c2...6a08',
        uploadedBy: 'Rohan Desai (SecOps)',
        uploadedAt: '26 Dec 2026, 15:31 IST',
        summaryPoints: [
          'CloudTrail multi-region logs streamed to S3 Object Lock (Compliance Mode, 365-day retention).',
          'Automated alerts routed to PagerDuty for root login, IAM policy change, and KMS disable events.',
          'NTP time sync aligned to NIC India stratum-1 servers.',
        ],
      },
      evidence: null,
      verifiedBy: null,
      verifiedAt: null,
      reviewerNote: 'Self-declared 180-day retention active; awaiting WORM bucket export to unlock full 10/10 pts.',
    },
    {
      id: 'IFSCA-TP-08',
      title: 'Third-Party & Supply Chain Risk (SBOM)',
      domain: 'Third-Party Risk',
      weight: 8,
      status: 'Evidence Checked',
      reviewStage: 'approved',
      ifscaClause: 'Section 8.2 · Outsourcing & Software Supply Chain',
      rbiTag: 'RBI CSF · IT Outsourcing',
      requirement:
        'Maintain a current inventory of critical sub-processors and fourth-party SaaS dependencies, generate automated CycloneDX SBOMs on production releases, and bind vendors to right-to-audit & breach notification clauses.',
      evidenceHint: 'Upload signed sub-processor register and latest release SBOM summary.',
      mockEvidence: {
        fileName: 'Subprocessor_Register_SBOM_Q4_2026.pdf',
        size: '276 KB',
        pages: '7 pages',
        sha256: '6b44f12e0d9a33c7821b04e91c5fa822...4d90',
        uploadedBy: 'Arjun Mehta (CISO)',
        uploadedAt: '14 Dec 2026, 10:12 IST',
        summaryPoints: [
          'Automated CycloneDX SBOM generated per container build; 0 critical unpatched CVEs.',
          'Complete sub-processor register lists 4 infrastructure vendors, all India-resident or tokenized.',
          'Standard DPA addenda include 24-hour vendor security incident notification clause.',
        ],
      },
      evidence: {
        fileName: 'Subprocessor_Register_SBOM_Q4_2026.pdf',
        size: '276 KB',
        pages: '7 pages',
        sha256: '6b44f12e0d9a33c7821b04e91c5fa822...4d90',
        uploadedBy: 'Arjun Mehta (CISO)',
        uploadedAt: '14 Dec 2026, 10:12 IST',
        summaryPoints: [
          'Automated CycloneDX SBOM generated per container build; 0 critical unpatched CVEs.',
          'Complete sub-processor register lists 4 infrastructure vendors, all India-resident or tokenized.',
          'Standard DPA addenda include 24-hour vendor security incident notification clause.',
        ],
      },
      verifiedBy: 'VendorShield Assurance Desk',
      verifiedAt: '14 Dec 2026, 16:55 IST',
      reviewerNote: 'Sub-processor list & CycloneDX CI/CD attestation verified with zero critical CVEs.',
    },
  ];

  const SUBPROCESSORS = [
    { name: 'Amazon Web Services (India)', role: 'Primary Cloud & KMS', region: 'ap-south-1 / ap-south-2', dataAccess: 'Encrypted at rest (CMK)', status: 'Verified' },
    { name: 'RazorpayX Sandbox Relay', role: 'Webhook Monitoring', region: 'Mumbai, India', dataAccess: 'Tokenized IDs only', status: 'Verified' },
    { name: 'PagerDuty Enterprise', role: 'On-Call Incident Alerting', region: 'US (Metadata only)', dataAccess: 'Zero customer PII', status: 'Verified' },
    { name: 'CyberAstra Audits LLP', role: 'Annual CERT-In VAPT', region: 'Pune, India', dataAccess: 'Staging / Read-only', status: 'Verified' },
  ];

  const INITIAL_INSTITUTIONS = [
    {
      id: 'inst-gift-bank',
      name: 'GIFT IFSC Global Bank',
      initials: 'GG',
      accent: 'bg-slate-900 text-white',
      type: 'IFSC Banking Unit (IBU)',
      location: 'Tower 1, GIFT City, Gandhinagar',
      license: 'IFSC/BU/2023-0041',
      reviewerName: 'Priya Nair',
      reviewerTitle: 'VP, Third-Party Risk Management',
      shared: false,
      grantedDate: null,
      expiryDate: '2027-06-30',
      scope: 'Read-only · Score, Evidence PDFs & Audit Hash',
      onboardingStatus: 'pending',
      decisionNote: '',
      decisionDate: null,
    },
    {
      id: 'inst-aurelia',
      name: 'Aurelia Capital IFSC',
      initials: 'AC',
      accent: 'bg-indigo-700 text-white',
      type: 'Broker-Dealer & Fund Management',
      location: 'Brigade International Financial Centre',
      license: 'IFSC/BD/2024-0118',
      reviewerName: 'Siddharth Rao',
      reviewerTitle: 'Chief Compliance Officer',
      shared: true,
      grantedDate: '19 Dec 2026',
      expiryDate: '2027-03-31',
      scope: 'Read-only · Score, Evidence PDFs & Audit Hash',
      onboardingStatus: 'accepted',
      decisionNote: 'Accepted under conditional quarterly VAPT follow-up.',
      decisionDate: '21 Dec 2026',
    },
    {
      id: 'inst-horizon',
      name: 'Horizon Bullion & Clearing',
      initials: 'HB',
      accent: 'bg-teal-700 text-white',
      type: 'Clearing Member · IIBX',
      location: 'Signature Building, GIFT City',
      license: 'IFSC/CM/2022-0087',
      reviewerName: 'Meera Iyer',
      reviewerTitle: 'Head of Operational Risk',
      shared: false,
      grantedDate: null,
      expiryDate: '2027-09-30',
      scope: 'Read-only · Score & Summary Metadata',
      onboardingStatus: 'pending',
      decisionNote: '',
      decisionDate: null,
    },
  ];

  const INITIAL_AUDIT_LOG = [
    {
      id: 'aud-104',
      timestamp: '21 Dec 2026, 14:18 IST',
      category: 'decision',
      actor: 'Siddharth Rao (Aurelia Capital IFSC)',
      title: 'Accepted FinPay Tech for conditional onboarding',
      detail: 'Reviewed Cyber Passport v2.5 (68/100) with quarterly VAPT artifact follow-up.',
    },
    {
      id: 'aud-103',
      timestamp: '20 Dec 2026, 17:05 IST',
      category: 'verification',
      actor: 'VendorShield Assurance Desk',
      title: 'Verified IFSCA-AC-04 · Role-Based Access Control',
      detail: 'Approved RBAC_Access_Review_Matrix_Dec2026.pdf (+12 pts locked).',
    },
    {
      id: 'aud-102',
      timestamp: '19 Dec 2026, 11:32 IST',
      category: 'consent',
      actor: 'Arjun Mehta (FinPay Tech Pvt. Ltd.)',
      title: 'Consent granted to Aurelia Capital IFSC',
      detail: 'Read-only passport share enabled until 31 Mar 2027.',
    },
    {
      id: 'aud-101',
      timestamp: '18 Dec 2026, 16:40 IST',
      category: 'verification',
      actor: 'VendorShield Assurance Desk',
      title: 'Verified IFSCA-CR-02 · Data Encryption at Rest',
      detail: 'Approved KMS_AES256_KeyRotation_Report.pdf (+14 pts locked).',
    },
    {
      id: 'aud-100',
      timestamp: '14 Dec 2026, 16:55 IST',
      category: 'verification',
      actor: 'VendorShield Assurance Desk',
      title: 'Verified IFSCA-TP-08 · Supply Chain & SBOM',
      detail: 'Approved Subprocessor_Register_SBOM_Q4_2026.pdf (+8 pts locked).',
    },
  ];

  const AI_SAMPLE_SNIPPETS = [
    {
      id: 'snip-mfa',
      label: 'IAM & MFA Policy',
      fileName: 'IAM_Access_Standard_v3.2.docx',
      text: 'All engineering administrators and finance operators accessing the AWS production console, bastion VPN, or PostgreSQL databases must authenticate using FIDO2 hardware security keys or approved TOTP authenticators. Service Control Policies enforce conditional access denying API calls when aws:MultiFactorAuthPresent is false. Session tokens expire every 4 hours.',
    },
    {
      id: 'snip-ir',
      label: 'Incident Response SOP',
      fileName: 'CERTIn_IR_SOP_2026.pdf',
      text: 'Upon detection of a P1 cyber incident impacting payment APIs or customer records, the Security Operations Lead activates the incident bridge within 15 minutes. Mandatory regulatory escalation notices to CERT-In and relevant IFSCA entities must be issued within 6 hours of incident identification, accompanied by preliminary root-cause logs and containment status.',
    },
    {
      id: 'snip-enc',
      label: 'Encryption Standard',
      fileName: 'Crypto_KeyMgmt_Policy.pdf',
      text: 'Sensitive financial payloads and PII stored in relational databases, EBS volumes, and S3 object storage are encrypted using AES-256 customer-managed keys provisioned inside FIPS 140-2 validated KMS/HSM modules. Key material rotates automatically every 365 days, while external API traffic enforces TLS 1.3 strictly.',
    },
    {
      id: 'snip-loc',
      label: 'Cloud Residency Clause',
      fileName: 'Data_Localization_Addendum.pdf',
      text: 'Primary production infrastructure and encrypted disaster recovery replicas hosting Indian payment and customer metadata are deployed exclusively inside Mumbai (ap-south-1) and Hyderabad (ap-south-2). Cross-border replication to non-Indian cloud regions is blocked via organization-level guardrails.',
    },
    {
      id: 'snip-tp',
      label: 'Vendor & SBOM Policy',
      fileName: 'ThirdParty_SupplyChain_v2.pdf',
      text: 'All critical sub-processors and outsourced SaaS vendors must execute a Data Processing Addendum containing right-to-audit and 24-hour breach notification clauses. Every production container release automatically generates a CycloneDX SBOM scanned for critical CVEs prior to deployment.',
    },
  ];

  const AI_MAPPING_RULES = [
    {
      controlId: 'IFSCA-AC-01',
      keywords: ['mfa', 'multi-factor', 'fido2', 'totp', 'hardware', 'multifactor', '2fa', 'authenticator', 'iam', 'conditional access', 'session'],
      gapCheck: (t) => !/break-glass|exemption|root/i.test(t)
        ? 'Snippet does not explicitly state zero exemptions for break-glass / root accounts.'
        : 'All core IFSCA Section 4.2 clauses detected in snippet.',
    },
    {
      controlId: 'IFSCA-CR-02',
      keywords: ['aes-256', 'aes256', 'encrypt', 'kms', 'hsm', 'fips', 'tls 1.3', 'key rotation', 'at rest', 'in transit', 'cmk'],
      gapCheck: (t) => !/rotat|365|annual/i.test(t)
        ? 'No explicit mention of annual KMS key rotation frequency.'
        : 'AES-256, KMS/HSM, and rotation cadence explicitly covered.',
    },
    {
      controlId: 'IFSCA-IR-03',
      keywords: ['incident', 'cert-in', '6 hour', '6-hour', 'breach', 'escalation', 'tabletop', 'playbook', 'p1', 'containment', 'notify'],
      gapCheck: (t) => !/tabletop|drill|simulation/i.test(t)
        ? 'Covers 6-hour CERT-In SLA; consider attaching latest tabletop drill summary.'
        : 'Both reporting SLA and resilience testing references detected.',
    },
    {
      controlId: 'IFSCA-AC-04',
      keywords: ['rbac', 'least privilege', 'maker-checker', 'segregation', 'access review', 'recertification', 'role-based', 'jit', 'contractor'],
      gapCheck: (t) => !/quarter|recertif|review/i.test(t)
        ? 'Missing explicit quarterly access recertification cadence.'
        : 'Least privilege and periodic review indicators detected.',
    },
    {
      controlId: 'IFSCA-VM-05',
      keywords: ['vapt', 'penetration', 'pen test', 'vulnerability', 'cert-in empanelled', 'black-box', 'grey-box', 'retest', 'cve', 'owasp'],
      gapCheck: (t) => !/empanelled|independent|external/i.test(t)
        ? 'IFSCA requires testing by an independent CERT-In empanelled auditor.'
        : 'Independent VAPT assurance scope detected.',
    },
    {
      controlId: 'IFSCA-DL-06',
      keywords: ['mumbai', 'hyderabad', 'ap-south-1', 'ap-south-2', 'localization', 'residency', 'india', 'sovereign', 'cross-border', 'region'],
      gapCheck: (t) => !/dr|replica|backup|hyderabad|ap-south-2/i.test(t)
        ? 'Consider confirming disaster recovery replica residency within India.'
        : 'Primary and DR sovereign Indian residency detected.',
    },
    {
      controlId: 'IFSCA-LG-07',
      keywords: ['siem', 'log', 'retention', '180', 'cloudtrail', 'worm', 'ntp', 'tamper', 'immutable', 'object lock', 'audit trail'],
      gapCheck: (t) => !/180|365|retention/i.test(t)
        ? 'Specify minimum 180-day tamper-evident retention duration.'
        : 'Retention period and auditability cues detected.',
    },
    {
      controlId: 'IFSCA-TP-08',
      keywords: ['sbom', 'cyclonedx', 'sub-processor', 'subprocessor', 'outsourced', 'outsourcing', 'vendor', 'supply chain', 'right-to-audit', 'dpa'],
      gapCheck: (t) => !/audit|notification|24-hour/i.test(t)
        ? 'Add explicit right-to-audit or vendor breach notification SLA language.'
        : 'Outsourcing governance and SBOM supply-chain safeguards detected.',
    },
  ];

  function analyzePolicySnippet(text, controls) {
    const clean = (text || '').toLowerCase();
    if (!clean.trim()) return [];
    const results = [];
    AI_MAPPING_RULES.forEach((rule) => {
      const matched = rule.keywords.filter((kw) => clean.includes(kw));
      if (matched.length > 0) {
        const ctrl = controls.find((c) => c.id === rule.controlId);
        const rawScore = Math.min(98, 54 + matched.length * 9);
        results.push({
          controlId: rule.controlId,
          control: ctrl,
          confidence: rawScore,
          matchedKeywords: matched.slice(0, 6),
          gapNote: rule.gapCheck(text),
        });
      }
    });
    results.sort((a, b) => b.confidence - a.confidence);
    return results;
  }

  function calculateScoreBreakdown(controls) {
    let totalWeight = 0;
    let checkedPoints = 0;
    let selfDeclaredEarned = 0;
    let selfDeclaredGap = 0;
    let missingPoints = 0;
    let checkedCount = 0;
    let selfDeclaredCount = 0;
    let missingCount = 0;

    controls.forEach((c) => {
      totalWeight += c.weight;
      if (c.status === 'Evidence Checked') {
        checkedPoints += c.weight;
        checkedCount += 1;
      } else if (c.status === 'Self-Declared') {
        const half = Math.round(c.weight * 0.5);
        selfDeclaredEarned += half;
        selfDeclaredGap += c.weight - half;
        selfDeclaredCount += 1;
      } else {
        missingPoints += c.weight;
        missingCount += 1;
      }
    });

    const totalScore = checkedPoints + selfDeclaredEarned;
    return {
      totalWeight,
      totalScore,
      checkedPoints,
      selfDeclaredEarned,
      selfDeclaredGap,
      missingPoints,
      checkedCount,
      selfDeclaredCount,
      missingCount,
    };
  }

  function getControlEarnedPoints(control) {
    if (control.status === 'Evidence Checked') return control.weight;
    if (control.status === 'Self-Declared') return Math.round(control.weight * 0.5);
    return 0;
  }

  function calculateDomainReadiness(controls) {
    const map = {};
    controls.forEach((c) => {
      if (!map[c.domain]) {
        map[c.domain] = { domain: c.domain, earned: 0, max: 0, controls: 0 };
      }
      map[c.domain].earned += getControlEarnedPoints(c);
      map[c.domain].max += c.weight;
      map[c.domain].controls += 1;
    });
    return Object.values(map).map((d) => ({
      domain: d.domain,
      earned: d.earned,
      max: d.max,
      pct: d.max > 0 ? Math.round((d.earned / d.max) * 100) : 0,
      controls: d.controls,
    }));
  }

  function formatDisplayDate(isoDate) {
    if (!isoDate) return '—';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
    return `${parseInt(parts[2], 10)} ${months[mIdx]} ${parts[0]}`;
  }

  window.VS_DATA = {
    VENDOR_PROFILE,
    INITIAL_CONTROLS,
    SUBPROCESSORS,
    INITIAL_INSTITUTIONS,
    INITIAL_AUDIT_LOG,
    AI_SAMPLE_SNIPPETS,
    analyzePolicySnippet,
    calculateScoreBreakdown,
    calculateDomainReadiness,
    getControlEarnedPoints,
    formatDisplayDate,
  };
})();
