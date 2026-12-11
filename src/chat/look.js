// Appearance settings for the Modern look (Theme + Text & layout pages), kept per device in localStorage 'bf_look'.
// applyLook() writes them onto <html> (CSS variables + a few classes) while Modern is on, and clears them in Classic, which
// always looks exactly as it did. A few behaviour settings (blocked messages, client icons) apply in both looks.
import { syncAccentInk } from '../accentInk.js';
import { THEME_KEYS } from './themeShare.js';
const KEY = 'bf_look';
const BG_KEY = 'bf_look_bg';     // background image (data URL), kept apart because it's big
const FONT_KEY = 'bf_look_font'; // a custom .ttf (data URL)

export const THEMES = {
  dark: { name: 'Dark', app: '#08080a', side: '#0e0e10', main: '#111113', raised: '#19191c', hover: '#18181b', on: '#212125', text: '#e2e2e6' },
  midnight: { name: 'Midnight', app: '#060912', side: '#0c1120', main: '#101629', raised: '#172036', hover: '#1a2440', on: '#24304f', text: '#e3e8f5', accent: '#7aa2ff' },
  dim: { name: 'Dim', app: '#1a1a1f', side: '#222228', main: '#28282f', raised: '#313139', hover: '#33333b', on: '#3d3d47', text: '#ececf1', accent: '#f0a37a' },
  amoled: { name: 'AMOLED', app: '#000000', side: '#000000', main: '#050505', raised: '#111111', hover: '#141414', on: '#1f1f1f', text: '#f2f2f2', accent: '#b6f36a' },
  ocean: { name: 'Ocean', app: '#04131a', side: '#081d26', main: '#0b2530', raised: '#11313e', hover: '#133744', on: '#1b4555', text: '#e0f4f8', accent: '#3fd0e0' },
  forest: { name: 'Forest', app: '#07120b', side: '#0d1b12', main: '#112217', raised: '#182d1f', hover: '#1b3223', on: '#244030', text: '#e4f2e8', accent: '#7bd88f' },
  dracula: { name: 'Dracula', app: '#191a21', side: '#21222c', main: '#282a36', raised: '#313343', hover: '#343746', on: '#44475a', text: '#f8f8f2', accent: '#bd93f9' },
  nord: { name: 'Nord', app: '#242933', side: '#2b313c', main: '#2e3440', raised: '#3b4252', hover: '#3d4454', on: '#4c566a', text: '#eceff4', accent: '#88c0d0' },
  rose: { name: 'Rosé', app: '#150b10', side: '#1d1017', main: '#23131c', raised: '#2e1925', hover: '#321b28', on: '#432435', text: '#f6e6ee', accent: '#f39ac7' },
  mocha: { name: 'Mocha', app: '#11111b', side: '#181825', main: '#1e1e2e', raised: '#28283b', hover: '#2b2b3f', on: '#36364d', text: '#cdd6f4', accent: '#cba6f7' },
  sunset: { name: 'Sunset', app: '#160c0a', side: '#1f110e', main: '#261612', raised: '#331e18', hover: '#38211a', on: '#4a2c22', text: '#f8e7df', accent: '#ff9966' },
  // light themes (html.vc-light: modern.css light tokens + the generated light.css)
  light: { name: 'Light', light: true, app: '#e4e4ea', side: '#f0f0f4', main: '#ffffff', raised: '#f3f3f6', hover: '#eaeaef', on: '#dedee6', text: '#1d1d23', accent: '#c94f8a' },
  paper: { name: 'Paper', light: true, app: '#e9e3d8', side: '#f3eee5', main: '#fbf8f2', raised: '#f1ebe0', hover: '#ebe4d8', on: '#e1d8c9', text: '#2b241c', accent: '#b5562b' },
  frost: { name: 'Frost', light: true, app: '#dde6ee', side: '#eaf0f5', main: '#f8fbfd', raised: '#edf2f7', hover: '#e4ebf2', on: '#d6e0ea', text: '#17212b', accent: '#2f6fd1' },
};
export const RADIUS = { none: 0, small: 0.5, medium: 1, large: 1.6 };
export const FONTS = {
  // self-hosted in chat/fonts (OFL); weight: the normal text's weight, for fonts that read best a little lighter
  manrope: { name: 'Manrope', sub: 'Ember default', stack: "'Ember Manrope', Manrope, system-ui, sans-serif" },
  outfit: { name: 'Outfit', sub: 'Round and light', stack: "'Ember Outfit', Outfit, system-ui, sans-serif", weight: 350 },
  nunito: { name: 'Nunito Sans', sub: 'Soft, rounded ends', stack: "'Ember Nunito Sans', 'Nunito Sans', system-ui, sans-serif" },
  roboto: { name: 'Roboto', sub: 'The old default', stack: "'Ember Roboto', Roboto, system-ui, sans-serif" },
  system: { name: 'System', sub: 'Segoe UI / San Francisco', stack: "system-ui, -apple-system, 'Segoe UI', Arial, sans-serif" },
  humanist: { name: 'Humanist', sub: 'Verdana / Tahoma', stack: "Verdana, Tahoma, 'DejaVu Sans', sans-serif" },
  serif: { name: 'Serif', sub: 'Georgia', stack: "Georgia, 'Times New Roman', serif" },
  mono: { name: 'Monospace', sub: 'Consolas / SF Mono', stack: "'Cascadia Code', Consolas, 'SF Mono', Menlo, monospace" },
  custom: { name: 'Custom', sub: 'Your .ttf file', stack: "'Ember Custom', 'Ember Manrope', sans-serif" },
};
export const DENSITY = { spacious: 22, comfortable: 14, compact: 6 };
export const EMOJI = { small: 16, default: 22, large: 30 };

export const DEFAULT_LOOK = {
  theme: 'dark', bg: '', panel: '', text: '', accent: '', mention: '',
  radius: 'small', textSize: 15.5, font: 'manrope', density: 'compact', emoji: 'default', hideScroll: false, // (small / compact since 2026-12-08, emoji back to Medium 2026-12-09)
  recentPosters: true, clientIcons: true, blocked: 'button',
  msgStyle: 'ember', // 'ember' (rows, as always) or 'bubbles' (chat bubbles, yours on the right): Settings > Design. Ikelene 2026-12-09
  // Theme > Background (2026-12-11): a picture behind Ember (a Saved Media upload or any https link), how blurred (px) and how
  // much of the app's own colour covers it (%), and wallPick: the UI colours come from the picture (wallColors, worked out once
  // when it's picked, so a shared theme brings them along). css: Theme > Quick CSS, put on the page as it is
  wall: '', wallBlur: 8, wallFade: 70, wallPick: false, wallColors: null, css: '',
};

// ── imported themes (themeShare.js): kept per device, at most one on at a time. While one is on, everything a theme
// carries (THEME_KEYS) comes from it instead of your own settings, which stay as they were underneath ──
const IMPORTS_KEY = 'bf_look_imports';
let imports = null;
export function getImports() {
  if (imports) return imports;
  try { imports = JSON.parse(localStorage.getItem(IMPORTS_KEY) || '[]'); } catch { imports = []; }
  if (!Array.isArray(imports)) imports = [];
  return imports;
}
function saveImports(list) {
  imports = list;
  try { localStorage.setItem(IMPORTS_KEY, JSON.stringify(list)); } catch { /* private mode */ }
  applyLook();
  subs.forEach(f => f(getLook()));
}
// t: a cleaned theme (cleanTheme); by: who shared it. The same theme again (same name and look) is switched on, not added twice
export function addImport(t, by = '') {
  const same = getImports().find(x => JSON.stringify(x.t) === JSON.stringify(t));
  const id = same?.id || `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const rest = getImports().filter(x => x.id !== id).map(x => ({ ...x, on: false }));
  saveImports([{ id, t, by: String(by || '').slice(0, 64), at: same?.at || Date.now(), on: true }, ...rest].slice(0, 30));
  return id;
}
export const setImportOn = (id, on) => saveImports(getImports().map(x => ({ ...x, on: x.id === id ? !!on : on ? false : x.on })));
export const removeImport = id => saveImports(getImports().filter(x => x.id !== id));
export const activeImport = () => getImports().find(x => x.on) || null;
// what's on screen: your own look, or with an imported theme on, the theme's part from it (what it leaves out: the defaults)
export function effectiveLook() {
  const L = getLook();
  const on = activeImport();
  if (!on) return L;
  const out = { ...L };
  for (const k of THEME_KEYS) out[k] = on.t[k] !== undefined ? on.t[k] : DEFAULT_LOOK[k];
  return out;
}

const subs = new Set();
let cache = null;
export function getLook() {
  if (cache) return cache;
  try { cache = { ...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { cache = { ...DEFAULT_LOOK }; }
  // 2026-12-08 (Ikelene): the defaults became Small corners, Compact and Large emojis. A saved look keeps every setting, picked or not,
  // so the old defaults (Medium / Comfortable / Default) move over once; anything else someone picked stays
  if (!(cache.v >= 2)) {
    if (cache.radius === 'medium') cache.radius = 'small';
    if (cache.density === 'comfortable') cache.density = 'compact';
    if (cache.emoji === 'default') cache.emoji = 'large';
    cache.v = 2;
  }
  // 2026-12-08 (Ikelene): Manrope became the default font, Roboto stays as a choice
  if (!(cache.v >= 3)) {
    if (cache.font === 'roboto') cache.font = 'manrope';
    cache.v = 3;
  }
  // 2026-12-09 (Ikelene): Large emojis were too big, Medium is the default again; the v2 step moved everyone to Large, so move them back
  if (!(cache.v >= 4)) {
    if (cache.emoji === 'large') cache.emoji = 'default';
    cache.v = 4;
    try { if (localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* private mode */ }
  }
  return cache;
}
export function setLook(patch) {
  cache = { ...getLook(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* private mode: lasts until the page closes */ }
  applyLook();
  subs.forEach(f => f(cache));
}
export const subscribeLook = f => { subs.add(f); return () => subs.delete(f); };
export function resetLook(keys) { setLook(Object.fromEntries(keys.map(k => [k, DEFAULT_LOOK[k]]))); }

export const getBgImage = () => { try { return localStorage.getItem(BG_KEY) || ''; } catch { return ''; } };
export function setBgImage(dataUrl) {
  try { if (dataUrl) localStorage.setItem(BG_KEY, dataUrl); else localStorage.removeItem(BG_KEY); } catch { throw new Error('too_big'); }
  applyLook(); subs.forEach(f => f(getLook()));
}
export const hasCustomFont = () => { try { return !!localStorage.getItem(FONT_KEY); } catch { return false; } };
export function setCustomFont(dataUrl) {
  try { if (dataUrl) localStorage.setItem(FONT_KEY, dataUrl); else localStorage.removeItem(FONT_KEY); } catch { throw new Error('too_big'); }
  loadedFont = null;
  applyLook(); subs.forEach(f => f(getLook()));
}
let loadedFont = null;
function loadCustomFont() {
  if (loadedFont) return;
  let url = '';
  try { url = localStorage.getItem(FONT_KEY) || ''; } catch { /* none */ }
  if (!url) return;
  loadedFont = new FontFace('Ember Custom', `url(${url})`);
  loadedFont.load().then(f => document.fonts.add(f)).catch(() => { loadedFont = null; });
}

const VARS = ['--m-app', '--m-side', '--m-main', '--m-raised', '--m-hover', '--m-on', '--m-text-color', '--rk', '--m-text', '--m-emoji', '--m-jumbo', '--m-gap-msg', '--m-font', '--m-fw', '--m-mention', '--m-bgimg', '--m-wall', '--m-wall-blur'];
const hexOk = v => /^#[0-9a-f]{6}$/i.test(v || '');
const mix = (a, b, p) => `color-mix(in srgb, ${a} ${100 - p}%, ${b} ${p}%)`;
export function applyLook() { writeLook(); syncAccentInk(); }
function writeLook() {
  const root = document.documentElement;
  const body = document.body;
  const modern = root.classList.contains('vc-rounded');
  const L = effectiveLook();
  // Quick CSS (your own, or an imported theme's, which was made safe when it came in): both looks
  let userCss = document.getElementById('vc-user-css');
  if (L.css && !userCss) { userCss = document.createElement('style'); userCss.id = 'vc-user-css'; document.head.appendChild(userCss); }
  if (userCss && userCss.textContent !== (L.css || '')) userCss.textContent = L.css || '';
  // behaviour, both looks
  root.classList.toggle('vc-no-client-icons', !L.clientIcons);
  root.classList.toggle('vc-bubbles', L.msgStyle === 'bubbles');
  if (!modern) {
    VARS.forEach(v => root.style.removeProperty(v));
    body?.style.removeProperty('--accent'); body?.style.removeProperty('--accent-dim');
    root.classList.remove('vc-hide-scroll', 'vc-recent-off', 'vc-has-bgimg', 'vc-light', 'vc-has-wall');
    return;
  }
  const t = THEMES[L.theme] || THEMES.dark;
  // colours picked from the background picture stand in for the theme's own (your custom ones still win)
  const wc = L.wall && L.wallPick && L.wallColors && hexOk(L.wallColors.app) ? L.wallColors : null;
  const app = hexOk(L.bg) ? L.bg : wc ? wc.app : t.app;
  const panel = hexOk(L.panel) ? L.panel : wc ? wc.raised : t.raised;
  const set = (k, v) => root.style.setProperty(k, v);
  set('--m-app', app);
  set('--m-side', hexOk(L.bg) || wc ? mix(app, '#ffffff', 4) : t.side);
  set('--m-main', hexOk(L.bg) || wc ? mix(app, '#ffffff', 6) : t.main);
  set('--m-raised', panel);
  set('--m-hover', hexOk(L.panel) ? mix(panel, '#ffffff', 3) : t.hover);
  set('--m-on', hexOk(L.panel) ? mix(panel, '#ffffff', 9) : t.on);
  set('--m-text-color', hexOk(L.text) ? L.text : wc && hexOk(wc.text) ? wc.text : t.text);
  set('--rk', String(RADIUS[L.radius] ?? 0.5));
  set('--m-text', `${Math.min(22, Math.max(12, Number(L.textSize) || 15.5))}px`);
  // emojis grow and shrink with the message text size too (Ikelene 2026-11-14), on top of their own small / default / large
  const textK = Math.min(22, Math.max(12, Number(L.textSize) || 15.5)) / 15.5;
  set('--m-emoji', `${Math.round((EMOJI[L.emoji] || 22) * textK)}px`);
  set('--m-jumbo', `${Math.round(48 * textK)}px`);
  set('--m-gap-msg', `${DENSITY[L.density] ?? 6}px`);
  if (L.font === 'custom') loadCustomFont();
  const font = FONTS[L.font] || FONTS.manrope;
  set('--m-font', font.stack);
  set('--m-fw', String(font.weight || 400));
  set('--m-mention', hexOk(L.mention) ? L.mention : 'var(--m-ping)');
  // white unless you pick one (or a theme brings its own); 'profile' = your Nookara profile colour, as it used to be (Ikelene 2026-12-08)
  const accent = L.accent === 'profile' ? '' : hexOk(L.accent) ? L.accent : wc ? wc.accent : t.accent || '#ffffff';
  if (accent && body) {
    const n = parseInt(accent.slice(1), 16);
    body.style.setProperty('--accent', accent);
    body.style.setProperty('--accent-dim', `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, .14)`);
  } else { body?.style.removeProperty('--accent'); body?.style.removeProperty('--accent-dim'); }
  // (the background picture setting is gone: an old one is dropped)
  if (getBgImage()) setBgImage('');
  root.style.removeProperty('--m-bgimg');
  root.classList.remove('vc-has-bgimg');
  // the background picture: behind everything (theme-wall.css), the app's own colours laid over it, see-through by wallFade
  const wall = typeof L.wall === 'string' && /^https:\/\//i.test(L.wall) ? L.wall : '';
  root.classList.toggle('vc-has-wall', !!wall);
  if (wall) {
    const fade = Math.min(100, Math.max(0, Number(L.wallFade ?? 70)));
    const clear = c => `color-mix(in srgb, ${c} ${fade}%, transparent)`;
    set('--m-wall', `url("${wall.replace(/["\\\n]/g, '')}")`);
    set('--m-wall-blur', `${Math.min(40, Math.max(0, Number(L.wallBlur) || 0))}px`);
    set('--m-app', clear(app));
    set('--m-side', clear(hexOk(L.bg) || wc ? mix(app, '#ffffff', 4) : t.side));
    set('--m-main', clear(hexOk(L.bg) || wc ? mix(app, '#ffffff', 6) : t.main));
  } else { root.style.removeProperty('--m-wall'); root.style.removeProperty('--m-wall-blur'); }
  root.classList.toggle('vc-hide-scroll', !!L.hideScroll);
  root.classList.toggle('vc-recent-off', !L.recentPosters);
  root.classList.toggle('vc-light', !!t.light);
}
