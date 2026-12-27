/* TriAegis — Cyber Insurance Connect UI (6 Internal Tabs + Partner Shared View) */
(function () {
  const { useState, useEffect, useCallback } = React;
  const h = React.createElement;
  const API = window.VS_API;

  function statusPill(st) {
    const s = String(st || '').toLowerCase();
    if (['evidence checked', 'verified', 'active', 'documented', 'documentation ready'].includes(s)) return 'vs-pill vs-pill-emerald';
    if (['self-declared', 'pending review', 'expiring soon', 'renewal due', 'in progress', 'simulated enquiry recorded'].includes(s)) return 'vs-pill vs-pill-amber';
    if (['missing', 'revoked', 'expired', 'awaiting update'].includes(s)) return 'vs-pill vs-pill-rose';
    return 'vs-pill vs-pill-blue';
  }

  function CyberInsuranceConnectView({ user, orgInfo, onToast, initialTab }) {
    const [tab, setTab] = useState(initialTab || 'readiness');
    useEffect(() => {
      if (initialTab) setTab(initialTab);
    }, [initialTab]);
    const [overview, setOverview] = useState(null);
    const [readiness, setReadiness] = useState({ controls: [], summary: {} });
    const [explorerForm, setExplorerForm] = useState({
      org_type: 'Fintech', business_size: 'Mid-Market (50-500)', data_nature: 'Financial & PII',
      data_sensitivity: 'High', cloud_dependence: 'High', vendor_dependence: 'High',
      ransomware_exposure: 'High', interruption_exposure: 'High',
    });
    const [explorerRes, setExplorerRes] = useState(null);
    const [partnersRes, setPartnersRes] = useState(null);
    const [enquiries, setEnquiries] = useState([]);
    const [enqForm, setEnqForm] = useState({
      org_name: (orgInfo && orgInfo.name) || 'Demo Organization',
      org_type: 'Fintech',
      business_email: user.email || '',
      business_contact: '+91-90000-00000',
      business_size: '50-250 employees',
      areas_of_interest: ['Data Breach & Privacy', 'Cyber Extortion & Ransomware'],
      security_concerns: 'Third-party API and ransomware resilience',
      include_readiness_report: true,
      partner_name: 'Tata AIG',
      shared_sections: ['Business Cyber Insurance Readiness Indicator'],
      consent_accepted: false,
    });
    const [enqConfirm, setEnqConfirm] = useState('');
    const [policies, setPolicies] = useState([]);
    const [polForm, setPolForm] = useState({
      insurer_name: '', policy_ref: '', coverage_period: '2026-04-01 to 2027-03-31',
      expiry_date: '2027-03-31', renewal_date: '2027-02-28', policy_notes: '',
    });
    const [incidents, setIncidents] = useState([]);
    const [incForm, setIncForm] = useState({
      category: 'Ransomware / Extortion Attempt', discovered_at: '2026-12-27T10:00:00Z',
      affected_systems: 'Core API Gateway', affected_vendors: '', business_impact: 'Temporary service degradation',
      summary: 'Containment initiated and forensic logs preserved.', response_actions: 'Isolated endpoint and rotated tokens',
      timeline: '10:00 Detected -> 10:15 Contained', owner: user.full_name || 'Security Lead', outstanding_docs: 'Final RCA memo',
    });
    const [consents, setConsents] = useState([]);
    const [consentForm, setConsentForm] = useState({
      recipient_name: 'Tata AIG (Demo Analyst)', purpose: 'Pre-enquiry readiness review',
      shared_sections: ['Business Cyber Insurance Readiness Indicator', 'Vendor Cyber Passport'], duration_days: 30,
    });

    const oid = user.org_id || 'org-apex';

    const loadAll = useCallback(async () => {
      try {
        const [ov, rd, pt, en, po, ic, cn] = await Promise.all([
          API.apiFetch(`/api/insurance/overview?org_id=${oid}`),
          API.apiFetch(`/api/insurance/readiness?org_id=${oid}`),
          API.apiFetch('/api/insurance/partners'),
          API.apiFetch(`/api/insurance/enquiries?org_id=${oid}`),
          API.apiFetch(`/api/insurance/policies?org_id=${oid}`),
          API.apiFetch(`/api/insurance/incidents?org_id=${oid}`),
          API.apiFetch(`/api/insurance/consents?org_id=${oid}`),
        ]);
        setOverview(ov);
        setReadiness(rd);
        setPartnersRes(pt);
        setEnquiries(en.enquiries || []);
        setPolicies(po.policies || []);
        setIncidents(ic.incidents || []);
        setConsents(cn.consents || []);
      } catch (err) {
        onToast(err.message || 'Failed to load Cyber Insurance Connect.', 'error');
      }
    }, [oid, onToast]);

    useEffect(() => { loadAll(); }, [loadAll]);

    async function handleRunExplorer(e) {
      if (e) e.preventDefault();
      try {
        const res = await API.apiFetch('/api/insurance/coverage-explorer', { method: 'POST', body: explorerForm });
        setExplorerRes(res);
      } catch (err) {
        onToast(err.message || 'Coverage explorer failed.', 'error');
      }
    }

    useEffect(() => { handleRunExplorer(); }, []);

    async function handleUpdateReadiness(cid, status) {
      try {
        const res = await API.apiFetch(`/api/insurance/readiness/${cid}?org_id=${oid}`, {
          method: 'PATCH',
          body: { evidence_status: status },
        });
        setReadiness((prev) => ({ ...prev, controls: res.controls, summary: res.summary }));
        onToast(`Readiness control ${cid} updated to ${status}.`);
        loadAll();
      } catch (err) {
        onToast(err.message || 'Update failed.', 'error');
      }
    }

    async function handleCreateEnquiry(e) {
      e.preventDefault();
      setEnqConfirm('');
      try {
        const res = await API.apiFetch('/api/insurance/enquiries', { method: 'POST', body: { ...enqForm, org_id: oid } });
        setEnqConfirm(res.confirmation);
        onToast(res.confirmation);
        loadAll();
      } catch (err) {
        onToast(err.message || 'Enquiry failed.', 'error');
      }
    }

    async function handleCreatePolicy(e) {
      e.preventDefault();
      try {
        await API.apiFetch('/api/insurance/policies', { method: 'POST', body: { ...polForm, org_id: oid } });
        onToast('Encrypted policy record stored in Policy Vault.');
        setPolForm({ insurer_name: '', policy_ref: '', coverage_period: '2026-04-01 to 2027-03-31', expiry_date: '2027-03-31', renewal_date: '2027-02-28', policy_notes: '' });
        loadAll();
      } catch (err) {
        onToast(err.message || 'Failed to save policy.', 'error');
      }
    }

    async function handleCreateIncident(e) {
      e.preventDefault();
      try {
        await API.apiFetch('/api/insurance/incidents', { method: 'POST', body: { ...incForm, org_id: oid, evidence_checklist: ['Forensic Logs', 'Vendor Notification', 'Containment Timeline'] } });
        onToast('Incident readiness dossier saved.');
        loadAll();
      } catch (err) {
        onToast(err.message || 'Failed to save incident.', 'error');
      }
    }

    async function handleCreateConsent(e) {
      e.preventDefault();
      try {
        await API.apiFetch('/api/insurance/consents', { method: 'POST', body: { ...consentForm, org_id: oid } });
        onToast('Consent-based insurance sharing granted.');
        loadAll();
      } catch (err) {
        onToast(err.message || 'Consent grant failed.', 'error');
      }
    }

    async function handleRevokeConsent(cid) {
      try {
        await API.apiFetch(`/api/insurance/consents/${cid}/revoke`, { method: 'POST' });
        onToast('Consent revoked immediately. Partner access blocked.');
        loadAll();
      } catch (err) {
        onToast(err.message || 'Revocation failed.', 'error');
      }
    }

    async function downloadProtectedPdf(url, fallbackName) {
      try {
        const tok = API.getToken();
        const r = await fetch(url, { headers: { Authorization: `Bearer ${tok}` } });
        if (!r.ok) throw new Error('Download failed');
        const blob = await r.blob();
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = fallbackName;
        a.click();
        URL.revokeObjectURL(objUrl);
      } catch (err) {
        onToast(err.message || 'Download failed.', 'error');
      }
    }

    const tabs = [
      { id: 'readiness', label: '1. Insurance Readiness' },
      { id: 'explorer', label: '2. Coverage Explorer' },
      { id: 'partners', label: '3. Potential Insurance Partners' },
      { id: 'enquiries', label: '4. Insurance Enquiries' },
      { id: 'policies', label: '5. Policy Vault & Renewals' },
      { id: 'incidents', label: '6. Incident & Claims Readiness' },
    ];

    const inds = (overview && overview.indicators) || {};
    const rSum = readiness.summary || {};

    return h(
      'div',
      { className: 'space-y-5 vs-animate-fade' },
      // Mandatory Insurance Disclaimer Banner
      h('div', { className: 'vs-card p-4 border-l-4 border-cyan-500 bg-slate-50 text-xs text-slate-700 leading-relaxed' },
        h('strong', { className: 'text-slate-900' }, 'TriAegis Cyber Insurance Connect Notice: '),
        (overview && overview.disclaimer) || 'TriAegis does not directly underwrite, issue or sell insurance.'
      ),
      // Sub-navigation Tabs
      h('div', { className: 'flex flex-wrap gap-2 bg-white p-2 rounded-xl border border-slate-200' },
        tabs.map((t) =>
          h('button', {
            key: t.id,
            type: 'button',
            onClick: () => setTab(t.id),
            className: tab === t.id ? 'vs-btn-primary text-xs' : 'vs-btn-secondary text-xs border-0',
          }, t.label)
        )
      ),

      // TAB 1: INSURANCE READINESS + VENDOR EXPOSURE + SIMULATED ALERTS + CONSENT SHARING
      tab === 'readiness' &&
        h('div', { className: 'space-y-5' },
          h('div', { className: 'vs-grid-kpi' },
            [
              { label: 'Business Cyber Readiness', value: `${rSum.readiness_score ?? inds.readiness_score ?? 0}%`, sub: 'Independent readiness indicator (not underwriting)', pill: 'vs-pill vs-pill-teal' },
              { label: 'Open Readiness Gaps', value: inds.open_readiness_gaps ?? 0, sub: 'Pending or missing controls', pill: 'vs-pill vs-pill-amber' },
              { label: 'Critical / High-Risk Vendors', value: `${inds.critical_vendors ?? 0} / ${inds.high_risk_vendors ?? 0}`, sub: `${inds.vendors_with_remediations ?? 0} with open remediations`, pill: 'vs-pill vs-pill-rose' },
              { label: 'Policies / Enquiries', value: `${inds.active_policies ?? 0} / ${inds.pending_enquiries ?? 0}`, sub: `${inds.policies_approaching_renewal ?? 0} approaching renewal`, pill: 'vs-pill vs-pill-blue' },
            ].map((k) =>
              h('div', { key: k.label, className: 'vs-card p-5 space-y-1.5' },
                h('div', { className: 'text-xs font-medium text-slate-500' }, k.label),
                h('div', { className: 'text-2xl font-bold text-slate-900 tabular-nums' }, k.value),
                h('span', { className: k.pill }, k.sub)
              )
            )
          ),
          // Third-Party Exposure Connection
          overview &&
            h('div', { className: 'vs-card p-5 space-y-3' },
              h('div', { className: 'flex items-center justify-between flex-wrap gap-2' },
                h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Third-Party Business Cyber Exposure'),
                h('span', { className: 'vs-pill vs-pill-amber' }, overview.is_demo ? 'DEMO DATA · Dependency Map' : 'Live Vendor Exposure')
              ),
              h('p', { className: 'text-xs text-slate-600' }, overview.exposure_note),
              h('div', { className: 'space-y-2' },
                (overview.exposure_chains || []).map((ch) =>
                  h('div', { key: ch, className: 'vs-subcard px-3.5 py-2.5 text-xs font-mono text-slate-700' }, ch)
                )
              )
            ),
          // Readiness Controls Table
          h('div', { className: 'vs-card overflow-hidden' },
            h('div', { className: 'p-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2' },
              h('div', null,
                h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Business Cyber Insurance Readiness Assessment (9 Domains · 100 Pts)'),
                h('p', { className: 'text-[11px] text-slate-500 mt-0.5' }, rSum.methodology || 'Separate from Vendor Risk Score.')
              ),
              h('span', { className: 'vs-pill vs-pill-blue' }, `${rSum.earned_points || 0}/${rSum.total_weight || 100} pts`)
            ),
            h('div', { className: 'overflow-x-auto' },
              h('table', { className: 'vs-table' },
                h('thead', null, h('tr', null, h('th', null, 'Area & Weight'), h('th', null, 'Evidence Required'), h('th', null, 'Status'), h('th', null, 'Update Status'))),
                h('tbody', null,
                  (readiness.controls || []).map((c) =>
                    h('tr', { key: c.id },
                      h('td', null,
                        h('div', { className: 'font-semibold text-slate-900' }, `${c.title} (${c.weight} pts)`),
                        h('div', { className: 'text-[11px] text-slate-500 mt-0.5' }, c.description)
                      ),
                      h('td', { className: 'text-xs text-slate-600' }, c.evidence_required),
                      h('td', null, h('span', { className: statusPill(c.evidence_status) }, c.evidence_status)),
                      h('td', null,
                        h('select', {
                          value: c.evidence_status,
                          onChange: (e) => handleUpdateReadiness(c.id, e.target.value),
                          className: 'vs-select text-xs py-1',
                        },
                          ['Missing', 'Self-Declared', 'Pending Review'].concat(
                            (user.role === 'reviewer' || user.role === 'admin') ? ['Evidence Checked'] : []
                          ).map((st) => h('option', { key: st, value: st }, st))
                        )
                      )
                    )
                  )
                )
              )
            )
          ),
          // Simulated Cyber Attack Readiness Alerts
          overview && overview.simulated_alerts && overview.simulated_alerts.length > 0 &&
            h('div', { className: 'vs-card p-5 space-y-3' },
              h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Simulated Cyber Attack Readiness Alerts'),
              h('div', { className: 'vs-grid-2' },
                overview.simulated_alerts.map((al) =>
                  h('div', { key: al.id, className: 'vs-subcard p-4 space-y-2 border-amber-200 bg-amber-50/40' },
                    h('span', { className: 'vs-pill vs-pill-amber' }, al.label),
                    h('div', { className: 'text-xs font-bold text-slate-900' }, al.category),
                    h('p', { className: 'text-xs text-slate-600' }, al.description),
                    h('div', { className: 'text-[11px] text-slate-500' }, `Related Vendor: ${al.related_vendor} · Owner: ${al.owner}`)
                  )
                )
              )
            ),
          // Consent-Based Sharing with Insurance Partners
          h('div', { className: 'vs-card p-5 space-y-4' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Consent-Based Insurance Sharing & Revocation'),
            h('form', { onSubmit: handleCreateConsent, className: 'grid grid-cols-1 sm:grid-cols-4 gap-3' },
              h('input', { required: true, placeholder: 'Recipient Name', value: consentForm.recipient_name, onChange: (e) => setConsentForm({ ...consentForm, recipient_name: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, placeholder: 'Sharing Purpose', value: consentForm.purpose, onChange: (e) => setConsentForm({ ...consentForm, purpose: e.target.value }), className: 'vs-input sm:col-span-2' }),
              h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Grant Consent')
            ),
            consents.map((c) =>
              h('div', { key: c.id, className: 'vs-subcard p-3 flex items-center justify-between gap-2 text-xs' },
                h('div', null,
                  h('div', { className: 'font-semibold text-slate-900' }, `${c.recipient_name} · ${c.purpose}`),
                  h('div', { className: 'text-[11px] text-slate-500' }, `Sections: ${(c.shared_sections || []).join(', ')}`)
                ),
                h('div', { className: 'flex items-center gap-2' },
                  h('span', { className: statusPill(c.status) }, c.status),
                  c.status === 'active' && h('button', { type: 'button', onClick: () => handleRevokeConsent(c.id), className: 'vs-btn-danger text-[11px] py-1' }, 'Revoke')
                )
              )
            )
          )
        ),

      // TAB 2: COVERAGE EXPLORER
      tab === 'explorer' &&
        h('div', { className: 'space-y-5' },
          h('form', { onSubmit: handleRunExplorer, className: 'vs-card p-5 space-y-3' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Smart Coverage Explorer (Educational Only)'),
            h('div', { className: 'grid grid-cols-1 sm:grid-cols-4 gap-3' },
              h('select', { value: explorerForm.org_type, onChange: (e) => setExplorerForm({ ...explorerForm, org_type: e.target.value }), className: 'vs-select' },
                ['Bank', 'NBFC', 'Fintech', 'IT Company', 'Other'].map((o) => h('option', { key: o, value: o }, o))
              ),
              h('select', { value: explorerForm.ransomware_exposure, onChange: (e) => setExplorerForm({ ...explorerForm, ransomware_exposure: e.target.value }), className: 'vs-select' },
                ['Critical', 'High', 'Medium', 'Low'].map((o) => h('option', { key: o, value: o }, `Ransomware Exposure: ${o}`))
              ),
              h('select', { value: explorerForm.vendor_dependence, onChange: (e) => setExplorerForm({ ...explorerForm, vendor_dependence: e.target.value }), className: 'vs-select' },
                ['Critical', 'High', 'Medium', 'Low'].map((o) => h('option', { key: o, value: o }, `Vendor Dependence: ${o}`))
              ),
              h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Filter Relevant Topics')
            )
          ),
          explorerRes &&
            h('div', { className: 'space-y-3' },
              h('div', { className: 'vs-subcard p-3.5 text-xs text-slate-700 font-medium' }, explorerRes.notice),
              h('div', { className: 'vs-grid-2' },
                (explorerRes.categories || []).map((cat) =>
                  h('div', { key: cat.id, className: 'vs-card p-5 space-y-2 text-xs' },
                    h('div', { className: 'flex items-center justify-between gap-2' },
                      h('div', { className: 'text-sm font-bold text-slate-900' }, cat.title),
                      h('span', { className: cat.relevance === 'High Relevance' ? 'vs-pill vs-pill-blue' : 'vs-pill vs-pill-slate' }, cat.relevance)
                    ),
                    h('p', { className: 'text-slate-700' }, h('strong', null, 'Generally covers: '), cat.covers),
                    h('p', { className: 'text-slate-600' }, h('strong', null, 'Why investigate: '), cat.why),
                    h('p', { className: 'text-slate-600' }, h('strong', null, 'Ask advisor: '), cat.questions),
                    h('p', { className: 'text-slate-500' }, h('strong', null, 'Limitations to review: '), cat.limitations)
                  )
                )
              )
            )
        ),

      // TAB 3: POTENTIAL INSURANCE PARTNERS
      tab === 'partners' && partnersRes &&
        h('div', { className: 'space-y-4' },
          h('div', { className: 'vs-card p-5 space-y-2' },
            h('span', { className: 'vs-pill vs-pill-amber' }, partnersRes.label),
            h('p', { className: 'text-xs text-slate-700 leading-relaxed' }, partnersRes.notice)
          ),
          h('div', { className: 'vs-grid-3' },
            (partnersRes.partners || []).map((p) =>
              h('div', { key: p.name, className: 'vs-card p-5 space-y-2 text-xs' },
                h('div', { className: 'text-sm font-bold text-slate-900' }, p.name),
                h('div', { className: 'text-slate-500' }, p.category),
                h('div', { className: 'pt-2 border-t border-slate-100 space-y-1 text-[11px]' },
                  h('div', null, `Enquiry Status: ${p.enquiry_status}`),
                  h('div', null, `Integration Status: ${p.integration_status}`),
                  h('div', null, `Product Info: ${p.product_info_status}`)
                )
              )
            )
          )
        ),

      // TAB 4: INSURANCE ENQUIRIES
      tab === 'enquiries' &&
        h('div', { className: 'space-y-5' },
          enqConfirm && h('div', { className: 'vs-card p-4 bg-emerald-50 border-emerald-200 text-xs font-bold text-emerald-800' }, enqConfirm),
          h('form', { onSubmit: handleCreateEnquiry, className: 'vs-card p-5 space-y-3' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Submit Simulated Insurance Consultation Request'),
            h('div', { className: 'grid grid-cols-1 sm:grid-cols-3 gap-3' },
              h('input', { required: true, placeholder: 'Organisation Name', value: enqForm.org_name, onChange: (e) => setEnqForm({ ...enqForm, org_name: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, type: 'email', placeholder: 'Business Email', value: enqForm.business_email, onChange: (e) => setEnqForm({ ...enqForm, business_email: e.target.value }), className: 'vs-input' }),
              h('select', { value: enqForm.partner_name, onChange: (e) => setEnqForm({ ...enqForm, partner_name: e.target.value }), className: 'vs-select' },
                ['Tata AIG', 'ICICI Lombard', 'HDFC ERGO', 'Bajaj Allianz General Insurance', 'Raheja QBE', 'Royal Sundaram'].map((n) => h('option', { key: n, value: n }, n))
              )
            ),
            h('textarea', { rows: 2, placeholder: 'Main cybersecurity concerns...', value: enqForm.security_concerns, onChange: (e) => setEnqForm({ ...enqForm, security_concerns: e.target.value }), className: 'vs-textarea' }),
            h('label', { className: 'flex items-center gap-2 text-xs text-slate-700' },
              h('input', { type: 'checkbox', checked: enqForm.consent_accepted, onChange: (e) => setEnqForm({ ...enqForm, consent_accepted: e.target.checked }) }),
              'I consent to creating this simulated enquiry record (no external insurer will be contacted).'
            ),
            h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Create Simulated Enquiry')
          ),
          h('div', { className: 'vs-card overflow-hidden' },
            h('table', { className: 'vs-table' },
              h('thead', null, h('tr', null, h('th', null, 'ID'), h('th', null, 'Partner'), h('th', null, 'Concerns'), h('th', null, 'Status'))),
              h('tbody', null,
                enquiries.map((q) =>
                  h('tr', { key: q.id },
                    h('td', { className: 'font-mono text-xs' }, q.id),
                    h('td', { className: 'font-semibold' }, q.partner_name),
                    h('td', { className: 'text-xs text-slate-600' }, q.security_concerns),
                    h('td', null, h('span', { className: 'vs-pill vs-pill-amber' }, q.status))
                  )
                )
              )
            )
          )
        ),

      // TAB 5: POLICY VAULT & RENEWALS
      tab === 'policies' &&
        h('div', { className: 'space-y-5' },
          h('form', { onSubmit: handleCreatePolicy, className: 'vs-card p-5 space-y-3' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Add Encrypted Policy Record'),
            h('div', { className: 'grid grid-cols-1 sm:grid-cols-4 gap-3' },
              h('input', { required: true, placeholder: 'Insurer Name', value: polForm.insurer_name, onChange: (e) => setPolForm({ ...polForm, insurer_name: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, placeholder: 'Policy Reference', value: polForm.policy_ref, onChange: (e) => setPolForm({ ...polForm, policy_ref: e.target.value }), className: 'vs-input' }),
              h('input', { placeholder: 'Expiry Date (YYYY-MM-DD)', value: polForm.expiry_date, onChange: (e) => setPolForm({ ...polForm, expiry_date: e.target.value }), className: 'vs-input' }),
              h('input', { placeholder: 'Renewal Date (YYYY-MM-DD)', value: polForm.renewal_date, onChange: (e) => setPolForm({ ...polForm, renewal_date: e.target.value }), className: 'vs-input' })
            ),
            h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Encrypt & Save Policy Record')
          ),
          h('div', { className: 'vs-card overflow-hidden' },
            h('table', { className: 'vs-table' },
              h('thead', null, h('tr', null, h('th', null, 'Policy Ref'), h('th', null, 'Insurer'), h('th', null, 'Expiry / Renewal'), h('th', null, 'Status'), h('th', null, 'File'))),
              h('tbody', null,
                policies.map((p) =>
                  h('tr', { key: p.id },
                    h('td', { className: 'font-mono text-xs font-semibold' }, p.policy_ref),
                    h('td', { className: 'text-xs' }, p.insurer_name),
                    h('td', { className: 'font-mono text-xs' }, `${p.expiry_date} / ${p.renewal_date}`),
                    h('td', null, h('span', { className: statusPill(p.status) }, p.status)),
                    h('td', null, h('button', { type: 'button', onClick: () => downloadProtectedPdf(`/api/insurance/policies/${p.id}/download`, p.file_name || 'policy.pdf'), className: 'vs-btn-secondary text-xs' }, 'Download PDF'))
                  )
                )
              )
            )
          )
        ),

      // TAB 6: INCIDENT & CLAIMS READINESS
      tab === 'incidents' &&
        h('div', { className: 'space-y-5' },
          h('div', { className: 'vs-subcard p-3.5 text-xs text-slate-700' },
            'TriAegis incident documentation assists with organising information. It is not a formal insurance claim submission, legal opinion, regulatory notification or confirmation of policy coverage.'
          ),
          h('form', { onSubmit: handleCreateIncident, className: 'vs-card p-5 space-y-3' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Record Incident & Claims Readiness Dossier'),
            h('div', { className: 'grid grid-cols-1 sm:grid-cols-3 gap-3' },
              h('input', { required: true, placeholder: 'Incident Category', value: incForm.category, onChange: (e) => setIncForm({ ...incForm, category: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, placeholder: 'Affected Systems', value: incForm.affected_systems, onChange: (e) => setIncForm({ ...incForm, affected_systems: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, placeholder: 'Response Owner', value: incForm.owner, onChange: (e) => setIncForm({ ...incForm, owner: e.target.value }), className: 'vs-input' })
            ),
            h('textarea', { rows: 2, required: true, placeholder: 'Incident summary & business impact...', value: incForm.summary, onChange: (e) => setIncForm({ ...incForm, summary: e.target.value }), className: 'vs-textarea' }),
            h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Save Incident Dossier')
          ),
          h('div', { className: 'vs-card overflow-hidden' },
            h('table', { className: 'vs-table' },
              h('thead', null, h('tr', null, h('th', null, 'ID'), h('th', null, 'Category'), h('th', null, 'Systems'), h('th', null, 'Status'), h('th', null, 'Report'))),
              h('tbody', null,
                incidents.map((ic) =>
                  h('tr', { key: ic.id },
                    h('td', { className: 'font-mono text-xs' }, ic.id),
                    h('td', { className: 'text-xs font-semibold' }, ic.category),
                    h('td', { className: 'text-xs text-slate-600' }, ic.affected_systems),
                    h('td', null, h('span', { className: statusPill(ic.status) }, ic.status)),
                    h('td', null, h('button', { type: 'button', onClick: () => downloadProtectedPdf(`/api/insurance/incidents/${ic.id}/summary-pdf`, `${ic.id}_Summary.pdf`), className: 'vs-btn-primary text-xs' }, 'Generate Incident Summary'))
                  )
                )
              )
            )
          )
        )
    );
  }

  function PartnerSharedView({ onToast }) {
    const [records, setRecords] = useState([]);
    const [disclaimer, setDisclaimer] = useState('');

    useEffect(() => {
      API.apiFetch('/api/insurance/partner-shared')
        .then((r) => { setRecords(r.shared_records || []); setDisclaimer(r.disclaimer || ''); })
        .catch((e) => onToast(e.message || 'Failed to load consented records.', 'error'));
    }, [onToast]);

    return h('div', { className: 'space-y-5 vs-animate-fade' },
      h('div', { className: 'vs-card p-5 border-l-4 border-cyan-500 space-y-1.5' },
        h('div', { className: 'text-sm font-bold text-slate-900' }, 'Insurance Partner — Consented Information Only (DEMO)'),
        h('p', { className: 'text-xs text-slate-600' }, disclaimer || 'You may view only records explicitly shared by customers. Unrelated organizations remain inaccessible.')
      ),
      records.length === 0
        ? h('div', { className: 'vs-card p-10 text-center text-xs text-slate-500' }, 'No active consented readiness records are currently shared with your partner account.')
        : records.map((rec) =>
            h('div', { key: rec.consent_id, className: 'vs-card p-5 space-y-2 text-xs' },
              h('div', { className: 'flex items-center justify-between' },
                h('div', { className: 'text-sm font-bold text-slate-900' }, rec.organization.name),
                h('span', { className: 'vs-pill vs-pill-emerald' }, `Consented · Expires ${rec.expires_at.slice(0, 10)}`)
              ),
              h('div', { className: 'text-slate-600' }, `Purpose: ${rec.purpose}`),
              rec.readiness_summary && h('div', { className: 'font-mono text-blue-700 font-semibold' }, `Business Cyber Readiness Indicator: ${rec.readiness_summary.readiness_score}%`),
              rec.passport_id && h('div', { className: 'font-mono text-slate-600' }, `Shared Cyber Passport ID: ${rec.passport_id}`)
            )
          )
    );
  }

  window.TriAegisInsurance = { CyberInsuranceConnectView, PartnerSharedView };
})();
