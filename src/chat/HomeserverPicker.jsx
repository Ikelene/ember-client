// The sign-in: a glass dropdown of homeservers (nookara.cc first, as the default, then the ones this browser signed in to before,
// then "Use a different homeserver" to type one) and a Continue button. The login itself happens on the homeserver's own page.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check, Plus, ArrowRight, ArrowLeft, Globe, TriangleAlert, ShieldCheck, LogIn } from 'lucide-react';
import { DEFAULT_HOMESERVER, parseHomeserver, resolve, probeDefault, defaultProbe, recentHomeservers } from './homeserver.js';
import { startSignIn, signInOn, roturLogin } from './session.js';
import { roturMethod } from './rotur.js';
import { RESOLVE_TEXT } from './homeSessions.js';
import { HsVerified } from './verifiedHomes.jsx';
import { HomeserverIcon } from './HomeserverLogin.jsx';
import './hs-picker.css';

const DEFAULT_ENTRY = { domain: DEFAULT_HOMESERVER, name: 'Nookara', icon_url: 'https://nookara.cc/assets/icon.png', isDefault: true };

// back = where a full-page trip should come back to (session.js); onSignedIn(session) once a pop-up login worked
export function HomeserverPicker({ back, onSignedIn, className = '' }) {
  const [def, setDef] = useState(() => withProbe(defaultProbe()));
  const [sel, setSel] = useState(def);
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false); // "Use a different homeserver"
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef(null);
  const recent = recentHomeservers().filter(r => r.domain !== DEFAULT_HOMESERVER);

  // nookara.cc is asked once per page load, so its name and icon are there (and the pop-up can open inside the click)
  useEffect(() => { probeDefault().then(r => { const d = withProbe(r); setDef(d); setSel(s => (s.isDefault ? d : s)); }); }, []);
  useEffect(() => {
    if (!open) return undefined;
    const away = e => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('pointerdown', away); addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', esc); };
  }, [open]);

  // a recent homeserver is looked up when picked, so Continue has what it needs inside the click
  function pick(entry) {
    setOpen(false); setErr('');
    if (entry.isDefault) { setSel(def); return; }
    const next = { ...entry, hs: null, looking: true };
    setSel(next);
    resolve(entry.domain).then(hs => setSel(s => (s.domain === entry.domain ? { ...s, ...hs, hs, looking: false } : s)),
      e => setSel(s => (s.domain === entry.domain ? { ...s, looking: false, error: RESOLVE_TEXT(e?.code || 'unreachable', entry.domain) } : s)));
  }
  async function go() {
    if (busy || sel.looking || sel.error) return;
    setErr('');
    if (sel.isDefault) {
      const r = startSignIn(back);
      if (r?.then) { setBusy(true); r.then(s => { if (s) onSignedIn?.(s); }).finally(() => setBusy(false)); }
      return;
    }
    if (!sel.hs) return;
    setBusy(true);
    try { const s = await signInOn(sel.hs, { hint: sel.hs.hint, back }); if (s) onSignedIn?.(s); }
    catch (e) { setErr(e?.message || 'That sign-in did not work.'); }
    finally { setBusy(false); }
  }
  // the homeserver takes Rotur accounts: a button of its own, straight to rotur (nookara.cc's Continue is the Nookara sign-in)
  const rotur = roturMethod(sel.hs) ? sel.hs : null;
  async function goRotur() {
    if (busy || !rotur) return;
    setErr(''); setBusy(true);
    try { const s = await roturLogin(rotur, { back }); if (s) onSignedIn?.(s); } finally { setBusy(false); }
  }
  const chose = hs => { setTyping(false); setErr(''); setSel({ domain: hs.domain, name: hs.name, icon_url: hs.icon_url, hs, hint: hs.hint }); };

  if (typing) return <TypeHomeserver onBack={() => setTyping(false)} onPick={chose} className={className} />;
  return (
    <div className={`hsp ${className}`} ref={box}>
      <span className="hsp-label">Homeserver</span>
      <div className={`hsp-wrap${open ? ' open' : ''}`}>
        <button type="button" className="hsp-glass hsp-trigger" aria-haspopup="listbox" aria-expanded={open} disabled={busy} onClick={() => setOpen(o => !o)}>
          <Entry e={sel} />
          <ChevronDown size={18} className="hsp-chev" />
        </button>
        {open && (
          <div className="hsp-glass hsp-menu" role="listbox" aria-label="Homeservers">
            <Option e={def} on={sel.isDefault} tag="Default" onPick={() => pick(def)} />
            {recent.length > 0 && <div className="hsp-sep"><span>Recently used on this browser</span></div>}
            {recent.map(r => <Option key={r.domain} e={r} on={!sel.isDefault && sel.domain === r.domain} onPick={() => pick(r)} />)}
            <div className="hsp-sep" />
            <button type="button" role="option" aria-selected="false" className="hsp-opt hsp-other" onClick={() => { setOpen(false); setTyping(true); }}>
              <span className="hsp-plus"><Plus size={18} /></span><span className="hsp-txt"><b>Use a different homeserver</b><small>Type its address</small></span>
            </button>
          </div>
        )}
      </div>
      {sel.error && <p className="vc-err hsp-err" role="alert"><TriangleAlert size={14} /> {sel.error}</p>}
      {err && <p className="vc-err hsp-err" role="alert"><TriangleAlert size={14} /> {err}</p>}
      <button type="button" className="btn btn-primary hsp-go" disabled={busy || sel.looking || !!sel.error} onClick={go}>
        {busy ? 'Waiting for sign-in...' : sel.looking ? 'Looking it up...' : <>Continue <ArrowRight size={17} /></>}
      </button>
      {rotur && <button type="button" className="btn btn-surface hsp-go hsp-rotur" disabled={busy} onClick={goRotur}><LogIn size={17} /> {rotur.nookara_identity ? 'Chat with just a Rotur account' : 'Sign in with Rotur'}</button>}
      {rotur && <small className="hsp-foot">{rotur.nookara_identity ? 'No Nookara account needed: you chat in servers as name@rotur.dev. If your Rotur is linked to Nookara, use Continue.' : `Use your originChats account to chat in servers on ${rotur.domain}.`}</small>}
      <small className="hsp-foot">You sign in on the homeserver's own page. Your password never comes here.</small>
    </div>
  );
}

const withProbe = r => (r?.hs ? { ...DEFAULT_ENTRY, hs: r.hs, name: r.hs.name || DEFAULT_ENTRY.name, icon_url: r.hs.icon_url || DEFAULT_ENTRY.icon_url } : DEFAULT_ENTRY);

function Entry({ e }) {
  return (
    <>
      <HomeserverIcon hs={e} className="hsp-ico" />
      <span className="hsp-txt"><b>{e.name || e.domain}<HsVerified domain={e.domain} size={12} /></b><small>{e.domain}</small></span>
    </>
  );
}
function Option({ e, on, tag, onPick }) {
  return (
    <button type="button" role="option" aria-selected={on} className={`hsp-opt${on ? ' on' : ''}`} onClick={onPick}>
      <Entry e={e} />
      {tag && <span className="hsp-tag">{tag}</span>}
      {on && <Check size={16} className="hsp-check" />}
    </button>
  );
}

// "Use a different homeserver": looked up as you type, a moment after the last key
function TypeHomeserver({ onBack, onPick, className }) {
  const [text, setText] = useState('');
  const [look, setLook] = useState({ status: 'idle' }); // idle | looking | ok { hs, hint } | error { error, domain }
  useEffect(() => {
    const t = text.trim();
    if (!t) { setLook({ status: 'idle' }); return undefined; }
    const p = parseHomeserver(t);
    let live = true;
    const timer = setTimeout(() => {
      if (!p) { setLook({ status: 'error', error: 'invalid' }); return; }
      setLook({ status: 'looking', domain: p.domain });
      resolve(p).then(hs => { if (live) setLook({ status: 'ok', hs: { ...hs, hint: p.hint } }); }, e => { if (live) setLook({ status: 'error', error: e?.code || 'unreachable', domain: p.domain }); });
    }, p ? 450 : 1100);
    return () => { live = false; clearTimeout(timer); };
  }, [text]);
  const ok = look.status === 'ok';
  return (
    <form className={`hsp ${className}`} onSubmit={e => { e.preventDefault(); if (ok) onPick(look.hs); }}>
      <span className="hsp-label">Use a different homeserver</span>
      <input className="hsp-glass hsp-input" autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" inputMode="url"
        placeholder="example.org or alice@example.org" aria-label="Homeserver address" value={text} onChange={e => setText(e.target.value)} />
      {look.status === 'looking' && <small className="hsp-foot hsp-looking"><i className="vc-gate-spin" aria-hidden="true" /> Looking for {look.domain}...</small>}
      {ok && (
        <button type="submit" className="hsp-glass hsp-found">
          <Entry e={look.hs} />
          <span className="hsp-found-note">{look.hs.nookara_identity ? <><ShieldCheck size={13} /> Nookara sign-in</> : look.hs.hint ? `as ${look.hs.hint}` : <Globe size={14} />}</span>
        </button>
      )}
      {look.status === 'error' && <p className="vc-err hsp-err" role="alert"><TriangleAlert size={14} /> {RESOLVE_TEXT(look.error, look.domain)}</p>}
      <div className="hsp-row">
        <button type="button" className="btn btn-surface hsp-back" onClick={onBack}><ArrowLeft size={16} /> Back</button>
        <button type="submit" className="btn btn-primary hsp-use" disabled={!ok}>Use this homeserver</button>
      </div>
    </form>
  );
}
