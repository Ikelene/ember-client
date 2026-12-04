import { SITE_ACCENT, SITE_ACCENT_AT } from './compat.js';
import { syncAccentInk } from './accentInk.js';
// Site-wide accent color. Defaults to white (Nookara's own pages stay purple); when the current
// user has a saved Accent Color (profile.color), that becomes --accent
// everywhere instead - nav, links, buttons, all of it, since the whole app
// already themes off these two CSS custom properties.
const DEFAULT_ACCENT = '#ffffff';

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return null;
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

// White is what an account has before anyone picks a colour, so it means "not set"
// (the plain-HTML pages then use their own default, not white).
function isWhite(color) {
  return /^#?(fff|ffffff)$/i.test(String(color || '').trim());
}

export function applyAccentColor(color) {
  const hex = hexToRgb(color) && !isWhite(color) ? color : DEFAULT_ACCENT;
  const [r, g, b] = hexToRgb(hex);
  const root = document.documentElement.style;
  root.setProperty('--accent', hex);
  root.setProperty('--accent-dim', `rgba(${r}, ${g}, ${b}, .12)`);
  root.setProperty('--purple', hex);
  root.setProperty('--purple-dim', `rgba(${r}, ${g}, ${b}, .12)`);
  syncAccentInk();
  // the plain-HTML pages (/assets/js/accent.js) read this, so they're in the same colour straight away
  try {
    if (hex === DEFAULT_ACCENT) localStorage.removeItem(SITE_ACCENT);
    else localStorage.setItem(SITE_ACCENT, hex);
    localStorage.setItem(SITE_ACCENT_AT, String(Date.now()));
  } catch { /* private mode */ }
}
