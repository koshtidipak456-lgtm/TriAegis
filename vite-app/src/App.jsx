import React, { useEffect, useState } from 'react';
import * as LucideIcons from 'lucide-react';
import './runtime/icons-bridge.js';
import './data-bridge.js';
import './runtime/app-runtime.js';

/**
 * VendorShield Vite + React Entry Shell
 * Uses real `lucide-react`, Tailwind CSS, and React 18 ES modules.
 * See `src/data/vendorshieldData.js` for the 8 IFSCA/RBI controls and scoring rules.
 */
export default function App() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    window.VS_LUCIDE = LucideIcons;
    setMounted(true);
  }, []);

  if (!mounted) return null;
  return window.VS_APP_RENDER ? window.VS_APP_RENDER() : null;
}
