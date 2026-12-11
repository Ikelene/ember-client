// Shared themes (Ikelene 2026-12-11). A theme is part of the look settings (look.js): colours, corners, a background picture
// with its blur / fade / picked colours, and Quick CSS. Sharing makes a link that carries the whole theme in it, packed:
//   https://ember.nookara.cc/app?theme=<base64url of deflated JSON>
// Nothing is stored anywhere: whoever has the link has the theme. In Ember the link becomes a "Shared you a theme!" card
// (ThemeShare.jsx) with an Import button; imported themes are kept per device and can be switched on and off (look.js).
// Pure (no React, no DOM besides what Node has too), so the tests run it.

export const THEME_ORIGIN = 'https://ember.nookara.cc';
export const CSS_MAX = 6000;
export const NAME_MAX = 40;
// the settings a theme carries (anything else in the look stays the person's own)
export const THEME_KEYS = ['theme', 'bg', 'panel', 'text', 'accent', 'mention', 'radius', 'wall', 'wallBlur', 'wallFade', 'wallPick', 'wallColors', 'css'];
const THEME_NAMES = ['dark', 'midnight', 'dim', 'amoled', 'ocean', 'forest', 'dracula', 'nord', 'rose', 'mocha', 'sunset', 'light', 'paper', 'frost'];
const RADII = ['none', 'small', 'medium', 'large'];
const hex = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '');
const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };

// a background picture someone else's theme may load: only Nookara's own storage (an upload there), never any site
// (it would see everyone who imported the theme). Your own theme can use any https picture.
const NOOKARA_PIC = /^(?:[a-z0-9-]+\.)*nookara\.cc$|^velora\.ikelene\.net$/i;
export function wallOk(url, { own = false } = {}) {
  let u;
  try { u = new URL(String(url || '')); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password) return false;
  return own || NOOKARA_PIC.test(u.hostname);
}

// CSS from someone else: no loading things from elsewhere (url(), @import, fonts), which could watch or leak what's on screen.
// Your own Quick CSS is left as you wrote it.
export function safeCss(css) {
  return String(css || '').slice(0, CSS_MAX)
    .replace(/@import[^;]*;?/gi, '/* @import removed */')
    .replace(/@font-face\s*\{[^}]*\}/gi, '/* @font-face removed */')
    .replace(/url\s*\(/gi, 'none-url(') // (an invalid function: the rule is dropped)
    .replace(/image-set\s*\(/gi, 'none-image-set(')
    .replace(/expression\s*\(/gi, 'none(');
}

// the look settings -> the theme to share (only what it carries, cleaned)
export function packTheme(look, name = '') {
  const t = { v: 1, name: String(name || '').trim().slice(0, NAME_MAX) || 'My theme' };
  for (const k of THEME_KEYS) if (look[k] !== undefined && look[k] !== '' && look[k] !== null) t[k] = look[k];
  return cleanTheme(t, { own: true });
}

// anything that claims to be a theme -> only the parts that are what they say, or null
export function cleanTheme(raw, { own = false } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const t = { v: 1, name: String(raw.name || '').trim().slice(0, NAME_MAX) || 'Shared theme' };
  if (THEME_NAMES.includes(raw.theme)) t.theme = raw.theme;
  for (const k of ['bg', 'panel', 'text']) if (hex(raw[k])) t[k] = hex(raw[k]);
  if (hex(raw.accent)) t.accent = hex(raw.accent);
  if (hex(raw.mention)) t.mention = hex(raw.mention);
  if (RADII.includes(raw.radius)) t.radius = raw.radius;
  if (raw.wall && wallOk(raw.wall, { own })) {
    t.wall = String(raw.wall).slice(0, 1000);
    t.wallBlur = num(raw.wallBlur, 0, 40, 0);
    t.wallFade = num(raw.wallFade, 0, 100, 70);
    t.wallPick = !!raw.wallPick;
    const c = raw.wallColors && typeof raw.wallColors === 'object' ? raw.wallColors : null;
    if (c && hex(c.app) && hex(c.accent)) t.wallColors = { app: hex(c.app), raised: hex(c.raised) || hex(c.app), accent: hex(c.accent), text: hex(c.text) || '' };
  }
  if (typeof raw.css === 'string' && raw.css.trim()) t.css = own ? raw.css.slice(0, CSS_MAX) : safeCss(raw.css);
  return t;
}

// the parts of a theme a card shows: its colours, picture and what it brings
export function themeSummary(t, base = {}) {
  const pick = t.wallPick && t.wallColors;
  return {
    app: (pick && t.wallColors.app) || t.bg || base.app || '#111113',
    panel: (pick && t.wallColors.raised) || t.panel || base.raised || '#19191c',
    text: (pick && t.wallColors.text) || t.text || base.text || '#e2e2e6',
    accent: (pick && t.wallColors.accent) || t.accent || base.accent || '#ffffff',
    mention: t.mention || '',
    wall: t.wall || '',
    blur: t.wallBlur || 0,
    fade: t.wallFade ?? 70,
    css: !!t.css,
  };
}

// base64url <-> bytes (Node and browsers both have btoa/atob)
const toB64u = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64u = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }

// theme -> the link's code ('z' + deflated, or 'j' + plain JSON where there is no CompressionStream)
export async function encodeTheme(t) {
  const json = new TextEncoder().encode(JSON.stringify(t));
  if (typeof CompressionStream === 'function') return `z${toB64u(await pipe(json, new CompressionStream('deflate-raw')))}`;
  return `j${toB64u(json)}`;
}
// the link's code -> a clean theme (someone else's: safe CSS, Nookara pictures only), or null
export async function decodeTheme(code) {
  try {
    const s = String(code || '');
    if (s.length > 20000 || !/^[zj][A-Za-z0-9_-]+$/.test(s)) return null;
    let bytes = fromB64u(s.slice(1));
    if (s[0] === 'z') {
      if (typeof DecompressionStream !== 'function') return null;
      bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    }
    if (bytes.length > 60000) return null;
    return cleanTheme(JSON.parse(new TextDecoder().decode(bytes)));
  } catch { return null; }
}

export const themeLink = code => `${THEME_ORIGIN}/app?theme=${code}`;
// a theme link -> its code, or null. Ember's own addresses (ember.nookara.cc/app, nookara.cc/chat) with ?theme=
const THEME_HOST = /^(?:ember\.|www\.)?nookara\.cc$/i;
export function themeRef(href) {
  let u;
  try { u = new URL(String(href || '')); } catch { return null; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password || !THEME_HOST.test(u.hostname)) return null;
  if (!/^\/(?:app|chat)\/?$/.test(u.pathname)) return null;
  const code = u.searchParams.get('theme');
  return code && /^[zj][A-Za-z0-9_-]{8,20000}$/.test(code) ? code : null;
}

// ── colours from a picture: a dark app colour from its average, the liveliest common colour as the accent ──
// px: RGBA bytes (a small canvas of the picture). -> { app, raised, accent, text }
export function colorsFromPixels(px) {
  let r = 0, g = 0, b = 0, n = 0;
  const buckets = new Map();
  for (let i = 0; i + 3 < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const R = px[i], G = px[i + 1], B = px[i + 2];
    r += R; g += G; b += B; n++;
    const max = Math.max(R, G, B), min = Math.min(R, G, B);
    const sat = max ? (max - min) / max : 0;
    if (sat < 0.25 || max < 60) continue;
    const key = ((R >> 5) << 6) | ((G >> 5) << 3) | (B >> 5);
    const e = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0, s: 0 };
    e.n++; e.r += R; e.g += G; e.b += B; e.s += sat * max;
    buckets.set(key, e);
  }
  if (!n) return null;
  const avg = [r / n, g / n, b / n];
  const toHex = c => `#${c.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
  const shade = (c, k) => c.map(v => v * k);
  const light = (0.299 * avg[0] + 0.587 * avg[1] + 0.114 * avg[2]) / 255;
  const k = light > 0.06 ? 0.06 / light : 1; // the app colour: the picture's average, dark enough for white text
  const app = shade(avg, k + 0.12);
  let best = null;
  for (const e of buckets.values()) { const score = e.n * (e.s / e.n); if (!best || score > best.score) best = { ...e, score }; }
  let accent = best ? [best.r / best.n, best.g / best.n, best.b / best.n] : [255, 255, 255];
  const al = (0.299 * accent[0] + 0.587 * accent[1] + 0.114 * accent[2]) / 255;
  if (al < 0.45) accent = accent.map(v => v + (255 - v) * (0.45 - al)); // light enough to read on the dark app
  return { app: toHex(app), raised: toHex(app.map(v => v + 14)), accent: toHex(accent), text: '#ececf1' };
}
