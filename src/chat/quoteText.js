// The text side of "Make a quote" (quoteImage.js draws it): markdown -> styled runs -> lines that fit, and the accent colour.
// Mahi's quote_image.py (jarvis-bots), ported. Pure, so it runs in node too.
export const PINK = [255, 126, 182];
const SANS = "Arial, 'Liberation Sans', 'Helvetica Neue', sans-serif";
const MONO = "Consolas, 'Liberation Mono', Menlo, monospace";
const EMOJI = "'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji'";

// ── text in, pieces out (pure: tested in node) ──
const INLINE = [ // [pattern, styles added]; earliest match wins, then the longest
  [/`([^`\n]+)`/, ['code']],
  [/\|\|(.+?)\|\|/, ['spoiler']],
  [/\*\*\*(.+?)\*\*\*/, ['b', 'i']],
  [/\*\*(.+?)\*\*/, ['b']],
  [/__(.+?)__/, ['u']],
  [/~~(.+?)~~/, ['s']],
  [/(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])/, ['i']],
  [/(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])/, ['i']],
  [/\[([^\]\n]+)\]\((?:https?:\/\/[^)\s]+)\)/, ['link']],
];
const ESCAPES = /\\([*_~`|[\]()#>\\-])/g;
const HIDDEN = /[-]/g;
const hide = t => t.replace(ESCAPES, (_, c) => String.fromCharCode(0xE000 + c.charCodeAt(0))); // \* -> a character no pattern matches
const show = t => t.replace(HIDDEN, c => String.fromCharCode(c.charCodeAt(0) - 0xE000));
const add = (st, more) => [...new Set([...st, ...more])].sort();

// Ember / Discord tokens that make no sense in a picture -> what people would read
export function tidy(text) {
  return String(text ?? '')
    .replace(/<a?:(\w+):[\w-]+>/g, ':$1:')
    .replace(/<emoji:[^>\s]+>/g, '')
    .replace(/<@&[\w:.-]+>/g, '@role')
    .replace(/<#[\w:.-]+>/g, '#channel')
    .replace(/<@!?[\w:.-]+>/g, '@someone')
    .replace(/<t:(-?\d{1,13})(?::\w)?>/g, (all, s) => { const d = new Date(Number(s) * 1000); return Number.isNaN(+d) ? all : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); })
    .replace(/<(https?:\/\/[^>\s]+)>/g, '$1');
}

// one line of markdown -> [[text, styles]]
export function inline(text, style = [], top = true) {
  if (top) text = hide(text);
  const out = [];
  while (text) {
    let best = null;
    for (const [rx, more] of INLINE) {
      const m = rx.exec(text);
      if (m && (!best || m.index < best.m.index || (m.index === best.m.index && m[0].length > best.m[0].length))) best = { m, more };
    }
    if (!best) { out.push([text, style]); break; }
    const { m, more } = best;
    if (m.index) out.push([text.slice(0, m.index), style]);
    if (more.includes('code')) out.push([m[1], add(style, more)]);
    else out.push(...inline(m[1], add(style, more), false));
    text = text.slice(m.index + m[0].length);
  }
  return out.filter(([t]) => t).map(([t, s]) => [top ? show(t) : t, s]);
}

// markdown -> [{ kind, runs, num? }] (kind: p, h1, h2, h3, quote, li, small, code, gap)
export function blocks(text) {
  const out = [];
  let fence = null;
  const code = lines => lines.map(ln => ({ kind: 'code', runs: [[ln || ' ', ['mono']]] }));
  for (const raw of hide(tidy(text)).replace(/\r/g, '').split('\n')) {
    const t = raw.trim();
    if (t.startsWith('```')) {
      if (fence === null) {
        fence = [];
        const rest = t.slice(3);
        if (rest && !/^[\w+-]+$/.test(rest)) fence.push(show(rest.replace(/`+$/, ''))); // ```code on the same line``` (a language name alone is dropped)
        if (t.endsWith('```') && t.length > 6) { out.push(...code(fence)); fence = null; }
      } else { out.push(...code(fence)); fence = null; }
      continue;
    }
    if (fence !== null) { fence.push(show(raw).replace(/\t/g, '    ')); continue; }
    if (!t) { if (out.length && out.at(-1).kind !== 'gap') out.push({ kind: 'gap', runs: [] }); continue; }
    let m;
    if ((m = /^(#{1,3})\s+(.*)$/.exec(t))) { out.push({ kind: `h${m[1].length}`, runs: inline(m[2], ['b']) }); continue; }
    if ((m = /^-#\s+(.*)$/.exec(t))) { out.push({ kind: 'small', runs: inline(m[1]) }); continue; }
    if ((m = /^>{1,3}\s?(.*)$/.exec(t))) { out.push({ kind: 'quote', runs: inline(m[1]) }); continue; }
    if ((m = /^(?:[-*+]|(\d{1,3})[.)])\s+(.*)$/.exec(t))) { out.push({ kind: 'li', num: m[1] || null, runs: inline(m[2]) }); continue; }
    out.push({ kind: 'p', runs: inline(t) });
  }
  if (fence?.length) out.push(...code(fence)); // an unclosed fence: still code
  while (out.length && out.at(-1).kind === 'gap') out.pop();
  return out.length ? out : [{ kind: 'p', runs: [['...', []]] }];
}

// ── layout ──
const SCALE = { h1: 1.45, h2: 1.25, h3: 1.1, small: 0.7, code: 0.78 };
export const fontOf = (st, size) => {
  if (st.includes('code') || st.includes('mono')) return `${size}px ${MONO}, ${EMOJI}`;
  return `${st.includes('i') ? 'italic ' : ''}${st.includes('b') ? 'bold ' : ''}${size}px ${SANS}, ${EMOJI}`;
};

// measure(text, font) -> width; blocks at this text size -> { lines, total }
export function layout(bl, size, width, measure) {
  const lines = [];
  for (const b of bl) {
    if (b.kind === 'gap') continue;
    const s = Math.max(12, Math.floor(size * (SCALE[b.kind] || 1)));
    const indent = b.kind === 'quote' || b.kind === 'li' ? s * 1.3 : 0;
    const avail = width - indent - (b.kind === 'code' ? s * 0.8 : 0);
    const h = s * (b.kind === 'code' ? 1.35 : 1.28);
    const piece = (text, st) => ({ text, st, w: measure(text, fontOf(st, s)) + (st.includes('code') ? s * 0.3 : 0) });
    let cur = [], cw = 0, first = true;
    const flush = () => {
      const deco = ['u', 's', 'link', 'spoiler'];
      cur.forEach((p, k) => { // a space only keeps an underline / strike / spoiler when its next neighbour has it too
        if (p.text !== ' ') return;
        const next = cur[k + 1]?.st || [];
        p.st = p.st.filter(x => !deco.includes(x) || next.includes(x));
      });
      lines.push({ pieces: cur, size: s, kind: b.kind, indent, num: first ? b.num : null, cont: !first, h });
      first = false; cur = []; cw = 0;
    };
    // words (code stays whole), with ' ' between them
    const groups = [];
    for (const [text, st] of b.runs) {
      const toks = st.includes('code') || st.includes('mono') ? [text] : text.match(/\s+|\S+/g) || [];
      for (const tok of toks) groups.push(/^\s+$/.test(tok) && !st.includes('mono') ? { space: true, st } : piece(tok, st));
    }
    for (const g of groups) {
      if (g.space) { if (cur.length) { const sp = piece(' ', cur.at(-1).st); cur.push(sp); cw += sp.w; } continue; }
      if (cw + g.w > avail && cur.some(p => p.text !== ' ')) {
        while (cur.length && cur.at(-1).text === ' ') cw -= cur.pop().w;
        flush();
      }
      if (g.w > avail) { // one word wider than the box: cut it by letters
        for (const ch of g.text) {
          const pc = piece(ch, g.st);
          if (cw + pc.w > avail && cur.length) flush();
          cur.push(pc); cw += pc.w;
        }
        continue;
      }
      cur.push(g); cw += g.w;
    }
    if (cur.length || first) flush();
  }
  const total = lines.reduce((n, l) => n + l.h, 0) + bl.filter(b => b.kind === 'gap').length * size * 0.45;
  return { lines, total };
}

// ── colour ──
function hsv([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [((h * 60) + 360) % 360 / 360, max ? d / max : 0, max];
}
function rgb(h, s, v) {
  const f = n => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)].map(x => Math.round(x * 255));
}
// a lively colour from the picture (Mahi pink for grey ones)
export function accentOf(pixels) {
  let best = null, score = -1;
  for (let i = 0; i < pixels.length; i += 4) {
    const c = hsv([pixels[i], pixels[i + 1], pixels[i + 2]]);
    const sc = c[1] * (0.4 + c[2]);
    if (sc > score) { best = c; score = sc; }
  }
  if (!best || best[1] < 0.18) return PINK;
  return rgb(best[0], Math.max(0.45, Math.min(best[1], 0.8)), Math.max(0.88, best[2]));
}
export const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
export const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

