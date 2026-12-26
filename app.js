/* VendorShield — Enterprise Zero-Trust Cybersecurity Dashboard (React 18 UMD) */
(function () {
  const { useState, useEffect, useMemo, useRef, useCallback } = React;
  const h = React.createElement;
  const Icon = window.VS_Icon;
  const API = window.VS_API;

  /* ------------------------------------------------------------------ */
  /* Formatting & Helpers                                               */
  /* ------------------------------------------------------------------ */

  function fmtTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return String(iso);
    }
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return String(iso);
    }
  }

  function fmtBytes(bytes) {
    if (!bytes && bytes !== 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function roleLabel(role) {
    if (role === 'org_admin') return 'Vendor Admin';
    if (role === 'bank_user') return 'Institution';
    if (role === 'reviewer') return 'Assurance Reviewer';
    if (role === 'admin') return 'Platform Admin';
    return role || 'User';
  }

  function pillClassForStatus(status) {
    const s = String(status || '').toLowerCase();
    if (['approved', 'verified', 'active', 'allow', 'accepted', 'success'].includes(s)) return 'vs-pill vs-pill-emerald';
    if (['pending', 'pending_review', 'conditional', 'info_requested'].includes(s)) return 'vs-pill vs-pill-amber';
    if (['self-declared', 'info'].includes(s)) return 'vs-pill vs-pill-blue';
    if (['rejected', 'revoked', 'expired', 'deny', 'critical', 'missing'].includes(s)) return 'vs-pill vs-pill-rose';
    return 'vs-pill vs-pill-slate';
  }

  function StatusBadge({ status }) {
    return h('span', { className: pillClassForStatus(status) }, status || 'Unknown');
  }

  /* ------------------------------------------------------------------ */
  /* Charts & Visualizations (Real Backend Data)                        */
  /* ------------------------------------------------------------------ */

  function ScoreRing({ score = 0, max = 100, size = 128, stroke = 11 }) {
    const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((score / max) * 100))) : 0;
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const dash = (pct / 100) * circ;
    const strokeColor = pct >= 80 ? '#14b8a6' : pct >= 60 ? '#3b82f6' : '#f59e0b';

    return h(
      'div',
      { className: 'relative inline-flex items-center justify-center shrink-0', style: { width: size, height: size } },
      h(
        'svg',
        { width: size, height: size, className: '-rotate-90' },
        h('circle', {
          cx: size / 2, cy: size / 2, r,
          fill: 'none', stroke: 'rgba(148, 163, 184, 0.14)', strokeWidth: stroke,
        }),
        h('circle', {
          cx: size / 2, cy: size / 2, r,
          fill: 'none', stroke: strokeColor, strokeWidth: stroke,
          strokeLinecap: 'round',
          strokeDasharray: `${dash} ${circ}`,
          className: 'vs-ring-arc',
        })
      ),
      h(
        'div',
        { className: 'absolute inset-0 flex flex-col items-center justify-center text-center' },
        h('span', { className: 'text-2xl font-bold tabular-nums text-white' }, `${pct}%`),
        h('span', { className: 'text-[10px] font-mono uppercase tracking-wider text-slate-400' }, `${score}/${max}`)
      )
    );
  }

  function DomainBarChart({ controls }) {
    const byDomain = useMemo(() => {
      const map = {};
      (controls || []).forEach((c) => {
        if (!map[c.domain]) map[c.domain] = { domain: c.domain, earned: 0, weight: 0 };
        map[c.domain].weight += Number(c.weight || 0);
        map[c.domain].earned += Number(c.earned_points || 0);
      });
      return Object.values(map);
    }, [controls]);

    if (!byDomain.length) {
      return h('div', { className: 'text-xs text-slate-400 py-8 text-center' }, 'No control domain metrics available for this role yet.');
    }

    return h(
      'div',
      { className: 'space-y-3' },
      byDomain.map((d) => {
        const pct = d.weight > 0 ? Math.round((d.earned / d.weight) * 100) : 0;
        const barColor = pct >= 80 ? 'linear-gradient(90deg, #14b8a6, #38bdf8)' : pct >= 50 ? 'linear-gradient(90deg, #3b82f6, #38bdf8)' : 'linear-gradient(90deg, #f59e0b, #fb7185)';
        return h(
          'div',
          { key: d.domain, className: 'space-y-1' },
          h(
            'div',
            { className: 'flex items-center justify-between text-xs' },
            h('span', { className: 'text-slate-200 font-medium' }, d.domain),
            h('span', { className: 'font-mono text-slate-400 tabular-nums' }, `${d.earned}/${d.weight} pts (${pct}%)`)
          ),
          h(
            'div',
            { className: 'w-full h-2.5 rounded-full overflow-hidden', style: { background: 'rgba(148, 163, 184, 0.12)' } },
            h('div', {
              className: 'h-full rounded-full transition-all',
              style: { width: `${pct}%`, background: barColor, transitionDuration: '600ms' },
            })
          )
        );
      })
    );
  }

  function AuditOutcomeChart({ events }) {
    const stats = useMemo(() => {
      const counts = { ALLOW: 0, DENY: 0, INFO: 0 };
      (events || []).forEach((e) => {
        const k = (e.outcome || 'INFO').toUpperCase();
        counts[k] = (counts[k] || 0) + 1;
      });
      const total = Math.max(1, counts.ALLOW + counts.DENY + counts.INFO);
      return { counts, total };
    }, [events]);

    const items = [
      { label: 'ALLOW', count: stats.counts.ALLOW, color: '#14b8a6' },
      { label: 'INFO', count: stats.counts.INFO, color: '#3b82f6' },
      { label: 'DENY', count: stats.counts.DENY, color: '#f43f5e' },
    ];

    return h(
      'div',
      { className: 'space-y-4' },
      h(
        'div',
        { className: 'flex h-3.5 w-full rounded-full overflow-hidden', style: { background: 'rgba(148, 163, 184, 0.12)' } },
        items.map((it) =>
          it.count > 0
            ? h('div', {
                key: it.label,
                style: { width: `${(it.count / stats.total) * 100}%`, backgroundColor: it.color },
                title: `${it.label}: ${it.count}`,
              })
            : null
        )
      ),
      h(
        'div',
        { className: 'grid grid-cols-3 gap-3' },
        items.map((it) =>
          h(
            'div',
            { key: it.label, className: 'vs-subcard p-3 text-center' },
            h('div', { className: 'flex items-center justify-center gap-1.5 text-[11px] font-mono text-slate-400' },
              h('span', { className: 'w-2 h-2 rounded-full', style: { backgroundColor: it.color } }),
              it.label
            ),
            h('div', { className: 'text-xl font-bold tabular-nums text-white mt-1' }, it.count)
          )
        )
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Toast Stack & Secure PDF Preview Modal                             */
  /* ------------------------------------------------------------------ */

  function ToastStack({ toasts, onDismiss }) {
    if (!toasts.length) return null;
    return h(
      'div',
      { className: 'fixed bottom-5 right-5 z-[70] space-y-2.5 max-w-sm w-full pointer-events-none' },
      toasts.map((t) =>
        h(
          'div',
          {
            key: t.id,
            className: 'vs-card vs-animate-toast pointer-events-auto p-3.5 flex items-start gap-3',
            style: { borderColor: t.tone === 'error' ? 'rgba(244, 63, 94, 0.45)' : 'rgba(56, 189, 248, 0.35)' },
          },
          h(Icon, {
            name: t.tone === 'error' ? 'ShieldAlert' : 'ShieldCheck',
            className: `w-4 h-4 shrink-0 mt-0.5 ${t.tone === 'error' ? 'text-rose-400' : 'text-emerald-400'}`,
          }),
          h('div', { className: 'flex-1 text-xs text-slate-200 leading-relaxed' }, t.message),
          h(
            'button',
            { onClick: () => onDismiss(t.id), className: 'text-slate-400 hover:text-white' },
            h(Icon, { name: 'X', className: 'w-3.5 h-3.5' })
          )
        )
      )
    );
  }

  function SecurePdfModal({ docInfo, onClose }) {
    if (!docInfo) return null;
    return h(
      'div',
      { className: 'fixed inset-0 z-[65] flex items-center justify-center p-4', style: { background: 'rgba(2, 6, 23, 0.82)', backdropFilter: 'blur(6px)' } },
      h(
        'div',
        { className: 'vs-card vs-animate-modal w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden' },
        h(
          'div',
          { className: 'px-5 py-3.5 flex items-center justify-between border-b', style: { borderColor: 'rgba(148, 163, 184, 0.14)' } },
          h(
            'div',
            { className: 'min-w-0' },
            h('div', { className: 'text-sm font-semibold text-white truncate' }, docInfo.file_name),
            h('div', { className: 'text-[11px] font-mono text-slate-400 truncate' }, `Short-lived encrypted ticket · SHA-256: ${(docInfo.sha256 || '').slice(0, 16)}...`)
          ),
          h(
            'div',
            { className: 'flex items-center gap-2' },
            h(
              'a',
              {
                href: docInfo.download_url,
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'vs-btn-secondary text-xs',
              },
              h(Icon, { name: 'Download', className: 'w-3.5 h-3.5' }),
              'Open PDF'
            ),
            h(
              'button',
              { onClick: onClose, className: 'vs-btn-secondary text-xs' },
              h(Icon, { name: 'X', className: 'w-3.5 h-3.5' }),
              'Close'
            )
          )
        ),
        h('iframe', {
          src: docInfo.download_url,
          title: docInfo.file_name,
          className: 'w-full flex-1 bg-white',
          style: { minHeight: '68vh', border: 'none' },
        })
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Auth Gate (Zero Secret/OTP Exposure)                               */
  /* ------------------------------------------------------------------ */

  function AuthScreen({ onAuthenticated, onToast }) {
    const [demoAccounts, setDemoAccounts] = useState([]);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [challenge, setChallenge] = useState(null);
    const [totpCode, setTotpCode] = useState('');
    const [backendOffline, setBackendOffline] = useState(false);

    useEffect(() => {
      API.apiFetch('/api/auth/demo-accounts')
        .then((res) => {
          if (res && res.demo_mode && Array.isArray(res.accounts)) {
            setDemoAccounts(res.accounts);
          }
        })
        .catch(() => setBackendOffline(true));
    }, []);

    async function handlePasswordLogin(e) {
      e.preventDefault();
      setError('');
      setLoading(true);
      try {
        const res = await API.apiFetch('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        setChallenge(res);
        setTotpCode('');
      } catch (err) {
        setError(err.message || 'Authentication failed.');
      } finally {
        setLoading(false);
      }
    }

    async function handleVerifyMfa(e) {
      e.preventDefault();
      setError('');
      setLoading(true);
      try {
        const res = await API.apiFetch('/api/auth/mfa/verify', {
          method: 'POST',
          body: { challenge_token: challenge.challenge_token, code: totpCode },
        });
        API.setToken(res.access_token);
        onToast(`Signed in as ${res.user.full_name} (${roleLabel(res.user.role)}).`);
        onAuthenticated(res.user, res.access_token);
      } catch (err) {
        setError(err.message || 'Invalid 6-digit MFA code.');
      } finally {
        setLoading(false);
      }
    }

    return h(
      'div',
      { className: 'min-h-screen flex vs-cyber-bg' },
      // Left Enterprise Security Brand Panel
      h(
        'div',
        { className: 'hidden lg:flex w-[44%] p-10 flex-col justify-between border-r', style: { borderColor: 'rgba(148, 163, 184, 0.14)', background: 'rgba(6, 11, 22, 0.72)' } },
        h(
          'div',
          null,
          h(
            'div',
            { className: 'flex items-center gap-3' },
            h('div', { className: 'w-10 h-10 rounded-xl flex items-center justify-center', style: { background: 'linear-gradient(135deg, rgba(37,99,235,0.28), rgba(20,184,166,0.24))', border: '1px solid rgba(56,189,248,0.35)' } },
              h(Icon, { name: 'ShieldCheck', className: 'w-5 h-5 text-blue-300' })
            ),
            h(
              'div',
              null,
              h('div', { className: 'text-lg font-bold text-white tracking-tight' }, 'VendorShield'),
              h('div', { className: 'text-[10px] font-mono uppercase tracking-widest text-blue-300' }, 'Zero-Trust Cyber Passport · GIFT IFSC')
            )
          ),
          h('h1', { className: 'mt-12 text-3xl font-bold text-white tracking-tight leading-tight' }, 'Continuous Vendor Assurance & Zero-Trust Access Control'),
          h('p', { className: 'mt-4 text-sm text-slate-300 leading-relaxed max-w-md' }, 'Cryptographically verified compliance passports, time-bound consent grants, Fernet-encrypted evidence vault, and immutable audit logging.'),
          h(
            'div',
            { className: 'mt-8 space-y-3 text-xs text-slate-300' },
            [
              { icon: 'Lock', text: 'Default-deny RBAC/ABAC & strict cross-organization isolation' },
              { icon: 'KeyRound', text: 'PBKDF2-SHA256 credentials + RFC 6238 TOTP MFA enforcement' },
              { icon: 'FileCheck', text: 'Server-side Fernet PDF encryption & 120-second download tickets' },
              { icon: 'History', text: 'Database-enforced append-only audit trail for every ALLOW & DENY' },
            ].map((f) =>
              h(
                'div',
                { key: f.text, className: 'flex items-start gap-2.5' },
                h(Icon, { name: f.icon, className: 'w-4 h-4 shrink-0 mt-0.5', style: { color: '#2dd4bf' } }),
                h('span', null, f.text)
              )
            )
          )
        ),
        h(
          'div',
          { className: 'pt-6 border-t flex items-center justify-between text-[11px] text-slate-400', style: { borderColor: 'rgba(148, 163, 184, 0.14)' } },
          h('span', null, 'VendorShield Security Platform v2.0'),
          h('span', { className: 'vs-pill vs-pill-teal' }, 'Zero-Trust Enforced')
        )
      ),
      // Right Auth Card
      h(
        'div',
        { className: 'flex-1 flex items-center justify-center p-6 sm:p-10' },
        h(
          'div',
          { className: 'w-full max-w-lg space-y-6', style: { maxWidth: '540px' } },
          backendOffline &&
            h(
              'div',
              { className: 'vs-card p-4 text-xs text-amber-300', style: { borderColor: 'rgba(245, 158, 11, 0.4)' } },
              'Backend API unreachable. Ensure FastAPI is running.'
            ),
          !challenge
            ? h(
                'div',
                { className: 'vs-card p-7 space-y-5' },
                h(
                  'div',
                  null,
                  h('span', { className: 'vs-pill vs-pill-blue' }, 'Step 1 of 2 · Credentials'),
                  h('h2', { className: 'text-xl font-bold text-white mt-2.5 tracking-tight' }, 'Sign in to VendorShield'),
                  h('p', { className: 'text-xs text-slate-400 mt-1' }, 'Enter your work email and password, followed by your 6-digit TOTP authenticator code.')
                ),
                error && h('div', { className: 'rounded-lg px-3 py-2 text-xs text-rose-300', style: { background: 'rgba(244,63,94,0.14)', border: '1px solid rgba(244,63,94,0.35)' } }, error),
                h(
                  'form',
                  { onSubmit: handlePasswordLogin, className: 'space-y-4' },
                  h(
                    'div',
                    null,
                    h('label', { className: 'text-xs font-semibold text-slate-300 block mb-1.5' }, 'Work Email'),
                    h('input', {
                      type: 'email',
                      required: true,
                      placeholder: 'name@organization.com',
                      value: email,
                      onChange: (e) => setEmail(e.target.value),
                      className: 'vs-input',
                    })
                  ),
                  h(
                    'div',
                    null,
                    h('label', { className: 'text-xs font-semibold text-slate-300 block mb-1.5' }, 'Password'),
                    h('input', {
                      type: 'password',
                      required: true,
                      placeholder: '••••••••••••',
                      value: password,
                      onChange: (e) => setPassword(e.target.value),
                      className: 'vs-input',
                    })
                  ),
                  h(
                    'button',
                    { type: 'submit', disabled: loading, className: 'vs-btn-primary w-full py-2.5' },
                    loading ? 'Verifying Credentials...' : 'Continue to MFA Verification'
                  )
                ),
                // Preview-only directory (no passwords or TOTP secrets exposed)
                demoAccounts.length > 0 &&
                  h(
                    'div',
                    { className: 'pt-5 border-t space-y-3', style: { borderColor: 'rgba(148, 163, 184, 0.16)' } },
                    h('div', { className: 'flex items-center justify-between gap-2' },
                      h('span', { className: 'text-[11px] font-semibold uppercase tracking-wider text-slate-300' }, 'Preview Role Directory'),
                      h('span', { className: 'text-[11px] text-slate-400' }, 'Click a persona to fill email')
                    ),
                    h(
                      'div',
                      { className: 'grid grid-cols-1 sm:grid-cols-2 gap-3' },
                      demoAccounts.map((acc) => {
                        const initials = (acc.full_name || 'VS').split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
                        const isSelected = email === acc.email;
                        return h(
                          'button',
                          {
                            key: acc.email,
                            type: 'button',
                            'data-selected': isSelected ? 'true' : 'false',
                            onClick: () => { setEmail(acc.email); setError(''); },
                            className: 'vs-role-card',
                          },
                          h('div', { className: 'vs-role-avatar' }, initials),
                          h('div', { className: 'min-w-0 flex-1 space-y-0.5' },
                            h('div', { className: 'text-[10px] font-mono uppercase tracking-wider text-blue-300' }, roleLabel(acc.role)),
                            h('div', { className: 'text-xs font-semibold text-white truncate' }, acc.full_name),
                            h('div', { className: 'text-[11px] text-slate-400 truncate' }, acc.email)
                          )
                        );
                      })
                    )
                  )
              )
            : h(
                'div',
                { className: 'vs-card p-7 space-y-5' },
                h(
                  'div',
                  null,
                  h('span', { className: 'vs-pill vs-pill-teal' }, 'Step 2 of 2 · RFC 6238 TOTP MFA'),
                  h('h2', { className: 'text-xl font-bold text-white mt-2.5 tracking-tight' }, 'Two-Factor Verification'),
                  h('p', { className: 'text-xs text-slate-400 mt-1' }, `Enter the 6-digit code from your authenticator app for ${challenge.user_preview.email}.`)
                ),
                error && h('div', { className: 'rounded-lg px-3 py-2 text-xs text-rose-300', style: { background: 'rgba(244,63,94,0.14)', border: '1px solid rgba(244,63,94,0.35)' } }, error),
                h(
                  'form',
                  { onSubmit: handleVerifyMfa, className: 'space-y-4' },
                  h('input', {
                    type: 'text',
                    inputMode: 'numeric',
                    maxLength: 6,
                    autoFocus: true,
                    placeholder: '000000',
                    value: totpCode,
                    onChange: (e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6)),
                    className: 'vs-input text-center font-mono text-2xl tracking-widest py-3',
                  }),
                  challenge.demo_current_totp &&
                    h(
                      'div',
                      { className: 'vs-subcard p-3.5 flex items-center justify-between gap-2 text-xs', style: { borderColor: 'rgba(245, 158, 11, 0.35)' } },
                      h('span', { className: 'text-amber-300 font-medium' }, 'Preview Demo Mode · Live TOTP Helper'),
                      h(
                        'button',
                        {
                          type: 'button',
                          onClick: () => setTotpCode(challenge.demo_current_totp),
                          className: 'vs-btn-secondary text-xs',
                        },
                        'Reveal & Fill Live Code'
                      )
                    ),
                  h(
                    'div',
                    { className: 'flex gap-2.5' },
                    h(
                      'button',
                      {
                        type: 'button',
                        onClick: () => { setChallenge(null); setError(''); },
                        className: 'vs-btn-secondary',
                      },
                      'Back'
                    ),
                    h(
                      'button',
                      {
                        type: 'submit',
                        disabled: loading || totpCode.length !== 6,
                        className: 'vs-btn-primary flex-1',
                      },
                      loading ? 'Verifying...' : 'Verify MFA & Enter Workspace'
                    )
                  )
                )
              )
        )
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Main Enterprise Dashboard Application                              */
  /* ------------------------------------------------------------------ */

  const NAV_SECTIONS = [
    { id: 'overview', label: 'Executive Overview', icon: 'Activity' },
    { id: 'analytics', label: 'Security Analytics', icon: 'BarChart3' },
    { id: 'vendors', label: 'Vendor Management', icon: 'Building2' },
    { id: 'compliance', label: 'Compliance Centre', icon: 'ShieldCheck' },
    { id: 'vault', label: 'Document Vault', icon: 'FileLock2' },
    { id: 'access', label: 'Access Management', icon: 'KeyRound' },
    { id: 'audit', label: 'Audit Trail', icon: 'History' },
    { id: 'ai', label: 'AI Security Assistant', icon: 'Sparkles' },
    { id: 'notifications', label: 'Notifications', icon: 'Bell' },
    { id: 'settings', label: 'Account & Settings', icon: 'Settings' },
  ];

  function VendorShieldApp() {
    const [user, setUser] = useState(null);
    const [orgInfo, setOrgInfo] = useState(null);
    const [instInfo, setInstInfo] = useState(null);
    const [booting, setBooting] = useState(true);
    const [activeSection, setActiveSection] = useState('overview');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    // Core backend data states
    const [metrics, setMetrics] = useState(null);
    const [organizations, setOrganizations] = useState([]);
    const [passport, setPassport] = useState(null);
    const [selectedOrgId, setSelectedOrgId] = useState('');
    const [reviewerQueue, setReviewerQueue] = useState([]);
    const [requests, setRequests] = useState([]);
    const [grants, setGrants] = useState([]);
    const [auditEvents, setAuditEvents] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [adminOverview, setAdminOverview] = useState(null);

    // UI states
    const [loadingData, setLoadingData] = useState(false);
    const [dataError, setDataError] = useState('');
    const [wsStatus, setWsStatus] = useState('connecting');
    const [toasts, setToasts] = useState([]);
    const [pdfModal, setPdfModal] = useState(null);

    // Filters & forms
    const [vendorSearch, setVendorSearch] = useState('');
    const [vendorStatusFilter, setVendorStatusFilter] = useState('all');
    const [vaultSearch, setVaultSearch] = useState('');
    const [auditSearch, setAuditSearch] = useState('');
    const [auditOutcome, setAuditOutcome] = useState('ALL');
    const [auditDateRange, setAuditDateRange] = useState('all');

    // Interactive action forms
    const [newOrgForm, setNewOrgForm] = useState({ name: '', category: 'FinTech / Cloud SaaS', location: 'GIFT City, India', cin: 'U72900GJ2026PTC000001', cloud_region: 'AWS ap-south-1 (Mumbai)' });
    const [reqForm, setReqForm] = useState({ org_id: '', purpose: '', scope: 'read_only', duration_days: 90 });
    const [uploadCtrlId, setUploadCtrlId] = useState('IFSCA-AC-01');
    const [uploadNote, setUploadNote] = useState('');
    const [uploading, setUploading] = useState(false);

    // AI Assistant state
    const [aiText, setAiText] = useState('');
    const [aiDocId, setAiDocId] = useState('');
    const [aiResult, setAiResult] = useState(null);
    const [aiLoading, setAiLoading] = useState(false);

    const addToast = useCallback((message, tone = 'info') => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    }, []);

    const refreshAll = useCallback(async (u, targetOrgOverride) => {
      if (!u) return;
      setLoadingData(true);
      setDataError('');
      try {
        const calls = [
          API.apiFetch('/api/metrics/live').then(setMetrics),
          API.apiFetch('/api/organizations').then((r) => {
            const list = r.organizations || [];
            setOrganizations(list);
            if (!reqForm.org_id && list.length) {
              setReqForm((f) => ({ ...f, org_id: list[0].id }));
            }
          }),
          API.apiFetch('/api/access-requests').then((r) => setRequests(r.requests || [])),
          API.apiFetch('/api/access-grants').then((r) => setGrants(r.grants || [])),
          API.apiFetch('/api/audit?limit=120').then((r) => setAuditEvents(r.events || [])),
          API.apiFetch('/api/notifications').then((r) => setNotifications(r.notifications || [])),
        ];

        const oid = targetOrgOverride || selectedOrgId || u.org_id;
        if (u.role === 'org_admin' && u.org_id) {
          calls.push(API.apiFetch(`/api/organizations/${u.org_id}/passport`).then(setPassport).catch(() => setPassport(null)));
        } else if ((u.role === 'bank_user' || u.role === 'admin') && oid) {
          calls.push(API.apiFetch(`/api/organizations/${oid}/passport`).then(setPassport).catch(() => setPassport(null)));
        }

        if (u.role === 'reviewer' || u.role === 'admin') {
          calls.push(API.apiFetch('/api/reviewer/queue').then((r) => setReviewerQueue(r.documents || [])));
        }
        if (u.role === 'admin') {
          calls.push(API.apiFetch('/api/admin/overview').then(setAdminOverview));
        }

        await Promise.all(calls);
      } catch (err) {
        setDataError(err.message || 'Failed to load workspace data.');
      } finally {
        setLoadingData(false);
      }
    }, [selectedOrgId, reqForm.org_id]);

    // Boot session check
    useEffect(() => {
      const tok = API.getToken();
      if (!tok) {
        setBooting(false);
        return;
      }
      API.apiFetch('/api/auth/me')
        .then((me) => {
          setUser(me.user);
          setOrgInfo(me.organization);
          setInstInfo(me.institution);
          if (me.user.org_id) setSelectedOrgId(me.user.org_id);
          return refreshAll(me.user, me.user.org_id);
        })
        .catch(() => {
          API.setToken('');
          setUser(null);
        })
        .finally(() => setBooting(false));
    }, []);

    // WebSocket / Live Sync polling
    useEffect(() => {
      const tok = API.getToken();
      if (!user || !tok) return;
      const stop = API.connectEvents(tok, {
        onStatus: (st) => setWsStatus(st),
        onEvent: (msg) => {
          if (msg.type && msg.type !== 'ws.connected') {
            refreshAll(user);
          }
        },
        onPoll: () => refreshAll(user),
      });
      return stop;
    }, [user, refreshAll]);

    async function handleLogout() {
      try {
        await API.apiFetch('/api/auth/logout', { method: 'POST' });
      } catch {
        // ignore
      }
      API.setToken('');
      setUser(null);
      setPassport(null);
      setActiveSection('overview');
    }

    async function openSecurePdf(doc) {
      try {
        const res = await API.apiFetch(`/api/documents/${doc.id}/ticket`, { method: 'POST' });
        setPdfModal({ ...doc, download_url: res.download_url });
      } catch (err) {
        addToast(err.message || 'Failed to issue document ticket.', 'error');
      }
    }

    async function handleUploadPdf(orgId, controlId, fileObj, useMock) {
      setUploading(true);
      try {
        let body;
        if (useMock) {
          body = {
            file_name: `${controlId}_Compliance_Evidence_2026.pdf`,
            use_mock_pdf: true,
            summary_note: uploadNote || 'Synthetic verification artifact queued for human review.',
          };
        } else {
          const buf = await fileObj.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let bin = '';
          bytes.forEach((b) => { bin += String.fromCharCode(b); });
          body = {
            file_name: fileObj.name,
            content_base64: btoa(bin),
            use_mock_pdf: false,
            summary_note: uploadNote,
          };
        }
        const res = await API.apiFetch(`/api/organizations/${orgId}/controls/${controlId}/documents`, {
          method: 'POST',
          body,
        });
        addToast(res.message || 'Document encrypted and queued for review.');
        setUploadNote('');
        await refreshAll(user, orgId);
      } catch (err) {
        addToast(err.message || 'Upload failed.', 'error');
      } finally {
        setUploading(false);
      }
    }

    async function handleDecideRequest(reqId, decision, scope, days) {
      try {
        await API.apiFetch(`/api/access-requests/${reqId}/decide`, {
          method: 'POST',
          body: { decision, scope, duration_days: days, note: `Decided via Access Management` },
        });
        addToast(`Access request ${decision === 'approve' ? 'approved' : 'rejected'}.`);
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Request decision failed.', 'error');
      }
    }

    async function handleRevokeGrant(grantId) {
      try {
        await API.apiFetch(`/api/access-grants/${grantId}/revoke`, { method: 'POST' });
        addToast('Access grant revoked immediately.');
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Revocation failed.', 'error');
      }
    }

    async function handleCreateRequest(e) {
      e.preventDefault();
      try {
        await API.apiFetch('/api/access-requests', {
          method: 'POST',
          body: { ...reqForm, duration_days: Number(reqForm.duration_days || 90) },
        });
        addToast('Access request submitted to vendor.');
        setReqForm((f) => ({ ...f, purpose: '' }));
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Failed to submit access request.', 'error');
      }
    }

    async function handleReviewDecision(docId, decision) {
      try {
        await API.apiFetch(`/api/reviewer/documents/${docId}/decision`, {
          method: 'POST',
          body: { decision, comment: decision === 'approve' ? 'Verified by Compliance Reviewer.' : 'Insufficient evidence; please resubmit.' },
        });
        addToast(`Document ${decision === 'approve' ? 'approved' : 'rejected'}.`);
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Review decision failed.', 'error');
      }
    }

    async function handleCreateOrg(e) {
      e.preventDefault();
      try {
        const res = await API.apiFetch('/api/admin/organizations', {
          method: 'POST',
          body: newOrgForm,
        });
        addToast(`Registered ${res.name} (${res.passport_id}).`);
        setNewOrgForm({ name: '', category: 'FinTech / Cloud SaaS', location: 'GIFT City, India', cin: 'U72900GJ2026PTC000001', cloud_region: 'AWS ap-south-1 (Mumbai)' });
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Failed to register organization.', 'error');
      }
    }

    async function handleToggleUser(uid) {
      try {
        await API.apiFetch(`/api/admin/users/${uid}/toggle`, { method: 'POST' });
        addToast('User status updated.');
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Failed to toggle user.', 'error');
      }
    }

    async function handleRevokeSession(sid) {
      try {
        await API.apiFetch(`/api/admin/sessions/${sid}/revoke`, { method: 'POST' });
        addToast('Session revoked.');
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Failed to revoke session.', 'error');
      }
    }

    async function handleMarkNotifRead(nid) {
      try {
        await API.apiFetch(`/api/notifications/${nid}/read`, { method: 'POST' });
        setNotifications((prev) => prev.map((n) => (n.id === nid ? { ...n, is_read: true } : n)));
      } catch {
        // ignore
      }
    }

    async function handleAiAnalyze(e) {
      e.preventDefault();
      setAiLoading(true);
      try {
        const res = await API.apiFetch('/api/ai/analyze', {
          method: 'POST',
          body: {
            org_id: selectedOrgId || user.org_id || (organizations[0] && organizations[0].id) || 'org-finpay',
            document_id: aiDocId || null,
            policy_text: aiText,
            source_name: aiDocId ? 'Encrypted Vault Document' : 'Submitted Policy Excerpt',
          },
        });
        setAiResult(res);
      } catch (err) {
        addToast(err.message || 'AI analysis failed.', 'error');
      } finally {
        setAiLoading(false);
      }
    }

    // Derived collections (MUST be called before any early returns to satisfy React Rules of Hooks)
    const unreadNotifs = notifications.filter((n) => !n.is_read).length;
    const vaultDocuments = useMemo(() => {
      if (reviewerQueue.length) return reviewerQueue;
      if (!passport || !passport.controls) return [];
      const docs = [];
      passport.controls.forEach((c) => {
        (c.documents || []).forEach((d) => docs.push({ ...d, control_title: c.title, ifsca_clause: c.ifsca_clause }));
      });
      return docs;
    }, [reviewerQueue, passport]);

    const filteredOrgs = useMemo(() => {
      return organizations.filter((o) => {
        const matchSearch = !vendorSearch || `${o.name} ${o.passport_id} ${o.category} ${o.location}`.toLowerCase().includes(vendorSearch.toLowerCase());
        const matchStatus = vendorStatusFilter === 'all' || String(o.verification_status).toLowerCase() === vendorStatusFilter;
        return matchSearch && matchStatus;
      });
    }, [organizations, vendorSearch, vendorStatusFilter]);

    const filteredVaultDocs = useMemo(() => {
      return vaultDocuments.filter((d) =>
        !vaultSearch || `${d.file_name} ${d.control_id} ${d.control_title || ''} ${d.review_status}`.toLowerCase().includes(vaultSearch.toLowerCase())
      );
    }, [vaultDocuments, vaultSearch]);

    const filteredAudit = useMemo(() => {
      const nowMs = Date.now();
      return auditEvents.filter((ev) => {
        const matchSearch = !auditSearch || `${ev.action} ${ev.user_email || ''} ${ev.resource} ${ev.details}`.toLowerCase().includes(auditSearch.toLowerCase());
        const matchOutcome = auditOutcome === 'ALL' || ev.outcome === auditOutcome;
        let matchDate = true;
        if (auditDateRange !== 'all' && ev.created_at) {
          const ageDays = (nowMs - new Date(ev.created_at).getTime()) / (1000 * 60 * 60 * 24);
          if (auditDateRange === '1d') matchDate = ageDays <= 1;
          if (auditDateRange === '7d') matchDate = ageDays <= 7;
        }
        return matchSearch && matchOutcome && matchDate;
      });
    }, [auditEvents, auditSearch, auditOutcome, auditDateRange]);

    const counts = (metrics && metrics.counts) || {};

    if (booting) {
      return h(
        'div',
        { className: 'min-h-screen vs-cyber-bg flex items-center justify-center' },
        h('div', { className: 'vs-card p-6 text-sm text-slate-300' }, 'Initializing VendorShield Zero-Trust Workspace...')
      );
    }

    if (!user) {
      return h(
        React.Fragment,
        null,
        h(AuthScreen, {
          onAuthenticated: async (u) => {
            setUser(u);
            setActiveSection('overview');
            if (u.org_id) setSelectedOrgId(u.org_id);
            const me = await API.apiFetch('/api/auth/me').catch(() => null);
            if (me) {
              setOrgInfo(me.organization);
              setInstInfo(me.institution);
            }
            await refreshAll(u, u.org_id);
          },
          onToast: addToast,
        }),
        h(ToastStack, { toasts, onDismiss: (id) => setToasts((p) => p.filter((t) => t.id !== id)) })
      );
    }

    /* ---------------------------------------------------------------- */
    /* Section Renderers (All 10 Enterprise Sections)                   */
    /* ---------------------------------------------------------------- */

    function renderOverview() {
      const kpis = user.role === 'org_admin'
        ? [
            { label: 'Compliance Score', value: passport ? `${passport.score.total_score}/100` : '—', sub: `${passport ? passport.score.approved_count : 0} controls verified`, pill: 'vs-pill-teal' },
            { label: 'Pending Reviews', value: counts.pending_reviews ?? 0, sub: 'Awaiting human assurance', pill: 'vs-pill-amber' },
            { label: 'Active Consent Grants', value: counts.active_grants ?? 0, sub: 'Institutions with access', pill: 'vs-pill-blue' },
            { label: 'Pending Requests', value: counts.pending_requests ?? 0, sub: 'Incoming access requests', pill: 'vs-pill-slate' },
          ]
        : [
            { label: 'Monitored Vendors', value: counts.total_orgs ?? organizations.length, sub: `${counts.verified_orgs ?? 0} verified passports`, pill: 'vs-pill-teal' },
            { label: 'Active Grants', value: counts.active_grants ?? grants.filter((g) => g.status === 'active').length, sub: 'Time-bound permissions', pill: 'vs-pill-blue' },
            { label: 'Pending Reviews', value: counts.pending_reviews ?? 0, sub: 'Documents in queue', pill: 'vs-pill-amber' },
            { label: 'Security Alerts', value: counts.security_alerts ?? 0, sub: 'DENY / critical events', pill: 'vs-pill-rose' },
          ];

      return h(
        'div',
        { className: 'space-y-6 vs-animate-fade' },
        // Hero Banner
        h(
          'div',
          { className: 'vs-hero-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-6' },
          h(
            'div',
            { className: 'space-y-2' },
            h('div', { className: 'flex items-center gap-2 flex-wrap' },
              h('span', { className: 'vs-pill vs-pill-teal' }, roleLabel(user.role)),
              h('span', { className: 'vs-pill vs-pill-blue' }, wsStatus === 'live' ? 'Live WebSocket Sync' : 'Live Sync Polling (3s)')
            ),
            h('h2', { className: 'text-2xl font-bold text-white tracking-tight' }, `Welcome back, ${user.full_name}`),
            h('p', { className: 'text-xs text-slate-300 max-w-2xl leading-relaxed' },
              orgInfo
                ? `${orgInfo.name} · Cyber Passport ${orgInfo.passport_id} · ${orgInfo.cloud_region}`
                : instInfo
                  ? `${instInfo.name} · ${instInfo.license} · ${instInfo.location}`
                  : 'Platform-wide Zero-Trust Assurance, Consent Governance & Immutable Audit Control Plane.'
            )
          ),
          passport && passport.score
            ? h(ScoreRing, { score: passport.score.total_score, max: passport.score.total_weight || 100 })
            : h(
                'div',
                { className: 'flex flex-wrap gap-2.5' },
                h('button', { onClick: () => setActiveSection('compliance'), className: 'vs-btn-primary' }, 'Open Compliance Centre'),
                h('button', { onClick: () => setActiveSection('audit'), className: 'vs-btn-secondary' }, 'Inspect Audit Trail')
              )
        ),
        // KPI Grid
        h(
          'div',
          { className: 'vs-grid-kpi' },
          kpis.map((k) =>
            h(
              'div',
              { key: k.label, className: 'vs-card vs-card-hover p-5 space-y-2' },
              h('div', { className: 'text-xs font-medium text-slate-400' }, k.label),
              h('div', { className: 'text-2xl font-bold tabular-nums text-white' }, k.value),
              h('span', { className: k.pill }, k.sub)
            )
          )
        ),
        // Analytics + Recent Events Split
        h(
          'div',
          { className: 'vs-grid-2' },
          h(
            'div',
            { className: 'vs-card p-5 space-y-4' },
            h('div', { className: 'flex items-center justify-between' },
              h('h3', { className: 'text-sm font-semibold text-white' }, 'Audit Event Distribution'),
              h('button', { onClick: () => setActiveSection('analytics'), className: 'text-xs text-blue-300 hover:underline' }, 'View Analytics →')
            ),
            h(AuditOutcomeChart, { events: auditEvents })
          ),
          h(
            'div',
            { className: 'vs-card p-5 space-y-3' },
            h('div', { className: 'flex items-center justify-between' },
              h('h3', { className: 'text-sm font-semibold text-white' }, 'Recent Security Events'),
              h('button', { onClick: () => setActiveSection('audit'), className: 'text-xs text-blue-300 hover:underline' }, 'Full Audit Trail →')
            ),
            auditEvents.length === 0
              ? h('div', { className: 'text-xs text-slate-400 py-6 text-center' }, 'No audit events recorded yet.')
              : h(
                  'div',
                  { className: 'space-y-2' },
                  auditEvents.slice(0, 5).map((ev) =>
                    h(
                      'div',
                      { key: ev.event_id, className: 'vs-subcard p-3 flex items-start justify-between gap-3' },
                      h('div', { className: 'min-w-0' },
                        h('div', { className: 'text-xs font-semibold text-white truncate' }, ev.action),
                        h('div', { className: 'text-[11px] text-slate-400 truncate' }, ev.details || ev.resource)
                      ),
                      h(StatusBadge, { status: ev.outcome })
                    )
                  )
                )
          )
        )
      );
    }

    function renderAnalytics() {
      return h(
        'div',
        { className: 'space-y-6 vs-animate-fade' },
        h(
          'div',
          { className: 'vs-grid-2' },
          h(
            'div',
            { className: 'vs-card p-6 space-y-4' },
            h('div', null,
              h('h3', { className: 'text-sm font-semibold text-white' }, 'IFSCA Domain Posture'),
              h('p', { className: 'text-xs text-slate-400 mt-0.5' }, 'Real-time earned vs. weighted points across all 8 regulatory control domains.')
            ),
            h(DomainBarChart, { controls: passport ? passport.controls : [] })
          ),
          h(
            'div',
            { className: 'vs-card p-6 space-y-4' },
            h('div', null,
              h('h3', { className: 'text-sm font-semibold text-white' }, 'Zero-Trust Access & Audit Telemetry'),
              h('p', { className: 'text-xs text-slate-400 mt-0.5' }, `Aggregated from ${auditEvents.length} immutable audit log entries.`)
            ),
            h(AuditOutcomeChart, { events: auditEvents }),
            h(
              'div',
              { className: 'pt-3 border-t grid grid-cols-2 gap-3 text-xs', style: { borderColor: 'rgba(148, 163, 184, 0.14)' } },
              h('div', { className: 'vs-subcard p-3' },
                h('div', { className: 'text-slate-400' }, 'Active Grants'),
                h('div', { className: 'text-lg font-bold text-white mt-0.5' }, grants.filter((g) => g.status === 'active').length)
              ),
              h('div', { className: 'vs-subcard p-3' },
                h('div', { className: 'text-slate-400' }, 'Vault Artifacts'),
                h('div', { className: 'text-lg font-bold text-white mt-0.5' }, vaultDocuments.length)
              )
            )
          )
        )
      );
    }

    function renderVendors() {
      return h(
        'div',
        { className: 'space-y-5 vs-animate-fade' },
        h(
          'div',
          { className: 'vs-card p-4 flex flex-col sm:flex-row gap-3 items-center justify-between' },
          h('input', {
            type: 'search',
            placeholder: 'Search vendors by name, passport ID, category, or region...',
            value: vendorSearch,
            onChange: (e) => setVendorSearch(e.target.value),
            className: 'vs-input sm:max-w-md',
          }),
          h(
            'select',
            { value: vendorStatusFilter, onChange: (e) => setVendorStatusFilter(e.target.value), className: 'vs-select sm:w-48' },
            h('option', { value: 'all' }, 'All Statuses'),
            h('option', { value: 'verified' }, 'Verified'),
            h('option', { value: 'conditional' }, 'Conditional'),
            h('option', { value: 'pending_review' }, 'Pending Review')
          )
        ),
        user.role === 'admin' &&
          h(
            'form',
            { onSubmit: handleCreateOrg, className: 'vs-card p-5 space-y-3' },
            h('h3', { className: 'text-sm font-semibold text-white' }, 'Register New Vendor Organization'),
            h(
              'div',
              { className: 'grid grid-cols-1 sm:grid-cols-3 gap-3' },
              h('input', { required: true, placeholder: 'Organization Name', value: newOrgForm.name, onChange: (e) => setNewOrgForm({ ...newOrgForm, name: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, placeholder: 'Category', value: newOrgForm.category, onChange: (e) => setNewOrgForm({ ...newOrgForm, category: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, placeholder: 'Cloud Region', value: newOrgForm.cloud_region, onChange: (e) => setNewOrgForm({ ...newOrgForm, cloud_region: e.target.value }), className: 'vs-input' })
            ),
            h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Register Organization')
          ),
        filteredOrgs.length === 0
          ? h('div', { className: 'vs-card p-10 text-center text-sm text-slate-400' }, 'No vendor organizations match your current filter.')
          : h(
              'div',
              { className: 'vs-grid-3' },
              filteredOrgs.map((o) =>
                h(
                  'div',
                  { key: o.id, className: 'vs-card vs-card-hover p-5 flex flex-col justify-between gap-4' },
                  h(
                    'div',
                    { className: 'space-y-2' },
                    h('div', { className: 'flex items-start justify-between gap-2' },
                      h('div', null,
                        h('div', { className: 'text-sm font-bold text-white' }, o.name),
                        h('div', { className: 'text-[11px] font-mono text-blue-300 mt-0.5' }, o.passport_id)
                      ),
                      h(StatusBadge, { status: o.verification_status })
                    ),
                    h('div', { className: 'text-xs text-slate-400' }, o.category),
                    h('div', { className: 'text-[11px] text-slate-400' }, `${o.location} · ${o.cloud_region}`)
                  ),
                  h(
                    'div',
                    { className: 'pt-3 border-t flex items-center justify-between gap-2', style: { borderColor: 'rgba(148, 163, 184, 0.14)' } },
                    o.score !== null && o.score !== undefined
                      ? h('span', { className: 'text-xs font-mono text-emerald-300 font-semibold' }, `Score: ${o.score}/100`)
                      : h('span', { className: 'text-xs text-slate-400' }, o.access_status || 'Consent Required'),
                    h(
                      'button',
                      {
                        onClick: async () => {
                          setSelectedOrgId(o.id);
                          await refreshAll(user, o.id);
                          setActiveSection(o.access_status === 'No Access' && user.role === 'bank_user' ? 'access' : 'compliance');
                        },
                        className: 'vs-btn-secondary text-xs',
                      },
                      o.access_status === 'No Access' && user.role === 'bank_user' ? 'Request Access' : 'Inspect Passport'
                    )
                  )
                )
              )
            )
      );
    }

    function renderCompliance() {
      if (user.role === 'reviewer') {
        return h(
          'div',
          { className: 'vs-card overflow-hidden vs-animate-fade' },
          h('div', { className: 'p-5 border-b flex items-center justify-between', style: { borderColor: 'rgba(148, 163, 184, 0.14)' } },
            h('div', null,
              h('h3', { className: 'text-sm font-semibold text-white' }, 'Assurance Review Queue'),
              h('p', { className: 'text-xs text-slate-400 mt-0.5' }, 'Human compliance verification required before any score or passport control is approved.')
            ),
            h('span', { className: 'vs-pill vs-pill-amber' }, `${reviewerQueue.filter((d) => d.review_status === 'Pending').length} Pending`)
          ),
          h(
            'div',
            { className: 'overflow-x-auto' },
            h(
              'table',
              { className: 'vs-table' },
              h('thead', null, h('tr', null, h('th', null, 'Organization'), h('th', null, 'Control'), h('th', null, 'Artifact'), h('th', null, 'Status'), h('th', null, 'Actions'))),
              h(
                'tbody',
                null,
                reviewerQueue.map((d) =>
                  h(
                    'tr',
                    { key: d.id },
                    h('td', null, h('div', { className: 'font-semibold text-white' }, d.org_name), h('div', { className: 'text-[11px] text-slate-400' }, fmtTime(d.uploaded_at))),
                    h('td', null, h('div', { className: 'font-mono text-xs text-blue-300' }, d.control_id), h('div', { className: 'text-xs text-slate-300' }, d.control_title)),
                    h('td', null, h('div', { className: 'text-xs text-white' }, d.file_name), h('div', { className: 'text-[11px] font-mono text-slate-400' }, `${fmtBytes(d.size_bytes)} · v${d.version}`)),
                    h('td', null, h(StatusBadge, { status: d.review_status })),
                    h('td', null,
                      h('div', { className: 'flex flex-wrap gap-2' },
                        h('button', { onClick: () => openSecurePdf(d), className: 'vs-btn-secondary text-xs' }, 'Preview'),
                        d.review_status === 'Pending' && h('button', { onClick: () => handleReviewDecision(d.id, 'approve'), className: 'vs-btn-primary text-xs' }, 'Approve'),
                        d.review_status === 'Pending' && h('button', { onClick: () => handleReviewDecision(d.id, 'reject'), className: 'vs-btn-danger text-xs' }, 'Reject')
                      )
                    )
                  )
                )
              )
            )
          )
        );
      }

      if (!passport) {
        return h(
          'div',
          { className: 'vs-card p-10 text-center space-y-3 vs-animate-fade' },
          h(Icon, { name: 'Lock', className: 'w-8 h-8 text-blue-300 mx-auto' }),
          h('h3', { className: 'text-base font-semibold text-white' }, 'No Consented Cyber Passport Selected'),
          h('p', { className: 'text-xs text-slate-400 max-w-md mx-auto' }, 'Select a vendor with an active consent grant in Vendor Management, or submit an access request in Access Management.'),
          h('button', { onClick: () => setActiveSection('vendors'), className: 'vs-btn-primary text-xs' }, 'Browse Vendors')
        );
      }

      return h(
        'div',
        { className: 'space-y-5 vs-animate-fade' },
        // Vendor Cyber Passport Hero Card (Printable)
        h(
          'div',
          { className: 'vs-hero-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-5' },
          h('div', { className: 'space-y-2' },
            h('div', { className: 'flex items-center gap-2 flex-wrap' },
              h('span', { className: 'vs-pill vs-pill-teal' }, 'Vendor Cyber Passport'),
              h('span', { className: 'text-[11px] font-mono text-blue-300 uppercase tracking-wider' }, passport.organization.passport_id),
              h(StatusBadge, { status: passport.organization.verification_status })
            ),
            h('h3', { className: 'text-xl font-bold text-white' }, passport.organization.name),
            h('p', { className: 'text-xs text-slate-300' }, `${passport.organization.category} · ${passport.organization.cloud_region}`),
            h('div', { className: 'grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-[11px]' },
              h('div', null, h('span', { className: 'text-slate-400 block' }, 'CIN'), h('span', { className: 'font-mono text-slate-200' }, passport.organization.cin)),
              h('div', null, h('span', { className: 'text-slate-400 block' }, 'Primary Contact'), h('span', { className: 'text-slate-200' }, passport.organization.primary_contact)),
              h('div', null, h('span', { className: 'text-slate-400 block' }, 'Location'), h('span', { className: 'text-slate-200' }, passport.organization.location)),
              h('div', null, h('span', { className: 'text-slate-400 block' }, 'Valid Until'), h('span', { className: 'text-emerald-300 font-medium' }, passport.organization.valid_until))
            )
          ),
          h('div', { className: 'flex flex-col items-center gap-3' },
            h(ScoreRing, { score: passport.score.total_score, max: passport.score.total_weight || 100 }),
            h('button', { type: 'button', onClick: () => window.print(), className: 'vs-btn-secondary text-xs' }, 'Export Cyber Passport')
          )
        ),
        // Explainable Rule-Based Risk Breakdown
        h(
          'div',
          { className: 'vs-card p-5 space-y-3' },
          h('div', { className: 'flex items-center justify-between flex-wrap gap-2' },
            h('div', null,
              h('h4', { className: 'text-sm font-semibold text-white' }, 'Explainable Risk & Score Breakdown'),
              h('p', { className: 'text-xs text-slate-400' }, 'Deterministic Rule-Based Engine: Approved = 100% weight · Self-Declared = 50% · Pending/Missing/Rejected = 0%.')
            ),
            h('span', { className: 'vs-pill vs-pill-blue' }, 'Rule-Based Scoring')
          ),
          h('div', { className: 'grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs' },
            h('div', { className: 'vs-subcard p-3' }, h('div', { className: 'text-slate-400' }, 'Verified Points'), h('div', { className: 'text-lg font-bold text-emerald-300 mt-0.5' }, `${passport.score.checked_points} pts`)),
            h('div', { className: 'vs-subcard p-3' }, h('div', { className: 'text-slate-400' }, 'Self-Declared (50%)'), h('div', { className: 'text-lg font-bold text-blue-300 mt-0.5' }, `${passport.score.self_declared_earned} pts`)),
            h('div', { className: 'vs-subcard p-3' }, h('div', { className: 'text-slate-400' }, 'Unverified Gap'), h('div', { className: 'text-lg font-bold text-amber-300 mt-0.5' }, `${passport.score.self_declared_gap + passport.score.missing_points} pts`)),
            h('div', { className: 'vs-subcard p-3' }, h('div', { className: 'text-slate-400' }, 'Pending / Missing'), h('div', { className: 'text-lg font-bold text-white mt-0.5' }, `${passport.score.pending_count} / ${passport.score.missing_count}`))
          )
        ),
        user.role === 'org_admin' &&
          h(
            'div',
            { className: 'vs-card p-5 space-y-3' },
            h('h4', { className: 'text-sm font-semibold text-white' }, 'Submit Encrypted Compliance Evidence (PDF)'),
            h(
              'div',
              { className: 'grid grid-cols-1 md:grid-cols-3 gap-3' },
              h(
                'select',
                { value: uploadCtrlId, onChange: (e) => setUploadCtrlId(e.target.value), className: 'vs-select' },
                (passport.controls || []).map((c) => h('option', { key: c.id, value: c.id }, `${c.id} · ${c.title}`))
              ),
              h('input', {
                type: 'text',
                placeholder: 'Optional reviewer note...',
                value: uploadNote,
                onChange: (e) => setUploadNote(e.target.value),
                className: 'vs-input',
              }),
              h(
                'div',
                { className: 'flex gap-2' },
                h('label', { className: 'vs-btn-primary text-xs cursor-pointer flex-1 text-center' },
                  uploading ? 'Encrypting...' : 'Upload PDF File',
                  h('input', {
                    type: 'file',
                    accept: 'application/pdf,.pdf',
                    className: 'hidden',
                    disabled: uploading,
                    onChange: (e) => {
                      const f = e.target.files && e.target.files[0];
                      if (f) handleUploadPdf(passport.organization.id, uploadCtrlId, f, false);
                      e.target.value = '';
                    },
                  })
                ),
                h('button', {
                  type: 'button',
                  disabled: uploading,
                  onClick: () => handleUploadPdf(passport.organization.id, uploadCtrlId, null, true),
                  className: 'vs-btn-secondary text-xs',
                }, 'Demo PDF')
              )
            )
          ),
        h(
          'div',
          { className: 'vs-card overflow-hidden' },
          h(
            'div',
            { className: 'overflow-x-auto' },
            h(
              'table',
              { className: 'vs-table' },
              h('thead', null, h('tr', null, h('th', null, 'Control'), h('th', null, 'Domain & Weight'), h('th', null, 'Status'), h('th', null, 'Latest Evidence'))),
              h(
                'tbody',
                null,
                (passport.controls || []).map((c) =>
                  h(
                    'tr',
                    { key: c.id },
                    h('td', null,
                      h('div', { className: 'font-mono text-xs text-blue-300' }, c.id),
                      h('div', { className: 'font-semibold text-white mt-0.5' }, c.title),
                      h('div', { className: 'text-[11px] text-slate-400 mt-0.5' }, c.ifsca_clause)
                    ),
                    h('td', null, h('div', { className: 'text-xs text-slate-200' }, c.domain), h('div', { className: 'text-[11px] font-mono text-slate-400' }, `${c.earned_points}/${c.weight} pts`)),
                    h('td', null, h(StatusBadge, { status: c.review_status })),
                    h('td', null,
                      h('div', { className: 'flex flex-wrap gap-2' },
                        c.latest_document
                          ? h('button', { onClick: () => openSecurePdf(c.latest_document), className: 'vs-btn-secondary text-xs' }, `Preview v${c.latest_document.version}`)
                          : h('span', { className: 'text-xs text-slate-500' }, 'No artifact'),
                        user.role === 'org_admin' && ['Missing', 'Rejected', 'Self-Declared'].includes(c.review_status) &&
                          h('button', {
                            onClick: () => { setUploadCtrlId(c.id); setUploadNote(`Remediation evidence for ${c.id}`); addToast(`Selected ${c.id} for remediation upload above.`); },
                            className: 'vs-btn-primary text-xs',
                          }, 'Remediate')
                      )
                    )
                  )
                )
              )
            )
          )
        )
      );
    }

    function renderVault() {
      return h(
        'div',
        { className: 'space-y-5 vs-animate-fade' },
        h(
          'div',
          { className: 'vs-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3' },
          h('div', null,
            h('h3', { className: 'text-sm font-semibold text-white' }, 'Fernet-Encrypted Document Vault'),
            h('p', { className: 'text-xs text-slate-400 mt-0.5' }, 'All PDFs are encrypted at rest and served only via 120-second RBAC/ABAC download tickets.')
          ),
          h('input', {
            type: 'search',
            placeholder: 'Search artifacts by filename or control...',
            value: vaultSearch,
            onChange: (e) => setVaultSearch(e.target.value),
            className: 'vs-input sm:w-72',
          })
        ),
        filteredVaultDocs.length === 0
          ? h('div', { className: 'vs-card p-10 text-center text-sm text-slate-400' }, 'No accessible documents found in the vault.')
          : h(
              'div',
              { className: 'vs-card overflow-hidden' },
              h(
                'div',
                { className: 'overflow-x-auto' },
                h(
                  'table',
                  { className: 'vs-table' },
                  h('thead', null, h('tr', null, h('th', null, 'Document'), h('th', null, 'Control'), h('th', null, 'Integrity (SHA-256)'), h('th', null, 'Review Status'), h('th', null, 'Access'))),
                  h(
                    'tbody',
                    null,
                    filteredVaultDocs.map((d) =>
                      h(
                        'tr',
                        { key: d.id },
                        h('td', null, h('div', { className: 'font-semibold text-white' }, d.file_name), h('div', { className: 'text-[11px] text-slate-400' }, `${fmtBytes(d.size_bytes)} · v${d.version} · ${fmtTime(d.uploaded_at)}`)),
                        h('td', null, h('div', { className: 'font-mono text-xs text-blue-300' }, d.control_id), h('div', { className: 'text-[11px] text-slate-400' }, d.control_title || '')),
                        h('td', { className: 'font-mono text-[11px] text-slate-300' }, `${(d.sha256 || '').slice(0, 18)}...`),
                        h('td', null, h(StatusBadge, { status: d.review_status })),
                        h('td', null, h('button', { onClick: () => openSecurePdf(d), className: 'vs-btn-secondary text-xs' }, 'Decrypt & Preview'))
                      )
                    )
                  )
                )
              )
            )
      );
    }

    function renderAccess() {
      return h(
        'div',
        { className: 'space-y-6 vs-animate-fade' },
        user.role === 'bank_user' &&
          h(
            'form',
            { onSubmit: handleCreateRequest, className: 'vs-card p-5 space-y-3' },
            h('h3', { className: 'text-sm font-semibold text-white' }, 'Request Zero-Trust Vendor Access'),
            h(
              'div',
              { className: 'grid grid-cols-1 md:grid-cols-4 gap-3' },
              h('select', { value: reqForm.org_id, onChange: (e) => setReqForm({ ...reqForm, org_id: e.target.value }), className: 'vs-select' },
                organizations.map((o) => h('option', { key: o.id, value: o.id }, o.name))
              ),
              h('input', { required: true, placeholder: 'Business / IFSCA purpose...', value: reqForm.purpose, onChange: (e) => setReqForm({ ...reqForm, purpose: e.target.value }), className: 'vs-input md:col-span-2' }),
              h('input', { type: 'number', min: 7, max: 365, value: reqForm.duration_days, onChange: (e) => setReqForm({ ...reqForm, duration_days: e.target.value }), className: 'vs-input', placeholder: 'Days' })
            ),
            h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Submit Access Request')
          ),
        // Access Requests
        h(
          'div',
          { className: 'vs-card overflow-hidden' },
          h('div', { className: 'p-4 border-b', style: { borderColor: 'rgba(148, 163, 184, 0.14)' } }, h('h3', { className: 'text-sm font-semibold text-white' }, 'Consent Access Requests')),
          requests.length === 0
            ? h('div', { className: 'p-8 text-center text-xs text-slate-400' }, 'No access requests found.')
            : h(
                'div',
                { className: 'overflow-x-auto' },
                h(
                  'table',
                  { className: 'vs-table' },
                  h('thead', null, h('tr', null, h('th', null, 'Organization'), h('th', null, 'Institution'), h('th', null, 'Purpose & Scope'), h('th', null, 'Status'), h('th', null, 'Action'))),
                  h(
                    'tbody',
                    null,
                    requests.map((r) =>
                      h(
                        'tr',
                        { key: r.id },
                        h('td', { className: 'font-semibold text-white' }, r.org_name),
                        h('td', { className: 'text-slate-300' }, r.institution_name),
                        h('td', null, h('div', { className: 'text-xs text-slate-200' }, r.purpose), h('div', { className: 'text-[11px] font-mono text-slate-400' }, `${r.scope} · ${r.duration_days}d`)),
                        h('td', null, h(StatusBadge, { status: r.status })),
                        h('td', null,
                          user.role === 'org_admin' && r.status === 'pending'
                            ? h('div', { className: 'flex gap-2' },
                                h('button', { onClick: () => handleDecideRequest(r.id, 'approve', r.scope, r.duration_days), className: 'vs-btn-primary text-xs' }, 'Approve'),
                                h('button', { onClick: () => handleDecideRequest(r.id, 'reject', r.scope, r.duration_days), className: 'vs-btn-danger text-xs' }, 'Reject')
                              )
                            : h('span', { className: 'text-xs text-slate-500' }, '—')
                        )
                      )
                    )
                  )
                )
              )
        ),
        // Active & Historical Grants
        h(
          'div',
          { className: 'vs-card overflow-hidden' },
          h('div', { className: 'p-4 border-b', style: { borderColor: 'rgba(148, 163, 184, 0.14)' } }, h('h3', { className: 'text-sm font-semibold text-white' }, 'Time-Bound Consent Grants')),
          grants.length === 0
            ? h('div', { className: 'p-8 text-center text-xs text-slate-400' }, 'No consent grants found.')
            : h(
                'div',
                { className: 'overflow-x-auto' },
                h(
                  'table',
                  { className: 'vs-table' },
                  h('thead', null, h('tr', null, h('th', null, 'Organization'), h('th', null, 'Institution'), h('th', null, 'Scope & Expiry'), h('th', null, 'Status'), h('th', null, 'Action'))),
                  h(
                    'tbody',
                    null,
                    grants.map((g) =>
                      h(
                        'tr',
                        { key: g.id },
                        h('td', { className: 'font-semibold text-white' }, g.org_name),
                        h('td', { className: 'text-slate-300' }, g.institution_name),
                        h('td', null, h('div', { className: 'text-xs text-slate-200' }, g.purpose), h('div', { className: 'text-[11px] font-mono text-slate-400' }, `Expires: ${fmtDate(g.expires_at)}`)),
                        h('td', null, h(StatusBadge, { status: g.status })),
                        h('td', null,
                          user.role === 'org_admin' && g.status === 'active'
                            ? h('button', { onClick: () => handleRevokeGrant(g.id), className: 'vs-btn-danger text-xs' }, 'Revoke Now')
                            : h('span', { className: 'text-xs text-slate-500' }, '—')
                        )
                      )
                    )
                  )
                )
              )
        )
      );
    }

    function renderAudit() {
      return h(
        'div',
        { className: 'space-y-4 vs-animate-fade' },
        h(
          'div',
          { className: 'vs-card p-4 flex flex-col md:flex-row gap-3 items-center justify-between' },
          h('input', {
            type: 'search',
            placeholder: 'Search action, actor email, resource, or details...',
            value: auditSearch,
            onChange: (e) => setAuditSearch(e.target.value),
            className: 'vs-input md:max-w-md',
          }),
          h(
            'div',
            { className: 'flex gap-2.5 w-full md:w-auto' },
            h('select', { value: auditOutcome, onChange: (e) => setAuditOutcome(e.target.value), className: 'vs-select' },
              h('option', { value: 'ALL' }, 'All Outcomes'),
              h('option', { value: 'ALLOW' }, 'ALLOW'),
              h('option', { value: 'DENY' }, 'DENY'),
              h('option', { value: 'INFO' }, 'INFO')
            ),
            h('select', { value: auditDateRange, onChange: (e) => setAuditDateRange(e.target.value), className: 'vs-select' },
              h('option', { value: 'all' }, 'All Dates'),
              h('option', { value: '1d' }, 'Last 24 Hours'),
              h('option', { value: '7d' }, 'Last 7 Days')
            )
          )
        ),
        h(
          'div',
          { className: 'vs-card overflow-hidden' },
          h(
            'div',
            { className: 'overflow-x-auto' },
            h(
              'table',
              { className: 'vs-table' },
              h('thead', null, h('tr', null, h('th', null, 'Timestamp'), h('th', null, 'Action'), h('th', null, 'Actor'), h('th', null, 'Outcome'), h('th', null, 'Details'))),
              h(
                'tbody',
                null,
                filteredAudit.length === 0
                  ? h('tr', null, h('td', { colSpan: 5, className: 'text-center text-slate-400 py-8' }, 'No audit events match your filters.'))
                  : filteredAudit.map((ev) =>
                      h(
                        'tr',
                        { key: ev.event_id },
                        h('td', { className: 'font-mono text-[11px] text-slate-400 whitespace-nowrap' }, fmtTime(ev.created_at)),
                        h('td', null, h('div', { className: 'font-mono text-xs text-blue-300' }, ev.action), h('div', { className: 'text-[11px] text-slate-400' }, ev.resource)),
                        h('td', { className: 'text-xs text-slate-300' }, ev.user_email || 'system'),
                        h('td', null, h(StatusBadge, { status: ev.outcome })),
                        h('td', { className: 'text-xs text-slate-300 max-w-md' }, ev.details)
                      )
                    )
              )
            )
          )
        )
      );
    }

    function renderAi() {
      return h(
        'div',
        { className: 'space-y-5 vs-animate-fade' },
        h(
          'form',
          { onSubmit: handleAiAnalyze, className: 'vs-card p-6 space-y-4' },
          h('div', { className: 'flex items-center justify-between flex-wrap gap-2' },
            h('div', null,
              h('h3', { className: 'text-base font-semibold text-white' }, 'AI Security & IFSCA Policy Assistant'),
              h('p', { className: 'text-xs text-slate-400 mt-0.5' }, 'Assistive control mapping only — never certifies compliance without human review.')
            ),
            h('span', { className: 'vs-pill vs-pill-teal' }, 'Non-Certifying Assistive Engine')
          ),
          vaultDocuments.length > 0 &&
            h('select', { value: aiDocId, onChange: (e) => setAiDocId(e.target.value), className: 'vs-select' },
              h('option', { value: '' }, 'Analyze custom pasted policy text below...'),
              vaultDocuments.map((d) => h('option', { key: d.id, value: d.id }, `Vault PDF: ${d.file_name} (${d.control_id})`))
            ),
          !aiDocId &&
            h('textarea', {
              rows: 5,
              placeholder: 'Paste security policy excerpt (e.g. MFA enforcement, AES-256 KMS rotation, CERT-In 6-hour incident response, SIEM 180-day retention)...',
              value: aiText,
              onChange: (e) => setAiText(e.target.value),
              className: 'vs-textarea',
            }),
          h('button', { type: 'submit', disabled: aiLoading || (!aiDocId && !aiText.trim()), className: 'vs-btn-primary text-xs' },
            aiLoading ? 'Analyzing Policy...' : 'Map to IFSCA Controls'
          )
        ),
        aiResult &&
          h(
            'div',
            { className: 'vs-card p-6 space-y-4' },
            h('div', { className: 'text-sm font-semibold text-white' }, aiResult.preliminary_report.coverage_summary),
            h('div', { className: 'text-xs text-slate-300 leading-relaxed' }, aiResult.preliminary_report.executive_note),
            h(
              'div',
              { className: 'grid grid-cols-1 md:grid-cols-2 gap-3' },
              (aiResult.mappings || []).map((m) =>
                h(
                  'div',
                  { key: m.control_id, className: 'vs-subcard p-4 space-y-1.5' },
                  h('div', { className: 'flex items-center justify-between' },
                    h('span', { className: 'font-mono text-xs text-blue-300' }, m.control_id),
                    h('span', { className: 'vs-pill vs-pill-teal' }, `${m.confidence}% match`)
                  ),
                  h('div', { className: 'text-xs font-semibold text-white' }, m.title),
                  h('div', { className: 'text-[11px] text-slate-400' }, m.explanation)
                )
              )
            )
          )
      );
    }

    function renderNotifications() {
      return h(
        'div',
        { className: 'vs-card p-5 space-y-3 vs-animate-fade' },
        h('div', { className: 'flex items-center justify-between' },
          h('h3', { className: 'text-sm font-semibold text-white' }, 'Security & Compliance Notifications'),
          h('span', { className: 'vs-pill vs-pill-blue' }, `${unreadNotifs} Unread`)
        ),
        notifications.length === 0
          ? h('div', { className: 'text-xs text-slate-400 py-8 text-center' }, 'No notifications yet.')
          : notifications.map((n) =>
              h(
                'div',
                { key: n.id, className: 'vs-subcard p-4 flex items-start justify-between gap-4' },
                h('div', { className: 'space-y-1' },
                  h('div', { className: 'flex items-center gap-2' },
                    h(StatusBadge, { status: n.severity }),
                    h('span', { className: 'text-xs font-semibold text-white' }, n.title),
                    !n.is_read && h('span', { className: 'w-2 h-2 rounded-full bg-blue-400 vs-pulse-dot' })
                  ),
                  h('p', { className: 'text-xs text-slate-300' }, n.message),
                  h('div', { className: 'text-[10px] font-mono text-slate-500' }, fmtTime(n.created_at))
                ),
                !n.is_read && h('button', { onClick: () => handleMarkNotifRead(n.id), className: 'vs-btn-secondary text-xs shrink-0' }, 'Mark Read')
              )
            )
      );
    }

    function renderSettings() {
      return h(
        'div',
        { className: 'space-y-6 vs-animate-fade' },
        h(
          'div',
          { className: 'vs-card p-6 space-y-4' },
          h('div', { className: 'flex items-center justify-between flex-wrap gap-3' },
            h('div', null,
              h('h3', { className: 'text-base font-semibold text-white' }, user.full_name),
              h('p', { className: 'text-xs text-slate-400' }, `${user.email} · ${user.title} · ${roleLabel(user.role)}`)
            ),
            h('button', { onClick: handleLogout, className: 'vs-btn-danger text-xs' }, 'Sign Out & Revoke Session')
          ),
          h(
            'div',
            { className: 'grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs' },
            h('div', { className: 'vs-subcard p-3.5' }, h('div', { className: 'text-slate-400' }, 'MFA Enforcement'), h('div', { className: 'text-emerald-300 font-semibold mt-1' }, 'RFC 6238 TOTP Active')),
            h('div', { className: 'vs-subcard p-3.5' }, h('div', { className: 'text-slate-400' }, 'Session ID'), h('div', { className: 'font-mono text-white mt-1' }, user.session_id || 'Active')),
            h('div', { className: 'vs-subcard p-3.5' }, h('div', { className: 'text-slate-400' }, 'Encryption'), h('div', { className: 'text-blue-300 font-semibold mt-1' }, 'Fernet AES-128-CBC + HMAC'))
          )
        ),
        user.role === 'admin' && adminOverview &&
          h(
            'div',
            { className: 'vs-grid-2' },
            h(
              'div',
              { className: 'vs-card p-5 space-y-3' },
              h('h3', { className: 'text-sm font-semibold text-white' }, 'Platform Users'),
              (adminOverview.users || []).map((u) =>
                h(
                  'div',
                  { key: u.id, className: 'vs-subcard p-3 flex items-center justify-between gap-2' },
                  h('div', { className: 'min-w-0' },
                    h('div', { className: 'text-xs font-semibold text-white truncate' }, `${u.full_name} (${roleLabel(u.role)})`),
                    h('div', { className: 'text-[11px] text-slate-400 truncate' }, u.email)
                  ),
                  u.id !== user.id &&
                    h('button', { onClick: () => handleToggleUser(u.id), className: u.is_active ? 'vs-btn-danger text-xs' : 'vs-btn-primary text-xs' }, u.is_active ? 'Disable' : 'Enable')
                )
              )
            ),
            h(
              'div',
              { className: 'vs-card p-5 space-y-3' },
              h('h3', { className: 'text-sm font-semibold text-white' }, 'Active & Recent Sessions'),
              (adminOverview.sessions || []).slice(0, 8).map((s) =>
                h(
                  'div',
                  { key: s.id, className: 'vs-subcard p-3 flex items-center justify-between gap-2' },
                  h('div', { className: 'min-w-0' },
                    h('div', { className: 'text-xs font-semibold text-white truncate' }, s.email),
                    h('div', { className: 'text-[10px] font-mono text-slate-400 truncate' }, `${s.id} · ${s.ip_address || '—'}`)
                  ),
                  !s.revoked_at
                    ? h('button', { onClick: () => handleRevokeSession(s.id), className: 'vs-btn-danger text-xs' }, 'Revoke')
                    : h('span', { className: 'vs-pill vs-pill-slate' }, 'Revoked')
                )
              )
            )
          )
      );
    }

    function renderActiveSection() {
      if (activeSection === 'overview') return renderOverview();
      if (activeSection === 'analytics') return renderAnalytics();
      if (activeSection === 'vendors') return renderVendors();
      if (activeSection === 'compliance') return renderCompliance();
      if (activeSection === 'vault') return renderVault();
      if (activeSection === 'access') return renderAccess();
      if (activeSection === 'audit') return renderAudit();
      if (activeSection === 'ai') return renderAi();
      if (activeSection === 'notifications') return renderNotifications();
      return renderSettings();
    }

    const SidebarContent = () =>
      h(
        'div',
        { className: 'flex flex-col h-full p-4 justify-between' },
        h(
          'div',
          { className: 'space-y-5' },
          h(
            'div',
            { className: 'flex items-center gap-2.5 px-2' },
            h('div', { className: 'w-9 h-9 rounded-xl flex items-center justify-center', style: { background: 'linear-gradient(135deg, rgba(37,99,235,0.32), rgba(20,184,166,0.28))', border: '1px solid rgba(56,189,248,0.4)' } },
              h(Icon, { name: 'ShieldCheck', className: 'w-5 h-5 text-blue-300' })
            ),
            h('div', null,
              h('div', { className: 'text-sm font-bold text-white tracking-tight' }, 'VendorShield'),
              h('div', { className: 'text-[10px] font-mono uppercase tracking-wider text-teal-300' }, roleLabel(user.role))
            )
          ),
          h(
            'nav',
            { className: 'space-y-1' },
            NAV_SECTIONS.map((item) =>
              h(
                'button',
                {
                  key: item.id,
                  'data-active': activeSection === item.id ? 'true' : 'false',
                  onClick: () => { setActiveSection(item.id); setMobileMenuOpen(false); },
                  className: 'vs-nav-item',
                },
                h('span', { className: 'flex items-center gap-2.5 truncate' },
                  h(Icon, { name: item.icon, className: 'w-4 h-4 shrink-0' }),
                  h('span', { className: 'truncate' }, item.label)
                ),
                item.id === 'notifications' && unreadNotifs > 0 &&
                  h('span', { className: 'vs-pill vs-pill-blue text-[10px] px-1.5 py-0' }, unreadNotifs)
              )
            )
          )
        ),
        h(
          'div',
          { className: 'pt-4 border-t space-y-2.5', style: { borderColor: 'rgba(148, 163, 184, 0.14)' } },
          h('div', { className: 'px-2' },
            h('div', { className: 'text-xs font-semibold text-white truncate' }, user.full_name),
            h('div', { className: 'text-[11px] text-slate-400 truncate' }, user.email)
          ),
          h('button', { onClick: handleLogout, className: 'vs-btn-secondary w-full text-xs' }, 'Sign Out')
        )
      );

    const currentTitle = (NAV_SECTIONS.find((s) => s.id === activeSection) || NAV_SECTIONS[0]).label;

    return h(
      'div',
      { className: 'vs-shell vs-cyber-bg' },
      h('aside', { className: 'vs-sidebar vs-sidebar-desktop' }, SidebarContent()),
      mobileMenuOpen &&
        h(
          'div',
          { className: 'vs-mobile-drawer' },
          h('div', { className: 'vs-mobile-backdrop', onClick: () => setMobileMenuOpen(false) }),
          h('aside', { className: 'vs-sidebar relative z-10' }, SidebarContent())
        ),
      h(
        'div',
        { className: 'flex-1 flex flex-col min-w-0' },
        h(
          'header',
          { className: 'vs-topbar px-5 py-3.5 flex items-center justify-between gap-4' },
          h('div', { className: 'flex items-center gap-3' },
            h('button', { onClick: () => setMobileMenuOpen(true), className: 'vs-btn-secondary vs-mobile-only p-2' },
              h(Icon, { name: 'Menu', className: 'w-4 h-4' })
            ),
            h('h1', { className: 'text-base font-bold text-white tracking-tight' }, currentTitle)
          ),
          h('div', { className: 'flex items-center gap-2.5' },
            loadingData && h('span', { className: 'text-xs text-blue-300 font-mono' }, 'Syncing...'),
            h('button', { onClick: () => refreshAll(user), className: 'vs-btn-secondary text-xs' }, 'Refresh')
          )
        ),
        h(
          'main',
          { className: 'flex-1 p-5 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5' },
          dataError &&
            h('div', { className: 'vs-card p-4 text-xs text-rose-300', style: { borderColor: 'rgba(244,63,94,0.4)' } }, dataError),
          renderActiveSection()
        )
      ),
      h(SecurePdfModal, { docInfo: pdfModal, onClose: () => setPdfModal(null) }),
      h(ToastStack, { toasts, onDismiss: (id) => setToasts((p) => p.filter((t) => t.id !== id)) })
    );
  }

  const root = ReactDOM.createRoot(document.getElementById('root'));
  root.render(h(VendorShieldApp));
})();
