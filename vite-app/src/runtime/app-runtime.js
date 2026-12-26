/* VendorShield — High-Trust Interactive Cyber Passport Prototype (React 18) */
(function () {
  const { useState, useEffect, useMemo, useRef } = React;
  const h = React.createElement;
  const Icon = window.VS_Icon;
  const {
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
  } = window.VS_DATA;

  function cloneControls() {
    return JSON.parse(JSON.stringify(INITIAL_CONTROLS));
  }
  function cloneInstitutions() {
    return JSON.parse(JSON.stringify(INITIAL_INSTITUTIONS));
  }
  function cloneAuditLog() {
    return JSON.parse(JSON.stringify(INITIAL_AUDIT_LOG));
  }

  function currentIstTimestamp() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `26 Dec 2026, ${hh}:${mm} IST`;
  }

  /* =====================================================================
   * Shared UI Primitives
   * ===================================================================== */

  function StatusBadge({ status, reviewStage, compact = false }) {
    if (status === 'Evidence Checked') {
      return h(
        'span',
        {
          className: `inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 font-medium whitespace-nowrap ${
            compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
          }`,
        },
        h(Icon, { name: 'ShieldCheck', className: compact ? 'w-3 h-3' : 'w-3.5 h-3.5' }),
        'Evidence Checked'
      );
    }

    if (status === 'Self-Declared') {
      return h(
        'span',
        {
          className: `inline-flex items-center gap-1.5 rounded-full bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/25 font-medium whitespace-nowrap ${
            compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
          }`,
        },
        h(Icon, { name: 'FileText', className: compact ? 'w-3 h-3' : 'w-3.5 h-3.5' }),
        'Self-Declared'
      );
    }

    if (reviewStage === 'pending_review') {
      return h(
        'span',
        {
          className: `inline-flex items-center gap-1.5 rounded-full bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/25 font-medium whitespace-nowrap ${
            compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
          }`,
        },
        h(Icon, { name: 'Clock', className: compact ? 'w-3 h-3' : 'w-3.5 h-3.5' }),
        'Pending Review'
      );
    }

    return h(
      'span',
      {
        className: `inline-flex items-center gap-1.5 rounded-full bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20 font-medium whitespace-nowrap ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
        }`,
      },
      h(Icon, { name: 'AlertTriangle', className: compact ? 'w-3 h-3' : 'w-3.5 h-3.5' }),
      'Missing'
    );
  }

  function ToggleSwitch({ checked, onChange, label }) {
    return h(
      'button',
      {
        type: 'button',
        role: 'switch',
        'aria-checked': checked ? 'true' : 'false',
        'aria-label': label || 'Toggle access',
        'data-checked': checked ? 'true' : 'false',
        onClick: onChange,
        className: `vs-toggle ${
          checked ? 'bg-emerald-600' : 'bg-slate-200 hover:bg-slate-300'
        } focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-900/20`,
      },
      h('span', { className: 'vs-toggle-knob' })
    );
  }

  function useAnimatedNumber(target, duration = 850) {
    const [display, setDisplay] = useState(target);
    const prevRef = useRef(target);

    useEffect(() => {
      const start = prevRef.current;
      if (start === target) return;
      const diff = target - start;
      const startTime = performance.now();
      let rafId;

      function tick(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const val = Math.round(start + diff * eased);
        setDisplay(val);
        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          prevRef.current = target;
        }
      }

      rafId = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafId);
    }, [target, duration]);

    return display;
  }

  function getScoreMeta(score) {
    if (score >= 85) {
      return {
        tier: 'IFSC Ready',
        tone: 'text-emerald-700 bg-emerald-50 ring-emerald-600/20',
        ringColor: '#059669',
      };
    }
    if (score >= 65) {
      return {
        tier: 'Conditional',
        tone: 'text-amber-800 bg-amber-50 ring-amber-600/25',
        ringColor: '#d97706',
      };
    }
    return {
      tier: 'High Risk',
      tone: 'text-rose-700 bg-rose-50 ring-rose-600/20',
      ringColor: '#e11d48',
    };
  }

  function ScoreRing({ breakdown, animatedScore, size = 148, stroke = 13 }) {
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const total = breakdown.totalWeight || 100;

    const checkedLen = (breakdown.checkedPoints / total) * circumference;
    const selfLen = (breakdown.selfDeclaredEarned / total) * circumference;
    const gapLen = (breakdown.selfDeclaredGap / total) * circumference;
    const missingLen = (breakdown.missingPoints / total) * circumference;

    const meta = getScoreMeta(breakdown.totalScore);

    return h(
      'div',
      {
        className: 'relative inline-flex items-center justify-center shrink-0',
        style: { width: size, height: size },
      },
      h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: `0 0 ${size} ${size}`,
          className: '-rotate-90',
        },
        h('circle', {
          cx: size / 2,
          cy: size / 2,
          r: radius,
          fill: 'none',
          stroke: '#f1f5f9',
          strokeWidth: stroke,
        }),
        breakdown.missingPoints > 0 &&
          h('circle', {
            cx: size / 2,
            cy: size / 2,
            r: radius,
            fill: 'none',
            stroke: '#fecdd3',
            strokeWidth: stroke,
            strokeDasharray: `${Math.max(0, missingLen - 2)} ${circumference}`,
            strokeDashoffset: -(checkedLen + selfLen + gapLen),
            className: 'vs-ring-arc',
          }),
        breakdown.selfDeclaredGap > 0 &&
          h('circle', {
            cx: size / 2,
            cy: size / 2,
            r: radius,
            fill: 'none',
            stroke: '#fde68a',
            strokeWidth: stroke,
            strokeDasharray: `${Math.max(0, gapLen - 2)} ${circumference}`,
            strokeDashoffset: -(checkedLen + selfLen),
            className: 'vs-ring-arc',
          }),
        breakdown.selfDeclaredEarned > 0 &&
          h('circle', {
            cx: size / 2,
            cy: size / 2,
            r: radius,
            fill: 'none',
            stroke: '#f59e0b',
            strokeWidth: stroke,
            strokeDasharray: `${Math.max(0, selfLen - 2)} ${circumference}`,
            strokeDashoffset: -checkedLen,
            className: 'vs-ring-arc',
          }),
        breakdown.checkedPoints > 0 &&
          h('circle', {
            cx: size / 2,
            cy: size / 2,
            r: radius,
            fill: 'none',
            stroke: '#059669',
            strokeWidth: stroke,
            strokeDasharray: `${Math.max(0, checkedLen - (checkedLen < circumference ? 2 : 0))} ${circumference}`,
            strokeDashoffset: 0,
            strokeLinecap: 'butt',
            className: 'vs-ring-arc',
          })
      ),
      h(
        'div',
        { className: 'absolute inset-0 flex flex-col items-center justify-center text-center' },
        h(
          'div',
          { className: 'flex items-baseline gap-0.5 tabular-nums' },
          h(
            'span',
            { className: 'text-[34px] font-bold tracking-tight text-slate-900 leading-none' },
            animatedScore
          ),
          h('span', { className: 'text-xs font-medium text-slate-400' }, '/100')
        ),
        h(
          'span',
          {
            className: `mt-1.5 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ring-1 ring-inset ${meta.tone}`,
          },
          meta.tier
        )
      )
    );
  }

  function ScoreBreakdownCard({ breakdown, animatedScore, pulseKey, compact = false }) {
    const items = [
      {
        label: 'Evidence Checked',
        sub: `${breakdown.checkedCount} controls · 100% weight credited`,
        pts: breakdown.checkedPoints,
        color: 'bg-emerald-600',
        dot: 'bg-emerald-500',
      },
      {
        label: 'Self-Declared (Credited)',
        sub: `${breakdown.selfDeclaredCount} controls · 50% partial credit`,
        pts: breakdown.selfDeclaredEarned,
        color: 'bg-amber-500',
        dot: 'bg-amber-500',
      },
      {
        label: 'Unverified Gap',
        sub: 'Awaiting external proof PDFs',
        pts: breakdown.selfDeclaredGap,
        color: 'vs-hatch-amber',
        dot: 'bg-amber-200 ring-1 ring-amber-400/50',
      },
      {
        label: 'Missing Evidence',
        sub: `${breakdown.missingCount} control${breakdown.missingCount === 1 ? '' : 's'} · 0% credited`,
        pts: breakdown.missingPoints,
        color: 'bg-rose-400',
        dot: 'bg-rose-400',
      },
    ];

    return h(
      'div',
      {
        className:
          'bg-white rounded-xl border border-slate-200/90 shadow-card p-5 flex flex-col justify-between',
      },
      h(
        'div',
        null,
        h(
          'div',
          { className: 'flex items-start justify-between gap-3 mb-4' },
          h(
            'div',
            null,
            h(
              'h3',
              { className: 'text-sm font-semibold text-slate-900 tracking-tight' },
              'Explainable Score Breakdown'
            ),
            h(
              'p',
              { className: 'text-xs text-slate-500 mt-0.5' },
              'Every point traces deterministically to a control answer & evidence artifact.'
            )
          ),
          h(
            'span',
            {
              className:
                'hidden sm:inline-flex items-center gap-1 text-[11px] font-mono font-medium text-slate-500 bg-slate-50 px-2 py-1 rounded-md border border-slate-200/80',
            },
            'Rule-Based v2.5'
          )
        ),
        h(
          'div',
          {
            className: `flex ${
              compact ? 'flex-col sm:flex-row' : 'flex-col md:flex-row'
            } items-center gap-6`,
          },
          h(
            'div',
            { key: pulseKey, className: pulseKey > 0 ? 'vs-score-pulse' : '' },
            h(ScoreRing, {
              breakdown,
              animatedScore,
              size: compact ? 132 : 144,
              stroke: 12,
            })
          ),
          h(
            'div',
            { className: 'w-full flex-1 space-y-3.5' },
            // Stacked Bar
            h(
              'div',
              null,
              h(
                'div',
                {
                  className:
                    'flex items-center justify-between text-[11px] font-medium text-slate-500 mb-1.5',
                },
                h('span', null, '100-Point Allocation'),
                h(
                  'span',
                  { className: 'font-mono text-slate-700 tabular-nums' },
                  `${breakdown.totalScore} earned · ${100 - breakdown.totalScore} remaining`
                )
              ),
              h(
                'div',
                { className: 'h-3 w-full rounded-full bg-slate-100 overflow-hidden flex ring-1 ring-inset ring-slate-200/70' },
                h('div', {
                  className: 'h-full bg-emerald-600 vs-bar-segment',
                  style: { width: `${breakdown.checkedPoints}%` },
                  title: `Evidence Checked: ${breakdown.checkedPoints} pts`,
                }),
                h('div', {
                  className: 'h-full bg-amber-500 vs-bar-segment',
                  style: { width: `${breakdown.selfDeclaredEarned}%` },
                  title: `Self-Declared (Credited): ${breakdown.selfDeclaredEarned} pts`,
                }),
                h('div', {
                  className: 'h-full vs-hatch-amber vs-bar-segment',
                  style: { width: `${breakdown.selfDeclaredGap}%` },
                  title: `Unverified Gap: ${breakdown.selfDeclaredGap} pts`,
                }),
                h('div', {
                  className: 'h-full bg-rose-400 vs-bar-segment',
                  style: { width: `${breakdown.missingPoints}%` },
                  title: `Missing: ${breakdown.missingPoints} pts`,
                })
              )
            ),
            // Legend Rows
            h(
              'div',
              { className: 'grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5 pt-1' },
              items.map((item) =>
                h(
                  'div',
                  { key: item.label, className: 'flex items-start justify-between gap-2' },
                  h(
                    'div',
                    { className: 'flex items-start gap-2 min-w-0' },
                    h('span', { className: `w-2.5 h-2.5 rounded-sm mt-1 shrink-0 ${item.dot}` }),
                    h(
                      'div',
                      { className: 'min-w-0' },
                      h('div', { className: 'text-xs font-medium text-slate-800 truncate' }, item.label),
                      h('div', { className: 'text-[11px] text-slate-400 truncate' }, item.sub)
                    )
                  ),
                  h(
                    'span',
                    { className: 'text-xs font-mono font-semibold text-slate-900 tabular-nums shrink-0' },
                    `${item.pts} pt${item.pts === 1 ? '' : 's'}`
                  )
                )
              )
            )
          )
        )
      ),
      // Subtle Disclaimer Badge
      h(
        'div',
        {
          className:
            'mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500',
        },
        h(Icon, { name: 'Info', className: 'w-3.5 h-3.5 text-slate-400 shrink-0' }),
        h(
          'span',
          null,
          h('strong', { className: 'font-medium text-slate-600' }, 'Dated assessment'),
          ' — not a security guarantee. Client retains final risk decision.'
        )
      )
    );
  }

  /* =====================================================================
   * Control Slide-Over Drawer (Interactive Assessment & Verification)
   * ===================================================================== */

  function ControlDrawer({
    control,
    isBankView,
    onClose,
    onAttachMock,
    onAttachCustomFile,
    onRemoveEvidence,
    onSubmitForReview,
    onApproveAsReviewer,
    onReturnControl,
    onOpenEvidenceModal,
  }) {
    const [dragActive, setDragActive] = useState(false);
    const [isApproving, setIsApproving] = useState(false);
    const [reviewerComment, setReviewerComment] = useState('');
    const fileInputRef = useRef(null);

    useEffect(() => {
      if (control) {
        setReviewerComment(control.reviewerNote || '');
        setIsApproving(false);
      }
    }, [control && control.id]);

    if (!control) return null;

    const earned = getControlEarnedPoints(control);
    const canEdit = !isBankView;

    function handleFileDrop(e) {
      e.preventDefault();
      setDragActive(false);
      if (!canEdit) return;
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files[0]) {
        onAttachCustomFile(control.id, files[0]);
      }
    }

    function handleApproveClick() {
      setIsApproving(true);
      setTimeout(() => {
        onApproveAsReviewer(control.id, reviewerComment);
        setIsApproving(false);
      }, 320);
    }

    return h(
      'div',
      { className: 'fixed inset-0 z-50 flex justify-end' },
      // Backdrop
      h('div', {
        className: 'fixed inset-0 bg-slate-900/25 backdrop-blur-[1px] vs-animate-fade',
        onClick: onClose,
      }),
      // Drawer panel
      h(
        'div',
        {
          className:
            'relative w-full max-w-xl bg-white h-full shadow-drawer border-l border-slate-200 flex flex-col vs-animate-drawer z-10',
        },
        // Header
        h(
          'div',
          { className: 'px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4 bg-white' },
          h(
            'div',
            { className: 'min-w-0' },
            h(
              'div',
              { className: 'flex flex-wrap items-center gap-2 mb-2' },
              h(
                'span',
                {
                  className:
                    'font-mono text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200',
                },
                control.id
              ),
              h(StatusBadge, { status: control.status, reviewStage: control.reviewStage, compact: true }),
              h(
                'span',
                {
                  className:
                    'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/15',
                },
                control.rbiTag
              )
            ),
            h('h2', { className: 'text-lg font-semibold text-slate-900 tracking-tight' }, control.title),
            h('p', { className: 'text-xs text-slate-500 mt-0.5' }, control.ifscaClause)
          ),
          h(
            'button',
            {
              onClick: onClose,
              className:
                'p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors',
              'aria-label': 'Close drawer',
            },
            h(Icon, { name: 'X', className: 'w-5 h-5' })
          )
        ),
        // Body
        h(
          'div',
          { className: 'flex-1 overflow-y-auto px-6 py-5 space-y-5' },
          // Explainable Weight Strip
          h(
            'div',
            {
              className:
                'rounded-xl bg-slate-50 border border-slate-200/80 p-4 flex items-center justify-between gap-4',
            },
            h(
              'div',
              null,
              h('div', { className: 'text-[11px] uppercase tracking-wider font-semibold text-slate-500' }, 'Point Weight & Contribution'),
              h(
                'div',
                { className: 'flex items-baseline gap-2 mt-1 tabular-nums' },
                h('span', { className: 'text-2xl font-bold text-slate-900' }, `${earned}`),
                h('span', { className: 'text-sm font-medium text-slate-400' }, `/ ${control.weight} pts earned`)
              )
            ),
            h(
              'div',
              { className: 'text-right text-[11px] space-y-0.5 text-slate-500' },
              h('div', null, h('span', { className: 'font-medium text-emerald-700' }, 'Checked:'), ` ${control.weight} pts (100%)`),
              h('div', null, h('span', { className: 'font-medium text-amber-700' }, 'Self-Declared:'), ` ${Math.round(control.weight * 0.5)} pts (50%)`),
              h('div', null, h('span', { className: 'font-medium text-rose-700' }, 'Missing:'), ' 0 pts (0%)')
            )
          ),
          // IFSCA Requirement
          h(
            'div',
            null,
            h(
              'h4',
              { className: 'text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2' },
              'IFSCA Cyber Guidelines (March 2025) Requirement'
            ),
            h(
              'p',
              { className: 'text-sm leading-relaxed text-slate-700 bg-white border border-slate-200/80 rounded-lg p-3.5' },
              control.requirement
            )
          ),
          // Workflow Stepper (Visual progress inside drawer)
          canEdit &&
            control.status !== 'Evidence Checked' &&
            h(
              'div',
              { className: 'rounded-lg border border-slate-200/80 bg-white px-4 py-3' },
              h(
                'div',
                { className: 'flex items-center justify-between text-[11px] font-medium' },
                [
                  { label: '1. Attach Evidence', done: !!control.evidence },
                  { label: '2. Submit for Review', done: control.reviewStage === 'pending_review' },
                  { label: '3. Reviewer Approves', done: control.status === 'Evidence Checked' },
                ].map((step, idx) =>
                  h(
                    'div',
                    { key: step.label, className: 'flex items-center gap-2' },
                    h(
                      'span',
                      {
                        className: `w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-semibold ${
                          step.done
                            ? 'bg-emerald-600 text-white'
                            : idx === (control.evidence ? (control.reviewStage === 'pending_review' ? 2 : 1) : 0)
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-400'
                        }`,
                      },
                      step.done ? h(Icon, { name: 'Check', className: 'w-3 h-3' }) : idx + 1
                    ),
                    h(
                      'span',
                      { className: step.done ? 'text-emerald-700' : 'text-slate-600' },
                      step.label
                    )
                  )
                )
              )
            ),
          // Evidence Section
          h(
            'div',
            null,
            h(
              'div',
              { className: 'flex items-center justify-between mb-2' },
              h(
                'h4',
                { className: 'text-xs font-semibold uppercase tracking-wider text-slate-500' },
                'Evidence Artifact'
              ),
              control.evidence &&
                h(
                  'button',
                  {
                    onClick: () => onOpenEvidenceModal(control),
                    className: 'text-xs font-medium text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1',
                  },
                  h(Icon, { name: 'Eye', className: 'w-3.5 h-3.5' }),
                  'Preview PDF'
                )
            ),
            // Existing evidence card
            control.evidence
              ? h(
                  'div',
                  {
                    className: `rounded-xl border p-4 ${
                      control.status === 'Evidence Checked'
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-slate-50 border-slate-200'
                    }`,
                  },
                  h(
                    'div',
                    { className: 'flex items-start gap-3' },
                    h(
                      'div',
                      {
                        className: `w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                          control.status === 'Evidence Checked'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-white border border-slate-200 text-slate-700'
                        }`,
                      },
                      h(Icon, { name: 'FileCheck', className: 'w-5 h-5' })
                    ),
                    h(
                      'div',
                      { className: 'min-w-0 flex-1' },
                      h(
                        'div',
                        { className: 'text-sm font-semibold text-slate-900 truncate font-mono' },
                        control.evidence.fileName
                      ),
                      h(
                        'div',
                        { className: 'text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5' },
                        h('span', null, control.evidence.size),
                        h('span', null, '·'),
                        h('span', null, control.evidence.pages),
                        h('span', null, '·'),
                        h('span', null, `Uploaded ${control.evidence.uploadedAt}`)
                      ),
                      h(
                        'div',
                        {
                          className:
                            'mt-2 inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-500 bg-white/80 px-2 py-0.5 rounded border border-slate-200/80',
                        },
                        h(Icon, { name: 'Fingerprint', className: 'w-3 h-3 text-slate-400' }),
                        `SHA-256: ${control.evidence.sha256}`
                      )
                    ),
                    canEdit &&
                      control.status !== 'Evidence Checked' &&
                      control.reviewStage !== 'pending_review' &&
                      h(
                        'button',
                        {
                          onClick: () => onRemoveEvidence(control.id),
                          className: 'p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors',
                          title: 'Remove file',
                        },
                        h(Icon, { name: 'Trash2', className: 'w-4 h-4' })
                      )
                  ),
                  // Verification badge when checked
                  control.status === 'Evidence Checked' &&
                    h(
                      'div',
                      {
                        className:
                          'mt-3 pt-3 border-t border-emerald-200/70 flex items-center justify-between text-xs text-emerald-800',
                      },
                      h(
                        'span',
                        { className: 'inline-flex items-center gap-1.5 font-medium' },
                        h(Icon, { name: 'ShieldCheck', className: 'w-4 h-4' }),
                        `Verified by ${control.verifiedBy || 'VendorShield Assurance Desk'}`
                      ),
                      h('span', { className: 'font-mono text-[11px] text-emerald-700' }, control.verifiedAt)
                    )
                )
              : // Dropzone for attaching evidence
                canEdit &&
                h(
                  'div',
                  {
                    onDragOver: (e) => {
                      e.preventDefault();
                      setDragActive(true);
                    },
                    onDragLeave: () => setDragActive(false),
                    onDrop: handleFileDrop,
                    className: `rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                      dragActive
                        ? 'border-indigo-500 bg-indigo-50/50'
                        : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
                    }`,
                  },
                  h(
                    'div',
                    {
                      className:
                        'w-10 h-10 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center mx-auto text-slate-600 mb-3',
                    },
                    h(Icon, { name: 'UploadCloud', className: 'w-5 h-5' })
                  ),
                  h('p', { className: 'text-sm font-medium text-slate-900' }, 'Upload Evidence PDF'),
                  h('p', { className: 'text-xs text-slate-500 mt-1 max-w-sm mx-auto' }, control.evidenceHint),
                  h('input', {
                    type: 'file',
                    ref: fileInputRef,
                    className: 'hidden',
                    accept: '.pdf,.png,.jpg,.xlsx,.json',
                    onChange: (e) => {
                      if (e.target.files && e.target.files[0]) {
                        onAttachCustomFile(control.id, e.target.files[0]);
                      }
                    },
                  }),
                  h(
                    'div',
                    { className: 'mt-4 flex flex-col sm:flex-row items-center justify-center gap-2.5' },
                    h(
                      'button',
                      {
                        type: 'button',
                        onClick: () => onAttachMock(control.id),
                        className:
                          'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 shadow-sm transition-colors',
                      },
                      h(Icon, { name: 'Paperclip', className: 'w-3.5 h-3.5' }),
                      `Attach mock PDF: ${control.mockEvidence.fileName}`
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        onClick: () => fileInputRef.current && fileInputRef.current.click(),
                        className:
                          'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white text-slate-700 border border-slate-200 text-xs font-medium hover:bg-slate-50 transition-colors',
                      },
                      'Browse file'
                    )
                  )
                ),
            // Empty state for Bank View
            !control.evidence &&
              isBankView &&
              h(
                'div',
                {
                  className:
                    'rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center gap-3 text-sm text-slate-600',
                },
                h(Icon, { name: 'AlertCircle', className: 'w-5 h-5 text-rose-500 shrink-0' }),
                h('span', null, 'No evidence file has been submitted by FinPay Tech for this control yet.')
              )
          ),
          // Reviewer Note / Summary Points
          (control.reviewStage === 'pending_review' && canEdit) &&
            h(
              'div',
              { className: 'rounded-xl bg-sky-50/70 border border-sky-200 p-4 space-y-2.5' },
              h(
                'div',
                { className: 'flex items-center gap-2 text-xs font-semibold text-sky-900' },
                h(Icon, { name: 'Clock', className: 'w-4 h-4 text-sky-600' }),
                'Submitted for Verification — Simulate Reviewer Sign-Off'
              ),
              h(
                'p',
                { className: 'text-xs text-sky-800/90 leading-relaxed' },
                `Evidence is queued for assurance review. Approving below will immediately flip ${control.id} to Evidence Checked and credit +${control.weight - earned} pts to FinPay Tech's Cyber Passport.`
              ),
              h('textarea', {
                value: reviewerComment,
                onChange: (e) => setReviewerComment(e.target.value),
                placeholder: 'Optional reviewer note (e.g., Verified SCP Deny-Without-MFA policy & FIDO2 enrollment)...',
                rows: 2,
                className:
                  'w-full rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30',
              })
            ),
          control.reviewerNote &&
            control.reviewStage !== 'pending_review' &&
            h(
              'div',
              { className: 'rounded-lg border border-slate-200 bg-slate-50/60 p-3.5' },
              h('div', { className: 'text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1' }, 'Assurance Note'),
              h('p', { className: 'text-xs text-slate-700 leading-relaxed' }, control.reviewerNote)
            )
        ),
        // Footer Actions
        h(
          'div',
          { className: 'px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3' },
          h(
            'button',
            {
              onClick: onClose,
              className:
                'px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors',
            },
            'Close'
          ),
          canEdit &&
            h(
              'div',
              { className: 'flex items-center gap-2.5' },
              // Step 2: Submit for Review
              control.evidence &&
                control.status !== 'Evidence Checked' &&
                control.reviewStage !== 'pending_review' &&
                h(
                  'button',
                  {
                    onClick: () => onSubmitForReview(control.id),
                    className:
                      'inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shadow-sm transition-colors',
                  },
                  'Submit for Review',
                  h(Icon, { name: 'ArrowRight', className: 'w-3.5 h-3.5' })
                ),
              // Step 3: Reviewer Actions
              control.reviewStage === 'pending_review' &&
                h(
                  React.Fragment,
                  null,
                  h(
                    'button',
                    {
                      onClick: () => onReturnControl(control.id),
                      className:
                        'px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors',
                    },
                    'Return'
                  ),
                  h(
                    'button',
                    {
                      onClick: handleApproveClick,
                      disabled: isApproving,
                      className:
                        'inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 shadow-sm transition-all disabled:opacity-70',
                    },
                    h(Icon, { name: 'ShieldCheck', className: 'w-4 h-4' }),
                    isApproving
                      ? 'Verifying...'
                      : `Approve as Reviewer (+${control.weight - earned} pts)`
                  )
                ),
              control.status === 'Evidence Checked' &&
                h(
                  'span',
                  { className: 'inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700' },
                  h(Icon, { name: 'CheckCircle', className: 'w-4 h-4' }),
                  'Evidence verified & locked'
                )
            )
        )
      )
    );
  }

  /* =====================================================================
   * Evidence PDF Summary Viewer Modal
   * ===================================================================== */

  function EvidenceViewerModal({ control, onClose }) {
    if (!control || !control.evidence) return null;
    const ev = control.evidence;

    return h(
      'div',
      { className: 'fixed inset-0 z-[60] flex items-center justify-center p-4' },
      h('div', {
        className: 'fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] vs-animate-fade',
        onClick: onClose,
      }),
      h(
        'div',
        {
          className:
            'relative bg-white rounded-2xl shadow-elevated border border-slate-200 w-full max-w-2xl overflow-hidden vs-animate-modal z-10',
        },
        h(
          'div',
          { className: 'px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70' },
          h(
            'div',
            { className: 'flex items-center gap-2.5 min-w-0' },
            h(
              'div',
              { className: 'w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0' },
              h(Icon, { name: 'FileText', className: 'w-4 h-4' })
            ),
            h(
              'div',
              { className: 'min-w-0' },
              h('div', { className: 'text-sm font-semibold font-mono text-slate-900 truncate' }, ev.fileName),
              h('div', { className: 'text-[11px] text-slate-500' }, `${control.id} · ${control.title}`)
            )
          ),
          h(
            'button',
            { onClick: onClose, className: 'p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70' },
            h(Icon, { name: 'X', className: 'w-4 h-4' })
          )
        ),
        // Simulated PDF Paper View
        h(
          'div',
          { className: 'p-6 bg-slate-100/80 vs-grid-bg max-h-[70vh] overflow-y-auto' },
          h(
            'div',
            { className: 'bg-white border border-slate-200 shadow-sm rounded-xl p-6 space-y-5' },
            h(
              'div',
              { className: 'flex items-start justify-between gap-4 border-b border-slate-200 pb-4' },
              h(
                'div',
                null,
                h('div', { className: 'text-[10px] font-mono uppercase tracking-widest text-slate-400' }, 'Read-Only Evidence Artifact'),
                h('h3', { className: 'text-base font-bold text-slate-900 mt-1' }, VENDOR_PROFILE.name),
                h('p', { className: 'text-xs text-slate-500' }, `${control.ifscaClause} · Mapped to ${control.rbiTag}`)
              ),
              h(StatusBadge, { status: control.status, reviewStage: control.reviewStage, compact: true })
            ),
            h(
              'div',
              { className: 'grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 rounded-lg p-3.5 border border-slate-100' },
              h('div', null, h('div', { className: 'text-slate-400 text-[10px] uppercase font-medium' }, 'Uploaded By'), h('div', { className: 'font-medium text-slate-800 mt-0.5' }, ev.uploadedBy)),
              h('div', null, h('div', { className: 'text-slate-400 text-[10px] uppercase font-medium' }, 'Timestamp'), h('div', { className: 'font-medium text-slate-800 mt-0.5' }, ev.uploadedAt)),
              h('div', null, h('div', { className: 'text-slate-400 text-[10px] uppercase font-medium' }, 'File Metadata'), h('div', { className: 'font-medium text-slate-800 mt-0.5' }, `${ev.size} · ${ev.pages}`))
            ),
            h(
              'div',
              null,
              h('h4', { className: 'text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5' }, 'Verified Control Assertions Extracted'),
              h(
                'ul',
                { className: 'space-y-2' },
                (ev.summaryPoints || ['Artifact uploaded and integrity hash calculated for reviewer verification.']).map((pt, i) =>
                  h(
                    'li',
                    { key: i, className: 'flex items-start gap-2.5 text-sm text-slate-700' },
                    h(Icon, { name: 'CheckCircle', className: 'w-4 h-4 text-emerald-600 shrink-0 mt-0.5' }),
                    h('span', null, pt)
                  )
                )
              )
            ),
            h(
              'div',
              { className: 'pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500' },
              h('span', { className: 'inline-flex items-center gap-1.5' }, h(Icon, { name: 'Fingerprint', className: 'w-3.5 h-3.5' }), ev.sha256),
              control.verifiedAt && h('span', { className: 'text-emerald-700 font-medium' }, `Signed off ${control.verifiedAt}`)
            )
          )
        ),
        h(
          'div',
          { className: 'px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between' },
          h('span', { className: 'text-[11px] text-slate-500' }, 'Simulated institutional PDF viewer · Watermarked read-only'),
          h(
            'button',
            {
              onClick: onClose,
              className: 'px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800',
            },
            'Done'
          )
        )
      )
    );
  }

  /* =====================================================================
   * Consent-Based Sharing Modal ("Share Passport")
   * ===================================================================== */

  function SharePassportModal({ open, onClose, institutions, onToggleShare, onChangeExpiry, score }) {
    if (!open) return null;
    const activeCount = institutions.filter((i) => i.shared).length;

    return h(
      'div',
      { className: 'fixed inset-0 z-50 flex items-center justify-center p-4' },
      h('div', {
        className: 'fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] vs-animate-fade',
        onClick: onClose,
      }),
      h(
        'div',
        {
          className:
            'relative bg-white rounded-2xl shadow-elevated border border-slate-200 w-full max-w-2xl overflow-hidden vs-animate-modal z-10',
        },
        h(
          'div',
          { className: 'px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4' },
          h(
            'div',
            null,
            h(
              'div',
              { className: 'flex items-center gap-2' },
              h('h2', { className: 'text-base font-semibold text-slate-900' }, 'Share Cyber Passport'),
              h(
                'span',
                {
                  className:
                    'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
                },
                `${activeCount} active`
              )
            ),
            h(
              'p',
              { className: 'text-xs text-slate-500 mt-1' },
              `Grant time-bound, revocable read-only access to ${VENDOR_PROFILE.name}'s ${score}/100 passport.`
            )
          ),
          h(
            'button',
            { onClick: onClose, className: 'p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100' },
            h(Icon, { name: 'X', className: 'w-5 h-5' })
          )
        ),
        h(
          'div',
          { className: 'divide-y divide-slate-100 max-h-[60vh] overflow-y-auto' },
          institutions.map((inst) =>
            h(
              'div',
              {
                key: inst.id,
                className: `px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  inst.shared ? 'bg-emerald-50/25' : 'bg-white'
                }`,
              },
              h(
                'div',
                { className: 'flex items-start gap-3 min-w-0' },
                h(
                  'div',
                  {
                    className: `w-10 h-10 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 shadow-sm ${inst.accent}`,
                  },
                  inst.initials
                ),
                h(
                  'div',
                  { className: 'min-w-0' },
                  h(
                    'div',
                    { className: 'flex flex-wrap items-center gap-2' },
                    h('span', { className: 'text-sm font-semibold text-slate-900' }, inst.name),
                    inst.shared &&
                      h(
                        'span',
                        {
                          className:
                            'inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ring-1 ring-inset ring-emerald-600/20',
                        },
                        h(Icon, { name: 'Check', className: 'w-2.5 h-2.5' }),
                        'Shared'
                      )
                  ),
                  h('div', { className: 'text-xs text-slate-500 mt-0.5' }, `${inst.type} · ${inst.license}`),
                  h(
                    'div',
                    { className: 'text-[11px] text-slate-400 mt-1 flex items-center gap-1.5' },
                    h(Icon, { name: 'Eye', className: 'w-3 h-3' }),
                    inst.scope
                  )
                )
              ),
              h(
                'div',
                { className: 'flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-[52px] sm:pl-0' },
                h(
                  'div',
                  { className: 'flex flex-col items-start sm:items-end' },
                  h('label', { className: 'text-[10px] font-medium uppercase tracking-wider text-slate-400 mb-0.5' }, 'Access Expires'),
                  h('input', {
                    type: 'date',
                    value: inst.expiryDate,
                    onChange: (e) => onChangeExpiry(inst.id, e.target.value),
                    className:
                      'text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-slate-900/15',
                  })
                ),
                h(
                  'div',
                  { className: 'flex flex-col items-center gap-1' },
                  h(ToggleSwitch, {
                    checked: inst.shared,
                    label: `Toggle read-only access for ${inst.name}`,
                    onChange: () => onToggleShare(inst.id),
                  }),
                  h(
                    'span',
                    { className: `text-[10px] font-medium ${inst.shared ? 'text-emerald-700' : 'text-slate-400'}` },
                    inst.shared ? 'Read-Only' : 'Off'
                  )
                )
              )
            )
          )
        ),
        h(
          'div',
          { className: 'px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3' },
          h(
            'div',
            { className: 'flex items-center gap-1.5 text-[11px] text-slate-500' },
            h(Icon, { name: 'Lock', className: 'w-3.5 h-3.5 text-slate-400' }),
            'Every grant or revocation is cryptographically logged with timestamp.'
          ),
          h(
            'button',
            {
              onClick: onClose,
              className: 'px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors',
            },
            'Done'
          )
        )
      )
    );
  }

  /* =====================================================================
   * Bank View: Request More Info Modal
   * ===================================================================== */

  function RequestInfoModal({ open, institution, onClose, onSubmit }) {
    const [note, setNote] = useState(
      'Please share the signed CERT-In empanelled VAPT attestation letter for IFSCA-VM-05 so we can complete full onboarding.'
    );
    if (!open || !institution) return null;

    return h(
      'div',
      { className: 'fixed inset-0 z-50 flex items-center justify-center p-4' },
      h('div', {
        className: 'fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] vs-animate-fade',
        onClick: onClose,
      }),
      h(
        'div',
        { className: 'relative bg-white rounded-2xl shadow-elevated border border-slate-200 w-full max-w-lg p-6 vs-animate-modal z-10' },
        h(
          'div',
          { className: 'flex items-start justify-between gap-3 mb-4' },
          h(
            'div',
            null,
            h('h3', { className: 'text-base font-semibold text-slate-900' }, 'Request More Information'),
            h('p', { className: 'text-xs text-slate-500 mt-0.5' }, `Send a compliance clarification to ${VENDOR_PROFILE.name} from ${institution.name}.`)
          ),
          h(
            'button',
            { onClick: onClose, className: 'p-1 text-slate-400 hover:text-slate-700' },
            h(Icon, { name: 'X', className: 'w-4 h-4' })
          )
        ),
        h('textarea', {
          value: note,
          onChange: (e) => setNote(e.target.value),
          rows: 4,
          className:
            'w-full rounded-lg border border-slate-200 p-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15',
        }),
        h(
          'div',
          { className: 'mt-4 flex items-center justify-end gap-2.5' },
          h(
            'button',
            {
              onClick: onClose,
              className: 'px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100',
            },
            'Cancel'
          ),
          h(
            'button',
            {
              onClick: () => {
                onSubmit(institution.id, note);
                onClose();
              },
              className: 'px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800',
            },
            'Send Request & Log'
          )
        )
      )
    );
  }

  /* =====================================================================
   * Bank / Reviewer View (Read-Only Vendor Risk Dashboard)
   * ===================================================================== */

  function BankReviewerView({
    controls,
    breakdown,
    animatedScore,
    pulseKey,
    institutions,
    selectedInstId,
    onSelectInst,
    auditLog,
    lastVerificationTs,
    onOpenEvidenceModal,
    onSelectControl,
    onAcceptOnboarding,
    onOpenRequestInfo,
    onSwitchToVendor,
    onOpenShareModal,
    onDownloadSummary,
    onAddReviewerNote,
  }) {
    const activeInst = institutions.find((i) => i.id === selectedInstId) || institutions[0];
    const mfaCtrl = controls.find((c) => c.id === 'IFSCA-AC-01');
    const domainReadiness = useMemo(() => calculateDomainReadiness(controls), [controls]);
    const evidencePct = Math.round((controls.filter((c) => c.status === 'Evidence Checked').length / controls.length) * 100);
    const [noteDraft, setNoteDraft] = useState('');

    function handleSaveNote(e) {
      e.preventDefault();
      if (!noteDraft.trim()) return;
      onAddReviewerNote(activeInst.id, noteDraft.trim());
      setNoteDraft('');
    }

    return h(
      'div',
      { className: 'space-y-6' },
      // Read-only Institution Banner
      h(
        'div',
        {
          className:
            'rounded-xl bg-navy-900 text-white px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-card',
        },
        h(
          'div',
          { className: 'flex items-center gap-3 min-w-0' },
          h(
            'div',
            { className: 'w-9 h-9 rounded-lg bg-white/10 ring-1 ring-white/15 flex items-center justify-center shrink-0' },
            h(Icon, { name: 'Landmark', className: 'w-4 h-4 text-emerald-300' })
          ),
          h(
            'div',
            { className: 'min-w-0' },
            h(
              'div',
              { className: 'flex flex-wrap items-center gap-2' },
              h('span', { className: 'text-sm font-semibold' }, 'Read-Only Compliance Officer Perspective'),
              h(
                'span',
                {
                  className:
                    'text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-emerald-300',
                },
                'IFSC Reviewer'
              )
            ),
            h(
              'p',
              { className: 'text-xs text-slate-300 truncate mt-0.5' },
              `Viewing as ${activeInst.reviewerName} · ${activeInst.reviewerTitle}, ${activeInst.name}`
            )
          )
        ),
        h(
          'div',
          { className: 'flex items-center gap-2.5 shrink-0' },
          h(
            'select',
            {
              value: activeInst.id,
              onChange: (e) => onSelectInst(e.target.value),
              className:
                'bg-white/10 border border-white/20 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-white/30',
              'aria-label': 'Select GIFT IFSC Institution',
            },
            institutions.map((i) =>
              h(
                'option',
                { key: i.id, value: i.id, className: 'text-slate-900 bg-white' },
                `${i.name}${i.shared ? ' (Active Consent)' : ' (No Consent)'}`
              )
            )
          )
        )
      ),
      // If consent has NOT been granted yet, show clear consent gate + helpful shortcut
      !activeInst.shared
        ? h(
            'div',
            {
              className:
                'bg-white rounded-2xl border border-slate-200 shadow-card p-10 text-center max-w-2xl mx-auto',
            },
            h(
              'div',
              {
                className:
                  'w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-600/20 flex items-center justify-center mx-auto mb-4',
              },
              h(Icon, { name: 'Lock', className: 'w-6 h-6' })
            ),
            h(
              'h2',
              { className: 'text-lg font-semibold text-slate-900' },
              `Awaiting Consent from ${VENDOR_PROFILE.name}`
            ),
            h(
              'p',
              { className: 'text-sm text-slate-500 mt-2 max-w-md mx-auto leading-relaxed' },
              `${activeInst.name} does not yet have active read-only consent to view this Cyber Passport. Grant access from the Vendor Portal to unlock FinPay Tech's evidence ledger and audit trail.`
            ),
            h(
              'div',
              { className: 'mt-6 flex flex-wrap items-center justify-center gap-3' },
              h(
                'button',
                {
                  onClick: onOpenShareModal,
                  className:
                    'inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shadow-sm',
                },
                h(Icon, { name: 'Share2', className: 'w-3.5 h-3.5' }),
                `Grant Consent to ${activeInst.name}`
              ),
              h(
                'button',
                {
                  onClick: onSwitchToVendor,
                  className:
                    'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50',
                },
                'Back to Vendor Portal'
              )
            )
          )
        : // Active Consent Dashboard
          h(
            React.Fragment,
            null,
            // Onboarding Action Bar
            h(
              'div',
              {
                className:
                  'bg-white rounded-xl border border-slate-200 shadow-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4',
              },
              h(
                'div',
                { className: 'flex items-start gap-4 min-w-0' },
                h(
                  'div',
                  {
                    className:
                      'w-12 h-12 rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-sm',
                  },
                  VENDOR_PROFILE.initials
                ),
                h(
                  'div',
                  { className: 'min-w-0' },
                  h(
                    'div',
                    { className: 'flex flex-wrap items-center gap-2' },
                    h('h2', { className: 'text-lg font-bold text-slate-900 tracking-tight' }, VENDOR_PROFILE.name),
                    h(
                      'span',
                      {
                        className:
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
                      },
                      h(Icon, { name: 'CheckCircle', className: 'w-3 h-3' }),
                      `Consent Active until ${formatDisplayDate(activeInst.expiryDate)}`
                    )
                  ),
                  h(
                    'p',
                    { className: 'text-xs text-slate-500 mt-1' },
                    `${VENDOR_PROFILE.category} · CIN: ${VENDOR_PROFILE.cin} · Passport ${VENDOR_PROFILE.passportId}`
                  ),
                  h(
                    'div',
                    { className: 'flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-slate-500 font-mono' },
                    h('span', { className: 'inline-flex items-center gap-1' }, h(Icon, { name: 'Clock', className: 'w-3 h-3 text-slate-400' }), `Last verified: ${lastVerificationTs}`),
                    h('span', { className: 'inline-flex items-center gap-1' }, h(Icon, { name: 'Fingerprint', className: 'w-3 h-3 text-slate-400' }), VENDOR_PROFILE.integrityHash)
                  )
                )
              ),
              h(
                'div',
                { className: 'flex flex-wrap items-center gap-2.5 shrink-0' },
                activeInst.onboardingStatus === 'accepted'
                  ? h(
                      'div',
                      {
                        className:
                          'inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold',
                      },
                      h(Icon, { name: 'CheckCheck', className: 'w-4 h-4 text-emerald-600' }),
                      `Accepted for Onboarding (${activeInst.decisionDate || '26 Dec 2026'})`
                    )
                  : activeInst.onboardingStatus === 'info_requested'
                  ? h(
                      'div',
                      {
                        className:
                          'inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold',
                      },
                      h(Icon, { name: 'MessageSquare', className: 'w-4 h-4 text-amber-600' }),
                      'More Info Requested'
                    )
                  : null,
                h(
                  'button',
                  {
                    onClick: () => window.print(),
                    className:
                      'no-print inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors',
                  },
                  h(Icon, { name: 'Printer', className: 'w-3.5 h-3.5' }),
                  'Print Brief'
                ),
                h(
                  'button',
                  {
                    onClick: onDownloadSummary,
                    className:
                      'no-print inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors',
                  },
                  h(Icon, { name: 'Download', className: 'w-3.5 h-3.5' }),
                  'JSON Brief'
                ),
                h(
                  'button',
                  {
                    onClick: () => onOpenRequestInfo(activeInst),
                    className:
                      'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors',
                  },
                  h(Icon, { name: 'MessageSquare', className: 'w-3.5 h-3.5' }),
                  'Request More Info'
                ),
                activeInst.onboardingStatus !== 'accepted' &&
                  h(
                    'button',
                    {
                      onClick: () => onAcceptOnboarding(activeInst.id),
                      className:
                        'inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 shadow-sm transition-colors',
                    },
                    h(Icon, { name: 'ShieldCheck', className: 'w-4 h-4' }),
                    'Accept for Onboarding'
                  )
              )
            ),
            // 4 Executive Risk KPI Cards
            h(
              'div',
              { className: 'grid grid-cols-2 lg:grid-cols-4 gap-4' },
              [
                {
                  label: 'Passport Score',
                  value: `${animatedScore} / 100`,
                  sub: breakdown.totalScore >= 85 ? 'Meets IFSC readiness bar' : 'Conditional review band',
                  icon: 'Activity',
                  tone: breakdown.totalScore >= 85 ? 'text-emerald-700 bg-emerald-50' : 'text-amber-700 bg-amber-50',
                },
                {
                  label: 'Evidence Verified',
                  value: `${evidencePct}%`,
                  sub: `${breakdown.checkedCount} of ${controls.length} controls checked`,
                  icon: 'ShieldCheck',
                  tone: 'text-emerald-700 bg-emerald-50',
                },
                {
                  label: 'Open Missing Gaps',
                  value: `${breakdown.missingCount}`,
                  sub: breakdown.missingCount === 0 ? 'Zero blocking controls' : `${breakdown.missingPoints} pts unverified`,
                  icon: breakdown.missingCount === 0 ? 'CheckCircle' : 'AlertTriangle',
                  tone: breakdown.missingCount === 0 ? 'text-emerald-700 bg-emerald-50' : 'text-rose-700 bg-rose-50',
                },
                {
                  label: 'Hosting Region',
                  value: 'India',
                  sub: 'AWS ap-south-1 / ap-south-2',
                  icon: 'Server',
                  tone: 'text-indigo-700 bg-indigo-50',
                },
              ].map((kpi) =>
                h(
                  'div',
                  { key: kpi.label, className: 'bg-white rounded-xl border border-slate-200 shadow-card p-4' },
                  h(
                    'div',
                    { className: 'flex items-center justify-between mb-2' },
                    h('span', { className: 'text-[11px] font-medium uppercase tracking-wider text-slate-500' }, kpi.label),
                    h('span', { className: `w-7 h-7 rounded-lg flex items-center justify-center ${kpi.tone}` }, h(Icon, { name: kpi.icon, className: 'w-3.5 h-3.5' }))
                  ),
                  h('div', { className: 'text-xl font-bold text-slate-900 tabular-nums tracking-tight' }, kpi.value),
                  h('div', { className: 'text-[11px] text-slate-500 mt-0.5 truncate' }, kpi.sub)
                )
              )
            ),
            // Split Row: Score Breakdown + Key Verification Highlights
            h(
              'div',
              { className: 'grid grid-cols-1 xl:grid-cols-3 gap-5' },
              h('div', { className: 'xl:col-span-2' }, h(ScoreBreakdownCard, { breakdown, animatedScore, pulseKey, compact: true })),
              // Right spotlight: Latest Consent & MFA Verification Card
              h(
                'div',
                { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 flex flex-col justify-between space-y-4' },
                h(
                  'div',
                  { className: 'space-y-3' },
                  h(
                    'div',
                    { className: 'flex items-center justify-between' },
                    h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'Assurance Snapshot'),
                    h(
                      'span',
                      { className: 'text-[10px] font-mono uppercase tracking-wider text-slate-400' },
                      'Read-Only'
                    )
                  ),
                  // Consent status tile
                  h(
                    'div',
                    { className: 'rounded-lg bg-emerald-50/70 border border-emerald-200/80 p-3 flex items-start gap-2.5' },
                    h(Icon, { name: 'CheckCircle', className: 'w-4 h-4 text-emerald-600 mt-0.5 shrink-0' }),
                    h(
                      'div',
                      { className: 'text-xs' },
                      h('div', { className: 'font-semibold text-emerald-900' }, `Consent granted on ${activeInst.grantedDate || '26 Dec 2026'}`),
                      h('div', { className: 'text-emerald-700/90 mt-0.5' }, `Read-only scope valid through ${formatDisplayDate(activeInst.expiryDate)}.`)
                    )
                  ),
                  // Highlighted MFA Evidence tile
                  h(
                    'div',
                    { className: 'rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2' },
                    h(
                      'div',
                      { className: 'flex items-center justify-between gap-2' },
                      h('span', { className: 'text-xs font-semibold text-slate-900' }, 'MFA Control (IFSCA-AC-01)'),
                      h(StatusBadge, { status: mfaCtrl.status, reviewStage: mfaCtrl.reviewStage, compact: true })
                    ),
                    mfaCtrl.evidence
                      ? h(
                          'div',
                          { className: 'flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-md px-2.5 py-2' },
                          h(
                            'div',
                            { className: 'flex items-center gap-2 min-w-0' },
                            h(Icon, { name: 'FileCheck', className: 'w-4 h-4 text-emerald-600 shrink-0' }),
                            h('span', { className: 'text-xs font-mono text-slate-800 truncate' }, mfaCtrl.evidence.fileName)
                          ),
                          h(
                            'button',
                            {
                              onClick: () => onOpenEvidenceModal(mfaCtrl),
                              className: 'text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 shrink-0',
                            },
                            'Open'
                          )
                        )
                      : h('div', { className: 'text-xs text-rose-600' }, 'No MFA policy artifact uploaded yet.')
                  )
                ),
                h(
                  'div',
                  { className: 'pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between' },
                  h('span', null, 'Valid until'),
                  h('span', { className: 'font-mono font-semibold text-slate-700' }, VENDOR_PROFILE.validUntil)
                )
              )
            ),
            // Read-Only Control Ledger + Audit Log side by side
            h(
              'div',
              { className: 'grid grid-cols-1 xl:grid-cols-3 gap-5' },
              h(
                'div',
                { className: 'xl:col-span-2 bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden' },
                h(
                  'div',
                  { className: 'px-5 py-4 border-b border-slate-200 flex items-center justify-between' },
                  h(
                    'div',
                    null,
                    h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'Verified Control Evidence Ledger'),
                    h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Mapped to IFSCA Cyber Guidelines (March 2025) · Click any control to inspect.')
                  ),
                  h(
                    'span',
                    { className: 'text-[11px] font-mono text-slate-500 bg-slate-50 px-2 py-1 rounded border border-slate-200' },
                    'Read-Only View'
                  )
                ),
                h(
                  'div',
                  { className: 'overflow-x-auto' },
                  h(
                    'table',
                    { className: 'w-full text-left border-collapse' },
                    h(
                      'thead',
                      { className: 'bg-slate-50/80 border-b border-slate-200' },
                      h(
                        'tr',
                        { className: 'text-[11px] font-semibold uppercase tracking-wider text-slate-500' },
                        h('th', { className: 'px-5 py-3' }, 'Control'),
                        h('th', { className: 'px-4 py-3' }, 'Status'),
                        h('th', { className: 'px-4 py-3' }, 'Evidence File'),
                        h('th', { className: 'px-5 py-3 text-right' }, 'Score')
                      )
                    ),
                    h(
                      'tbody',
                      { className: 'divide-y divide-slate-100' },
                      controls.map((ctrl) => {
                        const earned = getControlEarnedPoints(ctrl);
                        return h(
                          'tr',
                          {
                            key: ctrl.id,
                            onClick: () => onSelectControl(ctrl.id),
                            className: 'hover:bg-slate-50/90 cursor-pointer transition-colors',
                          },
                          h(
                            'td',
                            { className: 'px-5 py-3.5' },
                            h(
                              'div',
                              { className: 'flex items-center gap-2' },
                              h('span', { className: 'font-mono text-[11px] font-medium text-slate-500' }, ctrl.id),
                              h('span', { className: 'text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600' }, ctrl.rbiTag)
                            ),
                            h('div', { className: 'text-sm font-medium text-slate-900 mt-0.5' }, ctrl.title)
                          ),
                          h(
                            'td',
                            { className: 'px-4 py-3.5' },
                            h(StatusBadge, { status: ctrl.status, reviewStage: ctrl.reviewStage, compact: true })
                          ),
                          h(
                            'td',
                            { className: 'px-4 py-3.5' },
                            ctrl.evidence
                              ? h(
                                  'button',
                                  {
                                    type: 'button',
                                    onClick: (e) => {
                                      e.stopPropagation();
                                      onOpenEvidenceModal(ctrl);
                                    },
                                    className:
                                      'inline-flex items-center gap-1.5 text-xs font-mono text-indigo-700 hover:text-indigo-900 hover:underline',
                                  },
                                  h(Icon, { name: 'FileText', className: 'w-3.5 h-3.5 shrink-0' }),
                                  h('span', { className: 'truncate max-w-[200px]' }, ctrl.evidence.fileName)
                                )
                              : h('span', { className: 'text-xs text-slate-400 italic' }, 'Not attached')
                          ),
                          h(
                            'td',
                            { className: 'px-5 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap' },
                            h('span', { className: 'font-semibold text-slate-900' }, earned),
                            h('span', { className: 'text-slate-400' }, ` / ${ctrl.weight}`)
                          )
                        );
                      })
                    )
                  )
                )
              ),
              // Audit Log Panel + Internal Reviewer Note Composer
              h(
                'div',
                { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 flex flex-col justify-between gap-4' },
                h(
                  'div',
                  null,
                  h(
                    'div',
                    { className: 'flex items-center justify-between mb-4' },
                    h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'Consent & Audit Trail'),
                    h(Icon, { name: 'History', className: 'w-4 h-4 text-slate-400' })
                  ),
                  h(
                    'div',
                    { className: 'space-y-4 overflow-y-auto max-h-[300px] pr-1' },
                    auditLog.slice(0, 7).map((entry) =>
                      h(
                        'div',
                        { key: entry.id, className: 'relative pl-5 pb-1' },
                        h('span', {
                          className: `absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full ring-4 ring-white ${
                            entry.category === 'verification'
                              ? 'bg-emerald-500'
                              : entry.category === 'consent'
                              ? 'bg-indigo-600'
                              : entry.category === 'decision'
                              ? 'bg-slate-900'
                              : 'bg-amber-500'
                          }`,
                        }),
                        h('div', { className: 'text-[11px] font-mono text-slate-400' }, entry.timestamp),
                        h('div', { className: 'text-xs font-semibold text-slate-900 mt-0.5' }, entry.title),
                        h('div', { className: 'text-xs text-slate-500 mt-0.5 leading-snug' }, entry.detail)
                      )
                    )
                  )
                ),
                h(
                  'form',
                  { onSubmit: handleSaveNote, className: 'no-print pt-3 border-t border-slate-100 space-y-2' },
                  h('label', { className: 'text-[10px] font-semibold uppercase tracking-wider text-slate-400' }, 'Log Internal Reviewer Note'),
                  h(
                    'div',
                    { className: 'flex gap-2' },
                    h('input', {
                      type: 'text',
                      value: noteDraft,
                      onChange: (e) => setNoteDraft(e.target.value),
                      placeholder: 'Add risk committee remark...',
                      className:
                        'flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:bg-white',
                    }),
                    h(
                      'button',
                      {
                        type: 'submit',
                        className: 'px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0',
                      },
                      'Add'
                    )
                  )
                )
              )
            ),
            // Domain Readiness Bars + Sub-Processor Register
            h(
              'div',
              { className: 'grid grid-cols-1 xl:grid-cols-2 gap-5' },
              h(
                'div',
                { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5' },
                h(
                  'div',
                  { className: 'flex items-center justify-between mb-4' },
                  h(
                    'div',
                    null,
                    h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'IFSCA Domain Readiness'),
                    h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Weighted completion across 7 security control domains.')
                  ),
                  h(Icon, { name: 'Layers', className: 'w-4 h-4 text-slate-400' })
                ),
                h(
                  'div',
                  { className: 'space-y-3' },
                  domainReadiness.map((d) =>
                    h(
                      'div',
                      { key: d.domain },
                      h(
                        'div',
                        { className: 'flex items-center justify-between text-xs mb-1' },
                        h('span', { className: 'font-medium text-slate-700' }, d.domain),
                        h('span', { className: 'font-mono text-slate-500 tabular-nums' }, `${d.earned}/${d.max} pts (${d.pct}%)`)
                      ),
                      h(
                        'div',
                        { className: 'h-2 rounded-full bg-slate-100 overflow-hidden' },
                        h('div', {
                          className: `h-full rounded-full vs-bar-segment ${
                            d.pct === 100 ? 'bg-emerald-600' : d.pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                          }`,
                          style: { width: `${d.pct}%` },
                        })
                      )
                    )
                  )
                )
              ),
              h(
                'div',
                { className: 'bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden' },
                h(
                  'div',
                  { className: 'px-5 py-4 border-b border-slate-200 flex items-center justify-between' },
                  h(
                    'div',
                    null,
                    h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'Sub-Processors & Sovereign Hosting'),
                    h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Declared under IFSCA-TP-08 · India data residency enforced.')
                  ),
                  h(Icon, { name: 'Server', className: 'w-4 h-4 text-slate-400' })
                ),
                h(
                  'div',
                  { className: 'divide-y divide-slate-100' },
                  SUBPROCESSORS.map((sp) =>
                    h(
                      'div',
                      { key: sp.name, className: 'px-5 py-3 flex items-center justify-between gap-3' },
                      h(
                        'div',
                        { className: 'min-w-0' },
                        h('div', { className: 'text-xs font-semibold text-slate-900 truncate' }, sp.name),
                        h('div', { className: 'text-[11px] text-slate-500 truncate' }, `${sp.role} · ${sp.dataAccess}`)
                      ),
                      h(
                        'div',
                        { className: 'text-right shrink-0' },
                        h('div', { className: 'text-[11px] font-mono text-slate-600' }, sp.region),
                        h('span', { className: 'text-[10px] font-semibold text-emerald-700' }, 'Verified')
                      )
                    )
                  )
                )
              )
            )
          )
    );
  }

  /* =====================================================================
   * Bonus Tab: AI Helper (Beta) — Policy Mapper
   * ===================================================================== */

  function AiPolicyMapperTab({ controls, onJumpToControl }) {
    const [snippetText, setSnippetText] = useState(AI_SAMPLE_SNIPPETS[0].text);
    const [attachedLabel, setAttachedLabel] = useState(AI_SAMPLE_SNIPPETS[0].fileName);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [results, setResults] = useState(() => analyzePolicySnippet(AI_SAMPLE_SNIPPETS[0].text, controls));

    function runAnalysis(textToUse) {
      const target = typeof textToUse === 'string' ? textToUse : snippetText;
      setIsAnalyzing(true);
      setTimeout(() => {
        setResults(analyzePolicySnippet(target, controls));
        setIsAnalyzing(false);
      }, 420);
    }

    function selectPreset(sample) {
      setSnippetText(sample.text);
      setAttachedLabel(sample.fileName);
      runAnalysis(sample.text);
    }

    return h(
      'div',
      { className: 'space-y-5' },
      // Roadmap / Guardrail Banner
      h(
        'div',
        {
          className:
            'rounded-xl bg-gradient-to-r from-indigo-50/90 via-white to-slate-50 border border-indigo-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4',
        },
        h(
          'div',
          { className: 'flex items-start gap-3' },
          h(
            'div',
            { className: 'w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm' },
            h(Icon, { name: 'Sparkles', className: 'w-5 h-5' })
          ),
          h(
            'div',
            null,
            h(
              'div',
              { className: 'flex flex-wrap items-center gap-2' },
              h('h2', { className: 'text-base font-semibold text-slate-900' }, 'AI Policy Mapper'),
              h(
                'span',
                {
                  className:
                    'text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold',
                },
                'Beta · Preview'
              )
            ),
            h(
              'p',
              { className: 'text-xs text-slate-600 mt-1 max-w-2xl' },
              'Paste or load a vendor policy excerpt to automatically identify candidate IFSCA Cyber Guidelines (March 2025) controls and spot clause gaps before submitting evidence.'
            )
          )
        ),
        h(
          'div',
          {
            className:
              'inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 shadow-sm shrink-0',
          },
          h(Icon, { name: 'ShieldCheck', className: 'w-4 h-4 text-emerald-600 shrink-0' }),
          h('span', null, 'Human confirms. Final score remains strictly rule-based.')
        )
      ),
      // Split Pane
      h(
        'div',
        { className: 'grid grid-cols-1 lg:grid-cols-2 gap-5' },
        // Input pane
        h(
          'div',
          { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 flex flex-col gap-4' },
          h(
            'div',
            null,
            h('label', { className: 'text-xs font-semibold uppercase tracking-wider text-slate-500' }, 'Load Sample Vendor Policy Snippet'),
            h(
              'div',
              { className: 'flex flex-wrap gap-2 mt-2' },
              AI_SAMPLE_SNIPPETS.map((sample) =>
                h(
                  'button',
                  {
                    key: sample.id,
                    type: 'button',
                    onClick: () => selectPreset(sample),
                    className: `px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      attachedLabel === sample.fileName
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`,
                  },
                  sample.label
                )
              )
            )
          ),
          h(
            'div',
            { className: 'flex-1 flex flex-col' },
            h(
              'div',
              { className: 'flex items-center justify-between mb-1.5' },
              h('span', { className: 'text-xs font-medium text-slate-600' }, 'Policy Text Excerpt'),
              attachedLabel &&
                h(
                  'span',
                  { className: 'inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded' },
                  h(Icon, { name: 'FileText', className: 'w-3 h-3' }),
                  attachedLabel
                )
            ),
            h('textarea', {
              value: snippetText,
              onChange: (e) => {
                setSnippetText(e.target.value);
                setAttachedLabel('');
              },
              rows: 8,
              placeholder: 'Paste any paragraph from your Information Security Policy, IAM Standard, or Incident Response SOP...',
              className:
                'w-full flex-1 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:bg-white transition-colors',
            })
          ),
          h(
            'div',
            { className: 'flex items-center justify-between gap-3 pt-1' },
            h(
              'button',
              {
                type: 'button',
                onClick: () => selectPreset(AI_SAMPLE_SNIPPETS[1]),
                className:
                  'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50',
              },
              h(Icon, { name: 'UploadCloud', className: 'w-3.5 h-3.5' }),
              'Simulate Policy Upload'
            ),
            h(
              'button',
              {
                type: 'button',
                onClick: () => runAnalysis(),
                className:
                  'inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shadow-sm transition-colors',
              },
              h(Icon, { name: 'Sparkles', className: 'w-3.5 h-3.5' }),
              isAnalyzing ? 'Analyzing Clauses...' : 'Analyze & Map Controls'
            )
          )
        ),
        // Output pane
        h(
          'div',
          { className: 'bg-white rounded-xl border border-slate-200 shadow-card p-5 flex flex-col' },
          h(
            'div',
            { className: 'flex items-center justify-between mb-4' },
            h(
              'div',
              null,
              h('h3', { className: 'text-sm font-semibold text-slate-900' }, 'Suggested IFSCA Control Mappings'),
              h('p', { className: 'text-xs text-slate-500 mt-0.5' }, `${results.length} matching control${results.length === 1 ? '' : 's'} detected`)
            ),
            h(
              'span',
              { className: 'text-[10px] font-mono text-slate-400 bg-slate-50 px-2 py-1 rounded border border-slate-200' },
              'Assistive Only'
            )
          ),
          isAnalyzing
            ? h(
                'div',
                { className: 'space-y-3 py-2' },
                [1, 2].map((n) =>
                  h('div', { key: n, className: 'h-24 rounded-xl vs-shimmer' })
                )
              )
            : results.length === 0
            ? h(
                'div',
                { className: 'flex-1 flex flex-col items-center justify-center text-center py-12 text-slate-400' },
                h(Icon, { name: 'Search', className: 'w-7 h-7 mb-2 text-slate-300' }),
                h('p', { className: 'text-sm font-medium text-slate-600' }, 'No control clauses matched yet'),
                h('p', { className: 'text-xs mt-1 max-w-xs' }, 'Include terms like MFA, AES-256, CERT-In 6-hour, RBAC, VAPT, or ap-south-1.')
              )
            : h(
                'div',
                { className: 'space-y-3 overflow-y-auto max-h-[380px] pr-1' },
                results.map((res) =>
                  h(
                    'div',
                    {
                      key: res.controlId,
                      className: 'rounded-xl border border-slate-200 p-4 hover:border-indigo-300 transition-colors bg-slate-50/40',
                    },
                    h(
                      'div',
                      { className: 'flex items-start justify-between gap-3' },
                      h(
                        'div',
                        { className: 'min-w-0' },
                        h(
                          'div',
                          { className: 'flex flex-wrap items-center gap-2' },
                          h('span', { className: 'font-mono text-[11px] font-semibold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200' }, res.controlId),
                          h(
                            'span',
                            {
                              className: 'text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full ring-1 ring-inset ring-indigo-600/20',
                            },
                            `${res.confidence}% match`
                          )
                        ),
                        h('h4', { className: 'text-sm font-semibold text-slate-900 mt-1.5' }, res.control.title),
                        h('p', { className: 'text-[11px] text-slate-500' }, res.control.ifscaClause)
                      ),
                      h(StatusBadge, {
                        status: res.control.status,
                        reviewStage: res.control.reviewStage,
                        compact: true,
                      })
                    ),
                    // Matched phrase tags
                    h(
                      'div',
                      { className: 'flex flex-wrap gap-1.5 mt-3' },
                      res.matchedKeywords.map((kw) =>
                        h(
                          'span',
                          {
                            key: kw,
                            className: 'text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/70',
                          },
                          kw
                        )
                      )
                    ),
                    // Gap insight + jump button
                    h(
                      'div',
                      { className: 'mt-3 pt-3 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2' },
                      h(
                        'div',
                        { className: 'flex items-start gap-1.5 text-[11px] text-slate-600' },
                        h(Icon, { name: 'Info', className: 'w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5' }),
                        h('span', null, res.gapNote)
                      ),
                      h(
                        'button',
                        {
                          onClick: () => onJumpToControl(res.controlId),
                          className:
                            'inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 shrink-0',
                        },
                        'Review control',
                        h(Icon, { name: 'ArrowUpRight', className: 'w-3.5 h-3.5' })
                      )
                    )
                  )
                )
              )
        )
      )
    );
  }

  /* =====================================================================
   * Evidence Vault & Shared Access & Audit Log Sub-Views
   * ===================================================================== */

  function EvidenceVaultTab({ controls, onSelectControl, onOpenEvidenceModal }) {
    const uploaded = controls.filter((c) => c.evidence);
    const pending = controls.filter((c) => !c.evidence);

    return h(
      'div',
      { className: 'space-y-5' },
      h(
        'div',
        { className: 'flex flex-wrap items-center justify-between gap-3' },
        h(
          'div',
          null,
          h('h2', { className: 'text-base font-semibold text-slate-900' }, 'Evidence Vault'),
          h('p', { className: 'text-xs text-slate-500 mt-0.5' }, `${uploaded.length} artifacts hashed & stored · ${pending.length} control${pending.length === 1 ? '' : 's'} awaiting upload.`)
        )
      ),
      h(
        'div',
        { className: 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4' },
        controls.map((ctrl) =>
          h(
            'div',
            {
              key: ctrl.id,
              className:
                'bg-white rounded-xl border border-slate-200 shadow-card p-4 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors',
            },
            h(
              'div',
              null,
              h(
                'div',
                { className: 'flex items-center justify-between gap-2 mb-2.5' },
                h('span', { className: 'font-mono text-[11px] font-semibold text-slate-500' }, ctrl.id),
                h(StatusBadge, { status: ctrl.status, reviewStage: ctrl.reviewStage, compact: true })
              ),
              h('h3', { className: 'text-sm font-semibold text-slate-900 leading-snug' }, ctrl.title),
              ctrl.evidence
                ? h(
                    'div',
                    { className: 'mt-3 p-2.5 rounded-lg bg-slate-50 border border-slate-100 space-y-1' },
                    h('div', { className: 'text-xs font-mono text-slate-800 truncate flex items-center gap-1.5' }, h(Icon, { name: 'FileCheck', className: 'w-3.5 h-3.5 text-emerald-600 shrink-0' }), ctrl.evidence.fileName),
                    h('div', { className: 'text-[11px] text-slate-400' }, `${ctrl.evidence.size} · ${ctrl.evidence.uploadedAt}`)
                  )
                : h(
                    'div',
                    { className: 'mt-3 p-2.5 rounded-lg bg-rose-50/50 border border-dashed border-rose-200 text-xs text-rose-700 flex items-center gap-1.5' },
                    h(Icon, { name: 'UploadCloud', className: 'w-3.5 h-3.5 shrink-0' }),
                    'Upload required to unlock full weight'
                  )
            ),
            h(
              'div',
              { className: 'pt-3 border-t border-slate-100 flex items-center justify-between text-xs' },
              h('span', { className: 'font-mono text-slate-500' }, `${getControlEarnedPoints(ctrl)} / ${ctrl.weight} pts`),
              ctrl.evidence
                ? h(
                    'button',
                    {
                      onClick: () => onOpenEvidenceModal(ctrl),
                      className: 'font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1',
                    },
                    h(Icon, { name: 'Eye', className: 'w-3.5 h-3.5' }),
                    'Preview PDF'
                  )
                : h(
                    'button',
                    {
                      onClick: () => onSelectControl(ctrl.id),
                      className: 'font-semibold text-slate-900 hover:text-indigo-700 inline-flex items-center gap-1',
                    },
                    'Upload Evidence',
                    h(Icon, { name: 'ChevronRight', className: 'w-3.5 h-3.5' })
                  )
            )
          )
        )
      )
    );
  }

  function SharedAccessTab({ institutions, onToggleShare, onChangeExpiry, onViewAsBank }) {
    return h(
      'div',
      { className: 'space-y-5' },
      h(
        'div',
        { className: 'flex flex-wrap items-center justify-between gap-3' },
        h(
          'div',
          null,
          h('h2', { className: 'text-base font-semibold text-slate-900' }, 'Consent-Based Institutional Access'),
          h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Control exactly which GIFT IFSC institutions hold read-only access to your Cyber Passport.')
        )
      ),
      h(
        'div',
        { className: 'bg-white rounded-xl border border-slate-200 shadow-card divide-y divide-slate-100' },
        institutions.map((inst) =>
          h(
            'div',
            { key: inst.id, className: 'p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4' },
            h(
              'div',
              { className: 'flex items-start gap-3.5' },
              h('div', { className: `w-11 h-11 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${inst.accent}` }, inst.initials),
              h(
                'div',
                null,
                h(
                  'div',
                  { className: 'flex flex-wrap items-center gap-2' },
                  h('h3', { className: 'text-sm font-semibold text-slate-900' }, inst.name),
                  inst.shared
                    ? h('span', { className: 'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20' }, `Active · Granted ${inst.grantedDate}`)
                    : h('span', { className: 'text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500' }, 'Not Shared')
                ),
                h('p', { className: 'text-xs text-slate-500 mt-0.5' }, `${inst.type} · ${inst.location} (${inst.license})`),
                h('p', { className: 'text-[11px] text-slate-400 mt-1' }, `Reviewer: ${inst.reviewerName} (${inst.reviewerTitle})`)
              )
            ),
            h(
              'div',
              { className: 'flex flex-wrap items-center gap-4' },
              h(
                'div',
                null,
                h('div', { className: 'text-[10px] uppercase tracking-wider text-slate-400 mb-0.5 font-medium' }, 'Expires'),
                h('input', {
                  type: 'date',
                  value: inst.expiryDate,
                  onChange: (e) => onChangeExpiry(inst.id, e.target.value),
                  className: 'text-xs font-mono border border-slate-200 bg-slate-50 rounded-md px-2 py-1 text-slate-700',
                })
              ),
              h(
                'div',
                { className: 'flex items-center gap-2' },
                h(ToggleSwitch, {
                  checked: inst.shared,
                  label: `Toggle sharing for ${inst.name}`,
                  onChange: () => onToggleShare(inst.id),
                }),
                h('span', { className: 'text-xs font-medium text-slate-700 w-16' }, inst.shared ? 'Shared' : 'Revoked')
              ),
              inst.shared &&
                h(
                  'button',
                  {
                    onClick: () => onViewAsBank(inst.id),
                    className:
                      'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50',
                  },
                  'Preview View',
                  h(Icon, { name: 'ArrowUpRight', className: 'w-3.5 h-3.5' })
                )
            )
          )
        )
      )
    );
  }

  function AuditLogTab({ auditLog }) {
    const [filter, setFilter] = useState('all');
    const filtered = filter === 'all' ? auditLog : auditLog.filter((a) => a.category === filter);

    const pills = [
      { id: 'all', label: 'All Events' },
      { id: 'verification', label: 'Verifications' },
      { id: 'consent', label: 'Consent Logs' },
      { id: 'evidence', label: 'Evidence Uploads' },
      { id: 'decision', label: 'Bank Decisions' },
    ];

    return h(
      'div',
      { className: 'space-y-5' },
      h(
        'div',
        { className: 'flex flex-col sm:flex-row sm:items-center justify-between gap-3' },
        h(
          'div',
          null,
          h('h2', { className: 'text-base font-semibold text-slate-900' }, 'Immutable Audit Log'),
          h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Timestamped record of every control change, file upload, consent grant, and onboarding decision.')
        ),
        h(
          'div',
          { className: 'flex flex-wrap gap-1.5' },
          pills.map((p) =>
            h(
              'button',
              {
                key: p.id,
                onClick: () => setFilter(p.id),
                className: `px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  filter === p.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`,
              },
              p.label
            )
          )
        )
      ),
      h(
        'div',
        { className: 'bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden' },
        h(
          'div',
          { className: 'divide-y divide-slate-100' },
          filtered.map((entry) =>
            h(
              'div',
              { key: entry.id, className: 'px-5 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2' },
              h(
                'div',
                { className: 'flex items-start gap-3' },
                h('span', {
                  className: `w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                    entry.category === 'verification'
                      ? 'bg-emerald-500'
                      : entry.category === 'consent'
                      ? 'bg-indigo-600'
                      : entry.category === 'decision'
                      ? 'bg-slate-900'
                      : 'bg-amber-500'
                  }`,
                }),
                h(
                  'div',
                  null,
                  h('div', { className: 'text-sm font-medium text-slate-900' }, entry.title),
                  h('div', { className: 'text-xs text-slate-500 mt-0.5' }, entry.detail),
                  h('div', { className: 'text-[11px] text-slate-400 mt-1' }, `Actor: ${entry.actor}`)
                )
              ),
              h('div', { className: 'text-[11px] font-mono text-slate-400 shrink-0 pl-5 sm:pl-0' }, entry.timestamp)
            )
          )
        )
      )
    );
  }

  /* =====================================================================
   * Toast Stack
   * ===================================================================== */

  function ToastStack({ toasts, onDismiss }) {
    if (toasts.length === 0) return null;
    return h(
      'div',
      { className: 'fixed bottom-5 right-5 z-[70] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0' },
      toasts.map((t) =>
        h(
          'div',
          {
            key: t.id,
            className:
              'pointer-events-auto vs-animate-toast rounded-xl bg-slate-900 text-white shadow-elevated px-4 py-3 flex items-start gap-3 border border-slate-700/60',
          },
          h(Icon, {
            name: t.tone === 'warning' ? 'AlertTriangle' : t.tone === 'info' ? 'Info' : 'CheckCircle',
            className: `w-4 h-4 shrink-0 mt-0.5 ${
              t.tone === 'warning' ? 'text-amber-400' : t.tone === 'info' ? 'text-sky-300' : 'text-emerald-400'
            }`,
          }),
          h('div', { className: 'text-xs font-medium leading-relaxed flex-1' }, t.message),
          h(
            'button',
            { onClick: () => onDismiss(t.id), className: 'text-slate-400 hover:text-white shrink-0' },
            h(Icon, { name: 'X', className: 'w-3.5 h-3.5' })
          )
        )
      )
    );
  }

  /* =====================================================================
   * Main Application Shell
   * ===================================================================== */

  function VendorShieldApp() {
    const [viewMode, setViewMode] = useState('vendor'); // 'vendor' | 'bank'
    const [activeTab, setActiveTab] = useState('assessment'); // 'assessment' | 'vault' | 'sharing' | 'ai' | 'audit'
    const [controls, setControls] = useState(cloneControls);
    const [institutions, setInstitutions] = useState(cloneInstitutions);
    const [auditLog, setAuditLog] = useState(cloneAuditLog);
    const [selectedControlId, setSelectedControlId] = useState(null);
    const [evidenceModalControlId, setEvidenceModalControlId] = useState(null);
    const [shareModalOpen, setShareModalOpen] = useState(false);
    const [requestInfoInst, setRequestInfoInst] = useState(null);
    const [selectedBankInstId, setSelectedBankInstId] = useState('inst-gift-bank');
    const [lastVerificationTs, setLastVerificationTs] = useState('20 Dec 2026, 17:05 IST');
    const [flashRowId, setFlashRowId] = useState(null);
    const [scorePulseKey, setScorePulseKey] = useState(0);
    const [statusFilter, setStatusFilter] = useState('all');
    const [toasts, setToasts] = useState([]);

    const breakdown = useMemo(() => calculateScoreBreakdown(controls), [controls]);
    const animatedScore = useAnimatedNumber(breakdown.totalScore, 880);
    const activeShareCount = useMemo(() => institutions.filter((i) => i.shared).length, [institutions]);

    const selectedControl = useMemo(
      () => controls.find((c) => c.id === selectedControlId) || null,
      [controls, selectedControlId]
    );
    const evidenceModalControl = useMemo(
      () => controls.find((c) => c.id === evidenceModalControlId) || null,
      [controls, evidenceModalControlId]
    );

    const scoreMeta = getScoreMeta(breakdown.totalScore);

    function addToast(message, tone = 'success') {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4800);
    }

    function pushAudit(category, actor, title, detail) {
      setAuditLog((prev) => [
        {
          id: 'aud-' + Date.now() + Math.floor(Math.random() * 100),
          timestamp: currentIstTimestamp(),
          category,
          actor,
          title,
          detail,
        },
        ...prev,
      ]);
    }

    /* Interactive Assessment Actions */
    function handleAttachMock(controlId) {
      const ctrl = controls.find((c) => c.id === controlId);
      if (!ctrl) return;
      const attached = Object.assign({}, ctrl.mockEvidence, { uploadedAt: currentIstTimestamp() });
      setControls((prev) =>
        prev.map((c) => (c.id === controlId ? Object.assign({}, c, { evidence: attached, reviewStage: 'draft' }) : c))
      );
      pushAudit(
        'evidence',
        VENDOR_PROFILE.primaryContact,
        `Attached evidence for ${ctrl.id} · ${ctrl.title}`,
        `${attached.fileName} (${attached.size}) staged with SHA-256 fingerprint.`
      );
      addToast(`Attached ${attached.fileName}. Click "Submit for Review" to continue.`, 'info');
    }

    function handleAttachCustomFile(controlId, file) {
      const ctrl = controls.find((c) => c.id === controlId);
      if (!ctrl) return;
      const sizeKb = Math.max(12, Math.round(file.size / 1024));
      const attached = {
        fileName: file.name,
        size: `${sizeKb} KB`,
        pages: 'Uploaded document',
        sha256: 'a94a8fe5ccb19ba61c4c0873d391e987...c81d',
        uploadedBy: VENDOR_PROFILE.primaryContact,
        uploadedAt: currentIstTimestamp(),
        summaryPoints: ctrl.mockEvidence.summaryPoints,
      };
      setControls((prev) =>
        prev.map((c) => (c.id === controlId ? Object.assign({}, c, { evidence: attached, reviewStage: 'draft' }) : c))
      );
      pushAudit('evidence', VENDOR_PROFILE.primaryContact, `Uploaded ${file.name} for ${ctrl.id}`, `Staged ${sizeKb} KB artifact for reviewer verification.`);
      addToast(`Uploaded ${file.name}. Ready to submit for review.`, 'info');
    }

    function handleRemoveEvidence(controlId) {
      setControls((prev) =>
        prev.map((c) => (c.id === controlId ? Object.assign({}, c, { evidence: null, reviewStage: 'none' }) : c))
      );
    }

    function handleSubmitForReview(controlId) {
      const ctrl = controls.find((c) => c.id === controlId);
      if (!ctrl) return;
      setControls((prev) =>
        prev.map((c) => (c.id === controlId ? Object.assign({}, c, { reviewStage: 'pending_review' }) : c))
      );
      pushAudit(
        'evidence',
        VENDOR_PROFILE.primaryContact,
        `Submitted ${ctrl.id} for assurance review`,
        `${ctrl.evidence ? ctrl.evidence.fileName : 'Evidence'} queued for reviewer approval.`
      );
      addToast(`${ctrl.id} submitted for review. Click "Approve as Reviewer" to verify.`, 'info');
    }

    function handleApproveAsReviewer(controlId, note) {
      const ctrl = controls.find((c) => c.id === controlId);
      if (!ctrl) return;
      const oldScore = breakdown.totalScore;
      const prevEarned = getControlEarnedPoints(ctrl);
      const gain = ctrl.weight - prevEarned;
      const ts = currentIstTimestamp();

      setControls((prev) =>
        prev.map((c) =>
          c.id === controlId
            ? Object.assign({}, c, {
                status: 'Evidence Checked',
                reviewStage: 'approved',
                verifiedBy: 'VendorShield Assurance Desk',
                verifiedAt: ts,
                reviewerNote:
                  (note && note.trim()) ||
                  `Verified ${c.evidence ? c.evidence.fileName : 'artifact'} against ${c.ifscaClause}.`,
              })
            : c
        )
      );
      setLastVerificationTs(ts);
      setFlashRowId(controlId);
      setScorePulseKey((k) => k + 1);
      setTimeout(() => setFlashRowId(null), 2600);

      pushAudit(
        'verification',
        'VendorShield Assurance Desk',
        `Verified ${ctrl.id} · ${ctrl.title}`,
        `Flipped to Evidence Checked (+${gain} pts). Passport Score updated ${oldScore} → ${oldScore + gain}/100.`
      );
      addToast(`${ctrl.title.split(' (')[0]} verified! Passport Score updated: ${oldScore} → ${oldScore + gain} / 100.`);
    }

    function handleReturnControl(controlId) {
      const ctrl = controls.find((c) => c.id === controlId);
      if (!ctrl) return;
      setControls((prev) =>
        prev.map((c) =>
          c.id === controlId
            ? Object.assign({}, c, { reviewStage: 'draft', reviewerNote: 'Returned for updated timestamp or clearer policy scope.' })
            : c
        )
      );
      addToast(`${ctrl.id} returned to vendor for revision.`, 'warning');
    }

    /* Consent Sharing Actions */
    function handleToggleShare(instId) {
      const target = institutions.find((i) => i.id === instId);
      if (!target) return;
      const nextShared = !target.shared;

      setInstitutions((prev) =>
        prev.map((i) =>
          i.id === instId
            ? Object.assign({}, i, {
                shared: nextShared,
                grantedDate: nextShared ? '26 Dec 2026' : null,
              })
            : i
        )
      );

      if (nextShared) {
        setSelectedBankInstId(instId);
        pushAudit(
          'consent',
          VENDOR_PROFILE.primaryContact,
          `Consent granted on 26 Dec 2026 · ${target.name}`,
          `Read-only passport access enabled until ${formatDisplayDate(target.expiryDate)}.`
        );
        addToast(`Passport shared with ${target.name} (Consent logged).`);
      } else {
        pushAudit(
          'consent',
          VENDOR_PROFILE.primaryContact,
          `Read-only access revoked · ${target.name}`,
          `Institutional link deactivated immediately.`
        );
        addToast(`Read-only access revoked for ${target.name}.`, 'warning');
      }
    }

    function handleChangeExpiry(instId, newDate) {
      setInstitutions((prev) => prev.map((i) => (i.id === instId ? Object.assign({}, i, { expiryDate: newDate }) : i)));
    }

    /* Bank Decision Actions */
    function handleAcceptOnboarding(instId) {
      const inst = institutions.find((i) => i.id === instId);
      if (!inst) return;
      setInstitutions((prev) =>
        prev.map((i) =>
          i.id === instId
            ? Object.assign({}, i, {
                onboardingStatus: 'accepted',
                decisionDate: '26 Dec 2026',
                decisionNote: `Accepted at ${breakdown.totalScore}/100 Cyber Passport score.`,
              })
            : i
        )
      );
      pushAudit(
        'decision',
        `${inst.reviewerName} (${inst.name})`,
        `Accepted ${VENDOR_PROFILE.shortName} for onboarding`,
        `Approved using verified Cyber Passport (${breakdown.totalScore}/100) valid until ${VENDOR_PROFILE.validUntil}.`
      );
      addToast(`${VENDOR_PROFILE.shortName} marked as Accepted for Onboarding by ${inst.name}.`);
    }

    function handleSubmitInfoRequest(instId, note) {
      const inst = institutions.find((i) => i.id === instId);
      if (!inst) return;
      setInstitutions((prev) =>
        prev.map((i) =>
          i.id === instId
            ? Object.assign({}, i, {
                onboardingStatus: 'info_requested',
                decisionDate: '26 Dec 2026',
                decisionNote: note,
              })
            : i
        )
      );
      pushAudit(
        'decision',
        `${inst.reviewerName} (${inst.name})`,
        `Requested additional information from ${VENDOR_PROFILE.shortName}`,
        note
      );
      addToast(`Clarification request sent to ${VENDOR_PROFILE.shortName} and logged.`, 'info');
    }

    function handleAddReviewerNote(instId, noteText) {
      const inst = institutions.find((i) => i.id === instId);
      if (!inst) return;
      pushAudit(
        'decision',
        `${inst.reviewerName} (${inst.name})`,
        `Reviewer note logged by ${inst.name}`,
        noteText
      );
      addToast('Reviewer note added to immutable audit trail.', 'info');
    }

    function handleDownloadSummary() {
      const payload = {
        passportId: VENDOR_PROFILE.passportId,
        vendor: VENDOR_PROFILE.name,
        framework: VENDOR_PROFILE.framework,
        score: `${breakdown.totalScore}/100`,
        validUntil: VENDOR_PROFILE.validUntil,
        lastVerified: lastVerificationTs,
        controls: controls.map((c) => ({
          id: c.id,
          title: c.title,
          status: c.status,
          earned: `${getControlEarnedPoints(c)}/${c.weight}`,
          evidence: c.evidence ? c.evidence.fileName : null,
        })),
        disclaimer: 'Dated assessment — not a security guarantee. Client retains final risk decision.',
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `VendorShield_${VENDOR_PROFILE.passportId}.json`;
      a.click();
      URL.revokeObjectURL(url);
      addToast('Downloaded passport summary brief (JSON).', 'info');
    }

    function handleResetDemo() {
      setControls(cloneControls());
      setInstitutions(cloneInstitutions());
      setAuditLog(cloneAuditLog());
      setSelectedControlId(null);
      setEvidenceModalControlId(null);
      setShareModalOpen(false);
      setSelectedBankInstId('inst-gift-bank');
      setLastVerificationTs('20 Dec 2026, 17:05 IST');
      setViewMode('vendor');
      setActiveTab('assessment');
      setStatusFilter('all');
      addToast('Demo reset to initial state (68 / 100 · MFA Missing).', 'info');
    }

    /* Navigation Definition */
    const vendorNav = [
      { id: 'assessment', label: 'Overview & Controls', icon: 'LayoutDashboard' },
      { id: 'vault', label: 'Evidence Vault', icon: 'FolderLock', badge: controls.filter((c) => c.evidence).length },
      { id: 'sharing', label: 'Shared Access', icon: 'Building2', badge: activeShareCount },
      { id: 'ai', label: 'AI Helper', icon: 'Sparkles', pill: 'Beta' },
      { id: 'audit', label: 'Audit Log', icon: 'History' },
    ];

    const bankNav = [
      { id: 'assessment', label: 'Vendor Passport', icon: 'ShieldCheck' },
      { id: 'vault', label: 'Evidence Review', icon: 'FolderLock', badge: controls.filter((c) => c.evidence).length },
      { id: 'audit', label: 'Consent & Audit', icon: 'History' },
      { id: 'ai', label: 'AI Helper', icon: 'Sparkles', pill: 'Beta' },
    ];

    const navItems = viewMode === 'vendor' ? vendorNav : bankNav;

    const filteredControls = useMemo(() => {
      if (statusFilter === 'all') return controls;
      return controls.filter((c) => c.status === statusFilter);
    }, [controls, statusFilter]);

    const mfaMissing = controls.find((c) => c.id === 'IFSCA-AC-01').status !== 'Evidence Checked';

    return h(
      'div',
      { className: 'min-h-screen flex bg-slate-50 text-slate-900' },
      /* ---------------- LEFT SIDEBAR ---------------- */
      h(
        'aside',
        {
          className:
            'hidden lg:flex w-64 shrink-0 bg-white border-r border-slate-200 flex-col justify-between sticky top-0 h-screen',
        },
        h(
          'div',
          { className: 'p-5 space-y-6' },
          // Brand Logo
          h(
            'div',
            { className: 'flex items-center gap-2.5' },
            h(
              'div',
              {
                className:
                  'w-9 h-9 rounded-xl bg-navy-900 text-white flex items-center justify-center shadow-sm ring-1 ring-slate-900/10',
              },
              h(Icon, { name: 'ShieldCheck', className: 'w-5 h-5 text-emerald-400' })
            ),
            h(
              'div',
              null,
              h(
                'div',
                { className: 'text-[15px] font-bold tracking-tight text-slate-900 leading-none' },
                'VendorShield'
              ),
              h(
                'div',
                { className: 'text-[10px] font-mono uppercase tracking-wider text-slate-400 mt-1' },
                'GIFT IFSC · Cyber Passport'
              )
            )
          ),
          // Mode indicator pill
          h(
            'div',
            {
              className: `rounded-lg px-3 py-2 text-[11px] font-medium flex items-center gap-2 border ${
                viewMode === 'vendor'
                  ? 'bg-slate-50 text-slate-700 border-slate-200'
                  : 'bg-navy-900 text-emerald-300 border-navy-800'
              }`,
            },
            h(Icon, { name: viewMode === 'vendor' ? 'Building2' : 'Landmark', className: 'w-3.5 h-3.5 shrink-0' }),
            h('span', { className: 'truncate' }, viewMode === 'vendor' ? 'Vendor Workspace' : 'Bank / Reviewer Mode')
          ),
          // Nav Links
          h(
            'nav',
            { className: 'space-y-1' },
            navItems.map((item) => {
              const isActive = activeTab === item.id;
              return h(
                'button',
                {
                  key: item.id,
                  onClick: () => setActiveTab(item.id),
                  className: `w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-100 text-slate-900 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`,
                },
                h(
                  'span',
                  { className: 'flex items-center gap-2.5 min-w-0' },
                  h(Icon, { name: item.icon, className: `w-4 h-4 shrink-0 ${isActive ? 'text-slate-900' : 'text-slate-400'}` }),
                  h('span', { className: 'truncate' }, item.label)
                ),
                item.pill
                  ? h(
                      'span',
                      {
                        className:
                          'text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/15',
                      },
                      item.pill
                    )
                  : typeof item.badge === 'number'
                  ? h(
                      'span',
                      {
                        className:
                          'text-[11px] font-mono text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200/80 tabular-nums',
                      },
                      item.badge
                    )
                  : null
              );
            })
          )
        ),
        // Sidebar Footer
        h(
          'div',
          { className: 'p-4 border-t border-slate-100 space-y-3' },
          h(
            'div',
            { className: 'rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1' },
            h(
              'div',
              { className: 'flex items-center gap-1.5 text-[11px] font-semibold text-slate-700' },
              h(Icon, { name: 'Globe', className: 'w-3.5 h-3.5 text-emerald-600' }),
              'IFSCA March 2025'
            ),
            h('p', { className: 'text-[10px] text-slate-500 leading-snug' }, 'Check a vendor once, prove it many times.')
          ),
          h(
            'div',
            { className: 'flex items-center justify-between gap-2 px-1' },
            h(
              'div',
              { className: 'min-w-0' },
              h('div', { className: 'text-xs font-semibold text-slate-900 truncate' }, 'Arjun Mehta'),
              h('div', { className: 'text-[10px] text-slate-500 truncate' }, 'CISO · FinPay Tech')
            ),
            h(
              'button',
              {
                onClick: handleResetDemo,
                title: 'Reset demo to initial 68/100 state',
                className:
                  'p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0',
              },
              h(Icon, { name: 'RotateCcw', className: 'w-3.5 h-3.5' })
            )
          )
        )
      ),
      /* ---------------- MAIN CONTENT ---------------- */
      h(
        'div',
        { className: 'flex-1 flex flex-col min-w-0' },
        /* ---------------- STICKY TOP HEADER ---------------- */
        h(
          'header',
          {
            className:
              'sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3',
          },
          h(
            'div',
            { className: 'max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-3' },
            // Active Company + Score + Expiry
            h(
              'div',
              { className: 'flex items-center gap-3 min-w-0' },
              // Mobile Brand icon
              h(
                'div',
                {
                  className:
                    'lg:hidden w-8 h-8 rounded-lg bg-navy-900 text-emerald-400 flex items-center justify-center shrink-0',
                },
                h(Icon, { name: 'ShieldCheck', className: 'w-4 h-4' })
              ),
              h(
                'div',
                { className: 'min-w-0' },
                h(
                  'div',
                  { className: 'flex flex-wrap items-center gap-2' },
                  h('span', { className: 'text-sm font-bold text-slate-900 truncate' }, VENDOR_PROFILE.name),
                  h(
                    'span',
                    {
                      className: `inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold ring-1 ring-inset tabular-nums ${scoreMeta.tone}`,
                    },
                    `${animatedScore} / 100`
                  )
                ),
                h(
                  'div',
                  { className: 'flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 mt-0.5' },
                  h('span', { className: 'inline-flex items-center gap-1' }, h(Icon, { name: 'Calendar', className: 'w-3 h-3 text-slate-400' }), `Valid until ${VENDOR_PROFILE.validUntil}`),
                  h('span', { className: 'hidden sm:inline text-slate-300' }, '|'),
                  h('span', { className: 'hidden sm:inline font-mono text-slate-400' }, VENDOR_PROFILE.passportId)
                )
              )
            ),
            // Right Controls: Switch View Toggle + Share Passport Button
            h(
              'div',
              { className: 'flex items-center gap-2.5 flex-wrap' },
              // Prominent Switch View Segmented Toggle
              h(
                'div',
                {
                  className: 'inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/80',
                  role: 'tablist',
                  'aria-label': 'Switch View',
                },
                h(
                  'button',
                  {
                    role: 'tab',
                    'aria-selected': viewMode === 'vendor',
                    onClick: () => setViewMode('vendor'),
                    className: `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      viewMode === 'vendor'
                        ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80'
                        : 'text-slate-500 hover:text-slate-800'
                    }`,
                  },
                  h(Icon, { name: 'Building2', className: 'w-3.5 h-3.5' }),
                  'Vendor Portal'
                ),
                h(
                  'button',
                  {
                    role: 'tab',
                    'aria-selected': viewMode === 'bank',
                    onClick: () => {
                      setViewMode('bank');
                      if (activeTab === 'sharing') setActiveTab('assessment');
                    },
                    className: `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      viewMode === 'bank'
                        ? 'bg-navy-900 text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800'
                    }`,
                  },
                  h(Icon, { name: 'Landmark', className: 'w-3.5 h-3.5' }),
                  'Bank / Reviewer View'
                )
              ),
              // Primary Share Passport CTA
              viewMode === 'vendor' &&
                h(
                  'button',
                  {
                    onClick: () => setShareModalOpen(true),
                    className:
                      'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shadow-sm transition-colors',
                  },
                  h(Icon, { name: 'Share2', className: 'w-3.5 h-3.5' }),
                  'Share Passport',
                  activeShareCount > 0 &&
                    h(
                      'span',
                      { className: 'ml-0.5 px-1.5 py-0.5 rounded-full bg-white/15 text-[10px] font-mono tabular-nums leading-none' },
                      activeShareCount
                    )
                )
            )
          ),
          // Mobile Nav Strip
          h(
            'div',
            { className: 'flex lg:hidden items-center gap-1.5 overflow-x-auto pt-2.5 mt-2.5 border-t border-slate-100' },
            navItems.map((item) =>
              h(
                'button',
                {
                  key: item.id,
                  onClick: () => setActiveTab(item.id),
                  className: `px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                    activeTab === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-50'
                  }`,
                },
                item.label
              )
            )
          )
        ),
        /* ---------------- WORKSPACE BODY ---------------- */
        h(
          'main',
          { className: 'flex-1 px-4 sm:px-6 lg:px-8 py-6' },
          h(
            'div',
            { className: 'max-w-[1380px] mx-auto' },
            // Shared Tabs across views
            activeTab === 'ai'
              ? h(AiPolicyMapperTab, {
                  controls,
                  onJumpToControl: (ctrlId) => {
                    setActiveTab('assessment');
                    setSelectedControlId(ctrlId);
                  },
                })
              : activeTab === 'audit'
              ? h(AuditLogTab, { auditLog })
              : activeTab === 'vault'
              ? h(EvidenceVaultTab, {
                  controls,
                  onSelectControl: (id) => setSelectedControlId(id),
                  onOpenEvidenceModal: (ctrl) => setEvidenceModalControlId(ctrl.id),
                })
              : viewMode === 'vendor' && activeTab === 'sharing'
              ? h(SharedAccessTab, {
                  institutions,
                  onToggleShare: handleToggleShare,
                  onChangeExpiry: handleChangeExpiry,
                  onViewAsBank: (instId) => {
                    setSelectedBankInstId(instId);
                    setViewMode('bank');
                    setActiveTab('assessment');
                  },
                })
              : viewMode === 'bank'
              ? h(BankReviewerView, {
                  controls,
                  breakdown,
                  animatedScore,
                  pulseKey: scorePulseKey,
                  institutions,
                  selectedInstId: selectedBankInstId,
                  onSelectInst: setSelectedBankInstId,
                  auditLog,
                  lastVerificationTs,
                  onOpenEvidenceModal: (ctrl) => setEvidenceModalControlId(ctrl.id),
                  onSelectControl: (id) => setSelectedControlId(id),
                  onAcceptOnboarding: handleAcceptOnboarding,
                  onOpenRequestInfo: (inst) => setRequestInfoInst(inst),
                  onSwitchToVendor: () => setViewMode('vendor'),
                  onOpenShareModal: () => setShareModalOpen(true),
                  onDownloadSummary: handleDownloadSummary,
                  onAddReviewerNote: handleAddReviewerNote,
                })
              : /* ---------------- VENDOR PORTAL: OVERVIEW & CONTROLS ---------------- */
                h(
                  'div',
                  { className: 'space-y-6' },
                  // Hero Row: Cyber Passport Card + Explainable Score Breakdown
                  h(
                    'div',
                    { className: 'grid grid-cols-1 xl:grid-cols-12 gap-5' },
                    // Left 5 cols: Cyber Passport Summary Card
                    h(
                      'div',
                      {
                        className:
                          'xl:col-span-5 rounded-xl bg-navy-900 text-white p-6 flex flex-col justify-between shadow-card relative overflow-hidden vs-hero-glow border border-slate-800/80',
                      },
                      h(
                        'div',
                        { className: 'relative z-10' },
                        h(
                          'div',
                          { className: 'flex items-center justify-between gap-2' },
                          h(
                            'span',
                            {
                              className:
                                'inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-emerald-300 bg-white/10 px-2.5 py-1 rounded-full',
                            },
                            h(Icon, { name: 'ShieldCheck', className: 'w-3 h-3' }),
                            'VendorShield Cyber Passport'
                          ),
                          h(
                            'span',
                            { className: 'text-[11px] font-mono text-slate-400' },
                            VENDOR_PROFILE.passportId
                          )
                        ),
                        h(
                          'div',
                          { className: 'mt-5' },
                          h('h1', { className: 'text-2xl font-bold tracking-tight text-white' }, VENDOR_PROFILE.name),
                          h('p', { className: 'text-xs text-slate-300 mt-1' }, VENDOR_PROFILE.category),
                          h('p', { className: 'text-[11px] text-slate-400 mt-0.5' }, `${VENDOR_PROFILE.location} · ${VENDOR_PROFILE.employees}`)
                        ),
                        h(
                          'div',
                          { className: 'mt-5 grid grid-cols-2 gap-3 pt-4 border-t border-white/10 text-xs' },
                          h(
                            'div',
                            null,
                            h('div', { className: 'text-[10px] uppercase tracking-wider text-slate-400' }, 'Primary Framework'),
                            h('div', { className: 'font-medium text-white mt-0.5' }, 'IFSCA Cyber (Mar 2025)')
                          ),
                          h(
                            'div',
                            null,
                            h('div', { className: 'text-[10px] uppercase tracking-wider text-slate-400' }, 'Passport Validity'),
                            h('div', { className: 'font-mono font-medium text-emerald-300 mt-0.5' }, VENDOR_PROFILE.validUntil)
                          ),
                          h(
                            'div',
                            null,
                            h('div', { className: 'text-[10px] uppercase tracking-wider text-slate-400' }, 'Data Residency'),
                            h('div', { className: 'font-medium text-slate-200 mt-0.5' }, 'India (ap-south-1/2)')
                          ),
                          h(
                            'div',
                            null,
                            h('div', { className: 'text-[10px] uppercase tracking-wider text-slate-400' }, 'Institutions Shared'),
                            h('div', { className: 'font-mono font-medium text-white mt-0.5' }, `${activeShareCount} of ${institutions.length} IFSC entities`)
                          )
                        )
                      ),
                      h(
                        'div',
                        { className: 'relative z-10 mt-5 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2' },
                        h(
                          'span',
                          { className: 'text-[11px] italic text-slate-300' },
                          '“Check a vendor once, prove it many times.”'
                        ),
                        h(
                          'button',
                          {
                            onClick: () => setShareModalOpen(true),
                            className:
                              'inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200 transition-colors',
                          },
                          'Manage Sharing',
                          h(Icon, { name: 'ArrowRight', className: 'w-3.5 h-3.5' })
                        )
                      )
                    ),
                    // Right 7 cols: Explainable Score Breakdown
                    h('div', { className: 'xl:col-span-7' }, h(ScoreBreakdownCard, { breakdown, animatedScore, pulseKey: scorePulseKey }))
                  ),
                  // Compact 3-Step Interactive Demo Checklist
                  h(
                    'div',
                    {
                      className:
                        'no-print rounded-xl bg-white border border-slate-200/90 shadow-card px-4 py-3 flex flex-wrap items-center justify-between gap-3',
                    },
                    h(
                      'div',
                      { className: 'flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500' },
                      h(Icon, { name: 'Activity', className: 'w-3.5 h-3.5 text-emerald-600' }),
                      'Live Demo Checklist'
                    ),
                    h(
                      'div',
                      { className: 'flex flex-wrap items-center gap-4 text-xs' },
                      [
                        {
                          label: '1. Verify MFA (+20 pts)',
                          done: !mfaMissing,
                          onClick: () => setSelectedControlId('IFSCA-AC-01'),
                        },
                        {
                          label: '2. Share with GIFT Bank',
                          done: institutions.some((i) => i.id === 'inst-gift-bank' && i.shared),
                          onClick: () => setShareModalOpen(true),
                        },
                        {
                          label: '3. Open Bank / Reviewer View',
                          done: viewMode === 'bank',
                          onClick: () => setViewMode('bank'),
                        },
                      ].map((step) =>
                        h(
                          'button',
                          {
                            key: step.label,
                            type: 'button',
                            onClick: step.onClick,
                            className: `inline-flex items-center gap-1.5 font-medium transition-colors ${
                              step.done ? 'text-emerald-700' : 'text-slate-700 hover:text-indigo-700'
                            }`,
                          },
                          h(
                            'span',
                            {
                              className: `w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] ${
                                step.done
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 text-slate-500 ring-1 ring-slate-200'
                              }`,
                            },
                            step.done ? h(Icon, { name: 'Check', className: 'w-2.5 h-2.5' }) : ''
                          ),
                          h('span', { className: step.done ? 'line-through decoration-emerald-400/70' : '' }, step.label)
                        )
                      )
                    )
                  ),
                  // Subtle Action Cue for the <60s Demo
                  mfaMissing
                    ? h(
                        'div',
                        {
                          className:
                            'rounded-xl bg-rose-50/70 border border-rose-200/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                        },
                        h(
                          'div',
                          { className: 'flex items-center gap-3' },
                          h('span', { className: 'w-2.5 h-2.5 rounded-full bg-rose-500 vs-pulse-dot shrink-0' }),
                          h(
                            'div',
                            { className: 'text-xs text-rose-900' },
                            h('span', { className: 'font-semibold' }, '1 Missing Control Blocking IFSC Readiness: '),
                            'Upload and verify ',
                            h('span', { className: 'font-semibold underline decoration-rose-400/70' }, 'Multi-Factor Authentication (MFA)'),
                            ' to jump from ',
                            h('span', { className: 'font-mono font-semibold' }, '68/100 → 88/100'),
                            '.'
                          )
                        ),
                        h(
                          'button',
                          {
                            onClick: () => setSelectedControlId('IFSCA-AC-01'),
                            className:
                              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 shadow-sm shrink-0 transition-colors',
                          },
                          'Verify MFA (+20 pts)',
                          h(Icon, { name: 'ArrowRight', className: 'w-3.5 h-3.5' })
                        )
                      )
                    : h(
                        'div',
                        {
                          className:
                            'rounded-xl bg-emerald-50/80 border border-emerald-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                        },
                        h(
                          'div',
                          { className: 'flex items-center gap-2.5 text-xs text-emerald-900' },
                          h(Icon, { name: 'ShieldCheck', className: 'w-4 h-4 text-emerald-600 shrink-0' }),
                          h(
                            'span',
                            null,
                            h('strong', { className: 'font-semibold' }, 'MFA Verified · Passport is IFSC Ready! '),
                            `Next step: share with GIFT IFSC Global Bank and toggle to Bank / Reviewer View.`
                          )
                        ),
                        h(
                          'div',
                          { className: 'flex items-center gap-2 shrink-0' },
                          h(
                            'button',
                            {
                              onClick: () => setShareModalOpen(true),
                              className:
                                'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-xs font-semibold hover:bg-emerald-50',
                            },
                            'Share Passport'
                          ),
                          h(
                            'button',
                            {
                              onClick: () => setViewMode('bank'),
                              className:
                                'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800',
                            },
                            'Open Bank View',
                            h(Icon, { name: 'ArrowRight', className: 'w-3.5 h-3.5' })
                          )
                        )
                      ),
                  // Interactive Controls Assessment Table
                  h(
                    'section',
                    { className: 'bg-white rounded-xl border border-slate-200/90 shadow-card overflow-hidden' },
                    h(
                      'div',
                      { className: 'px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3' },
                      h(
                        'div',
                        null,
                        h(
                          'div',
                          { className: 'flex items-center gap-2' },
                          h('h2', { className: 'text-sm font-semibold text-slate-900' }, 'IFSCA Cyber Guidelines (March 2025) Controls'),
                          h(
                            'span',
                            {
                              className:
                                'text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/15',
                            },
                            'Future RBI Aligned'
                          )
                        ),
                        h('p', { className: 'text-xs text-slate-500 mt-0.5' }, 'Click any control row to inspect requirements, upload PDF evidence, and simulate reviewer verification.')
                      ),
                      // Status Filter Pills
                      h(
                        'div',
                        { className: 'flex flex-wrap items-center gap-1.5' },
                        [
                          { id: 'all', label: `All (${controls.length})` },
                          { id: 'Evidence Checked', label: `Checked (${breakdown.checkedCount})` },
                          { id: 'Self-Declared', label: `Self-Declared (${breakdown.selfDeclaredCount})` },
                          { id: 'Missing', label: `Missing (${breakdown.missingCount})` },
                        ].map((f) =>
                          h(
                            'button',
                            {
                              key: f.id,
                              onClick: () => setStatusFilter(f.id),
                              className: `px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                                statusFilter === f.id
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/70'
                              }`,
                            },
                            f.label
                          )
                        )
                      )
                    ),
                    h(
                      'div',
                      { className: 'overflow-x-auto' },
                      h(
                        'table',
                        { className: 'w-full text-left border-collapse' },
                        h(
                          'thead',
                          { className: 'bg-slate-50/80 border-b border-slate-200' },
                          h(
                            'tr',
                            { className: 'text-[11px] font-semibold uppercase tracking-wider text-slate-500' },
                            h('th', { className: 'px-5 py-3' }, 'Control & IFSCA Clause'),
                            h('th', { className: 'px-4 py-3 hidden md:table-cell' }, 'RBI Mapping'),
                            h('th', { className: 'px-4 py-3' }, 'Status'),
                            h('th', { className: 'px-4 py-3 hidden sm:table-cell' }, 'Evidence'),
                            h('th', { className: 'px-5 py-3 text-right' }, 'Points'),
                            h('th', { className: 'px-3 py-3 w-8' }, '')
                          )
                        ),
                        h(
                          'tbody',
                          { className: 'divide-y divide-slate-100' },
                          filteredControls.map((ctrl) => {
                            const earned = getControlEarnedPoints(ctrl);
                            const isFlash = flashRowId === ctrl.id;
                            const isSpotlight = ctrl.id === 'IFSCA-AC-01' && ctrl.status !== 'Evidence Checked';
                            return h(
                              'tr',
                              {
                                key: ctrl.id,
                                onClick: () => setSelectedControlId(ctrl.id),
                                className: `cursor-pointer transition-colors group ${
                                  isFlash
                                    ? 'vs-row-flash'
                                    : isSpotlight
                                    ? 'bg-rose-50/30 hover:bg-rose-50/60'
                                    : 'hover:bg-slate-50/90'
                                }`,
                              },
                              h(
                                'td',
                                { className: 'px-5 py-4' },
                                h(
                                  'div',
                                  { className: 'flex items-center gap-2' },
                                  h('span', { className: 'font-mono text-[11px] font-semibold text-slate-500' }, ctrl.id),
                                  isSpotlight &&
                                    h(
                                      'span',
                                      {
                                        className:
                                          'text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-rose-100 text-rose-700',
                                      },
                                      'Action required'
                                    )
                                ),
                                h('div', { className: 'text-sm font-semibold text-slate-900 mt-0.5 group-hover:text-indigo-700 transition-colors' }, ctrl.title),
                                h('div', { className: 'text-xs text-slate-500 mt-0.5' }, ctrl.ifscaClause)
                              ),
                              h(
                                'td',
                                { className: 'px-4 py-4 hidden md:table-cell' },
                                h(
                                  'span',
                                  {
                                    className:
                                      'inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50/70 text-indigo-700 border border-indigo-200/60 whitespace-nowrap',
                                  },
                                  ctrl.rbiTag
                                )
                              ),
                              h(
                                'td',
                                { className: 'px-4 py-4' },
                                h(StatusBadge, { status: ctrl.status, reviewStage: ctrl.reviewStage })
                              ),
                              h(
                                'td',
                                { className: 'px-4 py-4 hidden sm:table-cell' },
                                ctrl.evidence
                                  ? h(
                                      'div',
                                      { className: 'flex items-center gap-1.5 text-xs font-mono text-slate-700 max-w-[210px]' },
                                      h(Icon, { name: 'FileCheck', className: 'w-3.5 h-3.5 text-emerald-600 shrink-0' }),
                                      h('span', { className: 'truncate' }, ctrl.evidence.fileName)
                                    )
                                  : h(
                                      'span',
                                      { className: 'text-xs text-slate-400 inline-flex items-center gap-1' },
                                      h(Icon, { name: 'UploadCloud', className: 'w-3.5 h-3.5' }),
                                      'Upload PDF'
                                    )
                              ),
                              h(
                                'td',
                                { className: 'px-5 py-4 text-right font-mono tabular-nums whitespace-nowrap' },
                                h('span', { className: `text-sm font-bold ${earned === ctrl.weight ? 'text-emerald-700' : earned === 0 ? 'text-rose-600' : 'text-amber-700'}` }, earned),
                                h('span', { className: 'text-xs text-slate-400' }, ` / ${ctrl.weight}`)
                              ),
                              h(
                                'td',
                                { className: 'px-3 py-4 text-right' },
                                h(Icon, { name: 'ChevronRight', className: 'w-4 h-4 text-slate-300 group-hover:text-slate-600 inline-block transition-colors' })
                              )
                            );
                          })
                        )
                      )
                    )
                  )
                )
          )
        )
      ),
      /* ---------------- OVERLAYS & MODALS ---------------- */
      h(ControlDrawer, {
        control: selectedControl,
        isBankView: viewMode === 'bank',
        onClose: () => setSelectedControlId(null),
        onAttachMock: handleAttachMock,
        onAttachCustomFile: handleAttachCustomFile,
        onRemoveEvidence: handleRemoveEvidence,
        onSubmitForReview: handleSubmitForReview,
        onApproveAsReviewer: handleApproveAsReviewer,
        onReturnControl: handleReturnControl,
        onOpenEvidenceModal: (ctrl) => setEvidenceModalControlId(ctrl.id),
      }),
      h(EvidenceViewerModal, {
        control: evidenceModalControl,
        onClose: () => setEvidenceModalControlId(null),
      }),
      h(SharePassportModal, {
        open: shareModalOpen,
        onClose: () => setShareModalOpen(false),
        institutions,
        onToggleShare: handleToggleShare,
        onChangeExpiry: handleChangeExpiry,
        score: breakdown.totalScore,
      }),
      h(RequestInfoModal, {
        open: !!requestInfoInst,
        institution: requestInfoInst,
        onClose: () => setRequestInfoInst(null),
        onSubmit: handleSubmitInfoRequest,
      }),
      h(ToastStack, {
        toasts,
        onDismiss: (id) => setToasts((prev) => prev.filter((t) => t.id !== id)),
      })
    );
  }

  window.VS_APP_RENDER = function () {
    return h(VendorShieldApp);
  };
})();
