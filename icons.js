/* Exact Lucide-style SVG icons rendered via React.createElement (zero CDN failure risk) */
(function () {
  const h = React.createElement;

  const ICON_PATHS = {
    Shield: [
      ['path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' }],
    ],
    ShieldCheck: [
      ['path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' }],
      ['path', { d: 'm9 12 2 2 4-4' }],
    ],
    ShieldAlert: [
      ['path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' }],
      ['path', { d: 'M12 8v4' }],
      ['path', { d: 'M12 16h.01' }],
    ],
    FileText: [
      ['path', { d: 'M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z' }],
      ['polyline', { points: '14 2 14 8 20 8' }],
      ['line', { x1: '16', y1: '13', x2: '8', y2: '13' }],
      ['line', { x1: '16', y1: '17', x2: '8', y2: '17' }],
      ['line', { x1: '10', y1: '9', x2: '8', y2: '9' }],
    ],
    FileCheck: [
      ['path', { d: 'M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z' }],
      ['polyline', { points: '14 2 14 8 20 8' }],
      ['path', { d: 'm9 15 2 2 4-4' }],
    ],
    AlertTriangle: [
      ['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z' }],
      ['path', { d: 'M12 9v4' }],
      ['path', { d: 'M12 17h.01' }],
    ],
    AlertCircle: [
      ['circle', { cx: '12', cy: '12', r: '10' }],
      ['line', { x1: '12', y1: '8', x2: '12', y2: '12' }],
      ['line', { x1: '12', y1: '16', x2: '12.01', y2: '16' }],
    ],
    CheckCircle: [
      ['path', { d: 'M22 11.08V12a10 10 0 1 1-5.93-9.14' }],
      ['polyline', { points: '22 4 12 14.01 9 11.01' }],
    ],
    Check: [
      ['polyline', { points: '20 6 9 17 4 12' }],
    ],
    Clock: [
      ['circle', { cx: '12', cy: '12', r: '10' }],
      ['polyline', { points: '12 6 12 12 16 14' }],
    ],
    UploadCloud: [
      ['path', { d: 'M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242' }],
      ['path', { d: 'M12 12v9' }],
      ['path', { d: 'm16 16-4-4-4 4' }],
    ],
    Share2: [
      ['circle', { cx: '18', cy: '5', r: '3' }],
      ['circle', { cx: '6', cy: '12', r: '3' }],
      ['circle', { cx: '18', cy: '19', r: '3' }],
      ['line', { x1: '8.59', y1: '13.51', x2: '15.42', y2: '17.49' }],
      ['line', { x1: '15.41', y1: '6.51', x2: '8.59', y2: '10.49' }],
    ],
    Building2: [
      ['path', { d: 'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z' }],
      ['path', { d: 'M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2' }],
      ['path', { d: 'M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2' }],
      ['path', { d: 'M10 6h4' }],
      ['path', { d: 'M10 10h4' }],
      ['path', { d: 'M10 14h4' }],
      ['path', { d: 'M10 18h4' }],
    ],
    Landmark: [
      ['line', { x1: '3', y1: '22', x2: '21', y2: '22' }],
      ['line', { x1: '6', y1: '18', x2: '6', y2: '11' }],
      ['line', { x1: '10', y1: '18', x2: '10', y2: '11' }],
      ['line', { x1: '14', y1: '18', x2: '14', y2: '11' }],
      ['line', { x1: '18', y1: '18', x2: '18', y2: '11' }],
      ['polygon', { points: '12 2 20 7 4 7' }],
    ],
    LayoutDashboard: [
      ['rect', { width: '7', height: '9', x: '3', y: '3', rx: '1' }],
      ['rect', { width: '7', height: '5', x: '14', y: '3', rx: '1' }],
      ['rect', { width: '7', height: '9', x: '14', y: '12', rx: '1' }],
      ['rect', { width: '7', height: '5', x: '3', y: '16', rx: '1' }],
    ],
    FolderLock: [
      ['rect', { width: '8', height: '5', x: '14', y: '17', rx: '1' }],
      ['path', { d: 'M10 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v2.5' }],
      ['path', { d: 'M20 17v-2a2 2 0 1 0-4 0v2' }],
    ],
    History: [
      ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }],
      ['path', { d: 'M3 3v5h5' }],
      ['path', { d: 'M12 7v5l4 2' }],
    ],
    Sparkles: [
      ['path', { d: 'm12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z' }],
      ['path', { d: 'M5 3v4' }],
      ['path', { d: 'M19 17v4' }],
      ['path', { d: 'M3 5h4' }],
      ['path', { d: 'M17 19h4' }],
    ],
    Lock: [
      ['rect', { width: '18', height: '11', x: '3', y: '11', rx: '2', ry: '2' }],
      ['path', { d: 'M7 11V7a5 5 0 0 1 10 0v4' }],
    ],
    Unlock: [
      ['rect', { width: '18', height: '11', x: '3', y: '11', rx: '2', ry: '2' }],
      ['path', { d: 'M7 11V7a5 5 0 0 1 9.9-1' }],
    ],
    X: [
      ['path', { d: 'M18 6 6 18' }],
      ['path', { d: 'm6 6 12 12' }],
    ],
    ChevronRight: [
      ['path', { d: 'm9 18 6-6-6-6' }],
    ],
    ArrowRight: [
      ['path', { d: 'M5 12h14' }],
      ['path', { d: 'm12 5 7 7-7 7' }],
    ],
    ArrowUpRight: [
      ['path', { d: 'M7 7h10v10' }],
      ['path', { d: 'M7 17 17 7' }],
    ],
    Eye: [
      ['path', { d: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z' }],
      ['circle', { cx: '12', cy: '12', r: '3' }],
    ],
    Download: [
      ['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
      ['polyline', { points: '7 10 12 15 17 10' }],
      ['line', { x1: '12', y1: '15', x2: '12', y2: '3' }],
    ],
    ExternalLink: [
      ['path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }],
      ['polyline', { points: '15 3 21 3 21 9' }],
      ['line', { x1: '10', y1: '14', x2: '21', y2: '3' }],
    ],
    Info: [
      ['circle', { cx: '12', cy: '12', r: '10' }],
      ['path', { d: 'M12 16v-4' }],
      ['path', { d: 'M12 8h.01' }],
    ],
    Calendar: [
      ['rect', { width: '18', height: '18', x: '3', y: '4', rx: '2', ry: '2' }],
      ['line', { x1: '16', y1: '2', x2: '16', y2: '6' }],
      ['line', { x1: '8', y1: '2', x2: '8', y2: '6' }],
      ['line', { x1: '3', y1: '10', x2: '21', y2: '10' }],
    ],
    RotateCcw: [
      ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }],
      ['path', { d: 'M3 3v5h5' }],
    ],
    Search: [
      ['circle', { cx: '11', cy: '11', r: '8' }],
      ['path', { d: 'm21 21-4.3-4.3' }],
    ],
    Paperclip: [
      ['path', { d: 'm21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48' }],
    ],
    Fingerprint: [
      ['path', { d: 'M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4' }],
      ['path', { d: 'M14 13.12c0 2.38 0 6.38-1 8.88' }],
      ['path', { d: 'M17.29 21.02c.12-.6.43-2.3.5-3.02' }],
      ['path', { d: 'M2 12a10 10 0 0 1 18-6' }],
      ['path', { d: 'M2 16h.01' }],
      ['path', { d: 'M21.8 16c.2-2 .131-5.354 0-6' }],
      ['path', { d: 'M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2' }],
      ['path', { d: 'M8.65 22c.21-.66.45-1.32.57-2' }],
      ['path', { d: 'M9 6.8a6 6 0 0 1 9 5.2v2' }],
    ],
    MessageSquare: [
      ['path', { d: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' }],
    ],
    CheckCheck: [
      ['path', { d: 'M18 6 7 17l-5-5' }],
      ['path', { d: 'm22 10-7.5 7.5L13 16' }],
    ],
    Users: [
      ['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }],
      ['circle', { cx: '9', cy: '7', r: '4' }],
      ['path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87' }],
      ['path', { d: 'M16 3.13a4 4 0 0 1 0 7.75' }],
    ],
    KeyRound: [
      ['path', { d: 'M2 18v3c0 .6.4 1 1 1h4v-3h3v-3h2l1.4-1.4a6.5 6.5 0 1 0-4-4Z' }],
      ['circle', { cx: '16.5', cy: '7.5', r: '.5', fill: 'currentColor' }],
    ],
    Globe: [
      ['circle', { cx: '12', cy: '12', r: '10' }],
      ['path', { d: 'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20' }],
      ['path', { d: 'M2 12h20' }],
    ],
    Trash2: [
      ['path', { d: 'M3 6h18' }],
      ['path', { d: 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6' }],
      ['path', { d: 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2' }],
    ],
    Server: [
      ['rect', { width: '20', height: '8', x: '2', y: '2', rx: '2', ry: '2' }],
      ['rect', { width: '20', height: '8', x: '2', y: '14', rx: '2', ry: '2' }],
      ['line', { x1: '6', y1: '6', x2: '6.01', y2: '6' }],
      ['line', { x1: '6', y1: '18', x2: '6.01', y2: '18' }],
    ],
    Layers: [
      ['polygon', { points: '12 2 2 7 12 12 22 7 12 2' }],
      ['polyline', { points: '2 17 12 22 22 17' }],
      ['polyline', { points: '2 12 12 17 22 12' }],
    ],
    Printer: [
      ['polyline', { points: '6 9 6 2 18 2 18 9' }],
      ['path', { d: 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2' }],
      ['rect', { width: '12', height: '8', x: '6', y: '14' }],
    ],
    Activity: [
      ['path', { d: 'M22 12h-4l-3 9L9 3l-3 9H2' }],
    ],
    Plus: [
      ['line', { x1: '12', y1: '5', x2: '12', y2: '19' }],
      ['line', { x1: '5', y1: '12', x2: '19', y2: '12' }],
    ],
    LogOut: [
      ['path', { d: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }],
      ['polyline', { points: '16 17 21 12 16 7' }],
      ['line', { x1: '21', y1: '12', x2: '9', y2: '12' }],
    ],
    Bell: [
      ['path', { d: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9' }],
      ['path', { d: 'M10.3 21a1.94 1.94 0 0 0 3.4 0' }],
    ],
    UserCheck: [
      ['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }],
      ['circle', { cx: '9', cy: '7', r: '4' }],
      ['polyline', { points: '16 11 18 13 22 9' }],
    ],
    Ban: [
      ['circle', { cx: '12', cy: '12', r: '10' }],
      ['line', { x1: '4.93', y1: '4.93', x2: '19.07', y2: '19.07' }],
    ],
    RefreshCw: [
      ['path', { d: 'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8' }],
      ['path', { d: 'M21 3v5h-5' }],
      ['path', { d: 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16' }],
      ['path', { d: 'M8 16H3v5' }],
    ],
    Send: [
      ['line', { x1: '22', y1: '2', x2: '11', y2: '13' }],
      ['polygon', { points: '22 2 15 22 11 13 2 9 22 2' }],
    ],
    Radio: [
      ['path', { d: 'M4.9 19.1C1 15.2 1 8.8 4.9 4.9' }],
      ['path', { d: 'M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5' }],
      ['circle', { cx: '12', cy: '12', r: '2' }],
      ['path', { d: 'M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5' }],
      ['path', { d: 'M19.1 4.9C23 8.8 23 15.1 19.1 19' }],
    ],
    BarChart3: [
      ['path', { d: 'M3 3v18h18' }],
      ['path', { d: 'M18 17V9' }],
      ['path', { d: 'M13 17V5' }],
      ['path', { d: 'M8 17v-3' }],
    ],
    FileLock2: [
      ['path', { d: 'M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v1' }],
      ['path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' }],
      ['rect', { width: '8', height: '5', x: '2', y: '13', rx: '1' }],
      ['path', { d: 'M8 13v-2a2 2 0 1 0-4 0v2' }],
    ],
    Settings: [
      ['circle', { cx: '12', cy: '12', r: '3' }],
      ['path', { d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z' }],
    ],
    Menu: [
      ['line', { x1: '4', y1: '12', x2: '20', y2: '12' }],
      ['line', { x1: '4', y1: '6', x2: '20', y2: '6' }],
      ['line', { x1: '4', y1: '18', x2: '20', y2: '18' }],
    ],
    ChevronDown: [
      ['polyline', { points: '6 9 12 15 18 9' }],
    ],
    ChevronLeft: [
      ['polyline', { points: '15 18 9 12 15 6' }],
    ],
    ChevronRight: [
      ['polyline', { points: '9 18 15 12 9 6' }],
    ],
    ArrowRight: [
      ['line', { x1: '5', y1: '12', x2: '19', y2: '12' }],
      ['polyline', { points: '12 5 19 12 12 19' }],
    ],
    User: [
      ['path', { d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' }],
      ['circle', { cx: '12', cy: '7', r: '4' }],
    ],
  };

  function Icon({ name, className = 'w-4 h-4', strokeWidth = 1.85 }) {
    const shapes = ICON_PATHS[name] || ICON_PATHS.Info;
    return h(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className,
        'aria-hidden': 'true',
      },
      shapes.map(([tag, attrs], i) => h(tag, Object.assign({ key: i }, attrs)))
    );
  }

  function TriAegisLogo({ size = 38 }) {
    return h(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        viewBox: '0 0 36 36',
        width: size,
        height: size,
        className: 'shrink-0',
        'aria-label': 'TriAegis Three-Sided Shield Logo',
      },
      h('rect', { width: 36, height: 36, rx: 9, fill: '#070B14', stroke: 'rgba(34, 211, 238, 0.45)', strokeWidth: 1.2 }),
      h('path', { d: 'M18 5.5L8 10l10 7.5V5.5z', fill: '#22D3EE', fillOpacity: 0.88 }),
      h('path', { d: 'M18 5.5L28 10l-10 7.5V5.5z', fill: '#818CF8', fillOpacity: 0.88 }),
      h('path', { d: 'M8 10v7.8c0 6.4 4.2 11.2 10 13 5.8-1.8 10-6.6 10-13V10l-10 7.5L8 10z', fill: '#34D399', fillOpacity: 0.85 }),
      h('path', { d: 'M18 5.5L28 10v7.8c0 6.4-4.2 11.2-10 13-5.8-1.8-10-6.6-10-13V10L18 5.5z', fill: 'none', stroke: '#F1F5F9', strokeOpacity: 0.85, strokeWidth: 1.25, strokeLinejoin: 'round' })
    );
  }

  window.VS_Icon = Icon;
  window.TriAegisLogo = TriAegisLogo;
})();
