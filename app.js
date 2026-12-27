/* TriAegis — Third-Party Cyber Risk & Cyber Insurance Readiness Platform (React 18 UMD) */
(function () {
  const { useState, useEffect, useMemo, useCallback } = React;
  const h = React.createElement;
  const Icon = window.VS_Icon;
  const TriAegisLogo = window.TriAegisLogo || (() => h(Icon, { name: 'ShieldCheck', className: 'w-6 h-6 text-cyan-400' }));
  const API = window.VS_API;

  /* ------------------------------------------------------------------ */
  /* Formatting & Helpers                                               */
  /* ------------------------------------------------------------------ */

  function fmtTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch {
      return String(iso);
    }
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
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
    if (role === 'org_admin') return 'Bank / NBFC Admin';
    if (role === 'bank_user') return 'Institution';
    if (role === 'reviewer') return 'Risk Analyst';
    if (role === 'admin') return 'Platform Owner';
    if (role === 'vendor_user') return 'Vendor User';
    if (role === 'insurance_partner') return 'Insurance Partner (Demo)';
    return role || 'User';
  }

  function pillClass(status) {
    const s = String(status || '').toLowerCase();
    if (['approved', 'verified', 'active', 'allow', 'accepted', 'success', 'resolved', 'low'].includes(s)) return 'vs-pill vs-pill-emerald';
    if (['pending', 'pending_review', 'conditional', 'in progress', 'medium', 'info_requested'].includes(s)) return 'vs-pill vs-pill-amber';
    if (['self-declared', 'info', 'open'].includes(s)) return 'vs-pill vs-pill-blue';
    if (['rejected', 'revoked', 'expired', 'deny', 'critical', 'high', 'missing', 'overdue'].includes(s)) return 'vs-pill vs-pill-rose';
    return 'vs-pill vs-pill-slate';
  }

  function StatusBadge({ status }) {
    return h('span', { className: pillClass(status) }, status || 'Unknown');
  }

  /* ------------------------------------------------------------------ */
  /* Charts & Visualizations (DB-Derived)                               */
  /* ------------------------------------------------------------------ */

  function ScoreRing({ score = 0, max = 100, size = 124, stroke = 10, darkText = false }) {
    const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((score / max) * 100))) : 0;
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const dash = (pct / 100) * circ;
    const strokeColor = pct >= 80 ? '#059669' : pct >= 60 ? '#2563eb' : '#d97706';

    return h(
      'div',
      { className: 'relative inline-flex items-center justify-center shrink-0', style: { width: size, height: size } },
      h(
        'svg',
        { width: size, height: size, className: '-rotate-90' },
        h('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: darkText ? '#e2e8f0' : 'rgba(255,255,255,0.16)', strokeWidth: stroke }),
        h('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: strokeColor, strokeWidth: stroke, strokeLinecap: 'round', strokeDasharray: `${dash} ${circ}`, className: 'vs-ring-arc' })
      ),
      h(
        'div',
        { className: 'absolute inset-0 flex flex-col items-center justify-center text-center' },
        h('span', { className: `text-2xl font-bold tabular-nums ${darkText ? 'text-slate-900' : 'text-white'}` }, `${pct}%`),
        h('span', { className: `text-[10px] font-mono uppercase ${darkText ? 'text-slate-500' : 'text-slate-300'}` }, `${score}/${max}`)
      )
    );
  }

  function RiskDistributionBar({ dist }) {
    const d = dist || { Critical: 0, High: 0, Medium: 0, Low: 0 };
    const total = Math.max(1, (d.Critical || 0) + (d.High || 0) + (d.Medium || 0) + (d.Low || 0));
    const items = [
      { label: 'Critical', count: d.Critical || 0, color: '#e11d48' },
      { label: 'High', count: d.High || 0, color: '#f97316' },
      { label: 'Medium', count: d.Medium || 0, color: '#d97706' },
      { label: 'Low', count: d.Low || 0, color: '#059669' },
    ];
    return h(
      'div',
      { className: 'space-y-4' },
      h(
        'div',
        { className: 'flex h-3.5 w-full rounded-full overflow-hidden bg-slate-100' },
        items.map((it) => it.count > 0 ? h('div', { key: it.label, style: { width: `${(it.count / total) * 100}%`, backgroundColor: it.color }, title: `${it.label}: ${it.count}` }) : null)
      ),
      h(
        'div',
        { className: 'grid grid-cols-4 gap-2.5' },
        items.map((it) =>
          h(
            'div',
            { key: it.label, className: 'vs-subcard p-2.5 text-center' },
            h('div', { className: 'flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-600' },
              h('span', { className: 'w-2 h-2 rounded-full', style: { backgroundColor: it.color } }),
              it.label
            ),
            h('div', { className: 'text-lg font-bold tabular-nums text-slate-900 mt-0.5' }, it.count)
          )
        )
      )
    );
  }

  function DomainCoverageChart({ controls }) {
    const byDomain = useMemo(() => {
      const map = {};
      (controls || []).forEach((c) => {
        if (!map[c.domain]) map[c.domain] = { domain: c.domain, earned: 0, weight: 0 };
        map[c.domain].weight += Number(c.weight || 0);
        map[c.domain].earned += Number(c.earned_points || 0);
      });
      return Object.values(map);
    }, [controls]);

    if (!byDomain.length) return h('div', { className: 'text-xs text-slate-500 py-6 text-center' }, 'No control coverage records available.');

    return h(
      'div',
      { className: 'space-y-3' },
      byDomain.map((d) => {
        const pct = d.weight > 0 ? Math.round((d.earned / d.weight) * 100) : 0;
        const barColor = pct >= 80 ? '#059669' : pct >= 50 ? '#2563eb' : '#d97706';
        return h(
          'div',
          { key: d.domain, className: 'space-y-1' },
          h('div', { className: 'flex items-center justify-between text-xs' },
            h('span', { className: 'font-medium text-slate-700' }, d.domain),
            h('span', { className: 'font-mono text-slate-500 tabular-nums' }, `${d.earned}/${d.weight} pts (${pct}%)`)
          ),
          h('div', { className: 'w-full h-2.5 rounded-full overflow-hidden bg-slate-100' },
            h('div', { className: 'h-full rounded-full', style: { width: `${pct}%`, backgroundColor: barColor, transition: 'width 500ms ease' } })
          )
        );
      })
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
            style: { borderColor: t.tone === 'error' ? '#fda4af' : '#93c5fd' },
          },
          h(Icon, { name: t.tone === 'error' ? 'ShieldAlert' : 'ShieldCheck', className: `w-4 h-4 shrink-0 mt-0.5 ${t.tone === 'error' ? 'text-rose-600' : 'text-blue-600'}` }),
          h('div', { className: 'flex-1 text-xs text-slate-700 leading-relaxed' }, t.message),
          h('button', { onClick: () => onDismiss(t.id), className: 'text-slate-400 hover:text-slate-700' }, h(Icon, { name: 'X', className: 'w-3.5 h-3.5' }))
        )
      )
    );
  }

  function SecurePdfModal({ docInfo, onClose }) {
    if (!docInfo) return null;
    return h(
      'div',
      { className: 'fixed inset-0 z-[65] flex items-center justify-center p-4', style: { background: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(4px)' } },
      h(
        'div',
        { className: 'vs-card vs-animate-modal w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden' },
        h(
          'div',
          { className: 'px-5 py-3.5 flex items-center justify-between border-b border-slate-200 bg-slate-50' },
          h('div', { className: 'min-w-0' },
            h('div', { className: 'text-sm font-semibold text-slate-900 truncate' }, docInfo.file_name),
            h('div', { className: 'text-[11px] font-mono text-slate-500 truncate' }, `Short-lived encrypted ticket · SHA-256: ${(docInfo.sha256 || '').slice(0, 16)}...`)
          ),
          h('div', { className: 'flex items-center gap-2' },
            h('a', { href: docInfo.download_url, target: '_blank', rel: 'noopener noreferrer', className: 'vs-btn-secondary text-xs' }, 'Open PDF'),
            h('button', { onClick: onClose, className: 'vs-btn-secondary text-xs' }, 'Close')
          )
        ),
        h('iframe', { src: docInfo.download_url, title: docInfo.file_name, className: 'w-full flex-1 bg-white', style: { minHeight: '68vh', border: 'none' } })
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* PART 1: Dual Entry Auth / Landing Experience                       */
  /* ------------------------------------------------------------------ */

  function AuthScreen({ onAuthenticated, onToast }) {
    const [entryTab, setEntryTab] = useState('demo'); // 'demo' | 'customer' | 'register' | 'invite' | 'reset'
    const [demoOrgs, setDemoOrgs] = useState([]);
    const [demoRoles, setDemoRoles] = useState([]);
    const [demoEnabled, setDemoEnabled] = useState(false);

    // Customer Login State
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    // Register / Invite / Reset State
    const [regForm, setRegForm] = useState({ org_name: '', category: 'Banking & FinTech', location: 'India', full_name: '', email: '', password: '' });
    const [invForm, setInvForm] = useState({ token: '', full_name: '', password: '' });
    const [resetEmail, setResetEmail] = useState('');
    const [resetToken, setResetToken] = useState('');
    const [resetNewPw, setResetNewPw] = useState('');
    const [resetInfo, setResetInfo] = useState('');

    useEffect(() => {
      API.apiFetch('/api/demo/organizations')
        .then((res) => {
          if (res && res.demo_mode) {
            setDemoEnabled(true);
            setDemoOrgs(res.organizations || []);
            setDemoRoles(res.roles || []);
          } else {
            setDemoEnabled(false);
            setEntryTab('customer');
          }
        })
        .catch(() => setEntryTab('customer'));
    }, []);

    async function handleEnterDemo(demoEmail, label) {
      if (loading) return;
      setError('');
      setLoading(true);
      try {
        API.setToken('');
        const res = await API.apiFetch('/api/demo/enter', { method: 'POST', body: { email: demoEmail } });
        if (!res || !res.access_token || !res.user) {
          throw new Error('Demo session response was incomplete. Please retry.');
        }
        API.setToken(res.access_token);
        onToast(`Entered isolated Demo Access Account: ${label}`);
        await onAuthenticated(res.user, res.access_token);
      } catch (err) {
        console.error('[TriAegis Demo Login Error]', err && err.message ? err.message : err);
        setError(err.message || 'Demo login failed. Please retry.');
      } finally {
        setLoading(false);
      }
    }

    function copyCreds(eAddr, pw) {
      const txt = `Email: ${eAddr}\nPassword: ${pw}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => onToast(`Copied credentials for ${eAddr}`)).catch(() => onToast(txt));
      } else {
        onToast(txt);
      }
    }

    async function handleCustomerLogin(e) {
      e.preventDefault();
      setError('');
      setLoading(true);
      try {
        const res = await API.apiFetch('/api/auth/customer/login', { method: 'POST', body: { email, password } });
        API.setToken(res.access_token);
        onToast(`Signed in as ${res.user.full_name} (${roleLabel(res.user.role)}).`);
        onAuthenticated(res.user, res.access_token);
      } catch (err) {
        setError(err.message || 'Invalid email or password.');
      } finally {
        setLoading(false);
      }
    }

    async function handleRegisterOrg(e) {
      e.preventDefault();
      setError('');
      setLoading(true);
      try {
        const res = await API.apiFetch('/api/auth/register-org', { method: 'POST', body: regForm });
        API.setToken(res.access_token);
        onToast(`Organization registered! Welcome, ${res.user.full_name}.`);
        onAuthenticated(res.user, res.access_token);
      } catch (err) {
        setError(err.message || 'Registration failed.');
      } finally {
        setLoading(false);
      }
    }

    async function handleAcceptInvite(e) {
      e.preventDefault();
      setError('');
      setLoading(true);
      try {
        const res = await API.apiFetch('/api/auth/invitations/accept', { method: 'POST', body: invForm });
        API.setToken(res.access_token);
        onToast(`Invitation accepted! Welcome, ${res.user.full_name}.`);
        onAuthenticated(res.user, res.access_token);
      } catch (err) {
        setError(err.message || 'Could not accept invitation.');
      } finally {
        setLoading(false);
      }
    }

    async function handleRequestReset(e) {
      e.preventDefault();
      setError('');
      setResetInfo('');
      try {
        const res = await API.apiFetch('/api/auth/password-reset/request', { method: 'POST', body: { email: resetEmail } });
        setResetInfo(res.dev_reset_token ? `Dev Reset Token: ${res.dev_reset_token}` : res.message);
      } catch (err) {
        setError(err.message || 'Reset request failed.');
      }
    }

    async function handleConfirmReset(e) {
      e.preventDefault();
      setError('');
      try {
        const res = await API.apiFetch('/api/auth/password-reset/confirm', { method: 'POST', body: { token: resetToken, new_password: resetNewPw } });
        onToast(res.message);
        setEntryTab('customer');
      } catch (err) {
        setError(err.message || 'Password reset failed.');
      }
    }

    return h(
      'div',
      { className: 'vs-auth-shell flex-col lg:flex-row' },
      // Left Enterprise Brand Column
      h(
        'div',
        { className: 'vs-auth-brand lg:w-[38%] p-8 lg:p-10 flex flex-col justify-between' },
        h(
          'div',
          { className: 'space-y-6' },
          h(
            'div',
            { className: 'flex items-center gap-3' },
            h(TriAegisLogo, { size: 42 }),
            h('div', null,
              h('div', { className: 'text-xl font-bold tracking-tight text-white' }, 'TriAegis'),
              h('div', { className: 'text-[10px] font-mono uppercase tracking-widest text-cyan-300' }, 'Verify Once. Defend Always. Insure Smarter.')
            )
          ),
          h('h1', { className: 'text-2xl lg:text-3xl font-bold tracking-tight leading-tight text-white' }, 'Verify Vendors. Defend Operations. Insure Smarter.'),
          h('p', { className: 'text-xs lg:text-sm text-slate-300 leading-relaxed' }, 'AI-powered Third-Party Cyber Risk Management, Business Cyber Readiness, and Cyber Insurance Connect for India\'s financial and technology ecosystem.'),
          h(
            'div',
            { className: 'space-y-3 pt-2 text-xs text-slate-200' },
            [
              { icon: 'Building2', text: '5 isolated industry demo environments (Banking, IT, Retail, Healthcare, Manufacturing)' },
              { icon: 'Lock', text: 'Argon2id password hashing, single-use invitations & organization-level isolation' },
              { icon: 'FileLock2', text: 'Fernet-encrypted PDF & Policy Vault with time-limited download tickets' },
              { icon: 'ShieldCheck', text: 'Business Cyber Insurance Readiness, Coverage Explorer & Incident Dossiers' },
            ].map((f) =>
              h('div', { key: f.text, className: 'flex items-start gap-2.5' },
                h(Icon, { name: f.icon, className: 'w-4 h-4 text-cyan-400 shrink-0 mt-0.5' }),
                h('span', null, f.text)
              )
            )
          )
        ),
        h('div', { className: 'pt-6 mt-8 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400' },
          h('span', null, 'TriAegis Enterprise Platform v2.0'),
          h('span', { className: 'px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono text-[10px]' }, demoEnabled ? 'DEMO + CUSTOMER READY' : 'PRODUCTION MODE')
        )
      ),

      // Right Dual Entry Panel
      h(
        'div',
        { className: 'flex-1 p-6 sm:p-10 overflow-y-auto' },
        h(
          'div',
          { className: 'max-w-4xl mx-auto space-y-6' },
          // Entry Path Switcher
          h(
            'div',
            { className: 'flex flex-wrap items-center justify-between gap-3 bg-white p-2 rounded-xl border border-slate-200 shadow-sm' },
            h(
              'div',
              { className: 'flex flex-wrap gap-1.5' },
              demoEnabled &&
                h('button', {
                  type: 'button',
                  onClick: () => { setEntryTab('demo'); setError(''); },
                  className: entryTab === 'demo' ? 'vs-btn-primary text-xs' : 'vs-btn-secondary text-xs border-0',
                }, 'Demo Access Account'),
              h('button', {
                type: 'button',
                onClick: () => { setEntryTab('customer'); setError(''); },
                className: entryTab === 'customer' ? 'vs-btn-primary text-xs' : 'vs-btn-secondary text-xs border-0',
              }, 'Customer Account Login'),
              h('button', {
                type: 'button',
                onClick: () => { setEntryTab('register'); setError(''); },
                className: entryTab === 'register' ? 'vs-btn-primary text-xs' : 'vs-btn-secondary text-xs border-0',
              }, 'Register Organization'),
              h('button', {
                type: 'button',
                onClick: () => { setEntryTab('invite'); setError(''); },
                className: entryTab === 'invite' ? 'vs-btn-primary text-xs' : 'vs-btn-secondary text-xs border-0',
              }, 'Accept Invitation')
            ),
            demoEnabled && h('span', { className: 'vs-pill vs-pill-amber' }, 'DEMO DATA · Isolated Sandbox')
          ),

          error && h('div', { className: 'rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700 font-medium' }, error),

          // DEMO ACCESS ACCOUNT
          entryTab === 'demo' && demoEnabled &&
            h(
              'div',
              { className: 'space-y-6 vs-animate-fade' },
              h('div', null,
                h('h2', { className: 'text-xl font-bold text-slate-900' }, 'Demo Access Account'),
                h('p', { className: 'text-xs text-slate-600 mt-1' }, 'Explore TriAegis using a preconfigured demonstration organisation and sample accounts. All seeded figures are DEMO DATA.')
              ),
              h(
                'div',
                { className: 'grid grid-cols-1 md:grid-cols-2 gap-4' },
                demoOrgs.map((org) =>
                  h(
                    'div',
                    { key: org.id, className: 'vs-demo-org-card' },
                    h('div', { className: 'space-y-2' },
                      h('div', { className: 'flex items-start justify-between gap-2' },
                        h('div', null,
                          h('div', { className: 'text-sm font-bold text-slate-900' }, org.name),
                          h('div', { className: 'text-xs text-slate-500' }, org.industry)
                        ),
                        h('span', { className: 'vs-pill vs-pill-blue' }, `${org.vendor_count} Vendors`)
                      ),
                      h('div', { className: 'vs-subcard p-3 text-[11px] font-mono space-y-1 text-slate-700' },
                        h('div', { className: 'truncate' }, `Email: ${org.demo_email}`),
                        h('div', { className: 'truncate' }, `Pass:  ${org.demo_password}`)
                      )
                    ),
                    h('div', { className: 'flex items-center gap-2 pt-1' },
                      h('button', { type: 'button', onClick: () => copyCreds(org.demo_email, org.demo_password), className: 'vs-btn-secondary text-xs flex-1' }, 'Copy Credentials'),
                      h('button', { type: 'button', disabled: loading, onClick: () => handleEnterDemo(org.demo_email, org.name), className: 'vs-btn-primary text-xs flex-1' }, 'Enter Demo →')
                    )
                  )
                )
              ),
              // Dedicated Role Demo Access
              h(
                'div',
                { className: 'vs-card p-5 space-y-3' },
                h('div', { className: 'flex items-center justify-between' },
                  h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Dedicated Role Demo Accounts'),
                  h('span', { className: 'text-xs text-slate-500' }, 'Backend-validated demo sessions')
                ),
                h(
                  'div',
                  { className: 'grid grid-cols-1 sm:grid-cols-2 gap-3' },
                  demoRoles.map((r) =>
                    h(
                      'div',
                      { key: r.email, className: 'vs-role-card flex-col items-start gap-2.5' },
                      h('div', { className: 'flex items-center gap-2.5 w-full' },
                        h('div', { className: 'vs-role-avatar' }, r.label.slice(0, 2).toUpperCase()),
                        h('div', { className: 'min-w-0' },
                          h('div', { className: 'text-xs font-bold text-slate-900' }, r.label),
                          h('div', { className: 'text-[11px] text-slate-500 truncate' }, r.desc || r.scope)
                        )
                      ),
                      h('div', { className: 'text-[11px] font-mono text-slate-600 truncate w-full' }, r.email),
                      h('div', { className: 'flex gap-2 w-full' },
                        h('button', { type: 'button', onClick: () => copyCreds(r.email, r.password), className: 'vs-btn-secondary text-[11px] flex-1 py-1.5' }, 'Copy'),
                        h('button', { type: 'button', disabled: loading, onClick: () => handleEnterDemo(r.email, r.label), className: 'vs-btn-primary text-[11px] flex-1 py-1.5' }, loading ? 'Signing in...' : 'Enter Demo')
                      )
                    )
                  )
                )
              )
            ),

          // CUSTOMER ACCOUNT LOGIN
          entryTab === 'customer' &&
            h(
              'form',
              { onSubmit: handleCustomerLogin, className: 'vs-card p-7 max-w-lg mx-auto space-y-4 vs-animate-fade' },
              h('div', null,
                h('span', { className: 'vs-pill vs-pill-blue' }, 'Customer Authentication'),
                h('h2', { className: 'text-xl font-bold text-slate-900 mt-2' }, 'Customer Account Login'),
                h('p', { className: 'text-xs text-slate-500 mt-1' }, 'Sign in to manage your organisation, vendors, cybersecurity assessments and protection activities.')
              ),
              h('div', null,
                h('label', { className: 'text-xs font-semibold text-slate-700 block mb-1' }, 'Business Email'),
                h('input', { type: 'email', required: true, placeholder: 'you@company.com', value: email, onChange: (e) => setEmail(e.target.value), className: 'vs-input' })
              ),
              h('div', null,
                h('label', { className: 'text-xs font-semibold text-slate-700 block mb-1' }, 'Password'),
                h('div', { className: 'flex gap-2' },
                  h('input', { type: showPassword ? 'text' : 'password', required: true, placeholder: '••••••••••••', value: password, onChange: (e) => setPassword(e.target.value), className: 'vs-input flex-1' }),
                  h('button', { type: 'button', onClick: () => setShowPassword(!showPassword), className: 'vs-btn-secondary text-xs shrink-0' }, showPassword ? 'Hide' : 'Show')
                )
              ),
              h('button', { type: 'submit', disabled: loading, className: 'vs-btn-primary w-full py-2.5' }, loading ? 'Signing In...' : 'Sign In'),
              h('div', { className: 'flex items-center justify-between pt-2 text-xs' },
                h('button', { type: 'button', onClick: () => setEntryTab('reset'), className: 'text-blue-600 hover:underline font-medium' }, 'Forgot Password?'),
                h('button', { type: 'button', onClick: () => setEntryTab('register'), className: 'text-slate-600 hover:underline' }, 'Register Organization →')
              )
            ),

          // REGISTER ORGANIZATION
          entryTab === 'register' &&
            h(
              'form',
              { onSubmit: handleRegisterOrg, className: 'vs-card p-7 max-w-lg mx-auto space-y-4 vs-animate-fade' },
              h('h2', { className: 'text-xl font-bold text-slate-900' }, 'Register Organization'),
              h('input', { required: true, placeholder: 'Organization Name', value: regForm.org_name, onChange: (e) => setRegForm({ ...regForm, org_name: e.target.value }), className: 'vs-input' }),
              h('div', { className: 'grid grid-cols-2 gap-3' },
                h('input', { required: true, placeholder: 'Industry Category', value: regForm.category, onChange: (e) => setRegForm({ ...regForm, category: e.target.value }), className: 'vs-input' }),
                h('input', { required: true, placeholder: 'Location', value: regForm.location, onChange: (e) => setRegForm({ ...regForm, location: e.target.value }), className: 'vs-input' })
              ),
              h('input', { required: true, placeholder: 'Your Full Name', value: regForm.full_name, onChange: (e) => setRegForm({ ...regForm, full_name: e.target.value }), className: 'vs-input' }),
              h('input', { type: 'email', required: true, placeholder: 'Business Email', value: regForm.email, onChange: (e) => setRegForm({ ...regForm, email: e.target.value }), className: 'vs-input' }),
              h('input', { type: 'password', required: true, minLength: 8, placeholder: 'Create Password (min 8 chars)', value: regForm.password, onChange: (e) => setRegForm({ ...regForm, password: e.target.value }), className: 'vs-input' }),
              h('button', { type: 'submit', disabled: loading, className: 'vs-btn-primary w-full py-2.5' }, loading ? 'Creating Workspace...' : 'Create Organization Account')
            ),

          // ACCEPT INVITATION
          entryTab === 'invite' &&
            h(
              'form',
              { onSubmit: handleAcceptInvite, className: 'vs-card p-7 max-w-lg mx-auto space-y-4 vs-animate-fade' },
              h('h2', { className: 'text-xl font-bold text-slate-900' }, 'Accept Team / Vendor Invitation'),
              h('input', { required: true, placeholder: 'Single-use Invitation Token (e.g. INV-...)', value: invForm.token, onChange: (e) => setInvForm({ ...invForm, token: e.target.value }), className: 'vs-input font-mono' }),
              h('input', { placeholder: 'Full Name (optional if pre-filled)', value: invForm.full_name, onChange: (e) => setInvForm({ ...invForm, full_name: e.target.value }), className: 'vs-input' }),
              h('input', { type: 'password', required: true, minLength: 8, placeholder: 'Set Your Password (min 8 chars)', value: invForm.password, onChange: (e) => setInvForm({ ...invForm, password: e.target.value }), className: 'vs-input' }),
              h('button', { type: 'submit', disabled: loading, className: 'vs-btn-primary w-full py-2.5' }, loading ? 'Activating Account...' : 'Accept Invitation & Sign In')
            ),

          // FORGOT / RESET PASSWORD
          entryTab === 'reset' &&
            h(
              'div',
              { className: 'vs-card p-7 max-w-lg mx-auto space-y-5 vs-animate-fade' },
              h('h2', { className: 'text-xl font-bold text-slate-900' }, 'Reset Password'),
              resetInfo && h('div', { className: 'vs-subcard p-3 text-xs font-mono text-blue-700' }, resetInfo),
              h('form', { onSubmit: handleRequestReset, className: 'space-y-3' },
                h('input', { type: 'email', required: true, placeholder: 'Enter your business email', value: resetEmail, onChange: (e) => setResetEmail(e.target.value), className: 'vs-input' }),
                h('button', { type: 'submit', className: 'vs-btn-secondary w-full' }, 'Request Reset Token')
              ),
              h('form', { onSubmit: handleConfirmReset, className: 'space-y-3 pt-4 border-t border-slate-200' },
                h('input', { required: true, placeholder: 'Reset Token (RST-...)', value: resetToken, onChange: (e) => setResetToken(e.target.value), className: 'vs-input font-mono' }),
                h('input', { type: 'password', required: true, minLength: 8, placeholder: 'New Password (min 8 chars)', value: resetNewPw, onChange: (e) => setResetNewPw(e.target.value), className: 'vs-input' }),
                h('button', { type: 'submit', className: 'vs-btn-primary w-full' }, 'Update Password')
              )
            )
        )
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Reusable Visual Showcase Carousel & Vendor Ecosystem Visualization */
  /* ------------------------------------------------------------------ */

  const SHOWCASE_SLIDES = [
    {
      tag: 'FINANCIAL CYBERSECURITY',
      accent: '#22D3EE',
      title: 'Financial Cybersecurity Operations',
      desc: 'Centralised oversight of external technology vendors across banks, NBFCs, fintechs, and GIFT IFSC entities.',
      icon: 'Landmark',
    },
    {
      tag: 'VENDOR NETWORKS',
      accent: '#38BDF8',
      title: 'Third-Party Vendor Networks',
      desc: 'Map critical suppliers, assess security posture, and verify supporting compliance evidence in one workspace.',
      icon: 'Building2',
    },
    {
      tag: 'CLOUD & DATA PROTECTION',
      accent: '#818CF8',
      title: 'Cloud Infrastructure & Data Protection',
      desc: 'Encrypted PDF evidence vault with Fernet at-rest encryption and short-lived signed download tickets.',
      icon: 'FolderLock',
    },
    {
      tag: 'AI SECURITY INTELLIGENCE',
      accent: '#A78BFA',
      title: 'AI-Powered Security Intelligence',
      desc: 'Rapid preliminary policy-to-control mapping with mandatory human Risk Analyst verification.',
      icon: 'Sparkles',
    },
    {
      tag: 'OPERATIONS & REMEDIATION',
      accent: '#F59E0B',
      title: 'Cyber Operations & Remediation',
      desc: 'Track open security findings, assign remediation owners, and maintain immutable audit trails.',
      icon: 'AlertTriangle',
    },
    {
      tag: 'INSURANCE & INCIDENT READINESS',
      accent: '#34D399',
      title: 'Cyber Insurance & Incident Readiness',
      desc: 'Evaluate 9-domain readiness, explore coverage categories, track policy renewals, and prepare incident summaries.',
      icon: 'ShieldCheck',
    },
  ];

  function CyberShowcaseCarousel({ onNavigate }) {
    const [idx, setIdx] = useState(0);
    useEffect(() => {
      const id = setInterval(() => setIdx((p) => (p + 1) % SHOWCASE_SLIDES.length), 5500);
      return () => clearInterval(id);
    }, []);
    const slide = SHOWCASE_SLIDES[idx];
    return h(
      'div',
      { className: 'vs-card p-5 relative overflow-hidden' },
      h('div', {
        style: {
          position: 'absolute', top: 0, left: 0, right: 0, height: '2px',
          background: `linear-gradient(90deg, ${slide.accent}, transparent)`,
        },
      }),
      h('div', { className: 'flex flex-col md:flex-row md:items-center justify-between gap-4' },
        h('div', { className: 'flex items-start gap-4 min-w-0' },
          h('div', {
            className: 'w-12 h-12 rounded-xl flex items-center justify-center shrink-0',
            style: { background: `${slide.accent}1A`, border: `1px solid ${slide.accent}55`, color: slide.accent },
          }, h(Icon, { name: slide.icon, className: 'w-6 h-6' })),
          h('div', { className: 'min-w-0 space-y-1' },
            h('div', { className: 'text-[10px] font-mono uppercase tracking-widest', style: { color: slide.accent } }, slide.tag),
            h('h3', { className: 'text-base font-bold text-slate-900 truncate' }, slide.title),
            h('p', { className: 'text-xs text-slate-600 max-w-2xl' }, slide.desc)
          )
        ),
        h('div', { className: 'flex items-center gap-2 shrink-0' },
          h('button', {
            type: 'button',
            'aria-label': 'Previous slide',
            onClick: () => setIdx((p) => (p - 1 + SHOWCASE_SLIDES.length) % SHOWCASE_SLIDES.length),
            className: 'vs-btn-secondary p-2',
          }, h(Icon, { name: 'ChevronLeft', className: 'w-4 h-4' })),
          h('div', { className: 'flex items-center gap-1.5 px-1' },
            SHOWCASE_SLIDES.map((s, i) =>
              h('button', {
                key: s.tag,
                type: 'button',
                'aria-label': `Slide ${i + 1}`,
                onClick: () => setIdx(i),
                style: {
                  width: i === idx ? '20px' : '7px',
                  height: '7px',
                  borderRadius: '9999px',
                  background: i === idx ? slide.accent : 'rgba(148,163,184,0.35)',
                  transition: 'all 220ms ease',
                },
              })
            )
          ),
          h('button', {
            type: 'button',
            'aria-label': 'Next slide',
            onClick: () => setIdx((p) => (p + 1) % SHOWCASE_SLIDES.length),
            className: 'vs-btn-secondary p-2',
          }, h(Icon, { name: 'ChevronRight', className: 'w-4 h-4' })),
          idx === 5 && onNavigate && h('button', {
            type: 'button',
            onClick: () => onNavigate('insurance'),
            className: 'vs-btn-primary text-xs ml-1',
          }, 'Explore')
        )
      )
    );
  }

  function VendorEcosystemGraph({ orgInfo, vendors, isDemo, onOpenVendors }) {
    const topVendors = (vendors || []).slice(0, 4);
    const orgName = (orgInfo && orgInfo.name) || 'Your Organisation';
    return h(
      'div',
      { className: 'vs-card p-5 space-y-4' },
      h('div', { className: 'flex flex-wrap items-center justify-between gap-2' },
        h('div', null,
          h('div', { className: 'text-[10px] font-mono uppercase tracking-widest text-cyan-400' }, 'VENDOR ECOSYSTEM TOPOLOGY'),
          h('h3', { className: 'text-sm font-bold text-slate-900 mt-0.5' }, 'Connected Third-Party Cyber Exposure Map')
        ),
        h('div', { className: 'flex items-center gap-2' },
          isDemo && h('span', { className: 'vs-pill vs-pill-amber' }, 'DEMO DATA · Illustrative 4th-Party'),
          h('button', { type: 'button', onClick: onOpenVendors, className: 'vs-btn-secondary text-xs' }, 'Inspect Vendors')
        )
      ),
      topVendors.length === 0
        ? h('div', { className: 'vs-subcard p-6 text-center text-xs text-slate-500' }, 'No external vendors onboarded yet. Add a vendor in Vendor Management to visualise your ecosystem.')
        : h('div', { className: 'grid grid-cols-1 lg:grid-cols-3 gap-4 items-center' },
            // Center / Left Hub: Customer Organisation
            h('div', { className: 'vs-subcard p-4 border-cyan-500/30 flex flex-col justify-between gap-2' },
              h('div', { className: 'flex items-center gap-2.5' },
                h('div', { className: 'w-9 h-9 rounded-lg flex items-center justify-center bg-cyan-500/15 border border-cyan-400/40 text-cyan-300' }, h(Icon, { name: 'Landmark', className: 'w-5 h-5' })),
                h('div', { className: 'min-w-0' },
                  h('div', { className: 'text-[10px] font-mono text-cyan-300 uppercase' }, 'PRIMARY INSTITUTION'),
                  h('div', { className: 'text-sm font-bold text-slate-900 truncate' }, orgName)
                )
              ),
              h('div', { className: 'text-[11px] text-slate-500' }, `${vendors.length} active vendor connection(s) monitored`)
            ),
            // Right 2 columns: Connected Vendors -> Illustrative Cloud/Sub-processor
            h('div', { className: 'lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5' },
              topVendors.map((v) =>
                h('div', { key: v.id, className: 'vs-subcard p-3 flex items-center justify-between gap-3' },
                  h('div', { className: 'min-w-0' },
                    h('div', { className: 'text-xs font-bold text-slate-900 truncate' }, v.name),
                    h('div', { className: 'text-[11px] text-slate-500 truncate' }, `${v.category} · ${v.criticality} Criticality`),
                    isDemo && h('div', { className: 'text-[10px] font-mono text-slate-400 mt-0.5 truncate' }, '↳ Cloud Infrastructure / Sub-processor (Demo)')
                  ),
                  h('div', { className: 'text-right shrink-0 space-y-1' },
                    h(StatusBadge, { status: v.risk_level }),
                    h('div', { className: 'text-[11px] font-mono text-slate-400' }, `${v.risk_score}/100`)
                  )
                )
              )
            )
          )
    );
  }

  /* ------------------------------------------------------------------ */
  /* PART 5: Obsidian Cyber-Glass Top-Nav SaaS Dashboard                */
  /* ------------------------------------------------------------------ */

  const NAV_SECTIONS = [
    { id: 'overview', label: 'Overview', icon: 'Activity' },
    { id: 'vendors', label: 'Vendor Management', icon: 'Building2' },
    { id: 'compliance', label: 'Compliance Centre', icon: 'ShieldCheck' },
    { id: 'vault', label: 'Evidence & Document Vault', icon: 'FileLock2' },
    { id: 'passport', label: 'Vendor Cyber Passport', icon: 'FileCheck' },
    { id: 'access', label: 'Consent & Access Sharing', icon: 'KeyRound' },
    { id: 'remediation', label: 'Remediation Centre', icon: 'AlertTriangle' },
    { id: 'analytics', label: 'Security Analytics', icon: 'BarChart3' },
    { id: 'ai', label: 'AI Security Assistant', icon: 'Sparkles' },
    { id: 'audit', label: 'Audit Trail', icon: 'History' },
    { id: 'insurance', label: 'Cyber Insurance Connect', icon: 'Shield' },
    { id: 'notifications', label: 'Notifications', icon: 'Bell' },
    { id: 'settings', label: 'Account & Settings', icon: 'Settings' },
  ];

  const NAV_GROUPS = {
    verify: {
      label: 'VERIFY',
      pillar: 'verify',
      icon: 'ShieldCheck',
      items: [
        { id: 'vendors', label: 'Vendor Management', desc: 'Onboard & assess suppliers', icon: 'Building2' },
        { id: 'compliance', label: 'Security Questionnaires & Compliance', desc: 'Controls & India regulatory mapping', icon: 'FileCheck' },
        { id: 'vault', label: 'Evidence & Document Vault', desc: 'Encrypted PDFs & analyst review', icon: 'FileLock2' },
        { id: 'passport', label: 'Vendor Cyber Passport', desc: 'Portable verified risk profile', icon: 'Shield' },
        { id: 'access', label: 'Consent-Based Sharing', desc: 'Time-bound grants & revocation', icon: 'KeyRound' },
      ],
    },
    defend: {
      label: 'DEFEND',
      pillar: 'defend',
      icon: 'Activity',
      items: [
        { id: 'remediation', label: 'Remediation Centre', desc: 'Track findings & closure SLAs', icon: 'AlertTriangle' },
        { id: 'analytics', label: 'Security Analytics', desc: 'Risk distribution & trends', icon: 'BarChart3' },
        { id: 'ai', label: 'AI Security Assistant', desc: 'Preliminary policy mapping', icon: 'Sparkles' },
        { id: 'audit', label: 'Audit Trail', desc: 'Append-only governance logs', icon: 'History' },
      ],
    },
    insure: {
      label: 'INSURE SMARTER',
      pillar: 'insure',
      icon: 'Shield',
      items: [
        { id: 'insurance', insTab: 'readiness', label: 'Insurance Readiness', desc: '9-domain readiness indicator', icon: 'ShieldCheck' },
        { id: 'insurance', insTab: 'explorer', label: 'Coverage Explorer', desc: '8 cyber coverage categories', icon: 'Sparkles' },
        { id: 'insurance', insTab: 'partners', label: 'Potential Insurance Partners', desc: 'Demonstration directory', icon: 'Landmark' },
        { id: 'insurance', insTab: 'enquiries', label: 'Insurance Enquiries', desc: 'Simulated consent enquiries', icon: 'Share2' },
        { id: 'insurance', insTab: 'policies', label: 'Policy Vault & Renewals', desc: 'Private policy docs & expiry', icon: 'FolderLock' },
        { id: 'insurance', insTab: 'incidents', label: 'Incident & Claims Readiness', desc: 'Timelines & summary PDF', icon: 'FileText' },
      ],
    },
  };

  function TriAegisApp() {
    const [user, setUser] = useState(null);
    const [orgInfo, setOrgInfo] = useState(null);
    const [booting, setBooting] = useState(true);
    const [activeSection, setActiveSection] = useState('overview');
    const [insuranceTab, setInsuranceTab] = useState('readiness');
    const [openMenu, setOpenMenu] = useState(null); // 'verify' | 'defend' | 'insure' | 'profile' | null
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    useEffect(() => {
      function onKey(e) {
        if (e.key === 'Escape') { setOpenMenu(null); setMobileMenuOpen(false); }
      }
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, []);

    // Core DB-derived states
    const [metrics, setMetrics] = useState(null);
    const [vendors, setVendors] = useState([]);
    const [selectedVendorId, setSelectedVendorId] = useState('');
    const [vendorPassport, setVendorPassport] = useState(null);
    const [orgPassport, setOrgPassport] = useState(null);
    const [reviewerQueue, setReviewerQueue] = useState([]);
    const [remediations, setRemediations] = useState([]);
    const [requests, setRequests] = useState([]);
    const [grants, setGrants] = useState([]);
    const [auditEvents, setAuditEvents] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [adminOverview, setAdminOverview] = useState(null);
    const [regulatoryInfo, setRegulatoryInfo] = useState(null);

    // UI states
    const [loadingData, setLoadingData] = useState(false);
    const [dataError, setDataError] = useState('');
    const [toasts, setToasts] = useState([]);
    const [pdfModal, setPdfModal] = useState(null);

    // Filters & Forms
    const [vendorSearch, setVendorSearch] = useState('');
    const [vendorCritFilter, setVendorCritFilter] = useState('ALL');
    const [newVendorForm, setNewVendorForm] = useState({ name: '', category: 'Cloud SaaS', criticality: 'High', data_classification: 'Confidential', contact_name: '', contact_email: '' });
    const [uploadCtrlId, setUploadCtrlId] = useState('IFSCA-AC-01');
    const [uploadNote, setUploadNote] = useState('');
    const [uploading, setUploading] = useState(false);
    const [newRemForm, setNewRemForm] = useState({ vendor_id: '', title: '', owner: '', priority: 'High', due_date: '2027-02-15', comments: '' });
    const [inviteForm, setInviteForm] = useState({ email: '', full_name: '', role: 'vendor_user', org_id: '' });
    const [invitations, setInvitations] = useState([]);
    const [lastInviteToken, setLastInviteToken] = useState('');
    const [newOrgForm, setNewOrgForm] = useState({ name: '', category: 'Banking & FinTech', location: 'India', cin: 'U72900IN2026PTC000001', cloud_region: 'AWS ap-south-1 (Mumbai)' });
    const [auditSearch, setAuditSearch] = useState('');
    const [auditOutcome, setAuditOutcome] = useState('ALL');
    const [aiText, setAiText] = useState('');
    const [aiDocId, setAiDocId] = useState('');
    const [aiResult, setAiResult] = useState(null);
    const [aiLoading, setAiLoading] = useState(false);

    const addToast = useCallback((message, tone = 'info') => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5000);
    }, []);

    const refreshAll = useCallback(async (u) => {
      if (!u) return;
      setLoadingData(true);
      setDataError('');
      try {
        if (u.role === 'insurance_partner') {
          setActiveSection('insurance');
          setLoadingData(false);
          return;
        }
        const oid = u.org_id || 'org-apex';
        const calls = [
          API.apiFetch('/api/metrics/live').then(setMetrics),
          API.apiFetch('/api/vendors').then((r) => {
            const list = r.vendors || [];
            setVendors(list);
            if (list.length) {
              setSelectedVendorId((prev) => prev || list[0].id);
            }
          }),
          API.apiFetch('/api/remediations').then((r) => setRemediations(r.remediations || [])),
          API.apiFetch('/api/access-requests').then((r) => setRequests(r.requests || [])),
          API.apiFetch('/api/access-grants').then((r) => setGrants(r.grants || [])),
          API.apiFetch('/api/audit?limit=100').then((r) => setAuditEvents(r.events || [])),
          API.apiFetch('/api/notifications').then((r) => setNotifications(r.notifications || [])),
          API.apiFetch(`/api/organizations/${oid}/passport`).then(setOrgPassport).catch(() => setOrgPassport(null)),
          API.apiFetch('/api/regulatory/india').then(setRegulatoryInfo).catch(() => {}),
        ];
        if (u.role === 'reviewer' || u.role === 'admin') {
          calls.push(API.apiFetch('/api/reviewer/queue').then((r) => setReviewerQueue(r.documents || [])));
        }
        if (u.role === 'admin') {
          calls.push(API.apiFetch('/api/admin/overview').then(setAdminOverview));
        }
        if (u.role === 'admin' || u.role === 'org_admin') {
          calls.push(API.apiFetch('/api/auth/invitations').then((r) => setInvitations(r.invitations || [])).catch(() => {}));
        }
        await Promise.all(calls);
      } catch (err) {
        setDataError(err.message || 'Failed to load workspace data.');
      } finally {
        setLoadingData(false);
      }
    }, []);

    useEffect(() => {
      if (!user || !selectedVendorId) return;
      API.apiFetch(`/api/vendors/${selectedVendorId}/passport`).then(setVendorPassport).catch(() => setVendorPassport(null));
    }, [user, selectedVendorId]);

    useEffect(() => {
      const tok = API.getToken();
      if (!tok) { setBooting(false); return; }
      API.apiFetch('/api/auth/me')
        .then((me) => {
          setUser(me.user);
          setOrgInfo(me.organization);
          return refreshAll(me.user);
        })
        .catch(() => { API.setToken(''); setUser(null); })
        .finally(() => setBooting(false));
    }, [refreshAll]);

    async function handleLogout() {
      try { await API.apiFetch('/api/auth/logout', { method: 'POST' }); } catch {}
      API.setToken('');
      setUser(null);
      setOrgInfo(null);
      setVendors([]);
      setSelectedVendorId('');
      setVendorPassport(null);
      setOrgPassport(null);
      setActiveSection('overview');
    }

    async function openSecurePdf(doc) {
      try {
        const res = await API.apiFetch(`/api/documents/${doc.id}/ticket`, { method: 'POST' });
        setPdfModal({ ...doc, download_url: res.download_url });
      } catch (err) {
        addToast(err.message || 'Failed to open encrypted PDF.', 'error');
      }
    }

    async function handleCreateVendor(e) {
      e.preventDefault();
      try {
        const res = await API.apiFetch('/api/vendors', { method: 'POST', body: newVendorForm });
        addToast(`Added vendor ${res.name} (${res.passport_id}).`);
        setNewVendorForm({ name: '', category: 'Cloud SaaS', criticality: 'High', data_classification: 'Confidential', contact_name: '', contact_email: '' });
        setSelectedVendorId(res.id);
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Failed to add vendor.', 'error');
      }
    }

    async function handleUpdateVendorCrit(vid, criticality) {
      try {
        await API.apiFetch(`/api/vendors/${vid}`, { method: 'PATCH', body: { criticality } });
        addToast('Vendor criticality updated.');
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Update failed.', 'error');
      }
    }

    async function handleUploadPdf(orgId, controlId, fileObj, useMock) {
      setUploading(true);
      try {
        let body;
        if (useMock) {
          body = { file_name: `${controlId}_Evidence_2026.pdf`, use_mock_pdf: true, summary_note: uploadNote || 'Evidence submitted for human review.' };
        } else {
          const buf = await fileObj.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let bin = '';
          bytes.forEach((b) => { bin += String.fromCharCode(b); });
          body = { file_name: fileObj.name, content_base64: btoa(bin), use_mock_pdf: false, summary_note: uploadNote };
        }
        const res = await API.apiFetch(`/api/organizations/${orgId}/controls/${controlId}/documents`, { method: 'POST', body });
        addToast(res.message || 'PDF encrypted & queued for review.');
        setUploadNote('');
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Upload failed.', 'error');
      } finally {
        setUploading(false);
      }
    }

    async function handleReviewDecision(docId, decision) {
      try {
        await API.apiFetch(`/api/reviewer/documents/${docId}/decision`, {
          method: 'POST',
          body: { decision, comment: decision === 'approve' ? 'Verified by Compliance Reviewer.' : 'Rejected: missing independent sign-off.' },
        });
        addToast(`Evidence ${decision === 'approve' ? 'approved' : 'rejected'}.`);
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Review decision failed.', 'error');
      }
    }

    async function handleCreateRemediation(e) {
      e.preventDefault();
      try {
        await API.apiFetch('/api/remediations', { method: 'POST', body: { ...newRemForm, vendor_id: newRemForm.vendor_id || selectedVendorId || null } });
        addToast('Remediation action created.');
        setNewRemForm({ vendor_id: '', title: '', owner: '', priority: 'High', due_date: '2027-02-15', comments: '' });
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Failed to create remediation.', 'error');
      }
    }

    async function handleUpdateRemediation(rid, status) {
      try {
        await API.apiFetch(`/api/remediations/${rid}`, { method: 'PATCH', body: { status } });
        addToast(`Remediation updated to ${status}.`);
        await refreshAll(user);
        if (selectedVendorId) {
          API.apiFetch(`/api/vendors/${selectedVendorId}/passport`).then(setVendorPassport).catch(() => {});
        }
      } catch (err) {
        addToast(err.message || 'Remediation update failed.', 'error');
      }
    }

    async function handleCreateInvite(e) {
      e.preventDefault();
      try {
        const res = await API.apiFetch('/api/auth/invitations', { method: 'POST', body: { ...inviteForm, org_id: inviteForm.org_id || user.org_id || null } });
        setLastInviteToken(res.token);
        addToast(`Single-use invitation created for ${res.email}.`);
        setInviteForm({ email: '', full_name: '', role: 'vendor_user', org_id: '' });
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Invitation failed.', 'error');
      }
    }

    async function handleRevokeInvitation(token) {
      try {
        await API.apiFetch(`/api/auth/invitations/${token}`, { method: 'DELETE' });
        addToast('Invitation revoked.');
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Failed to revoke invitation.', 'error');
      }
    }

    async function handleCreateOrg(e) {
      e.preventDefault();
      try {
        const res = await API.apiFetch('/api/admin/organizations', { method: 'POST', body: newOrgForm });
        addToast(`Created organization ${res.name} (${res.passport_id}).`);
        setNewOrgForm({ name: '', category: 'Banking & FinTech', location: 'India', cin: 'U72900IN2026PTC000001', cloud_region: 'AWS ap-south-1 (Mumbai)' });
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Failed to create organization.', 'error');
      }
    }

    async function handleToggleUser(uid) {
      try {
        await API.apiFetch(`/api/admin/users/${uid}/toggle`, { method: 'POST' });
        addToast('User access status updated.');
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Failed to update user.', 'error');
      }
    }

    async function handleUpdateUserRole(uid, role) {
      try {
        await API.apiFetch(`/api/admin/users/${uid}/role`, { method: 'PATCH', body: { role } });
        addToast('User role updated.');
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Failed to update role.', 'error');
      }
    }

    async function handleResetDemo() {
      try {
        const res = await API.apiFetch('/api/demo/reset', { method: 'POST' });
        addToast(res.message || 'Demo sandbox reset.');
        await refreshAll(user);
      } catch (err) {
        addToast(err.message || 'Demo reset failed.', 'error');
      }
    }

    async function handleAiAnalyze(e) {
      e.preventDefault();
      setAiLoading(true);
      try {
        const res = await API.apiFetch('/api/ai/analyze', {
          method: 'POST',
          body: { org_id: (user && user.org_id) || 'org-apex', document_id: aiDocId || null, policy_text: aiText },
        });
        setAiResult(res);
      } catch (err) {
        addToast(err.message || 'Analysis failed.', 'error');
      } finally {
        setAiLoading(false);
      }
    }

    // Derived collections (always before early returns)
    const unreadNotifs = notifications.filter((n) => !n.is_read).length;
    const filteredVendors = useMemo(() => {
      return vendors.filter((v) => {
        const mSearch = !vendorSearch || `${v.name} ${v.category} ${v.passport_id} ${v.contact_name}`.toLowerCase().includes(vendorSearch.toLowerCase());
        const mCrit = vendorCritFilter === 'ALL' || v.criticality === vendorCritFilter;
        return mSearch && mCrit;
      });
    }, [vendors, vendorSearch, vendorCritFilter]);

    const vaultDocs = useMemo(() => {
      if (reviewerQueue.length) return reviewerQueue;
      if (!orgPassport || !orgPassport.controls) return [];
      const docs = [];
      orgPassport.controls.forEach((c) => (c.documents || []).forEach((d) => docs.push({ ...d, control_title: c.title })));
      return docs;
    }, [reviewerQueue, orgPassport]);

    const filteredAudit = useMemo(() => {
      return auditEvents.filter((ev) => {
        const mSearch = !auditSearch || `${ev.action} ${ev.user_email || ''} ${ev.details}`.toLowerCase().includes(auditSearch.toLowerCase());
        const mOut = auditOutcome === 'ALL' || ev.outcome === auditOutcome;
        return mSearch && mOut;
      });
    }, [auditEvents, auditSearch, auditOutcome]);

    if (booting) {
      return h('div', { className: 'min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600' }, 'Loading TriAegis...');
    }

    if (!user) {
      return h(
        React.Fragment,
        null,
        h(AuthScreen, {
          onAuthenticated: async (u) => {
            setUser(u);
            setActiveSection('overview');
            const me = await API.apiFetch('/api/auth/me').catch(() => null);
            if (me) setOrgInfo(me.organization);
            await refreshAll(u);
          },
          onToast: addToast,
        }),
        h(ToastStack, { toasts, onDismiss: (id) => setToasts((p) => p.filter((t) => t.id !== id)) })
      );
    }

    const vStats = (metrics && metrics.vendor_stats) || {};
    const indicators = (metrics && metrics.indicators) || {};

    /* ---------------------------------------------------------------- */
    /* 12 Dashboard Sections                                            */
    /* ---------------------------------------------------------------- */

    function renderOverview() {
      const highPriority = vendors.filter((v) => v.risk_level === 'Critical' || v.risk_level === 'High').slice(0, 5);
      const isDemo = String(user.email || '').endsWith('.demo');
      const totalVendors = vStats.total_vendors ?? vendors.length;
      const highCritCount = ((vStats.risk_distribution || {}).Critical || 0) + ((vStats.risk_distribution || {}).High || 0);
      const pendingReviews = indicators.pending_compliance_reviews ?? 0;
      const openRems = vStats.open_remediations ?? 0;
      const readinessPct = indicators.avg_business_cyber_readiness ?? 0;

      return h(
        'div',
        { className: 'space-y-6 vs-animate-fade' },
        // A. Hero Section
        h(
          'div',
          { className: 'vs-hero-card p-6 lg:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6' },
          h('div', { className: 'space-y-3 max-w-2xl' },
            h('div', { className: 'flex items-center gap-2 flex-wrap' },
              h('span', { className: 'vs-pill vs-pill-teal' }, roleLabel(user.role)),
              orgInfo && h('span', { className: 'vs-pill vs-pill-slate font-mono' }, `${orgInfo.name} · ${orgInfo.passport_id}`),
              isDemo && h('span', { className: 'vs-pill vs-pill-amber font-mono' }, 'DEMO DATA')
            ),
            h('h2', { className: 'text-2xl sm:text-3xl font-bold text-white leading-tight' }, 'Third-Party Cyber Risk. One Connected Platform.'),
            h('p', { className: 'text-xs sm:text-sm text-slate-300 leading-relaxed' }, 'Verify vendor security, strengthen cyber resilience, and organize insurance readiness through one intelligent platform.'),
            h('div', { className: 'flex flex-wrap items-center gap-2.5 pt-1' },
              h('button', { type: 'button', onClick: () => setActiveSection('vendors'), className: 'vs-btn-primary text-xs' },
                'Explore & Assess Vendors',
                h(Icon, { name: 'ArrowRight', className: 'w-3.5 h-3.5' })
              ),
              h('button', { type: 'button', onClick: () => setActiveSection('analytics'), className: 'vs-btn-secondary text-xs' }, 'View Risk Intelligence')
            )
          ),
          h('div', { className: 'flex items-center gap-5 shrink-0' },
            orgPassport && orgPassport.score && h(ScoreRing, { score: orgPassport.score.total_score, max: orgPassport.score.total_weight || 100 }),
            h('div', { className: 'hidden sm:block vs-subcard p-3.5 space-y-1.5 text-[11px] min-w-[175px]' },
              h('div', { className: 'font-mono text-[10px] uppercase tracking-wider text-cyan-300' }, 'LIVE POSTURE'),
              h('div', { className: 'flex justify-between' }, h('span', { className: 'text-slate-400' }, 'Vendors'), h('span', { className: 'font-mono font-semibold text-white' }, totalVendors)),
              h('div', { className: 'flex justify-between' }, h('span', { className: 'text-slate-400' }, 'Readiness'), h('span', { className: 'font-mono font-semibold text-emerald-400' }, `${readinessPct}%`)),
              h('div', { className: 'flex justify-between' }, h('span', { className: 'text-slate-400' }, 'Open Rem.'), h('span', { className: 'font-mono font-semibold text-amber-300' }, openRems))
            )
          )
        ),

        // B. Visual Showcase Carousel
        h(CyberShowcaseCarousel, { onNavigate: (sec) => setActiveSection(sec) }),

        // C. Intelligent Metrics Section
        h(
          'div',
          { className: 'ta-grid-5' },
          [
            { label: 'Total Vendors', value: totalVendors, sub: `${vStats.avg_completion ?? 0}% avg completion`, pill: 'vs-pill vs-pill-teal' },
            { label: 'Critical / High Risk', value: highCritCount, sub: 'Immediate attention', pill: 'vs-pill vs-pill-rose' },
            { label: 'Pending Reviews', value: pendingReviews, sub: 'Human analyst queue', pill: 'vs-pill vs-pill-amber' },
            { label: 'Open Remediations', value: openRems, sub: `${vStats.overdue_remediations ?? 0} overdue`, pill: 'vs-pill vs-pill-blue' },
            { label: 'Insurance Readiness', value: `${readinessPct}%`, sub: 'Independent indicator', pill: 'vs-pill vs-pill-emerald' },
          ].map((k) =>
            h('div', { key: k.label, className: 'vs-card vs-card-hover p-4 space-y-2' },
              h('div', { className: 'text-[11px] font-mono uppercase tracking-wider text-slate-500' }, k.label),
              h('div', { className: 'text-2xl font-bold tabular-nums text-slate-900' }, k.value),
              h('span', { className: k.pill }, k.sub)
            )
          )
        ),

        // E. Connected Pillars Section
        h(
          'div',
          { className: 'vs-grid-3' },
          [
            {
              pillar: 'verify', accent: '#22D3EE', tag: 'PILLAR 01', title: 'VERIFY',
              desc: 'Vendor security assessments, questionnaires, encrypted PDF evidence, and consent-based Cyber Passports.',
              metric: `${totalVendors} Vendors · ${pendingReviews} Pending`,
              cta: 'Open Vendor Verification', sec: 'vendors', icon: 'ShieldCheck',
            },
            {
              pillar: 'defend', accent: '#818CF8', tag: 'PILLAR 02', title: 'DEFEND',
              desc: 'Continuous risk intelligence, remediation tracking, AI policy analysis, and append-only audit trails.',
              metric: `${openRems} Open Remediations`,
              cta: 'Open Risk & Remediation', sec: 'remediation', icon: 'Activity',
            },
            {
              pillar: 'insure', accent: '#34D399', tag: 'PILLAR 03', title: 'INSURE SMARTER',
              desc: '9-domain Cyber Insurance Readiness, Coverage Explorer, Policy Vault, and Incident & Claims Readiness.',
              metric: `${readinessPct}% Readiness Score`,
              cta: 'Open Insurance Connect', sec: 'insurance', icon: 'Shield',
            },
          ].map((p) =>
            h('div', { key: p.pillar, 'data-pillar': p.pillar, className: 'ta-pillar-card flex flex-col justify-between gap-4' },
              h('div', { style: { position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: `linear-gradient(90deg, ${p.accent}, transparent)` } }),
              h('div', { className: 'space-y-2.5' },
                h('div', { className: 'flex items-center justify-between' },
                  h('span', { className: 'text-[10px] font-mono uppercase tracking-widest', style: { color: p.accent } }, p.tag),
                  h('div', { className: 'w-8 h-8 rounded-lg flex items-center justify-center', style: { background: `${p.accent}1A`, color: p.accent } }, h(Icon, { name: p.icon, className: 'w-4 h-4' }))
                ),
                h('h3', { className: 'text-lg font-bold', style: { color: p.accent } }, p.title),
                h('p', { className: 'text-xs text-slate-600 leading-relaxed' }, p.desc)
              ),
              h('div', { className: 'pt-3 border-t border-slate-200 flex items-center justify-between gap-2' },
                h('span', { className: 'text-[11px] font-mono text-slate-500' }, p.metric),
                h('button', { type: 'button', onClick: () => setActiveSection(p.sec), className: 'vs-btn-secondary text-xs' }, p.cta)
              )
            )
          )
        ),

        // F. Vendor Ecosystem Visualization
        h(VendorEcosystemGraph, { orgInfo, vendors, isDemo, onOpenVendors: () => setActiveSection('vendors') }),

        // D. Risk Intelligence Section
        h(
          'div',
          { className: 'vs-grid-2' },
          h('div', { className: 'vs-card p-5 space-y-4' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Vendor Risk Distribution'),
            h(RiskDistributionBar, { dist: vStats.risk_distribution })
          ),
          h('div', { className: 'vs-card p-5 space-y-3' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Upcoming Evidence Expiry'),
            (vStats.upcoming_expiry || []).length === 0
              ? h('div', { className: 'text-xs text-slate-500 py-4' }, 'No expiring evidence records.')
              : (vStats.upcoming_expiry || []).slice(0, 4).map((d) =>
                  h('div', { key: d.id, className: 'vs-subcard p-3 flex items-center justify-between gap-3 text-xs' },
                    h('div', { className: 'min-w-0' },
                      h('div', { className: 'font-semibold text-slate-800 truncate' }, d.file_name),
                      h('div', { className: 'text-[11px] font-mono text-slate-500' }, `${d.control_id} · Expires ${d.expiry_date}`)
                    ),
                    h(StatusBadge, { status: d.review_status })
                  )
                )
          )
        ),

        h(
          'div',
          { className: 'vs-grid-2' },
          h('div', { className: 'vs-card overflow-hidden' },
            h('div', { className: 'p-4 border-b border-slate-200 font-bold text-sm text-slate-900' }, 'High-Priority Vendors'),
            highPriority.length === 0
              ? h('div', { className: 'p-5 text-xs text-slate-500' }, 'No high or critical risk vendors flagged.')
              : h('table', { className: 'vs-table' },
                  h('thead', null, h('tr', null, h('th', null, 'Vendor'), h('th', null, 'Risk'), h('th', null, 'Score'))),
                  h('tbody', null,
                    highPriority.map((v) =>
                      h('tr', { key: v.id },
                        h('td', null, h('div', { className: 'font-semibold' }, v.name), h('div', { className: 'text-[11px] text-slate-500' }, v.category)),
                        h('td', null, h(StatusBadge, { status: v.risk_level })),
                        h('td', { className: 'font-mono font-semibold' }, `${v.risk_score}/100`)
                      )
                    )
                  )
                )
          ),
          h('div', { className: 'vs-card p-5 space-y-2.5' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Recent Activity'),
            auditEvents.slice(0, 5).map((ev) =>
              h('div', { key: ev.event_id, className: 'vs-subcard p-3 flex items-center justify-between gap-2 text-xs' },
                h('div', { className: 'min-w-0' },
                  h('div', { className: 'font-mono font-semibold text-blue-700 truncate' }, ev.action),
                  h('div', { className: 'text-[11px] text-slate-500 truncate' }, ev.details)
                ),
                h(StatusBadge, { status: ev.outcome })
              )
            )
          )
        ),

        // Guided Demo Strip (only for .demo accounts)
        isDemo &&
          h('div', { className: 'vs-card p-5 space-y-3 border-blue-200 bg-blue-50/40' },
            h('div', { className: 'flex items-center justify-between flex-wrap gap-2' },
              h('div', null,
                h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Guided Demo Workflow (DEMO DATA)'),
                h('p', { className: 'text-xs text-slate-600' }, 'Walk evaluators through the complete vendor risk and cyber insurance lifecycle in 4 steps.')
              ),
              h('button', { type: 'button', onClick: handleResetDemo, className: 'vs-btn-secondary text-xs' }, 'Reset Demo Data')
            ),
            h('div', { className: 'grid grid-cols-1 sm:grid-cols-4 gap-2.5' },
              [
                { step: '1. Vendor Portfolio', desc: 'Inspect or add vendors & criticality', sec: 'vendors' },
                { step: '2. Compliance & Evidence', desc: 'Upload PDF & track control score', sec: 'compliance' },
                { step: '3. Cyber Insurance Connect', desc: 'Readiness, coverage & policy vault', sec: 'insurance' },
                { step: '4. Cyber Passport', desc: 'Export live vendor risk profile', sec: 'passport' },
              ].map((g) =>
                h('button', { key: g.sec, type: 'button', onClick: () => setActiveSection(g.sec), className: 'vs-subcard p-3 text-left hover:border-blue-400 transition-colors' },
                  h('div', { className: 'text-xs font-bold text-blue-700' }, g.step),
                  h('div', { className: 'text-[11px] text-slate-500 mt-0.5' }, g.desc)
                )
              )
            )
          )
      );
    }

    function renderAnalytics() {
      const catDist = vStats.category_distribution || {};
      const evDist = vStats.evidence_distribution || {};
      return h(
        'div',
        { className: 'space-y-6 vs-animate-fade' },
        h(
          'div',
          { className: 'vs-grid-2' },
          h('div', { className: 'vs-card p-5 space-y-4' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Control Coverage by Domain'),
            h(DomainCoverageChart, { controls: orgPassport ? orgPassport.controls : [] })
          ),
          h('div', { className: 'vs-card p-5 space-y-4' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Evidence Status & Category Breakdown'),
            h('div', { className: 'grid grid-cols-3 gap-2.5 text-center' },
              ['Approved', 'Pending', 'Rejected'].map((k) =>
                h('div', { key: k, className: 'vs-subcard p-3' },
                  h('div', { className: 'text-xs text-slate-500' }, k),
                  h('div', { className: 'text-xl font-bold text-slate-900' }, evDist[k] || 0)
                )
              )
            ),
            h('div', { className: 'space-y-2 pt-2' },
              Object.entries(catDist).map(([cat, cnt]) =>
                h('div', { key: cat, className: 'flex items-center justify-between text-xs vs-subcard px-3 py-2' },
                  h('span', { className: 'font-medium text-slate-700' }, cat),
                  h('span', { className: 'font-mono font-semibold text-blue-700' }, `${cnt} vendor(s)`)
                )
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
        h('div', { className: 'vs-card p-4 flex flex-col sm:flex-row gap-3 justify-between' },
          h('input', { type: 'search', placeholder: 'Search vendors...', value: vendorSearch, onChange: (e) => setVendorSearch(e.target.value), className: 'vs-input sm:max-w-md' }),
          h('select', { value: vendorCritFilter, onChange: (e) => setVendorCritFilter(e.target.value), className: 'vs-select sm:w-44' },
            h('option', { value: 'ALL' }, 'All Criticality'),
            ['Critical', 'High', 'Medium', 'Low'].map((c) => h('option', { key: c, value: c }, c))
          )
        ),
        (user.role === 'org_admin' || user.role === 'admin') &&
          h('form', { onSubmit: handleCreateVendor, className: 'vs-card p-5 space-y-3' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Add New Vendor'),
            h('div', { className: 'grid grid-cols-1 sm:grid-cols-3 gap-3' },
              h('input', { required: true, placeholder: 'Vendor Name', value: newVendorForm.name, onChange: (e) => setNewVendorForm({ ...newVendorForm, name: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, placeholder: 'Category', value: newVendorForm.category, onChange: (e) => setNewVendorForm({ ...newVendorForm, category: e.target.value }), className: 'vs-input' }),
              h('select', { value: newVendorForm.criticality, onChange: (e) => setNewVendorForm({ ...newVendorForm, criticality: e.target.value }), className: 'vs-select' },
                ['Critical', 'High', 'Medium', 'Low'].map((c) => h('option', { key: c, value: c }, `${c} Criticality`))
              ),
              h('input', { placeholder: 'Data Classification', value: newVendorForm.data_classification, onChange: (e) => setNewVendorForm({ ...newVendorForm, data_classification: e.target.value }), className: 'vs-input' }),
              h('input', { placeholder: 'Contact Name', value: newVendorForm.contact_name, onChange: (e) => setNewVendorForm({ ...newVendorForm, contact_name: e.target.value }), className: 'vs-input' }),
              h('input', { type: 'email', placeholder: 'Contact Email', value: newVendorForm.contact_email, onChange: (e) => setNewVendorForm({ ...newVendorForm, contact_email: e.target.value }), className: 'vs-input' })
            ),
            h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Create Vendor & Initialize Passport')
          ),
        h('div', { className: 'vs-card overflow-hidden' },
          h('div', { className: 'overflow-x-auto' },
            h('table', { className: 'vs-table' },
              h('thead', null, h('tr', null, h('th', null, 'Vendor'), h('th', null, 'Criticality'), h('th', null, 'Data Class'), h('th', null, 'Risk Score'), h('th', null, 'Progress'), h('th', null, 'Actions'))),
              h('tbody', null,
                filteredVendors.map((v) =>
                  h('tr', { key: v.id },
                    h('td', null, h('div', { className: 'font-semibold text-slate-900' }, v.name), h('div', { className: 'text-[11px] text-slate-500' }, `${v.category} · ${v.contact_email}`)),
                    h('td', null,
                      h('select', { value: v.criticality, onChange: (e) => handleUpdateVendorCrit(v.id, e.target.value), className: 'vs-select text-xs py-1' },
                        ['Critical', 'High', 'Medium', 'Low'].map((c) => h('option', { key: c, value: c }, c))
                      )
                    ),
                    h('td', { className: 'text-xs' }, v.data_classification),
                    h('td', null, h('div', { className: 'flex items-center gap-2' }, h('span', { className: 'font-mono font-bold' }, `${v.risk_score}/100`), h(StatusBadge, { status: v.risk_level }))),
                    h('td', { className: 'font-mono text-xs' }, `${v.assessment_progress}%`),
                    h('td', null, h('button', { onClick: () => { setSelectedVendorId(v.id); setActiveSection('passport'); }, className: 'vs-btn-secondary text-xs' }, 'Cyber Passport'))
                  )
                )
              )
            )
          )
        )
      );
    }

    function renderCompliance() {
      if (user.role === 'reviewer') {
        return h('div', { className: 'vs-card overflow-hidden vs-animate-fade' },
          h('div', { className: 'p-4 border-b border-slate-200 flex items-center justify-between' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Human Compliance Review Queue'),
            h('span', { className: 'vs-pill vs-pill-amber' }, `${reviewerQueue.filter((d) => d.review_status === 'Pending').length} Pending`)
          ),
          h('div', { className: 'overflow-x-auto' },
            h('table', { className: 'vs-table' },
              h('thead', null, h('tr', null, h('th', null, 'Organization'), h('th', null, 'Control'), h('th', null, 'Document'), h('th', null, 'Status'), h('th', null, 'Decision'))),
              h('tbody', null,
                reviewerQueue.map((d) =>
                  h('tr', { key: d.id },
                    h('td', { className: 'font-semibold' }, d.org_name),
                    h('td', null, h('div', { className: 'font-mono text-xs text-blue-700' }, d.control_id), h('div', { className: 'text-xs text-slate-600' }, d.control_title)),
                    h('td', { className: 'text-xs' }, d.file_name),
                    h('td', null, h(StatusBadge, { status: d.review_status })),
                    h('td', null,
                      h('div', { className: 'flex gap-2' },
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
      if (!orgPassport) return h('div', { className: 'vs-card p-8 text-center text-sm text-slate-500' }, 'No compliance controls available.');
      return h('div', { className: 'space-y-5 vs-animate-fade' },
        h('div', { className: 'vs-card p-5 space-y-3' },
          h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Submit Encrypted Evidence (PDF)'),
          h('div', { className: 'grid grid-cols-1 md:grid-cols-3 gap-3' },
            h('select', { value: uploadCtrlId, onChange: (e) => setUploadCtrlId(e.target.value), className: 'vs-select' },
              (orgPassport.controls || []).map((c) => h('option', { key: c.id, value: c.id }, `${c.id} · ${c.title}`))
            ),
            h('input', { placeholder: 'Evidence note...', value: uploadNote, onChange: (e) => setUploadNote(e.target.value), className: 'vs-input' }),
            h('div', { className: 'flex gap-2' },
              h('label', { className: 'vs-btn-primary text-xs cursor-pointer flex-1 text-center' },
                uploading ? 'Encrypting...' : 'Upload PDF',
                h('input', { type: 'file', accept: 'application/pdf,.pdf', className: 'hidden', onChange: (e) => { if (e.target.files[0]) handleUploadPdf(orgPassport.organization.id, uploadCtrlId, e.target.files[0], false); e.target.value = ''; } })
              ),
              h('button', { type: 'button', onClick: () => handleUploadPdf(orgPassport.organization.id, uploadCtrlId, null, true), className: 'vs-btn-secondary text-xs' }, 'Demo PDF')
            )
          )
        ),
        h('div', { className: 'vs-card overflow-hidden' },
          h('table', { className: 'vs-table' },
            h('thead', null, h('tr', null, h('th', null, 'Control'), h('th', null, 'Domain'), h('th', null, 'Status'), h('th', null, 'Evidence'))),
            h('tbody', null,
              (orgPassport.controls || []).map((c) =>
                h('tr', { key: c.id },
                  h('td', null, h('div', { className: 'font-mono text-xs text-blue-700' }, c.id), h('div', { className: 'font-semibold' }, c.title)),
                  h('td', { className: 'text-xs text-slate-600' }, `${c.domain} (${c.earned_points}/${c.weight})`),
                  h('td', null, h(StatusBadge, { status: c.review_status })),
                  h('td', null, c.latest_document ? h('button', { onClick: () => openSecurePdf(c.latest_document), className: 'vs-btn-secondary text-xs' }, 'Preview PDF') : h('span', { className: 'text-xs text-slate-400' }, 'None'))
                )
              )
            )
          )
        ),
        regulatoryInfo &&
          h('div', { className: 'vs-card p-5 space-y-3' },
            h('div', { className: 'flex items-center justify-between flex-wrap gap-2' },
              h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Regulatory Intelligence — India'),
              h('span', { className: 'text-[11px] text-slate-500' }, regulatoryInfo.notice)
            ),
            h('div', { className: 'vs-grid-2' },
              (regulatoryInfo.frameworks || []).map((fw) =>
                h('div', { key: fw.document, className: 'vs-subcard p-4 space-y-1.5 text-xs' },
                  h('div', { className: 'flex items-center justify-between gap-2' },
                    h('span', { className: 'font-bold text-slate-900' }, `${fw.authority} · ${fw.publication_date}`),
                    h('span', { className: 'vs-pill vs-pill-blue' }, fw.category)
                  ),
                  h('div', { className: 'font-semibold text-blue-800' }, fw.document),
                  h('div', { className: 'text-slate-600' }, fw.requirement),
                  h('div', { className: 'text-[11px] text-slate-500' }, `${fw.applicability_notes} · Verified: ${fw.last_verified}`)
                )
              )
            )
          )
      );
    }

    function renderVault() {
      return h('div', { className: 'vs-card overflow-hidden vs-animate-fade' },
        h('div', { className: 'p-4 border-b border-slate-200' },
          h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Fernet-Encrypted Document Vault')
        ),
        vaultDocs.length === 0
          ? h('div', { className: 'p-8 text-center text-xs text-slate-500' }, 'No encrypted documents in vault.')
          : h('div', { className: 'overflow-x-auto' },
              h('table', { className: 'vs-table' },
                h('thead', null, h('tr', null, h('th', null, 'File'), h('th', null, 'Control'), h('th', null, 'Expiry'), h('th', null, 'Status'), h('th', null, 'Action'))),
                h('tbody', null,
                  vaultDocs.map((d) =>
                    h('tr', { key: d.id },
                      h('td', null, h('div', { className: 'font-semibold' }, d.file_name), h('div', { className: 'text-[11px] text-slate-500' }, fmtBytes(d.size_bytes))),
                      h('td', { className: 'font-mono text-xs text-blue-700' }, d.control_id),
                      h('td', { className: 'font-mono text-xs' }, d.expiry_date || '2027-06-30'),
                      h('td', null, h(StatusBadge, { status: d.review_status })),
                      h('td', null, h('button', { onClick: () => openSecurePdf(d), className: 'vs-btn-secondary text-xs' }, 'Decrypt & View'))
                    )
                  )
                )
              )
            )
      );
    }

    function renderRemediation() {
      return h('div', { className: 'space-y-5 vs-animate-fade' },
        h('form', { onSubmit: handleCreateRemediation, className: 'vs-card p-5 space-y-3' },
          h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Create Remediation Action'),
          h('div', { className: 'grid grid-cols-1 sm:grid-cols-4 gap-3' },
            h('input', { required: true, placeholder: 'Remediation Title', value: newRemForm.title, onChange: (e) => setNewRemForm({ ...newRemForm, title: e.target.value }), className: 'vs-input sm:col-span-2' }),
            h('input', { required: true, placeholder: 'Owner', value: newRemForm.owner, onChange: (e) => setNewRemForm({ ...newRemForm, owner: e.target.value }), className: 'vs-input' }),
            h('select', { value: newRemForm.priority, onChange: (e) => setNewRemForm({ ...newRemForm, priority: e.target.value }), className: 'vs-select' },
              ['Critical', 'High', 'Medium', 'Low'].map((p) => h('option', { key: p, value: p }, p))
            )
          ),
          h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Assign Remediation')
        ),
        h('div', { className: 'vs-card overflow-hidden' },
          h('div', { className: 'overflow-x-auto' },
            h('table', { className: 'vs-table' },
              h('thead', null, h('tr', null, h('th', null, 'Action'), h('th', null, 'Owner'), h('th', null, 'Priority'), h('th', null, 'Due Date'), h('th', null, 'Status'), h('th', null, 'Update'))),
              h('tbody', null,
                remediations.map((r) =>
                  h('tr', { key: r.id },
                    h('td', null, h('div', { className: 'font-semibold' }, r.title), h('div', { className: 'text-[11px] text-slate-500' }, r.comments)),
                    h('td', { className: 'text-xs' }, r.owner),
                    h('td', null, h(StatusBadge, { status: r.priority })),
                    h('td', { className: 'font-mono text-xs' }, r.due_date),
                    h('td', null, h(StatusBadge, { status: r.status })),
                    h('td', null,
                      r.status !== 'Resolved'
                        ? h('button', { onClick: () => handleUpdateRemediation(r.id, 'Resolved'), className: 'vs-btn-primary text-xs' }, 'Mark Resolved')
                        : h('span', { className: 'text-xs text-emerald-700 font-semibold' }, 'Completed')
                    )
                  )
                )
              )
            )
          )
        )
      );
    }

    function renderPassport() {
      return h('div', { className: 'space-y-5 vs-animate-fade' },
        h('div', { className: 'vs-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3' },
          h('select', { value: selectedVendorId, onChange: (e) => setSelectedVendorId(e.target.value), className: 'vs-select sm:max-w-md' },
            vendors.map((v) => h('option', { key: v.id, value: v.id }, `${v.name} (${v.passport_id})`))
          ),
          h('button', { type: 'button', onClick: () => window.print(), className: 'vs-btn-primary text-xs' }, 'Export / Print Cyber Passport')
        ),
        !vendorPassport
          ? h('div', { className: 'vs-card p-8 text-center text-sm text-slate-500' }, 'Select a vendor to view its Cyber Passport.')
          : h('div', { className: 'space-y-5' },
              h('div', { className: 'vs-hero-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-6' },
                h('div', { className: 'space-y-2' },
                  h('div', { className: 'flex items-center gap-2 flex-wrap' },
                    h('span', { className: 'px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/25 text-blue-200' }, 'Vendor Cyber Passport'),
                    h('span', { className: 'font-mono text-xs text-blue-300' }, vendorPassport.passport_id)
                  ),
                  h('h3', { className: 'text-2xl font-bold text-white' }, vendorPassport.vendor.name),
                  h('p', { className: 'text-xs text-slate-300' }, `${vendorPassport.vendor.category} · Criticality: ${vendorPassport.vendor.criticality} · Next Reassessment: ${vendorPassport.vendor.next_reassessment}`),
                  h('p', { className: 'text-[11px] text-amber-300 pt-1' }, vendorPassport.disclaimer)
                ),
                h(ScoreRing, { score: vendorPassport.vendor.risk_score, max: 100 })
              ),
              h('div', { className: 'vs-grid-2' },
                h('div', { className: 'vs-card p-5 space-y-2.5' },
                  h('h4', { className: 'text-sm font-bold text-slate-900' }, 'Unresolved Findings'),
                  (vendorPassport.unresolved_findings || []).map((f) =>
                    h('div', { key: f.control_id, className: 'vs-subcard p-3 flex items-center justify-between text-xs' },
                      h('span', { className: 'font-medium' }, `${f.control_id} · ${f.title}`),
                      h(StatusBadge, { status: f.status })
                    )
                  )
                ),
                h('div', { className: 'vs-card p-5 space-y-2.5' },
                  h('h4', { className: 'text-sm font-bold text-slate-900' }, 'Remediation Progress'),
                  (vendorPassport.remediations || []).length === 0
                    ? h('div', { className: 'text-xs text-slate-500' }, 'No open vendor remediations.')
                    : (vendorPassport.remediations || []).map((r) =>
                        h('div', { key: r.id, className: 'vs-subcard p-3 flex items-center justify-between text-xs' },
                          h('span', { className: 'font-medium truncate' }, r.title),
                          h(StatusBadge, { status: r.status })
                        )
                      )
                )
              )
            )
      );
    }

    function renderAccess() {
      return h('div', { className: 'vs-card overflow-hidden vs-animate-fade' },
        h('div', { className: 'p-4 border-b border-slate-200 font-bold text-sm text-slate-900' }, 'Consent Access Grants & Requests'),
        h('div', { className: 'p-4 space-y-2' },
          grants.length === 0 && requests.length === 0
            ? h('div', { className: 'text-xs text-slate-500 py-4 text-center' }, 'No external institution access requests or grants for this workspace.')
            : grants.map((g) =>
                h('div', { key: g.id, className: 'vs-subcard p-3 flex items-center justify-between text-xs' },
                  h('div', null, h('div', { className: 'font-semibold' }, `${g.institution_name} → ${g.org_name}`), h('div', { className: 'text-slate-500' }, g.purpose)),
                  h(StatusBadge, { status: g.status })
                )
              )
        )
      );
    }

    function renderAudit() {
      return h('div', { className: 'space-y-4 vs-animate-fade' },
        h('div', { className: 'vs-card p-4 flex flex-col sm:flex-row gap-3 justify-between' },
          h('input', { type: 'search', placeholder: 'Search audit events...', value: auditSearch, onChange: (e) => setAuditSearch(e.target.value), className: 'vs-input sm:max-w-md' }),
          h('select', { value: auditOutcome, onChange: (e) => setAuditOutcome(e.target.value), className: 'vs-select sm:w-44' },
            ['ALL', 'ALLOW', 'DENY', 'INFO'].map((o) => h('option', { key: o, value: o }, o))
          )
        ),
        h('div', { className: 'vs-card overflow-hidden' },
          h('div', { className: 'overflow-x-auto' },
            h('table', { className: 'vs-table' },
              h('thead', null, h('tr', null, h('th', null, 'Time'), h('th', null, 'Action'), h('th', null, 'Actor'), h('th', null, 'Outcome'), h('th', null, 'Details'))),
              h('tbody', null,
                filteredAudit.map((ev) =>
                  h('tr', { key: ev.event_id },
                    h('td', { className: 'font-mono text-[11px] text-slate-500 whitespace-nowrap' }, fmtTime(ev.created_at)),
                    h('td', { className: 'font-mono text-xs text-blue-700' }, ev.action),
                    h('td', { className: 'text-xs' }, ev.user_email || 'system'),
                    h('td', null, h(StatusBadge, { status: ev.outcome })),
                    h('td', { className: 'text-xs text-slate-600' }, ev.details)
                  )
                )
              )
            )
          )
        )
      );
    }

    function renderAi() {
      return h('div', { className: 'space-y-5 vs-animate-fade' },
        h('form', { onSubmit: handleAiAnalyze, className: 'vs-card p-6 space-y-4' },
          h('div', { className: 'flex items-center justify-between flex-wrap gap-2' },
            h('div', null,
              h('h3', { className: 'text-base font-bold text-slate-900' }, 'AI Security & Policy Assistant'),
              h('p', { className: 'text-xs text-slate-500' }, 'Uses Gemini when GEMINI_API_KEY is configured; otherwise transparently reports deterministic rule matching.')
            ),
            h('span', { className: 'vs-pill vs-pill-blue' }, 'Human Review Required')
          ),
          h('textarea', { rows: 4, placeholder: 'Paste vendor security policy excerpt...', value: aiText, onChange: (e) => setAiText(e.target.value), className: 'vs-textarea' }),
          h('button', { type: 'submit', disabled: aiLoading || !aiText.trim(), className: 'vs-btn-primary text-xs' }, aiLoading ? 'Analyzing...' : 'Analyze Policy')
        ),
        aiResult &&
          h('div', { className: 'vs-card p-5 space-y-3' },
            h('div', { className: 'flex items-center justify-between' },
              h('span', { className: 'text-sm font-bold text-slate-900' }, aiResult.preliminary_report.coverage_summary),
              h('span', { className: aiResult.preliminary_report.ai_provider_configured ? 'vs-pill vs-pill-emerald' : 'vs-pill vs-pill-amber' },
                aiResult.preliminary_report.ai_provider_configured ? 'Live AI Provider' : 'Deterministic Rules (AI Unconfigured)'
              )
            ),
            h('p', { className: 'text-xs text-slate-600' }, aiResult.preliminary_report.executive_note)
          )
      );
    }

    function renderNotifications() {
      return h('div', { className: 'vs-card p-5 space-y-3 vs-animate-fade' },
        h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Notifications'),
        notifications.length === 0
          ? h('div', { className: 'text-xs text-slate-500 py-6 text-center' }, 'No notifications.')
          : notifications.map((n) =>
              h('div', { key: n.id, className: 'vs-subcard p-3.5 flex items-start justify-between gap-3 text-xs' },
                h('div', null, h('div', { className: 'font-semibold text-slate-900' }, n.title), h('div', { className: 'text-slate-600 mt-0.5' }, n.message)),
                h(StatusBadge, { status: n.severity })
              )
            )
      );
    }

    function renderSettings() {
      return h('div', { className: 'space-y-5 vs-animate-fade' },
        h('div', { className: 'vs-card p-6 flex items-center justify-between flex-wrap gap-3' },
          h('div', null,
            h('h3', { className: 'text-base font-bold text-slate-900' }, user.full_name),
            h('p', { className: 'text-xs text-slate-500' }, `${user.email} · ${roleLabel(user.role)}`)
          ),
          h('button', { onClick: handleLogout, className: 'vs-btn-danger text-xs' }, 'Sign Out')
        ),
        (user.role === 'org_admin' || user.role === 'admin') &&
          h('form', { onSubmit: handleCreateInvite, className: 'vs-card p-6 space-y-3' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Invite Customer, Employee, or Vendor (Single-Use 48h Link)'),
            h('div', { className: 'grid grid-cols-1 sm:grid-cols-4 gap-3' },
              h('input', { type: 'email', required: true, placeholder: 'Invitee Email', value: inviteForm.email, onChange: (e) => setInviteForm({ ...inviteForm, email: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, placeholder: 'Full Name', value: inviteForm.full_name, onChange: (e) => setInviteForm({ ...inviteForm, full_name: e.target.value }), className: 'vs-input' }),
              h('select', { value: inviteForm.role, onChange: (e) => setInviteForm({ ...inviteForm, role: e.target.value }), className: 'vs-select' },
                h('option', { value: 'vendor_user' }, 'Vendor User'),
                h('option', { value: 'org_admin' }, 'Organization Admin'),
                h('option', { value: 'reviewer' }, 'Reviewer')
              ),
              user.role === 'admin' && adminOverview && adminOverview.organizations
                ? h('select', { value: inviteForm.org_id, onChange: (e) => setInviteForm({ ...inviteForm, org_id: e.target.value }), className: 'vs-select' },
                    h('option', { value: '' }, 'Select Organization...'),
                    adminOverview.organizations.map((o) => h('option', { key: o.id, value: o.id }, o.name))
                  )
                : null
            ),
            h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Generate Single-Use Invitation'),
            lastInviteToken && h('div', { className: 'vs-subcard p-3 text-xs font-mono text-blue-700' }, `Single-use token (48h): ${lastInviteToken}`),
            invitations.length > 0 &&
              h('div', { className: 'pt-3 space-y-2' },
                h('div', { className: 'text-xs font-semibold text-slate-600' }, 'Issued Invitations'),
                invitations.slice(0, 6).map((inv) =>
                  h('div', { key: inv.token, className: 'vs-subcard p-2.5 flex items-center justify-between gap-2 text-xs' },
                    h('div', { className: 'min-w-0' },
                      h('span', { className: 'font-semibold text-slate-800' }, inv.email),
                      h('span', { className: 'ml-2 font-mono text-[11px] text-slate-500' }, `${inv.role} · ${inv.accepted_at ? 'Accepted' : 'Pending'}`)
                    ),
                    !inv.accepted_at && h('button', { type: 'button', onClick: () => handleRevokeInvitation(inv.token), className: 'vs-btn-danger text-[11px] py-1' }, 'Revoke')
                  )
                )
              )
          ),
        user.role === 'admin' &&
          h('form', { onSubmit: handleCreateOrg, className: 'vs-card p-6 space-y-3' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Platform Owner · Create Customer Organization'),
            h('div', { className: 'grid grid-cols-1 sm:grid-cols-3 gap-3' },
              h('input', { required: true, placeholder: 'Organization Name', value: newOrgForm.name, onChange: (e) => setNewOrgForm({ ...newOrgForm, name: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, placeholder: 'Industry Category', value: newOrgForm.category, onChange: (e) => setNewOrgForm({ ...newOrgForm, category: e.target.value }), className: 'vs-input' }),
              h('input', { required: true, placeholder: 'Location', value: newOrgForm.location, onChange: (e) => setNewOrgForm({ ...newOrgForm, location: e.target.value }), className: 'vs-input' })
            ),
            h('button', { type: 'submit', className: 'vs-btn-primary text-xs' }, 'Create Organization')
          ),
        user.role === 'admin' && adminOverview &&
          h('div', { className: 'vs-card p-6 space-y-3' },
            h('h3', { className: 'text-sm font-bold text-slate-900' }, 'Platform Owner · Manage Users & Roles (Passwords Never Visible)'),
            h('div', { className: 'space-y-2' },
              (adminOverview.users || []).map((u) =>
                h('div', { key: u.id, className: 'vs-subcard p-3 flex flex-wrap items-center justify-between gap-2 text-xs' },
                  h('div', { className: 'min-w-0' },
                    h('div', { className: 'font-semibold text-slate-900' }, `${u.full_name} (${u.email})`),
                    h('div', { className: 'text-[11px] text-slate-500' }, `Org: ${u.org_id || 'Platform'} · Active: ${u.is_active ? 'Yes' : 'Disabled'}`)
                  ),
                  h('div', { className: 'flex items-center gap-2' },
                    h('select', { value: u.role, onChange: (e) => handleUpdateUserRole(u.id, e.target.value), className: 'vs-select text-xs py-1' },
                      ['org_admin', 'vendor_user', 'reviewer', 'bank_user', 'admin'].map((r) => h('option', { key: r, value: r }, r))
                    ),
                    u.id !== user.id &&
                      h('button', { type: 'button', onClick: () => handleToggleUser(u.id), className: u.is_active ? 'vs-btn-danger text-xs py-1' : 'vs-btn-primary text-xs py-1' }, u.is_active ? 'Revoke Access' : 'Enable')
                  )
                )
              )
            )
          )
      );
    }

    function renderActiveSection() {
      if (user.role === 'insurance_partner') {
        if (activeSection === 'settings') return renderSettings();
        const Ins = window.TriAegisInsurance;
        return Ins ? h(Ins.PartnerSharedView, { onToast: addToast }) : null;
      }
      if (activeSection === 'overview') return renderOverview();
      if (activeSection === 'analytics') return renderAnalytics();
      if (activeSection === 'vendors') return renderVendors();
      if (activeSection === 'compliance') return renderCompliance();
      if (activeSection === 'insurance') {
        const Ins = window.TriAegisInsurance;
        return Ins ? h(Ins.CyberInsuranceConnectView, { user, orgInfo, onToast: addToast, initialTab: insuranceTab }) : null;
      }
      if (activeSection === 'vault') return renderVault();
      if (activeSection === 'access') return renderAccess();
      if (activeSection === 'audit') return renderAudit();
      if (activeSection === 'ai') return renderAi();
      if (activeSection === 'remediation') return renderRemediation();
      if (activeSection === 'passport') return renderPassport();
      if (activeSection === 'notifications') return renderNotifications();
      return renderSettings();
    }

    function navigateTo(sec, insTab) {
      setActiveSection(sec);
      if (insTab) setInsuranceTab(insTab);
      setOpenMenu(null);
      setMobileMenuOpen(false);
    }

    function isGroupActive(key) {
      return NAV_GROUPS[key].items.some((it) => it.id === activeSection);
    }

    const renderDropdown = (key) => {
      const grp = NAV_GROUPS[key];
      const accent = key === 'verify' ? '#22D3EE' : key === 'defend' ? '#818CF8' : '#34D399';
      return h(
        'div',
        { className: 'relative' },
        h('button', {
          type: 'button',
          'data-pillar': grp.pillar,
          'data-active': isGroupActive(key) ? 'true' : 'false',
          'aria-expanded': openMenu === key ? 'true' : 'false',
          'aria-haspopup': 'true',
          onClick: () => setOpenMenu((m) => (m === key ? null : key)),
          className: 'ta-nav-trigger',
        },
          h(Icon, { name: grp.icon, className: 'w-4 h-4' }),
          h('span', null, grp.label),
          h(Icon, { name: 'ChevronDown', className: 'w-3.5 h-3.5 opacity-75' })
        ),
        openMenu === key &&
          h('div', { className: 'ta-dropdown' },
            h('div', { className: 'px-3 py-1.5 text-[10px] font-mono uppercase tracking-widest', style: { color: accent } }, `${grp.label} MODULES`),
            grp.items.map((it) =>
              h('button', {
                key: `${it.id}-${it.insTab || ''}`,
                type: 'button',
                'data-active': (activeSection === it.id && (!it.insTab || insuranceTab === it.insTab)) ? 'true' : 'false',
                onClick: () => navigateTo(it.id, it.insTab),
                className: 'ta-dropdown-item',
              },
                h('div', { className: 'flex items-center gap-2.5 min-w-0' },
                  h(Icon, { name: it.icon, className: 'w-4 h-4 shrink-0', strokeWidth: 1.8 }),
                  h('div', { className: 'min-w-0' },
                    h('div', { className: 'text-xs font-semibold truncate' }, it.label),
                    h('div', { className: 'text-[10px] text-slate-500 truncate' }, it.desc)
                  )
                )
              )
            )
          )
      );
    };

    const currentTitle = (NAV_SECTIONS.find((s) => s.id === activeSection) || NAV_SECTIONS[0]).label;

    return h(
      'div',
      { className: 'ta-shell', onClick: (e) => { if (openMenu && !e.target.closest('.relative')) setOpenMenu(null); } },
      // Horizontal Top Navigation Bar
      h('header', { className: 'ta-topnav' },
        h('div', { className: 'max-w-[1520px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3' },
          // Left: Brand + Mobile Menu Button
          h('div', { className: 'flex items-center gap-3 min-w-0' },
            h('button', {
              type: 'button',
              'aria-label': 'Open navigation menu',
              onClick: () => setMobileMenuOpen(true),
              className: 'vs-btn-secondary vs-mobile-only p-2',
            }, h(Icon, { name: 'Menu', className: 'w-4 h-4' })),
            h('button', {
              type: 'button',
              onClick: () => navigateTo('overview'),
              className: 'flex items-center gap-2.5 text-left',
            },
              h(TriAegisLogo, { size: 36 }),
              h('div', { className: 'min-w-0' },
                h('div', { className: 'text-sm font-bold text-white leading-tight' }, 'TriAegis'),
                h('div', { className: 'text-[10px] font-mono uppercase tracking-wider text-cyan-300 truncate' }, roleLabel(user.role))
              )
            )
          ),

          // Center: Desktop Horizontal Navigation
          h('nav', { className: 'ta-desktop-only flex items-center gap-1', 'aria-label': 'Main navigation' },
            h('button', {
              type: 'button',
              'data-active': activeSection === 'overview' ? 'true' : 'false',
              onClick: () => navigateTo('overview'),
              className: 'ta-nav-trigger',
            }, h(Icon, { name: 'Activity', className: 'w-4 h-4' }), h('span', null, 'Overview')),
            renderDropdown('verify'),
            renderDropdown('defend'),
            renderDropdown('insure'),
            h('button', {
              type: 'button',
              'data-active': activeSection === 'compliance' ? 'true' : 'false',
              onClick: () => navigateTo('compliance'),
              className: 'ta-nav-trigger',
            }, h('span', null, 'Compliance')),
            h('button', {
              type: 'button',
              'data-active': activeSection === 'analytics' ? 'true' : 'false',
              onClick: () => navigateTo('analytics'),
              className: 'ta-nav-trigger',
            }, h('span', null, 'Analytics'))
          ),

          // Right: Sync, Refresh, Notifications, Profile & Settings
          h('div', { className: 'flex items-center gap-2 shrink-0' },
            loadingData && h('span', { className: 'hidden sm:inline text-[11px] text-cyan-300 font-mono' }, 'Syncing...'),
            h('button', {
              type: 'button',
              onClick: () => refreshAll(user),
              className: 'vs-btn-secondary text-xs ta-desktop-only',
            }, 'Refresh'),
            h('button', {
              type: 'button',
              'aria-label': 'Notifications',
              onClick: () => navigateTo('notifications'),
              className: 'ta-nav-trigger relative p-2',
              'data-active': activeSection === 'notifications' ? 'true' : 'false',
            },
              h(Icon, { name: 'Bell', className: 'w-4 h-4' }),
              unreadNotifs > 0 && h('span', { className: 'px-1.5 py-0.5 rounded-full bg-cyan-400 text-[#070B14] font-bold text-[10px]' }, unreadNotifs)
            ),
            h('div', { className: 'relative' },
              h('button', {
                type: 'button',
                'aria-expanded': openMenu === 'profile' ? 'true' : 'false',
                'aria-haspopup': 'true',
                onClick: () => setOpenMenu((m) => (m === 'profile' ? null : 'profile')),
                className: 'ta-nav-trigger',
              },
                h(Icon, { name: 'User', className: 'w-4 h-4 text-cyan-300' }),
                h('span', { className: 'hidden md:inline max-w-[120px] truncate' }, user.full_name),
                h(Icon, { name: 'ChevronDown', className: 'w-3.5 h-3.5 opacity-75' })
              ),
              openMenu === 'profile' &&
                h('div', { className: 'ta-dropdown ta-dropdown-right' },
                  h('div', { className: 'px-3 py-2 border-b border-slate-200 mb-1' },
                    h('div', { className: 'text-xs font-bold text-white truncate' }, user.full_name),
                    h('div', { className: 'text-[11px] text-slate-400 truncate' }, user.email),
                    h('div', { className: 'text-[10px] font-mono text-cyan-300 mt-0.5' }, roleLabel(user.role))
                  ),
                  h('button', { type: 'button', onClick: () => navigateTo('settings'), className: 'ta-dropdown-item' },
                    h('span', { className: 'flex items-center gap-2' }, h(Icon, { name: 'Settings', className: 'w-4 h-4' }), 'Account & Settings')
                  ),
                  h('button', { type: 'button', onClick: handleLogout, className: 'ta-dropdown-item text-rose-300' },
                    h('span', { className: 'flex items-center gap-2' }, h(Icon, { name: 'LogOut', className: 'w-4 h-4' }), 'Sign Out')
                  )
                )
            )
          )
        )
      ),

      // Mobile / Tablet Navigation Drawer
      mobileMenuOpen &&
        h('div', { className: 'vs-mobile-drawer' },
          h('div', { className: 'vs-mobile-backdrop', onClick: () => setMobileMenuOpen(false) }),
          h('aside', { className: 'relative z-10 w-80 max-w-[85vw] h-full bg-[#0E1525] border-r border-slate-200 p-4 overflow-y-auto flex flex-col justify-between' },
            h('div', { className: 'space-y-4' },
              h('div', { className: 'flex items-center justify-between' },
                h('div', { className: 'flex items-center gap-2.5' },
                  h(TriAegisLogo, { size: 32 }),
                  h('span', { className: 'text-sm font-bold text-white' }, 'TriAegis')
                ),
                h('button', { type: 'button', onClick: () => setMobileMenuOpen(false), className: 'vs-btn-secondary text-xs px-2.5 py-1' }, 'Close')
              ),
              h('button', {
                type: 'button',
                onClick: () => navigateTo('overview'),
                className: 'ta-dropdown-item',
                'data-active': activeSection === 'overview' ? 'true' : 'false',
              }, h('span', { className: 'flex items-center gap-2' }, h(Icon, { name: 'Activity', className: 'w-4 h-4' }), 'Overview')),
              ['verify', 'defend', 'insure'].map((key) => {
                const grp = NAV_GROUPS[key];
                const accent = key === 'verify' ? '#22D3EE' : key === 'defend' ? '#818CF8' : '#34D399';
                return h('div', { key, className: 'space-y-1 pt-2 border-t border-slate-200' },
                  h('div', { className: 'px-2 text-[10px] font-mono uppercase tracking-widest', style: { color: accent } }, grp.label),
                  grp.items.map((it) =>
                    h('button', {
                      key: `${it.id}-${it.insTab || ''}`,
                      type: 'button',
                      onClick: () => navigateTo(it.id, it.insTab),
                      className: 'ta-dropdown-item text-xs',
                      'data-active': (activeSection === it.id && (!it.insTab || insuranceTab === it.insTab)) ? 'true' : 'false',
                    }, h('span', { className: 'flex items-center gap-2' }, h(Icon, { name: it.icon, className: 'w-3.5 h-3.5' }), it.label))
                  )
                );
              })
            ),
            h('div', { className: 'pt-4 mt-4 border-t border-slate-200 space-y-2' },
              h('button', { type: 'button', onClick: () => navigateTo('settings'), className: 'ta-dropdown-item text-xs' }, 'Account & Settings'),
              h('button', { type: 'button', onClick: handleLogout, className: 'vs-btn-danger w-full text-xs' }, 'Sign Out')
            )
          )
        ),

      // Main Content Area
      h('main', { className: 'flex-1 p-4 sm:p-6 max-w-[1520px] w-full mx-auto space-y-5' },
        h('div', { className: 'flex flex-wrap items-center justify-between gap-2 pb-1' },
          h('div', null,
            h('div', { className: 'text-[10px] font-mono uppercase tracking-widest text-cyan-400' }, 'TRIAEGIS WORKSPACE'),
            h('h1', { className: 'text-xl font-bold text-slate-900' }, currentTitle)
          ),
          orgInfo && h('span', { className: 'vs-pill vs-pill-slate font-mono' }, `${orgInfo.name} · ${orgInfo.location}`)
        ),
        dataError && h('div', { className: 'vs-card p-4 text-xs text-rose-700 border-rose-200 bg-rose-50' }, dataError),
        renderActiveSection()
      ),
      h(SecurePdfModal, { docInfo: pdfModal, onClose: () => setPdfModal(null) }),
      h(ToastStack, { toasts, onDismiss: (id) => setToasts((p) => p.filter((t) => t.id !== id)) })
    );
  }

  const root = ReactDOM.createRoot(document.getElementById('root'));
  root.render(h(TriAegisApp));
})();
