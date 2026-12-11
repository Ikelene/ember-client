// Name looks (VELORA profile-cosmetics.js): someone's username font, gradient (Nookara Pro) and hover animation.
// The same file is in VELORA dashboard-src/src/lib/nameLook.jsx: keep the two together. CSS: .nk-* rules (public/assets/css/name-look.css).
//   <LookName user={u} color="#hex">text</LookName>   a name with their look (color: the colour it would have had anyway)
//   lookOf(u)                                           -> { font, gradient, effect } or null (only what's valid)
//   useNameFonts()                                      loads the font of every name drawn (once per font)
import { useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import './nameLook.css';

// name -> [file id, size against the usual name size (rows stay the same height), weight]. In the server's order: the free
// ones first (FREE_FONTS), Nookara Pro unlocks the rest
export const NAME_FONTS = {
  'Fredoka': ['fredoka', 1.0, 600], 'Comfortaa': ['comfortaa', 0.98, 700], 'Space Mono': ['space-mono', 0.92, 700],
  'Pacifico': ['pacifico', 0.92, 400], 'Press Start 2P': ['press-start-2p', 0.62, 400],
  'Orbitron': ['orbitron', 0.9, 700], 'Righteous': ['righteous', 1.0, 400], 'Bungee': ['bungee', 0.86, 400],
  'Caveat': ['caveat', 1.25, 700], 'Lobster': ['lobster', 1.02, 400], 'Silkscreen': ['silkscreen', 0.9, 400],
  'Audiowide': ['audiowide', 0.9, 400], 'Permanent Marker': ['permanent-marker', 0.98, 400],
  'Major Mono Display': ['major-mono-display', 0.88, 400], 'Rubik Glitch': ['rubik-glitch', 0.94, 400], 'Cinzel': ['cinzel', 0.98, 700],
  'Satisfy': ['satisfy', 1.12, 400], 'VT323': ['vt323', 1.3, 400], 'Bangers': ['bangers', 1.08, 400],
  'Creepster': ['creepster', 1.05, 400], 'Unbounded': ['unbounded', 0.85, 600], 'Grenze Gotisch': ['grenze-gotisch', 1.08, 600],
  'Monoton': ['monoton', 0.82, 400], 'Syne': ['syne', 1.0, 700],
};
export const FREE_FONTS = new Set(['Fredoka', 'Comfortaa', 'Space Mono']);
export const NAME_EFFECTS = ['shimmer', 'wave', 'glow', 'bounce', 'slide'];
export const EFFECT_LABELS = { shimmer: 'Shimmer', wave: 'Wave', glow: 'Glow pulse', bounce: 'Bounce', slide: 'Gradient slide' };
const CDN = 'https://cdn.nookara.cc/uploads/fonts/names/';
const HEX = /^#[0-9a-f]{6}$/i;
// fonts and videos only ever come from Nookara's own hosts (a field from elsewhere can't make Ember fetch anything)
export const nookaraUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' && (x.hostname === 'nookara.cc' || x.hostname.endsWith('.nookara.cc')); } catch { return false; } };

const loading = new Map(); // family -> Promise
export function nameFont(v) {
  if (v && typeof v === 'object' && v.locked) return null; // (your own Pro font after Pro ended: shown as plain)
  const name = v && typeof v === 'object' ? v.name : v;
  const f = typeof name === 'string' ? NAME_FONTS[name] : null;
  if (!f) return null;
  const family = `nk-name-${f[0]}`;
  if (!loading.has(family) && typeof FontFace === 'function' && typeof document !== 'undefined') {
    const file = v && typeof v.file === 'string' && nookaraUrl(v.file) ? v.file : `${CDN}${f[0]}.woff2`;
    const ff = new FontFace(family, `url(${JSON.stringify(file)}) format("woff2")`, { weight: String(f[2]), display: 'swap' });
    loading.set(family, ff.load().then(x => { document.fonts.add(x); return true; }).catch(() => false));
  }
  return { name, family, scale: f[1], weight: f[2] };
}
export const cleanGradient = g => (g && !g.locked && Array.isArray(g.stops) && g.stops.length >= 2 && g.stops.length <= 5 && g.stops.every(s => HEX.test(s))
  ? { angle: Number.isFinite(+g.angle) ? Math.round(+g.angle) : 90, stops: g.stops } : null);
export const gradientCss = g => `linear-gradient(${g.angle}deg, ${g.stops.join(', ')})`;

export function lookOf(u) {
  if (!u) return null;
  const font = nameFont(u.name_font), gradient = cleanGradient(u.color_gradient), effect = NAME_EFFECTS.includes(u.name_effect) ? u.name_effect : null;
  return font || gradient || effect ? { font, gradient, effect } : null;
}

// class + style for a name with a look (color: the plain colour the name has anyway, for shimmer / glow / slide)
export function lookProps(look, color) {
  if (!look) return null;
  const style = {};
  const cls = ['nk-name'];
  if (HEX.test(color || '')) { style['--nk-ink'] = color; style['--nk-glow'] = color; }
  if (look.font) { style.fontFamily = `"${look.font.family}", sans-serif`; style.fontWeight = look.font.weight; style['--nk-scale'] = look.font.scale; }
  if (look.gradient) {
    cls.push('nk-grad');
    style['--nk-bg'] = gradientCss(look.gradient);
    style['--nk-glow'] = look.gradient.stops[0];
    style['--nk-glow2'] = look.gradient.stops[look.gradient.stops.length - 1];
    const s = look.gradient.stops;
    style['--nk-slide'] = `linear-gradient(90deg, ${[...s, ...s.slice(0, -1).reverse()].join(', ')})`; // there and back: loops without a jump
  }
  if (look.effect) cls.push(`nk-fx-${look.effect}`);
  return { className: cls.join(' '), style, 'data-font': look.font ? look.font.family : undefined };
}

// a name with someone's look. Plays the hover animation while it is hovered, or the thing around it: `hostRef` (a ref)
// or `hostSel` (a selector for closest(), like '.vc-msg' so hovering the whole message plays it). It loops for as long as the
// hover lasts. `always`: loops the whole time it's on screen (an open profile). The one-shot ones (shimmer, wave, bounce)
// rest a moment between runs; leaving lets the current run finish.
// Children must be plain text for the wave (it splits the letters).
const LOOPS = new Set(['slide', 'glow']); // (endless animations; the rest are one run each, started again after PAUSE)
const PAUSE = 900;
// wave + gradient: every letter carries its own slice of the gradient (a moved letter leaves its parent's clip), so each
// needs its place in the name. Measured from the name itself (offsetLeft counts from whatever is positioned around it)
// and in the name's own pixels (a zoomed or scaled card gives screen pixels)
function sliceLetters(el) {
  const r = el.getBoundingClientRect();
  if (!r.width) return;
  const k = el.offsetWidth / r.width;
  el.style.setProperty('--nk-w', `${el.offsetWidth}px`);
  for (const s of el.querySelectorAll('.nk-ch')) s.style.setProperty('--nk-x', `${(s.getBoundingClientRect().left - r.left) * k}px`);
}
export function LookName({ user, look: given, color, children, className = '', style, as: Tag = 'span', hostRef, hostSel, always = false, ...rest }) {
  const look = useMemo(() => given ?? lookOf(user), [given, user?.name_font, user?.name_effect, user?.color_gradient]); // eslint-disable-line react-hooks/exhaustive-deps
  const ref = useRef(null);
  const fx = look?.effect;
  const text = typeof children === 'string' ? children : Array.isArray(children) && children.every(c => typeof c === 'string' || typeof c === 'number') ? children.join('') : null;
  const sliced = fx === 'wave' && !!look?.gradient && !!text;
  // (before the first paint, and again when the font arrives or the name changes size)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!sliced || !el) return undefined;
    sliceLetters(el);
    let live = true;
    document.fonts?.ready?.then(() => { if (live) sliceLetters(el); });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => sliceLetters(el)) : null;
    ro?.observe(el);
    return () => { live = false; ro?.disconnect(); };
  }, [sliced, text, look?.font?.family]);
  // (the class is toggled on the element itself: a re-render doesn't restart or cut a running animation)
  useEffect(() => {
    const el = ref.current;
    if (!fx || !el) return undefined;
    let timer = 0, hovered = false;
    const play = () => { clearTimeout(timer); el.classList.remove('nk-fx-on'); void el.offsetWidth; el.classList.add('nk-fx-on'); };
    const end = e => {
      if (LOOPS.has(fx) || e.target !== (fx === 'wave' ? el.lastElementChild : el)) return;
      el.classList.remove('nk-fx-on');
      if (always || hovered) timer = setTimeout(play, PAUSE);
    };
    el.addEventListener('animationend', end);
    if (always) {
      play();
      return () => { clearTimeout(timer); el.removeEventListener('animationend', end); el.classList.remove('nk-fx-on'); };
    }
    const host = hostRef?.current || (hostSel && el.closest(hostSel)) || el;
    const enter = () => { hovered = true; play(); };
    const leave = () => { hovered = false; clearTimeout(timer); if (LOOPS.has(fx)) el.classList.remove('nk-fx-on'); };
    host.addEventListener('mouseenter', enter);
    host.addEventListener('mouseleave', leave);
    return () => { clearTimeout(timer); host.removeEventListener('mouseenter', enter); host.removeEventListener('mouseleave', leave); el.removeEventListener('animationend', end); el.classList.remove('nk-fx-on'); };
  }, [fx, hostRef, hostSel, always]);
  if (!look) return <Tag ref={ref} className={className || undefined} style={color ? { color, ...style } : style} {...rest}>{children}</Tag>;
  const p = lookProps(look, color);
  const body = fx === 'wave' && text ? Array.from(text).map((ch, i) => <span key={i} className="nk-ch" style={{ '--nk-i': i }}>{ch}</span>) : children;
  return (
    <Tag ref={ref} className={`${p.className}${className ? ` ${className}` : ''}`}
      style={{ ...(color && !look.gradient ? { color } : null), ...p.style, ...style }} data-font={p['data-font']}
      aria-label={fx === 'wave' && text ? text : undefined} {...rest}>
      {body}
    </Tag>
  );
}

// the video behind a profile (Pro): muted, looping, the poster first; nothing moves with reduced motion or data saver
export function VideoBg({ video, className = 'nk-video-bg' }) {
  const still = typeof matchMedia === 'function' && (matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData);
  if (!video || video.locked || !nookaraUrl(video.url)) return null;
  return <video className={className} src={video.url} poster={video.poster && nookaraUrl(video.poster) ? video.poster : undefined}
    muted loop playsInline autoPlay={!still} preload={still ? 'none' : 'auto'} aria-hidden="true" />;
}
