// The pop-ups for originChats servers: joining one, what doesn't work there, and how to invite somebody to it.
import { useEffect, useState } from 'react';
import { Check, Copy, Info, ShieldCheck } from 'lucide-react';
import { Dialog } from '../Dialogs.jsx';
import { initials } from '../initials.js';
import { dialog } from '../dialogs.js';
import { useChat, go, errorText } from '../store.js';
import { instOf } from '../ids.js';
import { startSignIn, hasNookara } from '../session.js';
import { hostOf, joinOc, openOcPlace } from '../instances.js';
import { discoverOc } from './index.js';
import { OcChip, OcIcon } from './OcMark.jsx';
import { OC_LIMITS, OC_WORKS, ocAsks, ocInviteLink } from './text.js';

const Limits = () => <ul className="oc-limits">{OC_LIMITS.map(([what, why]) => <li key={what}><b>{what}</b><span>{why}</span></li>)}</ul>;
const Icon = ({ src, name }) => { const [bad, setBad] = useState(false); return <span className="vc-srv-ico lg">{src && !bad ? <img src={src} alt="" onError={() => setBad(true)} /> : initials(name)}</span>; };
const Card = ({ info, origin }) => (
  <div className="oc-card">
    <Icon src={info?.icon_url} name={info?.name || hostOf(origin)} />
    <div><b>{info?.name || hostOf(origin)}</b><small>{hostOf(origin)}</small><OcChip /></div>
  </div>
);

export function OcAbout({ origin, onClose }) {
  const inst = useChat(s => s.instances.find(i => i.origin === origin));
  return (
    <Dialog title="This is an originChats server" sub={`${inst?.name || hostOf(origin)} runs on originChats, a different chat platform made by the people behind rotur. You're there with your Nookara account.`} onClose={onClose} wide>
      {close => (
        <>
          <p className="oc-works"><b>Works:</b> {OC_WORKS}</p>
          <Limits />
          <p className="oc-works">Messages you send there are kept by that server, and its own staff and rules apply.</p>
          <div className="vc-dialog-btns"><span className="grow" /><button type="button" className="btn btn-primary" onClick={close}>Got it</button></div>
        </>
      )}
    </Dialog>
  );
}

// over the channels of an originChats server
export const OcStrip = ({ origin }) => (
  <button type="button" className="oc-strip" onClick={() => dialog('oc-about', null, { origin })}>
    <OcIcon size={20} /><span><b>originChats server</b><small>Some things are limited here</small></span><Info size={15} />
  </button>
);

const FIELDS = {
  password: ['Server password', 'password'],
  invite: ['Invite code', 'text'],
};
// then: the link that led here (parseEmberLink), opened once I'm in
export function OcJoin({ origin, info: known, invite, then, onClose }) {
  const [info, setInfo] = useState(known || null);
  const [err, setErr] = useState('');
  const [asks, setAsks] = useState(null); // password | invite | application: what it wants to hear
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const open = useChat(s => s.servers.find(x => x.inst === origin));
  const on = useChat(s => s.instances.find(i => i.origin === origin)?.status === 'open');
  useEffect(() => {
    if (info) { if (!asks) setAsks({ password: 'password', invite: invite ? null : 'invite' }[info.oc.mode] || null); return; }
    discoverOc(origin).then(d => setInfo(d.info)).catch(() => setErr("Couldn't reach that server. It may be offline."));
  }, [info]); // eslint-disable-line react-hooks/exhaustive-deps
  const signedIn = hasNookara();
  async function join(e, close) {
    e.preventDefault();
    if (!signedIn) { startSignIn(); return; }
    setBusy(true); setErr('');
    try {
      const r = await joinOc(origin, info, { invite, ...(asks && value.trim() ? { [asks]: value.trim() } : {}) });
      close(); setTimeout(() => (then ? openOcPlace(then) : go({ kind: 'server', sid: r.sid })), 200);
    } catch (er) {
      const next = ocAsks(er.message);
      if (next && next !== asks) { setAsks(next); setValue(''); }
      setErr(errorText(er.message));
    }
    setBusy(false);
  }
  const closed = info && !info.oc.federates;
  return (
    <Dialog title="Join an originChats server" sub="originChats is a different chat platform. You can chat on this server with your Nookara account." onClose={onClose} wide>
      {close => (
        <form onSubmit={e => join(e, close)}>
          <Card info={info} origin={origin} />
          {closed && <p className="oc-err">This server doesn't take accounts from other platforms yet, so you can't join it from Ember. Its owner has to update originChats.</p>}
          {!closed && (
            <>
              <details className="oc-sum"><summary>What's limited on originChats servers</summary><Limits /></details>
              <p className="oc-works">The server sees your Nookara username, profile picture and status. It keeps what you write there, and its own staff and rules apply.</p>
              {FIELDS[asks] && <label className="vc-field"><span>{FIELDS[asks][0]}</span><input className="form-input" autoFocus type={FIELDS[asks][1]} autoComplete="off" value={value} onChange={e => setValue(e.target.value)} /></label>}
              {asks === 'application' && <label className="vc-field"><span>Why you'd like to join</span><textarea className="form-input" autoFocus rows={4} maxLength={1000} value={value} onChange={e => setValue(e.target.value)} /></label>}
            </>
          )}
          {err && <p className="oc-err" role="alert">{err}</p>}
          <div className="vc-dialog-btns">
            <span className="grow" />
            <button type="button" className="btn btn-surface" onClick={close}>Cancel</button>
            {!closed && (open && on ? <button type="button" className="btn btn-primary" onClick={() => { close(); go({ kind: 'server', sid: open.sid }); }}>Open</button>
              : <button type="submit" className="btn btn-primary" disabled={busy || !info || (!!asks && !value.trim())}><ShieldCheck size={15} /> {!signedIn ? 'Sign in with Nookara' : busy ? 'Joining...' : asks === 'application' ? 'Ask to join' : 'Join with Nookara'}</button>)}
          </div>
        </form>
      )}
    </Dialog>
  );
}

export function OcInvite({ sid, onClose }) {
  const origin = instOf(sid), name = useChat(s => s.servers.find(x => x.sid === sid)?.name);
  const [copied, setCopied] = useState(false);
  const link = ocInviteLink(origin);
  return (
    <Dialog title={`Invite people to ${name || 'this server'}`} sub="This is an originChats link. It opens there with a Rotur account, and you can paste it into Ember's Join a server to use a Nookara account." onClose={onClose}>
      <div className="oc-copy">
        <input className="form-input" readOnly value={link} onFocus={e => e.target.select()} />
        <button type="button" className="btn btn-primary" onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy'}</button>
      </div>
    </Dialog>
  );
}
