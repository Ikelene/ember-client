// Quote pictures, drawn right here in the browser: Mahi's quote image (jarvis-bots bonfirebots/quote_image.py) ported to a canvas.
// The message next to its author's picture, with its markdown: **bold**, *italic*, __underline__, ~~strike~~, `code`, ||spoilers||
// (a bar), [links](...), # headings, > quotes, lists, -# small text and ``` blocks. The look: the picture blurred behind everything,
// the sharp picture fading in on the left, a big quote mark in the picture's own colour, soft shadows, the name as a signature.
import signFont from './fonts/DancingScript-Bold.ttf?url';
import { PINK, blocks, layout, accentOf, fontOf, mix, css } from './quoteText.js';

export const W = 1200, H = 630;
const TEXT = [244, 242, 250];
const SANS = "Arial, 'Liberation Sans', 'Helvetica Neue', sans-serif";
const MARK = "Georgia, 'Liberation Serif', 'Times New Roman', serif";
const SIGN = "'Ember Quote Sign'";

// ── drawing ──
const canvas = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// a picture drawn to cover a box, centred
function cover(ctx, img, x, y, w, h) {
  const k = Math.max(w / img.width, h / img.height);
  const iw = img.width * k, ih = img.height * k;
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

function background(ctx, pic, accent) {
  ctx.fillStyle = 'rgb(60,40,60)';
  ctx.fillRect(0, 0, W, H);
  if (pic) { ctx.save(); ctx.filter = 'blur(42px)'; cover(ctx, pic, -80, -80, W + 160, H + 160); ctx.restore(); }
  ctx.fillStyle = 'rgba(8,8,14,.72)';
  ctx.fillRect(0, 0, W, H);
  // the accent glows in from the top right
  ctx.save();
  ctx.translate(W + 135, 0);
  ctx.scale(675 / 495, 1);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 560);
  const dark = mix(accent, [0, 0, 0], 0.35);
  g.addColorStop(0, css(dark, 0.3)); g.addColorStop(0.55, css(dark, 0.18)); g.addColorStop(1, css(dark, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-1200, -600, 2400, 1200);
  ctx.restore();
  // and it falls into the dark towards the right
  const sh = ctx.createLinearGradient(0, 0, W, 0);
  sh.addColorStop(0, 'rgba(4,4,8,0)'); sh.addColorStop(1, 'rgba(4,4,8,.55)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, 0, W, H);
  // grain
  const n = canvas(W, H), nx = n.getContext('2d'), d = nx.createImageData(W, H);
  for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 44; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  nx.putImageData(d, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.25; ctx.drawImage(n, 0, 0); ctx.restore();
}

function portrait(ctx, pic) {
  const pw = 560, c = canvas(pw, H), x = c.getContext('2d');
  cover(x, pic, 0, 0, pw, H);
  const m = x.createLinearGradient(0, 0, pw, 0);
  for (let i = 0; i <= 20; i++) { const t = i / 20; m.addColorStop(t, `rgba(0,0,0,${t < 0.42 ? 1 : Math.max(0, 1 - ((t - 0.42) / 0.58) ** 1.4)})`); }
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = m;
  x.fillRect(0, 0, pw, H);
  ctx.drawImage(c, 0, 0);
}

function drawLines(ctx, lines, x0, y0, right, accent) {
  let y = y0;
  ctx.textBaseline = 'top';
  for (const ln of lines) {
    const s = ln.size;
    let x = x0 + ln.indent;
    let colour = css(TEXT);
    if (ln.kind === 'quote') { ctx.fillStyle = css(accent, 0.9); ctx.fillRect(x0 + s * 0.15, y + s * 0.1, Math.max(3, s * 0.09), ln.h - s * 0.15); colour = 'rgb(200,198,214)'; }
    if (ln.kind === 'small') colour = 'rgb(170,168,186)';
    if (ln.kind === 'li' && !ln.cont) {
      ctx.fillStyle = css(accent);
      if (ln.num) { ctx.font = fontOf(['b'], s); ctx.fillText(`${ln.num}.`, x0 + s * 0.1, y); }
      else ctx.fillRect(x0 + s * 0.42, y + s * 0.48, s * 0.26, s * 0.26);
    }
    if (ln.kind === 'code') { ctx.fillStyle = 'rgba(0,0,0,.47)'; ctx.fillRect(x0, y, right - x0, ln.h); x += s * 0.4; }
    const top = y + (ln.h - s * 1.16) / 2;
    for (const p of ln.pieces) {
      const st = p.st;
      if (st.includes('spoiler')) { ctx.fillStyle = 'rgb(28,28,38)'; ctx.fillRect(x - 1, top + s * 0.08, p.w + 2, s * 1.04); x += p.w; continue; }
      ctx.font = fontOf(st, s);
      if (st.includes('code')) {
        ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fillRect(x, top + s * 0.04, p.w, s * 1.12);
        ctx.fillStyle = css(mix(accent, [255, 255, 255], 0.55)); ctx.fillText(p.text, x + s * 0.15, top + s * 0.12);
        x += p.w; continue;
      }
      const fill = st.includes('link') ? css(mix(accent, [255, 255, 255], 0.25)) : colour;
      ctx.fillStyle = fill;
      if (p.text !== ' ') ctx.fillText(p.text, x, top + s * 0.05);
      if (st.includes('u') || st.includes('link')) ctx.fillRect(x, top + s * 1.08, p.w, Math.max(2, s / 16));
      if (st.includes('s')) ctx.fillRect(x, top + s * 0.6, p.w, Math.max(2, s / 14));
      x += p.w;
    }
    y += ln.h;
  }
}

let signReady = null;
function loadSign() {
  if (!signReady) signReady = new FontFace('Ember Quote Sign', `url(${signFont})`).load().then(f => { document.fonts.add(f); }).catch(() => {});
  return signReady;
}
const fitsLatin = t => [...t].every(c => c.codePointAt(0) < 0x250 || '’‘“”–—…'.includes(c));

// a picture from anywhere, readable by the canvas: straight (when its site allows it), else through Nookara's media proxy
export async function loadPicture(urls) {
  for (const url of urls.filter(Boolean)) {
    try {
      const r = await fetch(url, { credentials: 'omit', mode: 'cors' });
      if (!r.ok) continue;
      const blob = await r.blob();
      if (!/^image\//.test(blob.type)) continue;
      return await createImageBitmap(blob);
    } catch { /* the next way */ }
  }
  return null;
}

// -> a canvas, 1200 x 630
export async function renderQuote({ picture, text, name, watermark = 'Ember' }) {
  await loadSign();
  const c = canvas(), ctx = c.getContext('2d');
  let accent = PINK;
  if (picture) {
    const sm = canvas(24, 24).getContext('2d', { willReadFrequently: true });
    sm.drawImage(picture, 0, 0, 24, 24);
    accent = accentOf(sm.getImageData(0, 0, 24, 24).data);
  }
  background(ctx, picture, accent);
  if (picture) portrait(ctx, picture);

  const tx = 560, tw = W - 560 - 70, top = 96, bottom = H - 150;
  const mc = canvas(1, 1).getContext('2d');
  const measure = (t, f) => { mc.font = f; return mc.measureText(t).width; };
  const bl = blocks(text);
  let lines = [], total = 0;
  for (let size = 60; size >= 20; size -= 2) {
    ({ lines, total } = layout(bl, size, tw, measure));
    if (total <= bottom - top) break;
  }
  while (lines.length && total > bottom - top) { // still too much at the smallest size: cut it, and say so
    total -= lines.pop().h;
    const last = lines.at(-1);
    if (last) last.pieces = [...last.pieces.slice(0, -1), { text: '...', st: [], w: measure('...', fontOf([], last.size)) }];
  }

  const layer = canvas(), lx = layer.getContext('2d');
  const y0 = top + (bottom - top - total) / 2;
  lx.textBaseline = 'top';
  lx.font = `italic bold 230px ${MARK}`; // the big quote mark, tucked behind the first line
  lx.fillStyle = css(accent, 0.37);
  lx.fillText('“', tx - 34, y0 - 120);
  drawLines(lx, lines, tx, y0, tx + tw, accent);

  // the name as a signature, after a short line in the accent colour
  let who = String(name || 'someone').split(/\s+/).filter(Boolean).join(' ');
  if (who.length > 48) who = `${who.slice(0, 47).trimEnd()}…`;
  const latin = fitsLatin(who);
  let sz = latin ? 50 : 36;
  const signFontOf = n => (latin ? `${n}px ${SIGN}, ${SANS}` : `italic bold ${n}px ${SANS}`);
  while (sz > 22 && measure(who, signFontOf(sz)) > tw - 62) sz -= 2;
  const ny = Math.min(H - 92, y0 + total + 34);
  lx.fillStyle = css(accent);
  lx.fillRect(tx, ny + 30, 46, 3);
  lx.font = signFontOf(sz);
  lx.textBaseline = 'middle';
  lx.fillStyle = css(mix(accent, [255, 255, 255], 0.45));
  lx.fillText(who, tx + 62, ny + 31);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 14; ctx.shadowOffsetX = 3; ctx.shadowOffsetY = 5;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();

  ctx.font = `bold 18px ${SANS}`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(255,255,255,.27)';
  ctx.fillText(watermark, W - ctx.measureText(watermark).width - 24, H - 38);
  return c;
}
