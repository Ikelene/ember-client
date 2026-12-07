// Captchas (PROTOCOL §6.10): Cap's full-size widget (press the box, it checks you), under a bot's message and in the popup a
// server that asks for one shows before joining. captcha.js has the rest.
import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, ShieldX, Clock } from 'lucide-react';
import { Dialog } from './Dialogs.jsx';
import { errorText, isMeIn, setCaptcha, toast, useChat } from './store.js';
import { DEFAULT_CAPTCHA, answerCaptcha, captchaOver, loadCap, onCaptchaAsk, sendSolve, serviceOf } from './captcha.js';
import './captcha.css';

// the widget itself: onToken(token) once it is solved. key it to start over
export function CapWidget({ service, onToken, disabled }) {
  const box = useRef(null), [err, setErr] = useState('');
  const svc = { ...DEFAULT_CAPTCHA, ...(service || {}) };
  useEffect(() => {
    let gone = false, w = null;
    loadCap(svc.assets).then(() => {
      if (gone || !box.current) return;
      w = document.createElement('cap-widget');
      w.setAttribute('data-cap-api-endpoint', svc.endpoint);
      w.setAttribute('data-cap-i18n-initial-state', "I'm a human");
      w.setAttribute('data-cap-i18n-verifying-label', 'Checking you’re human…');
      w.setAttribute('data-cap-i18n-solved-label', "You're human");
      w.setAttribute('data-cap-i18n-error-label', 'Check failed, press to try again');
      w.addEventListener('solve', e => { const t = e.detail?.token; if (t) onToken(t); });
      w.addEventListener('error', () => setErr('The check didn’t work. Press the box to try again.'));
      box.current.appendChild(w);
    }, () => { if (!gone) setErr('The captcha couldn’t load. Check your connection and try again.'); });
    return () => { gone = true; w?.remove(); };
  }, [svc.endpoint, svc.assets]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`vc-cap${disabled ? ' off' : ''}`}>
      <div ref={box} className="vc-cap-box" />
      {err && <small className="vc-cap-err">{err}</small>}
    </div>
  );
}

const who = u => (u ? u.display_name || u.username || 'someone' : 'someone');
const leftText = (ends, now) => {
  const s = Math.max(0, Math.round((ends - now) / 1000));
  return s >= 3600 ? `${Math.round(s / 3600)} h left` : s >= 60 ? `${Math.round(s / 60)} min left` : `${s} s left`;
};

// under a bot's message
export function MessageCaptcha({ m }) {
  const k = m.captcha, [now, setNow] = useState(Date.now()), [busy, setBusy] = useState(false), [round, setRound] = useState(0);
  const service = useChat(s => serviceOf(s, m.channel || ''));
  const over = captchaOver(k, now), forMe = !k.user || isMeIn(m, k.user.id);
  useEffect(() => {
    if (over || !k.ends_at) return undefined;
    const t = setTimeout(() => setNow(Date.now()), Math.min(15000, Math.max(250, k.ends_at - Date.now())));
    return () => clearTimeout(t);
  }, [now, over, k.ends_at]);
  async function solved(token) {
    if (busy || m.pending) return;
    setBusy(true);
    try { setCaptcha(m, (await sendSolve(m, token)).captcha); }
    catch (e) { toast(errorText(e.message)); setRound(r => r + 1); } // (a token is good once: a fresh widget)
    finally { setBusy(false); }
  }
  let state;
  if (k.mine) state = <span className="vc-cap-done"><ShieldCheck size={16} /> You’re verified</span>;
  else if (k.outcome === 'expired' || (over && k.ends_at && !k.closed_at)) state = <span className="vc-cap-gone"><Clock size={16} /> {k.user ? `${who(k.user)} didn’t verify in time` : 'This captcha ran out'}</span>;
  else if (k.outcome === 'solved') state = <span className="vc-cap-done"><ShieldCheck size={16} /> {who(k.user)} is verified</span>;
  else if (over) state = <span className="vc-cap-gone"><ShieldX size={16} /> This captcha is closed</span>;
  else if (!forMe) state = <span className="vc-cap-gone"><ShieldX size={16} /> Only {who(k.user)} can do this one</span>;
  return (
    <div className="vc-capmsg">
      {!m.body && !state && <p className="vc-cap-hint">Press the box to prove you’re human.</p>}
      {state || <CapWidget key={round} service={service} onToken={solved} disabled={busy} />}
      <div className="vc-cap-foot">
        {k.user && !over && !k.mine && forMe && <span>Just for you</span>}
        {k.ends_at && !over && <span>{leftText(k.ends_at, now)}</span>}
        {!k.user && <span>{k.solved.toLocaleString()} verified</span>}
      </div>
    </div>
  );
}

// the "prove you're human first" popup (askCaptcha): mounted once, next to the other popups
export function CaptchaHost() {
  const [a, setA] = useState(null);
  useEffect(() => onCaptchaAsk(setA), []);
  if (!a) return null;
  return (
    <Dialog key={a.endpoint + a.title} title={a.title} onClose={() => answerCaptcha(null, a)} className="vc-cap-ask">
      {close => (
        <>
          {a.text && <p className="vc-dialog-sub">{a.text}</p>}
          <CapWidget service={a} onToken={t => { answerCaptcha(t); close(); }} />
          <div className="vc-dialog-btns"><span className="grow" /><button type="button" className="btn btn-surface" onClick={close}>Cancel</button></div>
        </>
      )}
    </Dialog>
  );
}
