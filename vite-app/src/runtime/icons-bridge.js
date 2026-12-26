import React from 'react';
import * as LucideIcons from 'lucide-react';

window.React = React;
window.VS_Icon = function Icon({ name, className = 'w-4 h-4', strokeWidth = 1.85 }) {
  const Cmp = LucideIcons[name] || LucideIcons.Info;
  return React.createElement(Cmp, { className, strokeWidth, 'aria-hidden': 'true' });
};
