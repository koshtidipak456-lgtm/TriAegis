/* Re-exports the exact VendorShield dataset & deterministic rules as ES modules for Vite */
import '../data-bridge.js';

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

export {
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
