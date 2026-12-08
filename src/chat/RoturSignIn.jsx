// "Sign in with Rotur": a homeserver that takes Rotur accounts (rotur.js). Joining a server on another homeserver with one needs a
// sign-in there too, and a pop-up needs a click: instances.js asks for it here (askRotur) and goes on joining once it's done.
import { tilde } from './social.js';
import { useEffect, useState } from 'react';
import { LogIn, TriangleAlert } from 'lucide-react';
import { Dialog } from './Dialogs.jsx';
import { HomeserverIcon } from './HomeserverLogin.jsx';
import { resolve } from './homeserver.js';
import { roturLogin } from './session.js';
import { roturMethod } from './rotur.js';
import { setRoturAsk } from './roturAsk.js';
import { RESOLVE_TEXT } from './homeSessions.js';
import { useChat } from './store.js';

// looked up before the click, so the pop-up opens inside it. hs: null = looking
export function useRoturHome(origin) {
  const [s, setS] = useState({ hs: null, error: '' });
  useEffect(() => {
    let live = true;
    setS({ hs: null, error: '' });
    if (!origin) return undefined;
    const host = new URL(origin).host;
    resolve(origin).then(hs => { if (live) setS(roturMethod(hs) ? { hs, error: '' } : { hs: null, error: `${hs.domain} doesn't take Rotur accounts.` }); },
      e => { if (live) setS({ hs: null, error: RESOLVE_TEXT(e?.code || 'unreachable', host) }); });
    return () => { live = false; };
  }, [origin]);
  return s;
}

export function RoturButton({ origin, want, onDone, className = 'btn btn-primary', label = 'Sign in with Rotur' }) {
  const { hs, error } = useRoturHome(origin);
  const [busy, setBusy] = useState(false);
  async function go() {
    if (busy || !hs) return;
    setBusy(true);
    const s = await roturLogin(hs, { back: { add: origin, ...want } });
    setBusy(false);
    if (s) onDone?.(s);
  }
  return (
    <>
      <button type="button" className={className} disabled={busy || !hs} onClick={go}><LogIn size={15} /> {busy ? 'Waiting for Rotur...' : label}</button>
      {error && <p className="vc-err" role="alert"><TriangleAlert size={14} /> {error}</p>}
    </>
  );
}

export function RoturAskHost() {
  const [a, setA] = useState(null); // { origin, host, want, done(bool) }
  const handle = useChat(s => s.home?.account?.handle || '');
  useEffect(() => setRoturAsk(next => setA(old => { old?.done(false); return next; })), []);
  if (!a) return null;
  const end = ok => { a.done(ok); setA(x => (x === a ? null : x)); };
  return <AskDialog key={a.origin} a={a} handle={handle} end={end} />;
}
function AskDialog({ a, handle, end }) {
  return (
    <Dialog title={`Sign in to ${a.host} too`} onClose={() => end(false)}>
      {close => (
        <>
          <div className="vc-invite-srv"><HomeserverIcon hs={{ domain: a.host, name: a.name, icon_url: a.icon }} /><div><b>{a.name}</b><small>{a.host}</small></div></div>
          <p className="vc-dialog-sub">This server is on another homeserver. Rotur has to tell it who {tilde(handle) || 'you'} is, so you sign in there once. After that it stays signed in.</p>
          <div className="vc-dialog-btns"><span className="grow" /><button type="button" className="btn btn-surface" onClick={close}>Not now</button><RoturButton origin={a.origin} want={a.want} onDone={() => end(true)} /></div>
        </>
      )}
    </Dialog>
  );
}
