/* VendorShield v2 — Real-Time Cyber Passport & Zero-Trust Access Management Platform (GIFT IFSC)
 * Preserves VendorShield branding while connecting all 4 role-based dashboards to FastAPI + WebSockets + TOTP MFA.
 */
(function () {
  const { useState, useEffect, useMemo, useRef, useCallback } = React;
  const h = React.createElement;
  const Icon = window.VS_Icon;
  const API = window.VS_API;
  const { AI_SAMPLE_SNIPPETS } = window.VS_DATA;

  /* ------------------------------------------------------------------ */
  /* Formatting & Shared Primitives                                      */
  /* ------------------------------------------------------------------ */

  function fmtTime(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    } catch {
      return iso;
    }
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return iso;
    }
  }

  function fmtBytes(bytes) {
    if (!bytes && bytes !== 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function roleLabel(role) {
    if (role === 'org_admin') return 'Organization Admin';
    if (role === 'bank_user') return 'Bank / Institution';
    if (role === 'reviewer') return 'Compliance Reviewer';
    if (role === 'admin') return 'Platform Admin';
    return role;
  }

  function StatusBadge({ status, compact = false }) {
    const map = {
      Approved: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', icon: 'ShieldCheck', label: 'Approved' },
      'Evidence Checked': { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', icon: 'ShieldCheck', label: 'Evidence Checked' },
      active: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', icon: 'CheckCircle', label: 'Active' },
      approved: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', icon: 'CheckCircle', label: 'Approved' },
      verified: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', icon: 'ShieldCheck', label: 'Verified' },
      accepted: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', icon: 'CheckCheck', label: 'Accepted' },
      Pending: { cls: 'bg-blue-50 text-blue-700 ring-blue-600/20', icon: 'Clock', label: 'Pending Review' },
      pending: { cls: 'bg-blue-50 text-blue-700 ring-blue-600/20', icon: 'Clock', label: 'Pending' },
      pending_review: { cls: 'bg-blue-50 text-blue-700 ring-blue-600/20', icon: 'Clock', label: 'Pending Review' },
      'Self-Declared': { cls: 'bg-amber-50 text-amber-800 ring-amber-600/25', icon: 'FileText', label: 'Self-Declared' },
      info_requested: { cls: 'bg-amber-50 text-amber-800 ring-amber-600/25', icon: 'MessageSquare', label: 'Info Requested' },
      expired: { cls: 'bg-amber-50 text-amber-800 ring-amber-600/25', icon: 'Clock', label: 'Expired' },
      Missing: { cls: 'bg-rose-50 text-rose-700 ring-rose-600/20', icon: 'AlertTriangle', label: 'Missing' },
      Rejected: { cls: 'bg-rose-50 text-rose-700 ring-rose-600/20', icon: 'Ban', label: 'Rejected' },
      rejected: { cls: 'bg-rose-50 text-rose-700 ring-rose-600/20', icon: 'Ban', label: 'Rejected' },
      revoked: { cls: 'bg-rose-50 text-rose-700 ring-rose-600/20', icon: 'Ban', label: 'Revoked' },
      ALLOW: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', icon: 'Check', label: 'ALLOW' },
      DENY: { cls: 'bg-rose-50 text-rose-700 ring-rose-600/20', icon: 'AlertTriangle', label: 'DENY' },
      INFO: { cls: 'bg-slate-100 text-slate-700 ring-slate-300', icon: 'Info', label: 'INFO' },
    };
    const cfg = map[status] || { cls: 'bg-slate-100 text-slate-700 ring-slate-300', icon: 'Info', label: status || 'Unknown' };
    return h(
      'span',
      {
        className: `inline-flex items-center gap-1.5 rounded-full ring-1 ring-inset font-medium whitespace-nowrap ${cfg.cls} ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
        }`,
      },
      h(Icon, { name: cfg.icon, className: compact ? 'w-3 h-3' : 'w-3.5 h-3.5' }),
      cfg.label
    );
  }

  function useAnimatedNumber(target, duration = 700) {
    const [val, setVal] = useState(target || 0);
    const prevRef = useRef(target || 0);
    useEffect(() => {
      const start = prevRef.current;
      const end = target || 0;
      if (start === end) return;
      const t0 = performance.now();
      let raf;
      function step(now) {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setVal(Math.round(start + (end - start) * eased));
        if (p < 1) raf = requestAnimationFrame(step);
        else prevRef.current = end;
      }
      raf = requestAnimationFrame(step);
      return () => cancelAnimationFrame(raf);
    }, [target, duration]);
    return val;
  }

  function ScoreRing({ breakdown, size = 144, stroke = 12 }) {
    const anim = useAnimatedNumber(breakdown ? breakdown.total_score : 0);
    const total = (breakdown && breakdown.total_weight) || 100;
    const checkedPts = (breakdown && breakdown.checked_points) || 0;
    const selfEarned = (breakdown && breakdown.self_declared_earned) || 0;
    const selfGap = (breakdown && breakdown.self_declared_gap) || 0;
    const missingPts = (breakdown && breakdown.missing_points) || 0;
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const cLen = (checkedPts / total) * circ;
    const sLen = (selfEarned / total) * circ;
    const gLen = (selfGap / total) * circ;
    const mLen = (missingPts / total) * circ;

    const score = (breakdown && breakdown.total_score) || 0;
    const tier = score >= 85 ? 'IFSC Ready' : score >= 65 ? 'Conditional' : 'Elevated Risk';
    const tierCls =
      score >= 85
        ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
        : score >= 65
        ? 'bg-amber-50 text-amber-800 ring-amber-600/25'
        : 'bg-rose-50 text-rose-700 ring-rose-600/20';

    return h(
      'div',
      { className: 'relative inline-flex items-center justify-center shrink-0', style: { width: size, height: size } },
      h(
        'svg',
        { width: size, height: size, viewBox: `0 0 ${size} ${size}`, className: '-rotate-90' },
        h('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: '#f1f5f9', strokeWidth: stroke }),
        missingPts > 0 && h('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: '#fecdd3', strokeWidth: stroke, strokeDasharray: `${Math.max(0, mLen - 2)} ${circ}`, strokeDashoffset: -(cLen + sLen + gLen), className: 'vs-ring-arc' }),
        selfGap > 0 && h('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: '#fde68a', strokeWidth: stroke, strokeDasharray: `${Math.max(0, gLen - 2)} ${circ}`, strokeDashoffset: -(cLen + sLen), className: 'vs-ring-arc' }),
        selfEarned > 0 && h('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: '#f59e0b', strokeWidth: stroke, strokeDasharray: `${Math.max(0, sLen - 2)} ${circ}`, strokeDashoffset: -cLen, className: 'vs-ring-arc' }),
        checkedPts > 0 && h('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: '#059669', strokeWidth: stroke, strokeDasharray: `${Math.max(0, cLen - 2)} ${circ}`, strokeDashoffset: 0, className: 'vs-ring-arc' })
      ),
      h(
        'div',
        { className: 'absolute inset-0 flex flex-col items-center justify-center text-center' },
        h(
          'div',
          { className: 'flex items-baseline gap-0.5 tabular-nums' },
          h('span', { className: 'text-[34px] font-bold tracking-tight text-slate-900 leading-none' }, anim),
          h('span', { className: 'text-xs font-medium text-slate-400' }, '/100')
        ),
        h('span', { className: `mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ring-1 ring-inset ${tierCls}` }, tier)
      )
    );
  }

  function ScoreBreakdownCard({ breakdown, retrievedAt }) {
    if (!breakdown) return null;
    const rows = [
      { label: 'Human Approved', sub: `${breakdown.approved_count} controls · 100% weight`, pts: breakdown.checked_points, dot: 'bg-emerald-500' },
      { label: 'Self-Declared (50%)', sub: `${breakdown.self_declared_count} controls · partial`, pts: breakdown.self_declared_earned, dot: 'bg-amber-500' },
      { label: 'Unverified Gap', sub: 'Awaiting external PDF proof', pts: breakdown.self_declared_gap, dot: 'bg-amber-200 ring-1 ring-amber-400/50' },
      { label: 'Missing / Pending', sub: `${breakdown.missing_count + breakdown.pending_count + breakdown.rejected_count} controls · 0% credited`, pts: breakdown.missing_points, dot: 'bg-rose-400' },
    ];
    return h(
      'div',
      { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 flex flex-col justify-between' },
      h(
        'div',
        null,
        h(
          'div',
          { className: 'flex items-start justify-between gap-2 mb-4' },
          h(
            'div',
            null,
            h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'Explainable Score Breakdown'),
            h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Computed server-side from verified human control reviews.')
          ),
          h('span', { className: 'text-[10px] font-mono text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200' }, 'LIVE DB')
        ),
        h(
          'div',
          { className: 'flex flex-col md:flex-row items-center gap-6' },
          h(ScoreRing, { breakdown, size: 138, stroke: 12 }),
          h(
            'div',
            { className: 'flex-1 w-full space-y-3' },
            h(
              'div',
              null,
              h(
                'div',
                { className: 'flex justify-between text-[11px] font-medium text-slate-500 mb-1.5' },
                h('span', null, '100-Point Rule-Based Allocation'),
                h('span', { className: 'font-mono text-slate-700 tabular-nums' }, `${breakdown.total_score} earned · ${100 - breakdown.total_score} gap`)
              ),
              h(
                'div',
                { className: 'h-3 w-full rounded-full bg-slate-100 overflow-hidden flex ring-1 ring-inset ring-slate-200' },
                h('div', { className: 'h-full bg-emerald-600 vs-bar-segment', style: { width: `${breakdown.checked_points}%` } }),
                h('div', { className: 'h-full bg-amber-500 vs-bar-segment', style: { width: `${breakdown.self_declared_earned}%` } }),
                h('div', { className: 'h-full vs-hatch-amber vs-bar-segment', style: { width: `${breakdown.self_declared_gap}%` } }),
                h('div', { className: 'h-full bg-rose-400 vs-bar-segment', style: { width: `${breakdown.missing_points}%` } })
              )
            ),
            h(
              'div',
              { className: 'grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2' },
              rows.map((it) =>
                h(
                  'div',
                  { key: it.label, className: 'flex items-start justify-between gap-2' },
                  h(
                    'div',
                    { className: 'flex items-start gap-2 min-w-0' },
                    h('span', { className: `w-2.5 h-2.5 rounded-sm mt-1 shrink-0 ${it.dot}` }),
                    h(
                      'div',
                      { className: 'min-w-0' },
                      h('div', { className: 'text-xs font-medium text-slate-800 truncate' }, it.label),
                      h('div', { className: 'text-[10px] text-slate-400 truncate' }, it.sub)
                    )
                  ),
                  h('span', { className: 'text-xs font-mono font-semibold text-slate-900 tabular-nums shrink-0' }, `${it.pts} pt`)
                )
              )
            )
          )
        )
      ),
      h(
        'div',
        { className: 'mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500' },
        h('span', { className: 'inline-flex items-center gap-1.5' }, h(Icon, { name: 'Info', className: 'w-3.5 h-3.5 text-slate-400' }), 'Dated assessment — not a security guarantee. Client retains final risk decision.'),
        retrievedAt && h('span', { className: 'font-mono text-[10px] text-slate-400' }, `As of ${fmtTime(retrievedAt)}`)
      )
    );
  }

  function LiveIndicatorsBar({ metrics }) {
    if (!metrics || !metrics.indicators) return null;
    const ind = metrics.indicators;
    const tiles = [
      { label: 'Orgs', val: ind.total_organizations, sub: `${ind.verified_organizations} verified`, tone: 'text-slate-900' },
      { label: 'Institutions', val: ind.registered_institutions, sub: 'GIFT IFSC', tone: 'text-slate-900' },
      { label: 'Active Grants', val: ind.active_access_permissions, sub: 'live TTL', tone: 'text-emerald-700' },
      { label: 'Pending Requests', val: ind.pending_access_requests, sub: 'awaiting org', tone: ind.pending_access_requests > 0 ? 'text-blue-700' : 'text-slate-700' },
      { label: 'Pending Reviews', val: ind.pending_compliance_reviews, sub: 'human queue', tone: ind.pending_compliance_reviews > 0 ? 'text-amber-700' : 'text-slate-700' },
      { label: 'Security Alerts', val: ind.security_alerts, sub: 'DENY / crit', tone: ind.security_alerts > 0 ? 'text-rose-700' : 'text-slate-700' },
    ];
    return h(
      'div',
      { className: 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-5' },
      tiles.map((t) =>
        h(
          'div',
          { key: t.label, className: 'bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 shadow-card' },
          h('div', { className: 'text-[10px] font-semibold uppercase tracking-wider text-slate-400 truncate' }, t.label),
          h(
            'div',
            { className: 'flex items-baseline justify-between gap-1 mt-1' },
            h('span', { className: `text-lg font-bold tabular-nums leading-none ${t.tone}` }, t.val),
            h('span', { className: 'text-[10px] text-slate-400 truncate' }, t.sub)
          )
        )
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Toast Stack                                                         */
  /* ------------------------------------------------------------------ */

  function ToastStack({ toasts, onDismiss }) {
    if (!toasts.length) return null;
    return h(
      'div',
      { className: 'fixed bottom-5 right-5 z-[70] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0' },
      toasts.map((t) =>
        h(
          'div',
          { key: t.id, className: 'pointer-events-auto vs-animate-toast rounded-xl bg-navy-900 text-white shadow-elevated px-4 py-3 flex items-start gap-2.5 border border-slate-700' },
          h(Icon, {
            name: t.tone === 'error' ? 'AlertTriangle' : t.tone === 'info' ? 'Info' : t.tone === 'warning' ? 'Bell' : 'CheckCircle',
            className: `w-4 h-4 shrink-0 mt-0.5 ${
              t.tone === 'error' ? 'text-rose-400' : t.tone === 'warning' ? 'text-amber-400' : t.tone === 'info' ? 'text-blue-400' : 'text-emerald-400'
            }`,
          }),
          h('div', { className: 'text-xs font-medium leading-snug flex-1' }, t.message),
          h('button', { onClick: () => onDismiss(t.id), className: 'text-slate-400 hover:text-white' }, h(Icon, { name: 'X', className: 'w-3.5 h-3.5' }))
        )
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Secure PDF Preview Modal (Short-Lived Signed Ticket!)               */
  /* ------------------------------------------------------------------ */

  function SecurePdfModal({ docInfo, onClose }) {
    if (!docInfo) return null;
    return h(
      'div',
      { className: 'fixed inset-0 z-[60] flex items-center justify-center p-4' },
      h('div', { className: 'fixed inset-0 bg-slate-900/50 backdrop-blur-[2px] vs-animate-fade', onClick: onClose }),
      h(
        'div',
        { className: 'relative bg-white rounded-2xl shadow-elevated border border-slate-200 w-full max-w-4xl overflow-hidden vs-animate-modal z-10 flex flex-col max-h-[90vh]' },
        h(
          'div',
          { className: 'px-5 py-3.5 bg-navy-900 text-white flex items-center justify-between gap-3' },
          h(
            'div',
            { className: 'flex items-center gap-2.5 min-w-0' },
            h(Icon, { name: 'Lock', className: 'w-4 h-4 text-emerald-400 shrink-0' }),
            h(
              'div',
              { className: 'min-w-0' },
              h('div', { className: 'text-sm font-semibold font-mono truncate' }, docInfo.file_name),
              h('div', { className: 'text-[10px] text-slate-300' }, `Short-lived signed ticket (TTL ${docInfo.expires_in_seconds}s) · Fernet-decrypted on demand · Access logged`)
            )
          ),
          h(
            'div',
            { className: 'flex items-center gap-2 shrink-0' },
            h(
              'a',
              {
                href: docInfo.download_url,
                target: '_blank',
                rel: 'noreferrer',
                className: 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white',
              },
              h(Icon, { name: 'Download', className: 'w-3.5 h-3.5' }),
              'Open PDF'
            ),
            h('button', { onClick: onClose, className: 'p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10' }, h(Icon, { name: 'X', className: 'w-4 h-4' }))
          )
        ),
        h(
          'div',
          { className: 'flex-1 bg-slate-100 min-h-[460px]' },
          h('iframe', {
            src: docInfo.download_url,
            title: docInfo.file_name,
            className: 'w-full h-[65vh] border-0 bg-white',
          })
        ),
        h(
          'div',
          { className: 'px-5 py-2.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500' },
          h('span', null, `SHA-256: ${docInfo.sha256 ? docInfo.sha256.slice(0, 32) + '...' : 'verified'}`),
          h('span', { className: 'text-emerald-700' }, 'No predictable public URL · Append-only DOCUMENT_ACCESSED recorded')
        )
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Auth Gate: Sign-In + Real RFC 6238 TOTP MFA                         */
  /* ------------------------------------------------------------------ */

  function AuthScreen({ onAuthenticated, onToast }) {
    const [demoAccounts, setDemoAccounts] = useState([]);
    const [demoPwHint, setDemoPwHint] = useState('VendorShield!2026');
    const [email, setEmail] = useState('arjun@finpay.demo');
    const [password, setPassword] = useState('VendorShield!2026');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [challenge, setChallenge] = useState(null);
    const [totpCode, setTotpCode] = useState('');
    const [showDemoCode, setShowDemoCode] = useState(false);
    const [backendOffline, setBackendOffline] = useState(false);

    useEffect(() => {
      API.apiFetch('/api/auth/demo-accounts')
        .then((res) => {
          setDemoAccounts(res.accounts || []);
          if (res.demo_password_hint) setDemoPwHint(res.demo_password_hint);
        })
        .catch(() => setBackendOffline(true));
    }, []);

    async function handlePasswordLogin(e) {
      if (e) e.preventDefault();
      setError('');
      setLoading(true);
      try {
        const res = await API.apiFetch('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        setChallenge(res);
        setTotpCode('');
        setShowDemoCode(false);
      } catch (err) {
        setError(err.message || 'Sign-in failed.');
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
        onToast(`Authenticated via TOTP MFA as ${res.user.full_name} (${roleLabel(res.user.role)}).`);
        onAuthenticated(res.user, res.access_token);
      } catch (err) {
        setError(err.message || 'Invalid MFA code.');
      } finally {
        setLoading(false);
      }
    }

    return h(
      'div',
      { className: 'min-h-screen flex bg-slate-50' },
      // Left Dark Navy Cybersecurity Panel
      h(
        'div',
        { className: 'hidden lg:flex w-[44%] bg-navy-900 text-white p-10 flex-col justify-between relative overflow-hidden vs-hero-glow border-r border-slate-800' },
        h(
          'div',
          { className: 'relative z-10' },
          h(
            'div',
            { className: 'flex items-center gap-3' },
            h('div', { className: 'w-10 h-10 rounded-xl bg-blue-600/20 ring-1 ring-blue-400/30 flex items-center justify-center' }, h(Icon, { name: 'ShieldCheck', className: 'w-6 h-6 text-emerald-400' })),
            h(
              'div',
              null,
              h('div', { className: 'text-lg font-bold tracking-tight' }, 'VendorShield'),
              h('div', { className: 'text-[10px] font-mono uppercase tracking-widest text-blue-300' }, 'GIFT IFSC · Zero-Trust Access')
            )
          ),
          h('h1', { className: 'mt-12 text-3xl font-bold tracking-tight leading-tight' }, 'Real-Time Cyber Passport & Zero-Trust Access Management'),
          h('p', { className: 'mt-4 text-sm text-slate-300 leading-relaxed max-w-md' }, 'Verify once, share under consent with time-bound permissions, revoke access immediately, and keep every document encrypted and every event append-only audited.'),
          h(
            'div',
            { className: 'mt-8 space-y-3 text-xs text-slate-200' },
            [
              { icon: 'Lock', text: 'Default-deny RBAC/ABAC & strict cross-organization isolation enforced server-side' },
              { icon: 'Radio', text: 'Live WebSocket push updates across Organization, Bank, Reviewer & Admin roles' },
              { icon: 'KeyRound', text: 'PBKDF2 password hashing + RFC 6238 TOTP MFA + Fernet encrypted PDF vault' },
              { icon: 'History', text: 'Database-trigger immutable append-only audit trail for every ALLOW & DENY event' },
            ].map((f) =>
              h(
                'div',
                { key: f.text, className: 'flex items-start gap-2.5' },
                h(Icon, { name: f.icon, className: 'w-4 h-4 text-emerald-400 shrink-0 mt-0.5' }),
                h('span', null, f.text)
              )
            )
          )
        ),
        h(
          'div',
          { className: 'relative z-10 pt-6 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400' },
          h('span', null, '“Check a vendor once, prove it many times.”'),
          h('span', { className: 'px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px]' }, 'DEMO DATA')
        )
      ),
      // Right Auth Form
      h(
        'div',
        { className: 'flex-1 flex items-center justify-center p-6 sm:p-10' },
        h(
          'div',
          { className: 'w-full max-w-lg space-y-6' },
          backendOffline &&
            h(
              'div',
              { className: 'rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1' },
              h('div', { className: 'font-semibold flex items-center gap-1.5' }, h(Icon, { name: 'AlertTriangle', className: 'w-4 h-4' }), 'FastAPI Backend Not Reachable'),
              h('p', null, 'Start the full-stack server with: ', h('code', { className: 'font-mono bg-amber-100 px-1.5 py-0.5 rounded' }, 'python -m uvicorn backend.main:app --port 8000'))
            ),
          !challenge
            ? h(
                'div',
                { className: 'bg-white rounded-2xl border border-slate-200 shadow-card p-7 space-y-5' },
                h(
                  'div',
                  null,
                  h('span', { className: 'inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20' }, 'Step 1 of 2 · Credentials'),
                  h('h2', { className: 'text-xl font-bold text-slate-900 mt-2 tracking-tight' }, 'Sign in to VendorShield'),
                  h('p', { className: 'text-xs text-slate-500 mt-1' }, 'All roles require password verification followed by RFC 6238 TOTP MFA.')
                ),
                error && h('div', { className: 'rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium' }, error),
                h(
                  'form',
                  { onSubmit: handlePasswordLogin, className: 'space-y-3.5' },
                  h(
                    'div',
                    null,
                    h('label', { className: 'text-xs font-semibold text-slate-700 block mb-1' }, 'Work Email'),
                    h('input', {
                      type: 'email',
                      required: true,
                      value: email,
                      onChange: (e) => setEmail(e.target.value),
                      className: 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600',
                    })
                  ),
                  h(
                    'div',
                    null,
                    h('label', { className: 'text-xs font-semibold text-slate-700 block mb-1' }, 'Password'),
                    h('input', {
                      type: 'password',
                      required: true,
                      value: password,
                      onChange: (e) => setPassword(e.target.value),
                      className: 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600',
                    })
                  ),
                  h(
                    'button',
                    {
                      type: 'submit',
                      disabled: loading,
                      className: 'w-full py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-70',
                    },
                    loading ? 'Verifying...' : 'Continue to MFA Verification'
                  )
                ),
                // Synthetic DEMO Account Switcher Cards
                demoAccounts.length > 0 &&
                  h(
                    'div',
                    { className: 'pt-4 border-t border-slate-100 space-y-2.5' },
                    h(
                      'div',
                      { className: 'flex items-center justify-between text-[11px]' },
                      h('span', { className: 'font-semibold uppercase tracking-wider text-slate-500' }, 'Synthetic Demo Accounts (Click to Fill)'),
                      h('span', { className: 'font-mono text-slate-400' }, `PW: ${demoPwHint}`)
                    ),
                    h(
                      'div',
                      { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2' },
                      demoAccounts.map((acc) =>
                        h(
                          'button',
                          {
                            key: acc.email,
                            type: 'button',
                            onClick: () => {
                              setEmail(acc.email);
                              setPassword(demoPwHint);
                              setError('');
                            },
                            className: `text-left p-2.5 rounded-lg border transition-colors ${
                              email === acc.email ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200 hover:border-slate-300 bg-slate-50/50'
                            }`,
                          },
                          h('div', { className: 'text-[10px] font-semibold uppercase tracking-wider text-blue-700' }, roleLabel(acc.role)),
                          h('div', { className: 'text-xs font-semibold text-slate-900 truncate' }, acc.full_name),
                          h('div', { className: 'text-[10px] text-slate-500 truncate' }, acc.org_name || acc.inst_name || 'VendorShield Platform')
                        )
                      )
                    )
                  )
              )
            : // Step 2: Real TOTP MFA Challenge
              h(
                'div',
                { className: 'bg-white rounded-2xl border border-slate-200 shadow-card p-7 space-y-5' },
                h(
                  'div',
                  null,
                  h('span', { className: 'inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20' }, 'Step 2 of 2 · RFC 6238 TOTP MFA'),
                  h('h2', { className: 'text-xl font-bold text-slate-900 mt-2 tracking-tight' }, 'Enter 6-digit Authenticator Code'),
                  h('p', { className: 'text-xs text-slate-500 mt-1' }, `Verifying identity for ${challenge.user_preview.full_name} (${challenge.user_preview.email})`)
                ),
                error && h('div', { className: 'rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium' }, error),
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
                    className: 'w-full text-center font-mono text-2xl tracking-widest rounded-xl border border-slate-300 py-3 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600',
                  }),
                  challenge.demo_current_totp &&
                    h(
                      'div',
                      { className: 'rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 text-xs space-y-2' },
                      h(
                        'div',
                        { className: 'flex items-center justify-between gap-2' },
                        h('span', { className: 'font-semibold text-amber-900' }, 'DEMO MODE · TOTP Simulator'),
                        h(
                          'button',
                          {
                            type: 'button',
                            onClick: () => {
                              setShowDemoCode(true);
                              setTotpCode(challenge.demo_current_totp);
                            },
                            className: 'px-2.5 py-1 rounded-md bg-amber-600 text-white text-[11px] font-semibold hover:bg-amber-700',
                          },
                          'Reveal & Fill Live Code'
                        )
                      ),
                      showDemoCode &&
                        h(
                          'div',
                          { className: 'font-mono text-amber-900 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-200/70' },
                          h('span', null, `Current code: ${challenge.demo_current_totp}`),
                          h('span', { className: 'text-[10px] text-amber-700' }, `Secret: ${challenge.demo_totp_secret}`)
                        )
                    ),
                  h(
                    'div',
                    { className: 'flex gap-2.5' },
                    h(
                      'button',
                      {
                        type: 'button',
                        onClick: () => {
                          setChallenge(null);
                          setError('');
                        },
                        className: 'px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50',
                      },
                      'Back'
                    ),
                    h(
                      'button',
                      {
                        type: 'submit',
                        disabled: loading || totpCode.length !== 6,
                        className: 'flex-1 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-60',
                      },
                      loading ? 'Verifying TOTP...' : 'Verify MFA & Enter Workspace'
                    )
                  )
                )
              )
        )
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Shared AI Policy Assistant Panel (Calls REAL /api/ai/analyze)       */
  /* ------------------------------------------------------------------ */

  function AiAssistantView({ orgId, availableDocs, onToast }) {
    const [text, setText] = useState(AI_SAMPLE_SNIPPETS[0].text);
    const [sourceName, setSourceName] = useState(AI_SAMPLE_SNIPPETS[0].fileName);
    const [selectedDocId, setSelectedDocId] = useState('');
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);

    async function runAnalyze(overrideBody) {
      setLoading(true);
      try {
        const body = overrideBody || {
          org_id: orgId || 'org-finpay',
          document_id: selectedDocId || null,
          policy_text: selectedDocId ? '' : text,
          source_name: sourceName,
        };
        const res = await API.apiFetch('/api/ai/analyze', { method: 'POST', body });
        setResult(res);
      } catch (err) {
        onToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    }

    useEffect(() => {
      runAnalyze({ org_id: orgId || 'org-finpay', policy_text: text, source_name: sourceName });
    }, [orgId]);

    return h(
      'div',
      { className: 'space-y-5' },
      h(
        'div',
        { className: 'rounded-xl bg-gradient-to-r from-blue-50 via-white to-slate-50 border border-blue-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4' },
        h(
          'div',
          { className: 'flex items-start gap-3' },
          h('div', { className: 'w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0' }, h(Icon, { name: 'Sparkles', className: 'w-5 h-5' })),
          h(
            'div',
            null,
            h('div', { className: 'flex items-center gap-2' }, h('h2', { className: 'text-base font-semibold text-slate-900' }, 'AI Policy Assistant'), h('span', { className: 'text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-semibold' }, 'Backend API')),
            h('p', { className: 'text-xs text-slate-600 mt-0.5' }, 'Extracts policy obligations, suggests IFSCA control mappings, spots missing evidence, and produces a preliminary report.')
          )
        ),
        h('div', { className: 'inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 shrink-0' }, h(Icon, { name: 'ShieldAlert', className: 'w-4 h-4 text-amber-600' }), 'AI cannot certify. Human reviewer approves.')
      ),
      h(
        'div',
        { className: 'grid grid-cols-1 lg:grid-cols-2 gap-5' },
        h(
          'div',
          { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 space-y-4' },
          h(
            'div',
            null,
            h('div', { className: 'text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2' }, 'Load Sample Snippet'),
            h(
              'div',
              { className: 'flex flex-wrap gap-1.5' },
              AI_SAMPLE_SNIPPETS.map((s) =>
                h(
                  'button',
                  {
                    key: s.id,
                    type: 'button',
                    onClick: () => {
                      setSelectedDocId('');
                      setText(s.text);
                      setSourceName(s.fileName);
                      runAnalyze({ org_id: orgId || 'org-finpay', policy_text: s.text, source_name: s.fileName });
                    },
                    className: `px-2.5 py-1 rounded-lg text-xs font-medium border ${sourceName === s.fileName && !selectedDocId ? 'bg-navy-900 text-white border-navy-900' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}`,
                  },
                  s.label
                )
              )
            )
          ),
          availableDocs &&
            availableDocs.length > 0 &&
            h(
              'div',
              null,
              h('label', { className: 'text-xs font-semibold text-slate-600 block mb-1' }, 'Or Analyze an Encrypted Vault PDF'),
              h(
                'select',
                {
                  value: selectedDocId,
                  onChange: (e) => setSelectedDocId(e.target.value),
                  className: 'w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs',
                },
                h('option', { value: '' }, '— Use policy text below —'),
                availableDocs.map((d) => h('option', { key: d.id, value: d.id }, `${d.control_id} · ${d.file_name} (v${d.version})`))
              )
            ),
          h('textarea', {
            value: text,
            disabled: !!selectedDocId,
            onChange: (e) => {
              setText(e.target.value);
              setSourceName('Custom Policy Text');
            },
            rows: 7,
            className: 'w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60',
          }),
          h(
            'button',
            {
              type: 'button',
              onClick: () => runAnalyze(),
              disabled: loading,
              className: 'w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold',
            },
            h(Icon, { name: 'Sparkles', className: 'w-3.5 h-3.5' }),
            loading ? 'Analyzing Policy...' : 'Analyze & Generate Preliminary Report'
          )
        ),
        h(
          'div',
          { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 space-y-4' },
          h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'Control Mapping & Preliminary Report'),
          loading
            ? h('div', { className: 'space-y-3' }, [1, 2].map((n) => h('div', { key: n, className: 'h-20 rounded-xl vs-shimmer' })))
            : !result
            ? h('div', { className: 'text-xs text-slate-400 py-8 text-center' }, 'Run analysis to view suggestions.')
            : h(
                'div',
                { className: 'space-y-3 overflow-y-auto max-h-[420px] pr-1' },
                h(
                  'div',
                  { className: 'rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1' },
                  h('div', { className: 'font-semibold text-slate-900' }, result.preliminary_report.coverage_summary),
                  h('p', { className: 'text-slate-600' }, result.preliminary_report.executive_note),
                  h('div', { className: 'text-[10px] text-amber-800 pt-1 font-medium' }, result.preliminary_report.disclaimer)
                ),
                (result.mappings || []).map((m) =>
                  h(
                    'div',
                    { key: m.control_id, className: 'rounded-xl border border-slate-200 p-3.5 space-y-2' },
                    h(
                      'div',
                      { className: 'flex items-start justify-between gap-2' },
                      h(
                        'div',
                        null,
                        h('div', { className: 'flex items-center gap-2' }, h('span', { className: 'font-mono text-[11px] font-semibold bg-slate-100 px-1.5 py-0.5 rounded' }, m.control_id), h('span', { className: 'text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full' }, `${m.confidence}% match`)),
                        h('div', { className: 'text-xs font-semibold text-slate-900 mt-1' }, m.title)
                      ),
                      h(StatusBadge, { status: m.current_status, compact: true })
                    ),
                    h('p', { className: 'text-[11px] text-slate-600' }, m.explanation),
                    m.missing_evidence_hints && m.missing_evidence_hints.length > 0 &&
                      h('div', { className: 'text-[11px] text-amber-800 bg-amber-50 rounded-md px-2.5 py-1.5 border border-amber-200/70' }, `Evidence Gap: ${m.missing_evidence_hints[0]}`)
                  )
                ),
                result.unaddressed_controls && result.unaddressed_controls.length > 0 &&
                  h(
                    'div',
                    { className: 'pt-2 border-t border-slate-100' },
                    h('div', { className: 'text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5' }, 'Unaddressed Gap Controls'),
                    h('div', { className: 'flex flex-wrap gap-1.5' }, result.unaddressed_controls.map((uc) => h('span', { key: uc.id, className: 'text-[10px] font-mono px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200' }, `${uc.id} (${uc.review_status})`)))
                  )
              )
        )
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Append-Only Audit Table                                             */
  /* ------------------------------------------------------------------ */

  function AuditTableView({ events, title = 'Append-Only Audit Trail' }) {
    const [outcomeFilter, setOutcomeFilter] = useState('ALL');
    const filtered = outcomeFilter === 'ALL' ? events : events.filter((e) => e.outcome === outcomeFilter);
    return h(
      'div',
      { className: 'bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden' },
      h(
        'div',
        { className: 'px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3' },
        h(
          'div',
          null,
          h('h3', { className: 'text-sm font-semibold text-slate-900 flex items-center gap-2' }, title, h('span', { className: 'text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600' }, 'IMMUTABLE')),
          h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Database triggers prohibit UPDATE and DELETE on audit_events.')
        ),
        h(
          'div',
          { className: 'flex gap-1.5' },
          ['ALL', 'ALLOW', 'DENY', 'INFO'].map((f) =>
            h('button', { key: f, onClick: () => setOutcomeFilter(f), className: `px-2.5 py-1 rounded-lg text-xs font-medium ${outcomeFilter === f ? 'bg-navy-900 text-white' : 'bg-slate-50 border border-slate-200 text-slate-600'}` }, f)
          )
        )
      ),
      h(
        'div',
        { className: 'overflow-x-auto' },
        h(
          'table',
          { className: 'w-full text-left border-collapse text-xs' },
          h(
            'thead',
            { className: 'bg-slate-50 border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500' },
            h('tr', null, h('th', { className: 'px-4 py-2.5' }, 'Timestamp'), h('th', { className: 'px-4 py-2.5' }, 'Outcome'), h('th', { className: 'px-4 py-2.5' }, 'Action'), h('th', { className: 'px-4 py-2.5' }, 'Actor'), h('th', { className: 'px-4 py-2.5' }, 'Resource'), h('th', { className: 'px-4 py-2.5' }, 'Details'))
          ),
          h(
            'tbody',
            { className: 'divide-y divide-slate-100' },
            filtered.map((ev) =>
              h(
                'tr',
                { key: ev.event_id, className: ev.outcome === 'DENY' ? 'bg-rose-50/30' : 'hover:bg-slate-50/80' },
                h('td', { className: 'px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap' }, fmtTime(ev.created_at)),
                h('td', { className: 'px-4 py-2.5' }, h(StatusBadge, { status: ev.outcome, compact: true })),
                h('td', { className: 'px-4 py-2.5 font-mono font-semibold text-slate-800 whitespace-nowrap' }, ev.action),
                h('td', { className: 'px-4 py-2.5 text-slate-600 whitespace-nowrap' }, ev.user_email || 'system'),
                h('td', { className: 'px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap' }, ev.resource),
                h('td', { className: 'px-4 py-2.5 text-slate-600 max-w-xs truncate', title: ev.details }, ev.details)
              )
            )
          )
        )
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* Main Authenticated Application                                      */
  /* ------------------------------------------------------------------ */

  function VendorShieldApp() {
    const [booting, setBooting] = useState(true);
    const [user, setUser] = useState(null);
    const [orgProfile, setOrgProfile] = useState(null);
    const [instProfile, setInstProfile] = useState(null);
    const [wsStatus, setWsStatus] = useState('connecting');
    const [activeTab, setActiveTab] = useState('dashboard');
    const [metrics, setMetrics] = useState(null);
    const [passport, setPassport] = useState(null);
    const [organizations, setOrganizations] = useState([]);
    const [requests, setRequests] = useState([]);
    const [grants, setGrants] = useState([]);
    const [reviewQueue, setReviewQueue] = useState([]);
    const [auditEvents, setAuditEvents] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [adminData, setAdminData] = useState(null);
    const [selectedCtrl, setSelectedCtrl] = useState(null);
    const [pdfModal, setPdfModal] = useState(null);
    const [revokedAlert, setRevokedAlert] = useState('');
    const [selectedBankOrgId, setSelectedBankOrgId] = useState('');
    const [reqForm, setReqForm] = useState({ org_id: 'org-finpay', purpose: 'IFSCA March 2025 cyber risk assessment', scope: 'read_only', duration_days: 90 });
    const [newOrgName, setNewOrgName] = useState('');
    const [toasts, setToasts] = useState([]);

    const addToast = useCallback((message, tone = 'success') => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4500);
    }, []);

    const refreshAll = useCallback(async (uOverride, bankOrgOverride) => {
      const activeUser = uOverride || user;
      if (!activeUser) return;
      try {
        const [mRes, aRes, nRes] = await Promise.all([
          API.apiFetch('/api/metrics/live'),
          API.apiFetch('/api/audit?limit=80'),
          API.apiFetch('/api/notifications'),
        ]);
        setMetrics(mRes);
        setAuditEvents(aRes.events || []);
        setNotifications(nRes.notifications || []);

        if (activeUser.role === 'org_admin') {
          const [pRes, rRes, gRes] = await Promise.all([
            API.apiFetch(`/api/organizations/${activeUser.org_id}/passport`),
            API.apiFetch('/api/access-requests'),
            API.apiFetch('/api/access-grants'),
          ]);
          setPassport(pRes);
          setRequests(rRes.requests || []);
          setGrants(gRes.grants || []);
        } else if (activeUser.role === 'bank_user') {
          const [oRes, rRes, gRes] = await Promise.all([
            API.apiFetch('/api/organizations'),
            API.apiFetch('/api/access-requests'),
            API.apiFetch('/api/access-grants'),
          ]);
          setOrganizations(oRes.organizations || []);
          setRequests(rRes.requests || []);
          setGrants(gRes.grants || []);
          const targetId = bankOrgOverride !== undefined ? bankOrgOverride : selectedBankOrgId;
          if (targetId) {
            try {
              const pRes = await API.apiFetch(`/api/organizations/${targetId}/passport`);
              setPassport(pRes);
              setRevokedAlert('');
            } catch (err) {
              setPassport(null);
              if (err.status === 403) setRevokedAlert(`Access to ${targetId} is locked/revoked by the backend (403 Forbidden).`);
            }
          }
        } else if (activeUser.role === 'reviewer') {
          const qRes = await API.apiFetch('/api/reviewer/queue');
          setReviewQueue(qRes.documents || []);
        } else if (activeUser.role === 'admin') {
          const [adRes, rRes, gRes, qRes] = await Promise.all([
            API.apiFetch('/api/admin/overview'),
            API.apiFetch('/api/access-requests'),
            API.apiFetch('/api/access-grants'),
            API.apiFetch('/api/reviewer/queue'),
          ]);
          setAdminData(adRes);
          setRequests(rRes.requests || []);
          setGrants(gRes.grants || []);
          setReviewQueue(qRes.documents || []);
        }
      } catch (err) {
        if (err.status === 401) {
          API.setToken('');
          setUser(null);
        }
      }
    }, [user, selectedBankOrgId]);

    // Check existing session on load
    useEffect(() => {
      const tok = API.getToken();
      if (!tok) {
        setBooting(false);
        return;
      }
      API.apiFetch('/api/auth/me')
        .then((res) => {
          setUser(res.user);
          setOrgProfile(res.organization);
          setInstProfile(res.institution);
        })
        .catch(() => API.setToken(''))
        .finally(() => setBooting(false));
    }, []);

    // Connect WebSocket real-time channel once authenticated
    useEffect(() => {
      if (!user) return;
      const tok = API.getToken();
      refreshAll(user);
      const disconnect = API.connectEvents(tok, {
        onStatus: setWsStatus,
        onPoll: () => refreshAll(user),
        onEvent: (msg) => {
          if (msg.type === 'access.revoked') {
            if (user.role === 'bank_user' && msg.payload.org_id === selectedBankOrgId) {
              setPassport(null);
              setPdfModal(null);
              setRevokedAlert(`Access to ${msg.payload.org_id} was IMMEDIATELY REVOKED by the organization.`);
            }
            addToast(`Real-time alert: Access grant ${msg.payload.grant_id} revoked.`, 'error');
          } else if (msg.type === 'access.approved') {
            addToast(`Real-time update: Access approved for ${msg.payload.org_id}!`);
          } else if (msg.type === 'access.requested') {
            addToast(`New real-time access request received for ${msg.payload.org_id}.`, 'warning');
          } else if (msg.type === 'control.reviewed') {
            addToast(`Compliance update: ${msg.payload.control_id} marked ${msg.payload.decision} (Score: ${msg.payload.score}/100).`, msg.payload.decision === 'Approved' ? 'success' : 'warning');
          } else if (msg.type === 'document.uploaded') {
            addToast(`New evidence PDF uploaded for ${msg.payload.control_id} (Pending Review).`, 'info');
          } else if (msg.type === 'onboarding.updated') {
            addToast(`Institution updated onboarding decision: ${msg.payload.status}.`, 'info');
          }
          refreshAll(user);
        },
      });
      return disconnect;
    }, [user, selectedBankOrgId]);

    async function handleLogout() {
      try {
        await API.apiFetch('/api/auth/logout', { method: 'POST' });
      } catch {
        // ignore
      }
      API.setToken('');
      setUser(null);
      setPassport(null);
      setSelectedCtrl(null);
      setSelectedBankOrgId('');
      setPdfModal(null);
      setActiveTab('dashboard');
    }

    async function openSecurePdf(doc) {
      try {
        const res = await API.apiFetch(`/api/documents/${doc.id}/ticket`, { method: 'POST' });
        setPdfModal(Object.assign({}, doc, res));
      } catch (err) {
        addToast(err.message, 'error');
        if (err.status === 403 && user.role === 'bank_user') {
          setPassport(null);
          setRevokedAlert(err.message);
        }
      }
    }

    async function handleUploadPdf(orgId, controlId, fileObj, useMock) {
      try {
        let body;
        if (useMock) {
          body = { file_name: controlId === 'IFSCA-AC-01' ? 'AWS_IAM_MFA_Policy_2026.pdf' : `${controlId}_Evidence_2026.pdf`, use_synthetic_mock: true };
        } else {
          const b64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(fileObj);
          });
          body = { file_name: fileObj.name, content_base64: b64, use_synthetic_mock: false };
        }
        const res = await API.apiFetch(`/api/organizations/${orgId}/controls/${controlId}/documents`, { method: 'POST', body });
        addToast(res.message, 'info');
        setSelectedCtrl(null);
        await refreshAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    }

    async function handleDecideRequest(reqId, decision, scope, days) {
      try {
        await API.apiFetch(`/api/access-requests/${reqId}/decide`, {
          method: 'POST',
          body: { decision, scope, duration_days: days, note: decision === 'approve' ? 'Approved via VendorShield zero-trust portal.' : 'Declined at this stage.' },
        });
        addToast(`Request ${reqId} ${decision === 'approve' ? 'approved' : 'rejected'}. Real-time update sent.`);
        await refreshAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    }

    async function handleRevokeGrant(grantId) {
      try {
        await API.apiFetch(`/api/access-grants/${grantId}/revoke`, { method: 'POST' });
        addToast(`Grant ${grantId} revoked immediately. Bank blocked from protected APIs.`, 'warning');
        await refreshAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    }

    async function handleCreateRequest(e) {
      e.preventDefault();
      try {
        const res = await API.apiFetch('/api/access-requests', { method: 'POST', body: reqForm });
        addToast(`Access request ${res.request_id} sent to organization in real time.`);
        await refreshAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    }

    async function handleViewBankPassport(orgId) {
      setSelectedBankOrgId(orgId);
      setRevokedAlert('');
      try {
        const pRes = await API.apiFetch(`/api/organizations/${orgId}/passport`);
        setPassport(pRes);
        setActiveTab('passport');
      } catch (err) {
        setPassport(null);
        setRevokedAlert(err.message);
        addToast(err.message, 'error');
      }
    }

    async function handleOnboarding(grantId, status) {
      try {
        await API.apiFetch(`/api/access-grants/${grantId}/onboarding`, {
          method: 'POST',
          body: { status, note: status === 'accepted' ? 'Accepted for onboarding via live Cyber Passport review.' : 'Requesting updated evidence for remaining gaps.' },
        });
        addToast(`Onboarding decision saved: ${status}.`);
        await refreshAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    }

    async function handleReviewDecision(docId, decision, comment) {
      try {
        const res = await API.apiFetch(`/api/reviewer/documents/${docId}/decision`, {
          method: 'POST',
          body: { decision, comment },
        });
        addToast(`Document ${decision}! Updated org score: ${res.new_score}/100.`);
        await refreshAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    }

    async function handleCreateOrg(e) {
      e.preventDefault();
      if (!newOrgName.trim()) return;
      try {
        await API.apiFetch('/api/admin/organizations', { method: 'POST', body: { name: newOrgName.trim() } });
        setNewOrgName('');
        addToast('Synthetic DEMO organization registered.');
        await refreshAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    }

    if (booting) {
      return h('div', { className: 'min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500' }, 'Loading VendorShield...');
    }

    if (!user) {
      return h(
        React.Fragment,
        null,
        h(AuthScreen, {
          onAuthenticated: async (u) => {
            setUser(u);
            setActiveTab('dashboard');
            const me = await API.apiFetch('/api/auth/me');
            setOrgProfile(me.organization);
            setInstProfile(me.institution);
          },
          onToast: addToast,
        }),
        h(ToastStack, { toasts, onDismiss: (id) => setToasts((p) => p.filter((x) => x.id !== id)) })
      );
    }

    /* Role Navigation */
    const navByRole = {
      org_admin: [
        { id: 'dashboard', label: 'Cyber Passport', icon: 'ShieldCheck' },
        { id: 'requests', label: 'Access Requests', icon: 'Bell', badge: requests.filter((r) => r.status === 'pending').length },
        { id: 'grants', label: 'Shared Permissions', icon: 'KeyRound', badge: grants.filter((g) => g.status === 'active').length },
        { id: 'ai', label: 'AI Policy Assistant', icon: 'Sparkles' },
        { id: 'audit', label: 'Audit Trail', icon: 'History' },
      ],
      bank_user: [
        { id: 'dashboard', label: 'Discover Orgs', icon: 'Building2' },
        { id: 'passport', label: 'Passport Viewer', icon: 'ShieldCheck' },
        { id: 'requests', label: 'My Requests & Grants', icon: 'Send' },
        { id: 'ai', label: 'AI Policy Assistant', icon: 'Sparkles' },
        { id: 'audit', label: 'Access History', icon: 'History' },
      ],
      reviewer: [
        { id: 'dashboard', label: 'Review Queue', icon: 'FileCheck', badge: reviewQueue.filter((d) => d.review_status === 'Pending').length },
        { id: 'ai', label: 'AI Policy Assistant', icon: 'Sparkles' },
        { id: 'audit', label: 'Review History', icon: 'History' },
      ],
      admin: [
        { id: 'dashboard', label: 'Platform Overview', icon: 'LayoutDashboard' },
        { id: 'orgs', label: 'Orgs & Institutions', icon: 'Building2' },
        { id: 'users', label: 'Users & Sessions', icon: 'Users' },
        { id: 'security', label: 'Security Alerts', icon: 'ShieldAlert', badge: adminData ? adminData.security_events.length : 0 },
        { id: 'audit', label: 'Platform Audit Log', icon: 'History' },
      ],
    };
    const navItems = navByRole[user.role] || [];
    const orgDocs = passport ? passport.controls.flatMap((c) => c.documents || []) : [];

    return h(
      'div',
      { className: 'min-h-screen flex bg-slate-50 text-slate-900' },
      /* ---------------- DARK NAVY ENTERPRISE SIDEBAR ---------------- */
      h(
        'aside',
        { className: 'hidden lg:flex w-64 shrink-0 bg-navy-900 text-slate-200 flex-col justify-between sticky top-0 h-screen border-r border-slate-800' },
        h(
          'div',
          { className: 'p-5 space-y-6' },
          h(
            'div',
            { className: 'flex items-center gap-2.5' },
            h('div', { className: 'w-9 h-9 rounded-xl bg-blue-600/20 ring-1 ring-blue-400/30 flex items-center justify-center' }, h(Icon, { name: 'ShieldCheck', className: 'w-5 h-5 text-emerald-400' })),
            h('div', null, h('div', { className: 'text-[15px] font-bold text-white leading-none' }, 'VendorShield'), h('div', { className: 'text-[10px] font-mono uppercase tracking-wider text-blue-300 mt-1' }, 'GIFT IFSC · Zero-Trust'))
          ),
          // Live Real-Time Connection Pill
          h(
            'div',
            { className: 'rounded-lg bg-white/5 border border-white/10 px-3 py-2 flex items-center justify-between text-[11px]' },
            h(
              'span',
              { className: 'flex items-center gap-2' },
              h('span', { className: `w-2 h-2 rounded-full ${wsStatus === 'live' ? 'bg-emerald-400 vs-pulse-dot' : 'bg-amber-400'}` }),
              h('span', { className: 'text-slate-200 font-medium' }, wsStatus === 'live' ? 'WebSocket Live' : 'Live Sync (Poll)')
            ),
            h('span', { className: 'text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300' }, 'DEMO')
          ),
          h(
            'nav',
            { className: 'space-y-1' },
            navItems.map((it) => {
              const active = activeTab === it.id;
              return h(
                'button',
                {
                  key: it.id,
                  onClick: () => setActiveTab(it.id),
                  className: `w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                    active ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`,
                },
                h('span', { className: 'flex items-center gap-2.5 min-w-0' }, h(Icon, { name: it.icon, className: `w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}` }), h('span', { className: 'truncate' }, it.label)),
                typeof it.badge === 'number' && it.badge > 0 && h('span', { className: `text-[10px] font-mono px-1.5 py-0.5 rounded-full ${active ? 'bg-white/20 text-white' : 'bg-blue-500/20 text-blue-300'}` }, it.badge)
              );
            })
          )
        ),
        // Sidebar User Footer
        h(
          'div',
          { className: 'p-4 border-t border-white/10 space-y-3' },
          h(
            'div',
            { className: 'px-1' },
            h('div', { className: 'text-[10px] font-mono uppercase tracking-wider text-emerald-400' }, roleLabel(user.role)),
            h('div', { className: 'text-xs font-semibold text-white truncate mt-0.5' }, user.full_name),
            h('div', { className: 'text-[11px] text-slate-400 truncate' }, (orgProfile && orgProfile.short_name) || (instProfile && instProfile.name) || user.email)
          ),
          h(
            'button',
            { onClick: handleLogout, className: 'w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 transition-colors' },
            h(Icon, { name: 'LogOut', className: 'w-3.5 h-3.5' }),
            'Sign Out & Revoke Session'
          )
        )
      ),
      /* ---------------- MAIN CONTENT ---------------- */
      h(
        'div',
        { className: 'flex-1 flex flex-col min-w-0' },
        // Top Header Bar
        h(
          'header',
          { className: 'sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3' },
          h(
            'div',
            { className: 'max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-3' },
            h(
              'div',
              { className: 'min-w-0' },
              h(
                'div',
                { className: 'flex flex-wrap items-center gap-2' },
                h('h1', { className: 'text-sm font-bold text-slate-900 truncate' }, (orgProfile && orgProfile.name) || (instProfile && instProfile.name) || 'VendorShield Platform'),
                h('span', { className: 'text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20' }, roleLabel(user.role)),
                h('span', { className: 'text-[10px] font-mono px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200' }, 'DEMO DATA')
              ),
              h('div', { className: 'text-[11px] text-slate-500 mt-0.5 font-mono' }, `MFA Verified Session · Updated ${metrics ? fmtTime(metrics.as_of) : 'now'}`)
            ),
            h(
              'div',
              { className: 'flex items-center gap-2' },
              h(
                'button',
                { onClick: () => refreshAll(), className: 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700' },
                h(Icon, { name: 'RefreshCw', className: 'w-3.5 h-3.5' }),
                'Refresh'
              ),
              h(
                'button',
                { onClick: () => window.print(), className: 'no-print hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700' },
                h(Icon, { name: 'Printer', className: 'w-3.5 h-3.5' }),
                'Print Brief'
              ),
              h(
                'button',
                { onClick: handleLogout, className: 'lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-navy-900 text-white text-xs font-medium' },
                h(Icon, { name: 'LogOut', className: 'w-3.5 h-3.5' }),
                'Exit'
              )
            )
          ),
          // Mobile nav strip
          h(
            'div',
            { className: 'flex lg:hidden gap-1.5 overflow-x-auto pt-2.5 mt-2 border-t border-slate-100' },
            navItems.map((it) =>
              h('button', { key: it.id, onClick: () => setActiveTab(it.id), className: `px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${activeTab === it.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}` }, it.label)
            )
          )
        ),
        // Body
        h(
          'main',
          { className: 'flex-1 px-4 sm:px-6 lg:px-8 py-6' },
          h(
            'div',
            { className: 'max-w-[1400px] mx-auto' },
            h(LiveIndicatorsBar, { metrics }),
            // Shared AI & Audit views
            activeTab === 'ai'
              ? h(AiAssistantView, { orgId: user.org_id || selectedBankOrgId || 'org-finpay', availableDocs: orgDocs.length ? orgDocs : reviewQueue, onToast: addToast })
              : activeTab === 'audit'
              ? h(AuditTableView, { events: auditEvents })
              : /* ---------------- ORG ADMIN DASHBOARD ---------------- */
                user.role === 'org_admin' && activeTab === 'dashboard' && passport
              ? h(
                  'div',
                  { className: 'space-y-5' },
                  h(
                    'div',
                    { className: 'grid grid-cols-1 xl:grid-cols-12 gap-5' },
                    h(
                      'div',
                      { className: 'xl:col-span-5 rounded-xl bg-navy-900 text-white p-6 vs-hero-glow border border-slate-800 flex flex-col justify-between' },
                      h(
                        'div',
                        null,
                        h('div', { className: 'flex items-center justify-between text-[10px] font-mono uppercase tracking-widest' }, h('span', { className: 'text-emerald-300 bg-white/10 px-2 py-0.5 rounded-full' }, 'Digital Cyber Passport'), h('span', { className: 'text-slate-400' }, passport.organization.passport_id)),
                        h('h2', { className: 'text-2xl font-bold mt-4 tracking-tight' }, passport.organization.name),
                        h('p', { className: 'text-xs text-slate-300 mt-1' }, passport.organization.category),
                        h(
                          'div',
                          { className: 'mt-5 pt-4 border-t border-white/10 grid grid-cols-2 gap-3 text-xs' },
                          h('div', null, h('div', { className: 'text-[10px] uppercase text-slate-400' }, 'Valid Until'), h('div', { className: 'font-mono text-emerald-300 mt-0.5' }, passport.organization.valid_until)),
                          h('div', null, h('div', { className: 'text-[10px] uppercase text-slate-400' }, 'Cloud Region'), h('div', { className: 'text-slate-200 mt-0.5 truncate' }, passport.organization.cloud_region)),
                          h('div', null, h('div', { className: 'text-[10px] uppercase text-slate-400' }, 'Active Grants'), h('div', { className: 'font-mono text-white mt-0.5' }, `${grants.filter((g) => g.status === 'active').length} institution(s)`)),
                          h('div', null, h('div', { className: 'text-[10px] uppercase text-slate-400' }, 'Pending Requests'), h('div', { className: 'font-mono text-blue-300 mt-0.5' }, `${requests.filter((r) => r.status === 'pending').length} request(s)`))
                        )
                      ),
                      h('div', { className: 'mt-4 pt-3 border-t border-white/10 text-[11px] text-slate-400 italic' }, 'Documents require human reviewer sign-off before turning Approved.')
                    ),
                    h('div', { className: 'xl:col-span-7' }, h(ScoreBreakdownCard, { breakdown: passport.breakdown, retrievedAt: passport.retrieved_at }))
                  ),
                  // Controls Table
                  h(
                    'div',
                    { className: 'bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden' },
                    h('div', { className: 'px-5 py-4 border-b border-slate-200 flex justify-between items-center' }, h('div', null, h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'IFSCA Cyber Guidelines (March 2025) Controls'), h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Click any control to upload an encrypted PDF. Control flips to Pending until reviewed.')), h('span', { className: 'text-[11px] font-mono text-slate-500' }, `${passport.controls.length} controls`)),
                    h(
                      'div',
                      { className: 'overflow-x-auto' },
                      h(
                        'table',
                        { className: 'w-full text-left border-collapse' },
                        h('thead', { className: 'bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500' }, h('tr', null, h('th', { className: 'px-5 py-3' }, 'Control'), h('th', { className: 'px-4 py-3' }, 'Status'), h('th', { className: 'px-4 py-3' }, 'Latest Evidence'), h('th', { className: 'px-5 py-3 text-right' }, 'Points'))),
                        h(
                          'tbody',
                          { className: 'divide-y divide-slate-100' },
                          passport.controls.map((c) =>
                            h(
                              'tr',
                              { key: c.id, onClick: () => setSelectedCtrl(c), className: 'hover:bg-slate-50 cursor-pointer transition-colors' },
                              h('td', { className: 'px-5 py-3.5' }, h('div', { className: 'flex items-center gap-2' }, h('span', { className: 'font-mono text-[11px] font-semibold text-slate-500' }, c.id), h('span', { className: 'text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700' }, c.rbi_tag)), h('div', { className: 'text-sm font-semibold text-slate-900 mt-0.5' }, c.title)),
                              h('td', { className: 'px-4 py-3.5' }, h(StatusBadge, { status: c.review_status, compact: true })),
                              h('td', { className: 'px-4 py-3.5 text-xs font-mono' }, c.latest_document ? h('button', { type: 'button', onClick: (e) => { e.stopPropagation(); openSecurePdf(c.latest_document); }, className: 'text-blue-700 hover:underline inline-flex items-center gap-1' }, h(Icon, { name: 'FileText', className: 'w-3.5 h-3.5' }), `${c.latest_document.file_name} (v${c.latest_document.version})`) : h('span', { className: 'text-slate-400 italic' }, 'Upload PDF')),
                              h('td', { className: 'px-5 py-3.5 text-right font-mono text-xs tabular-nums' }, h('span', { className: 'font-bold text-slate-900' }, c.earned_points), h('span', { className: 'text-slate-400' }, ` / ${c.weight}`))
                            )
                          )
                        )
                      )
                    )
                  )
                )
              : user.role === 'org_admin' && activeTab === 'requests'
              ? h(
                  'div',
                  { className: 'bg-white rounded-xl border border-slate-200 shadow-card divide-y divide-slate-100' },
                  h('div', { className: 'px-5 py-4' }, h('h2', { className: 'text-sm font-semibold text-slate-900' }, 'Incoming Access Requests'), h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Approving or rejecting notifies the requesting institution in real time.')),
                  requests.length === 0
                    ? h('div', { className: 'p-8 text-center text-xs text-slate-400' }, 'No access requests yet.')
                    : requests.map((r) =>
                        h(
                          'div',
                          { key: r.id, className: 'p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4' },
                          h(
                            'div',
                            { className: 'space-y-1' },
                            h('div', { className: 'flex flex-wrap items-center gap-2' }, h('span', { className: 'text-sm font-semibold text-slate-900' }, r.institution_name), h(StatusBadge, { status: r.status, compact: true }), h('span', { className: 'text-[10px] font-mono bg-slate-100 px-1.5 py-0.5 rounded' }, r.scope), h('span', { className: 'text-[10px] font-mono text-slate-500' }, `${r.duration_days}d TTL`)),
                            h('div', { className: 'text-xs text-slate-600' }, `Purpose: ${r.purpose}`),
                            h('div', { className: 'text-[11px] text-slate-400 font-mono' }, `${r.id} · Requested by ${r.requested_by_name} on ${fmtTime(r.created_at)}`)
                          ),
                          r.status === 'pending' &&
                            h(
                              'div',
                              { className: 'flex items-center gap-2 shrink-0' },
                              h('button', { onClick: () => handleDecideRequest(r.id, 'reject'), className: 'px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50' }, 'Reject'),
                              h('button', { onClick: () => handleDecideRequest(r.id, 'approve', r.scope, r.duration_days), className: 'px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700' }, 'Approve Access')
                            )
                        )
                      )
                )
              : user.role === 'org_admin' && activeTab === 'grants'
              ? h(
                  'div',
                  { className: 'bg-white rounded-xl border border-slate-200 shadow-card divide-y divide-slate-100' },
                  h('div', { className: 'px-5 py-4' }, h('h2', { className: 'text-sm font-semibold text-slate-900' }, 'Active & Historical Permissions'), h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Revoking cuts off backend API access immediately and alerts the bank via WebSocket.')),
                  grants.map((g) =>
                    h(
                      'div',
                      { key: g.id, className: 'p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4' },
                      h(
                        'div',
                        { className: 'space-y-1' },
                        h('div', { className: 'flex flex-wrap items-center gap-2' }, h('span', { className: 'text-sm font-semibold text-slate-900' }, g.institution_name), h(StatusBadge, { status: g.status, compact: true }), h('span', { className: 'text-[10px] font-mono bg-slate-100 px-1.5 py-0.5 rounded' }, g.scope)),
                        h('div', { className: 'text-xs text-slate-600' }, `Purpose: ${g.purpose}`),
                        h('div', { className: 'text-[11px] font-mono text-slate-400' }, `Expires: ${fmtDate(g.expires_at)} · Onboarding: ${g.onboarding_status}`)
                      ),
                      g.status === 'active' &&
                        h('button', { onClick: () => handleRevokeGrant(g.id), className: 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 shrink-0' }, h(Icon, { name: 'Ban', className: 'w-3.5 h-3.5' }), 'Revoke Immediately')
                    )
                  )
                )
              : /* ---------------- BANK / INSTITUTION DASHBOARD ---------------- */
                user.role === 'bank_user' && activeTab === 'dashboard'
              ? h(
                  'div',
                  { className: 'space-y-5' },
                  revokedAlert && h('div', { className: 'rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-xs font-semibold text-rose-800 flex items-center gap-2' }, h(Icon, { name: 'AlertTriangle', className: 'w-4 h-4 shrink-0' }), revokedAlert),
                  h(
                    'div',
                    { className: 'grid grid-cols-1 md:grid-cols-3 gap-4' },
                    organizations.map((org) =>
                      h(
                        'div',
                        { key: org.id, className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 flex flex-col justify-between gap-4' },
                        h(
                          'div',
                          null,
                          h('div', { className: 'flex items-center justify-between gap-2' }, h('div', { className: 'w-10 h-10 rounded-xl bg-navy-900 text-white text-xs font-bold flex items-center justify-center' }, org.initials), org.has_access ? h(StatusBadge, { status: 'active', compact: true }) : org.pending_request ? h(StatusBadge, { status: 'pending', compact: true }) : h('span', { className: 'text-[10px] font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full' }, 'No Access')),
                          h('h3', { className: 'text-sm font-bold text-slate-900 mt-3' }, org.name),
                          h('p', { className: 'text-xs text-slate-500 mt-0.5' }, org.category),
                          org.has_access
                            ? h('div', { className: 'mt-3 text-xs flex items-center justify-between bg-emerald-50 border border-emerald-200/70 rounded-lg px-3 py-2' }, h('span', { className: 'text-emerald-800 font-medium' }, 'Verified Score'), h('span', { className: 'font-mono font-bold text-emerald-700' }, `${org.score} / 100`))
                            : h('div', { className: 'mt-3 text-[11px] text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg px-3 py-2 flex items-center gap-1.5' }, h(Icon, { name: 'Lock', className: 'w-3.5 h-3.5' }), 'Score hidden until consent approved')
                        ),
                        org.has_access
                          ? h('button', { onClick: () => handleViewBankPassport(org.id), className: 'w-full py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800' }, 'Open Authorized Passport')
                          : h('button', { onClick: () => setReqForm(Object.assign({}, reqForm, { org_id: org.id })), className: 'w-full py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700' }, org.pending_request ? 'Request Pending...' : 'Request Access')
                      )
                    )
                  ),
                  // New Access Request Form
                  h(
                    'form',
                    { onSubmit: handleCreateRequest, className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 space-y-3' },
                    h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'Submit Zero-Trust Passport Access Request'),
                    h(
                      'div',
                      { className: 'grid grid-cols-1 md:grid-cols-4 gap-3' },
                      h('select', { value: reqForm.org_id, onChange: (e) => setReqForm(Object.assign({}, reqForm, { org_id: e.target.value })), className: 'rounded-lg border border-slate-300 px-3 py-2 text-xs' }, organizations.map((o) => h('option', { key: o.id, value: o.id }, o.name))),
                      h('input', { type: 'text', required: true, value: reqForm.purpose, onChange: (e) => setReqForm(Object.assign({}, reqForm, { purpose: e.target.value })), placeholder: 'Purpose of access...', className: 'rounded-lg border border-slate-300 px-3 py-2 text-xs' }),
                      h('select', { value: reqForm.scope, onChange: (e) => setReqForm(Object.assign({}, reqForm, { scope: e.target.value })), className: 'rounded-lg border border-slate-300 px-3 py-2 text-xs' }, h('option', { value: 'read_only' }, 'Read-Only Passport'), h('option', { value: 'organization_specific' }, 'Org-Specific Summary'), h('option', { value: 'document_specific' }, 'Document-Specific')),
                      h('div', { className: 'flex gap-2' }, h('input', { type: 'number', min: 1, max: 365, value: reqForm.duration_days, onChange: (e) => setReqForm(Object.assign({}, reqForm, { duration_days: parseInt(e.target.value, 10) || 90 })), className: 'w-20 rounded-lg border border-slate-300 px-2 py-2 text-xs font-mono' }), h('button', { type: 'submit', className: 'flex-1 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700' }, 'Send Request'))
                    )
                  )
                )
              : user.role === 'bank_user' && activeTab === 'passport'
              ? !passport
                ? h('div', { className: 'bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3' }, h(Icon, { name: 'Lock', className: 'w-8 h-8 text-rose-500 mx-auto' }), h('h3', { className: 'text-base font-semibold text-slate-900' }, revokedAlert || 'Select an authorized organization to view its Cyber Passport.'), h('button', { onClick: () => setActiveTab('dashboard'), className: 'px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold' }, 'Go to Discover Orgs'))
                : h(
                    'div',
                    { className: 'space-y-5' },
                    h(
                      'div',
                      { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 flex flex-wrap items-center justify-between gap-3' },
                      h('div', null, h('h2', { className: 'text-lg font-bold text-slate-900' }, passport.organization.name), h('p', { className: 'text-xs text-slate-500 font-mono mt-0.5' }, `Grant ${passport.grant.id} · Scope: ${passport.grant.scope} · Expires ${fmtDate(passport.grant.expires_at)}`)),
                      h(
                        'div',
                        { className: 'flex items-center gap-2' },
                        h(StatusBadge, { status: passport.grant.onboarding_status }),
                        h('button', { onClick: () => handleOnboarding(passport.grant.id, 'info_requested'), className: 'px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50' }, 'Request Info'),
                        h('button', { onClick: () => handleOnboarding(passport.grant.id, 'accepted'), className: 'px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700' }, 'Accept for Onboarding')
                      )
                    ),
                    h(ScoreBreakdownCard, { breakdown: passport.breakdown, retrievedAt: passport.retrieved_at }),
                    h(
                      'div',
                      { className: 'bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden' },
                      h(
                        'table',
                        { className: 'w-full text-left border-collapse text-xs' },
                        h('thead', { className: 'bg-slate-50 border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500' }, h('tr', null, h('th', { className: 'px-5 py-3' }, 'Control'), h('th', { className: 'px-4 py-3' }, 'Status'), h('th', { className: 'px-4 py-3' }, 'Encrypted Evidence'), h('th', { className: 'px-5 py-3 text-right' }, 'Score'))),
                        h(
                          'tbody',
                          { className: 'divide-y divide-slate-100' },
                          passport.controls.map((c) =>
                            h(
                              'tr',
                              { key: c.id },
                              h('td', { className: 'px-5 py-3' }, h('div', { className: 'font-mono text-[10px] text-slate-500' }, c.id), h('div', { className: 'text-sm font-semibold text-slate-900' }, c.title)),
                              h('td', { className: 'px-4 py-3' }, h(StatusBadge, { status: c.review_status, compact: true })),
                              h('td', { className: 'px-4 py-3' }, c.latest_document ? h('button', { onClick: () => openSecurePdf(c.latest_document), className: 'font-mono text-blue-700 hover:underline inline-flex items-center gap-1' }, h(Icon, { name: 'Eye', className: 'w-3.5 h-3.5' }), c.latest_document.file_name) : h('span', { className: 'text-slate-400 italic' }, 'Not available')),
                              h('td', { className: 'px-5 py-3 text-right font-mono font-semibold' }, `${c.earned_points} / ${c.weight}`)
                            )
                          )
                        )
                      )
                    )
                  )
              : user.role === 'bank_user' && activeTab === 'requests'
              ? h(
                  'div',
                  { className: 'space-y-5' },
                  h(
                    'div',
                    { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 space-y-3' },
                    h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'Active & Past Grants'),
                    grants.map((g) => h('div', { key: g.id, className: 'flex flex-wrap items-center justify-between gap-2 py-2.5 border-t border-slate-100 text-xs' }, h('div', null, h('span', { className: 'font-semibold text-slate-900' }, g.org_name), h('span', { className: 'text-slate-500 ml-2 font-mono' }, `${g.scope} · Expires ${fmtDate(g.expires_at)}`)), h('div', { className: 'flex items-center gap-2' }, h(StatusBadge, { status: g.status, compact: true }), g.status === 'active' && h('button', { onClick: () => handleViewBankPassport(g.org_id), className: 'text-blue-700 font-semibold hover:underline' }, 'View'))))
                  ),
                  h(
                    'div',
                    { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 space-y-3' },
                    h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'Submitted Requests'),
                    requests.map((r) => h('div', { key: r.id, className: 'flex flex-wrap items-center justify-between gap-2 py-2.5 border-t border-slate-100 text-xs' }, h('div', null, h('span', { className: 'font-semibold text-slate-900' }, r.org_name), h('span', { className: 'text-slate-500 ml-2' }, r.purpose)), h(StatusBadge, { status: r.status, compact: true })))
                  )
                )
              : /* ---------------- COMPLIANCE REVIEWER DASHBOARD ---------------- */
                user.role === 'reviewer' && activeTab === 'dashboard'
              ? h(
                  'div',
                  { className: 'bg-white rounded-xl border border-slate-200 shadow-card divide-y divide-slate-100' },
                  h('div', { className: 'px-5 py-4' }, h('h2', { className: 'text-sm font-semibold text-slate-900' }, 'Authorized Compliance Review Queue'), h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Every approval or rejection updates the organization’s Cyber Passport live across all connected dashboards.')),
                  reviewQueue.map((d) =>
                    h(
                      'div',
                      { key: d.id, className: `p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${d.review_status === 'Pending' ? 'bg-blue-50/30' : ''}` },
                      h(
                        'div',
                        { className: 'space-y-1 min-w-0' },
                        h('div', { className: 'flex flex-wrap items-center gap-2' }, h('span', { className: 'text-xs font-mono font-semibold bg-slate-100 px-2 py-0.5 rounded' }, d.control_id), h('span', { className: 'text-sm font-bold text-slate-900' }, d.org_name), h(StatusBadge, { status: d.review_status, compact: true }), h('span', { className: 'text-[11px] font-mono text-slate-500' }, `v${d.version} · ${d.weight} pts`)),
                        h('div', { className: 'text-xs text-slate-600' }, `${d.control_title} — ${d.ifsca_clause}`),
                        h('div', { className: 'text-[11px] font-mono text-slate-400' }, `${d.file_name} (${fmtBytes(d.size_bytes)}) · Uploaded ${fmtTime(d.uploaded_at)}`)
                      ),
                      h(
                        'div',
                        { className: 'flex flex-wrap items-center gap-2 shrink-0' },
                        h('button', { onClick: () => openSecurePdf(d), className: 'px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium hover:bg-slate-50 inline-flex items-center gap-1' }, h(Icon, { name: 'Eye', className: 'w-3.5 h-3.5' }), 'Preview PDF'),
                        d.review_status !== 'Approved' && h('button', { onClick: () => handleReviewDecision(d.id, 'Approved', 'Verified against IFSCA March 2025 clause requirements.'), className: 'px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700' }, 'Approve'),
                        d.review_status !== 'Rejected' && h('button', { onClick: () => handleReviewDecision(d.id, 'Rejected', 'Requires clearer signed policy scope or recent timestamp.'), className: 'px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 bg-white text-xs font-semibold hover:bg-rose-50' }, 'Reject')
                      )
                    )
                  )
                )
              : /* ---------------- PLATFORM ADMINISTRATOR DASHBOARD ---------------- */
                user.role === 'admin' && adminData
              ? activeTab === 'orgs'
                ? h(
                    'div',
                    { className: 'space-y-5' },
                    h('form', { onSubmit: handleCreateOrg, className: 'bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-2.5' }, h('input', { type: 'text', value: newOrgName, onChange: (e) => setNewOrgName(e.target.value), placeholder: 'Register new synthetic DEMO organization...', className: 'flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs' }), h('button', { type: 'submit', className: 'px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold' }, '+ Register Organization')),
                    h('div', { className: 'bg-white rounded-xl border border-slate-200 divide-y divide-slate-100' }, adminData.organizations.map((o) => h('div', { key: o.id, className: 'p-4 flex justify-between items-center text-xs' }, h('div', null, h('div', { className: 'font-semibold text-slate-900' }, o.name), h('div', { className: 'text-slate-500' }, `${o.category} · ${o.passport_id}`)), h(StatusBadge, { status: o.verification_status, compact: true })))),
                    h('div', { className: 'bg-white rounded-xl border border-slate-200 divide-y divide-slate-100' }, adminData.institutions.map((i) => h('div', { key: i.id, className: 'p-4 flex justify-between items-center text-xs' }, h('div', null, h('div', { className: 'font-semibold text-slate-900' }, i.name), h('div', { className: 'text-slate-500' }, `${i.type} · ${i.license}`)), h('span', { className: 'font-mono text-emerald-700' }, 'Registered'))))
                  )
                : activeTab === 'users'
                ? h(
                    'div',
                    { className: 'space-y-5' },
                    h('div', { className: 'bg-white rounded-xl border border-slate-200 p-5 space-y-2' }, h('h3', { className: 'text-sm font-semibold' }, 'Users'), adminData.users.map((u) => h('div', { key: u.id, className: 'flex flex-wrap justify-between items-center py-2 border-t border-slate-100 text-xs' }, h('div', null, h('span', { className: 'font-semibold' }, u.full_name), h('span', { className: 'text-slate-500 ml-2 font-mono' }, `${u.email} · ${u.role}`)), h('button', { onClick: async () => { await API.apiFetch(`/api/admin/users/${u.id}/toggle`, { method: 'POST' }); refreshAll(); }, className: `px-2.5 py-1 rounded text-[11px] font-semibold ${u.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}` }, u.is_active ? 'Active' : 'Disabled')))),
                    h('div', { className: 'bg-white rounded-xl border border-slate-200 p-5 space-y-2' }, h('h3', { className: 'text-sm font-semibold' }, 'Active & Recent Sessions'), adminData.sessions.map((s) => h('div', { key: s.id, className: 'flex flex-wrap justify-between items-center py-2 border-t border-slate-100 text-xs' }, h('div', null, h('span', { className: 'font-mono font-semibold' }, s.id), h('span', { className: 'text-slate-600 ml-2' }, `${s.email} · ${s.ip_address}`)), s.revoked_at ? h('span', { className: 'text-slate-400 font-mono' }, 'Revoked') : h('button', { onClick: async () => { await API.apiFetch(`/api/admin/sessions/${s.id}/revoke`, { method: 'POST' }); refreshAll(); }, className: 'px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold' }, 'Force Revoke'))))
                  )
                : activeTab === 'security'
                ? h(AuditTableView, { events: adminData.security_events, title: 'Security Alerts & Denied Attempts' })
                : h(
                    'div',
                    { className: 'space-y-5' },
                    h(AuditTableView, { events: adminData.security_events, title: 'Recent Security Alerts (DENY / Critical)' }),
                    h(AuditTableView, { events: auditEvents, title: 'Live Platform Activity Feed' })
                  )
              : null
          )
        )
      ),
      /* ---------------- ORG CONTROL UPLOAD SLIDE-OVER DRAWER ---------------- */
      selectedCtrl &&
        h(
          'div',
          { className: 'fixed inset-0 z-50 flex justify-end' },
          h('div', { className: 'fixed inset-0 bg-slate-900/30 backdrop-blur-[1px] vs-animate-fade', onClick: () => setSelectedCtrl(null) }),
          h(
            'div',
            { className: 'relative w-full max-w-lg bg-white h-full shadow-drawer border-l border-slate-200 flex flex-col vs-animate-drawer z-10' },
            h('div', { className: 'px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-3' }, h('div', null, h('div', { className: 'flex items-center gap-2 mb-1.5' }, h('span', { className: 'font-mono text-[11px] font-semibold bg-slate-100 px-2 py-0.5 rounded' }, selectedCtrl.id), h(StatusBadge, { status: selectedCtrl.review_status, compact: true })), h('h3', { className: 'text-base font-bold text-slate-900' }, selectedCtrl.title), h('p', { className: 'text-xs text-slate-500' }, selectedCtrl.ifsca_clause)), h('button', { onClick: () => setSelectedCtrl(null), className: 'p-1 text-slate-400 hover:text-slate-700' }, h(Icon, { name: 'X', className: 'w-5 h-5' }))),
            h(
              'div',
              { className: 'flex-1 overflow-y-auto p-6 space-y-5' },
              h('div', { className: 'rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 leading-relaxed' }, selectedCtrl.requirement),
              h(
                'div',
                { className: 'rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-5 text-center space-y-3' },
                h(Icon, { name: 'UploadCloud', className: 'w-7 h-7 text-slate-500 mx-auto' }),
                h('div', { className: 'text-xs font-semibold text-slate-900' }, 'Upload Encrypted PDF Evidence'),
                h('p', { className: 'text-[11px] text-slate-500' }, 'Backend validates PDF binary header (%PDF-), encrypts via Fernet, stores privately, and sets status to Pending for human review.'),
                h('div', { className: 'flex flex-col sm:flex-row gap-2 justify-center' }, h('button', { onClick: () => handleUploadPdf(user.org_id, selectedCtrl.id, null, true), className: 'px-3.5 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800' }, 'Upload Synthetic Demo PDF'), h('label', { className: 'px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer' }, 'Select Real .pdf', h('input', { type: 'file', accept: '.pdf,application/pdf', className: 'hidden', onChange: (e) => { if (e.target.files && e.target.files[0]) handleUploadPdf(user.org_id, selectedCtrl.id, e.target.files[0], false); } })))
              ),
              selectedCtrl.documents && selectedCtrl.documents.length > 0 &&
                h('div', { className: 'space-y-2' }, h('div', { className: 'text-[11px] font-semibold uppercase tracking-wider text-slate-500' }, 'Document Version History'), selectedCtrl.documents.map((d) => h('div', { key: d.id, className: 'p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-xs' }, h('div', { className: 'min-w-0' }, h('div', { className: 'font-mono font-semibold truncate' }, `${d.file_name} (v${d.version})`), h('div', { className: 'text-[10px] text-slate-500' }, `${d.review_status} · ${fmtBytes(d.size_bytes)}`)), h('button', { onClick: () => openSecurePdf(d), className: 'text-blue-700 font-semibold hover:underline shrink-0' }, 'Preview'))))
            )
          )
        ),
      h(SecurePdfModal, { docInfo: pdfModal, onClose: () => setPdfModal(null) }),
      h(ToastStack, { toasts, onDismiss: (id) => setToasts((p) => p.filter((x) => x.id !== id)) })
    );
  }

  const rootEl = document.getElementById('root');
  if (rootEl) {
    ReactDOM.createRoot(rootEl).render(h(VendorShieldApp));
  }
})();
