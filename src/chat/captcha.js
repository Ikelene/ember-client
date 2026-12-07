// Captchas (ember-server PROTOCOL §6.10): the parts without any UI. A bot's message can carry one (m.captcha), and a server
// can ask for one before joining (join.captcha). The widget is Cap's (https://trycap.dev), full size: the box with the check,
// solved when it is pressed. Where its calls go and where its files are comes from the homeserver (features.captcha), Nookara's
// by default.
import { apiFetch } from '../api.js';
import { instOpt, instOf, isInst } from './ids.js';
import { useChat } from './store.js';

export const DEFAULT_CAPTCHA = { endpoint: 'https://nookara.cc/ember/captcha/', assets: 'https://nookara.cc/cap/assets/' };
// the homeserver's captcha service (null on one that has none); key: a server's or channel's id
export const serviceOf = (s, key) => (key && isInst(key) ? s.instances?.find(i => i.origin === instOf(key))?.features?.captcha || null : null);
export const useCaptchaService = sid => useChat(s => serviceOf(s, sid));

// Cap's widget.js, once per assets folder (its WASM solvers come from the same place)
const loads = new Map();
export function loadCap(assets = DEFAULT_CAPTCHA.assets) {
  if (typeof customElements !== 'undefined' && customElements.get('cap-widget')) return Promise.resolve();
  if (!loads.has(assets)) {
    loads.set(assets, new Promise((resolve, reject) => {
      window.CAP_CUSTOM_WASM_URL = window.CAP_CUSTOM_WASM_URL || assets + 'cap_wasm_bg.wasm';
      window.CAP_CUSTOM_HASHWX_URL = window.CAP_CUSTOM_HASHWX_URL || assets + 'hashwx.wasm';
      const el = document.createElement('script');
      el.src = assets + 'widget.js';
      el.async = true;
      el.onload = () => customElements.whenDefined('cap-widget').then(resolve);
      el.onerror = () => { loads.delete(assets); reject(new Error('captcha_unavailable')); };
      document.head.appendChild(el);
    }));
  }
  return loads.get(assets);
}

export const captchaOver = (k, now = Date.now()) => !!k?.closed_at || (!!k?.ends_at && k.ends_at <= now);

const at = (m, rest = '') => [`/chat/messages/${m.id}/captcha${rest}`, instOpt(m.channel)];
export const sendSolve = (m, token) => { const [p, inst] = at(m); return apiFetch(p, { inst, method: 'POST', body: JSON.stringify({ token }) }); };
export const endCaptcha = m => { const [p, inst] = at(m, '/end'); return apiFetch(p, { inst, method: 'POST', body: '{}' }); };
export const loadSolvers = m => { const [p, inst] = at(m, '/users'); return apiFetch(p, { inst }); };

// ── "prove you're human first" (joining a server that asks): a popup with the widget, as a promise ──
// askCaptcha({ endpoint, assets, title?, text? }) -> the token, or null when closed
let current = null;
const listeners = new Set();
const emit = () => listeners.forEach(f => f(current));
export const onCaptchaAsk = f => { listeners.add(f); f(current); return () => listeners.delete(f); };
export function askCaptcha(opts) {
  current?.resolve(null);
  return new Promise(resolve => { current = { ...DEFAULT_CAPTCHA, ...opts, resolve }; emit(); });
}
export function answerCaptcha(token, which) {
  if (which && which !== current) return; // (a popup closing after a newer one opened)
  const a = current;
  current = null; emit();
  a?.resolve(token || null);
}

// a request that may come back 403 captcha_required: ask for one and send it again with captcha_token.
// send(extra) does the request with extra merged into its body. Closing the popup throws captcha_cancelled.
export async function withCaptcha(send, { title = 'Prove you’re human', text = 'This server asks everyone who joins to do this first.' } = {}) {
  try { return await send({}); } catch (e) {
    if (e?.message !== 'captcha_required') throw e;
    for (let tries = 0; tries < 3; tries++) {
      const token = await askCaptcha({ ...(e.captcha || {}), title, text });
      if (!token) throw new Error('captcha_cancelled');
      try { return await send({ captcha_token: token }); } catch (e2) { if (e2?.message !== 'captcha_failed') throw e2; }
    }
    throw new Error('captcha_failed');
  }
}
