# VendorShield — Vite + React + Tailwind Project

Ready-to-run standard **Vite + React 18 + Tailwind CSS + `lucide-react`** workspace mirroring the zero-build offline prototype in the parent directory.

## Run Locally (Once Node.js 18+ is Installed)

```bash
cd vite-app
npm install
npm run dev
```

## Build for Production

```bash
npm run build
npm run preview
```

## Structure

- `package.json` — React 18, Vite 6, Tailwind CSS 3.4, `lucide-react`
- `tailwind.config.js` / `postcss.config.js` / `vite.config.js`
- `src/main.jsx` — React root mount
- `src/App.jsx` — Main application wrapper
- `src/index.css` — Tailwind directives + custom VendorShield animations & `@media print` brief styles
- `src/data/vendorshieldData.js` — 8 **IFSCA Cyber Guidelines (March 2025)** controls (`68 → 88 / 100`), sub-processors, mock institutions, audit log, and AI Policy Mapper engine
