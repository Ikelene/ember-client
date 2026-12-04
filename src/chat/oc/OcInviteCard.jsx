// The card for an invite to an originChats server (https://originchats.com/invite/<server>[/<code>]) in a message.
// What it shows comes from that server itself when this device talks to it already or originChats hosts it, else Nookara (or the
// homeserver the message is on) reads originChats' invite page: opening a channel never tells somebody's own server I was there.
import { useEffect, useState } from 'react';
import { apiFetch } from '../../api.js';
import { useChat, hashFor, openLink } from '../store.js';
import { initials } from '../initials.js';
import { joinAndOpen } from '../instances.js';
import { OcChip } from './OcMark.jsx';
import { inviteFromInfo, inviteFromPage, ocHosted, parseOcInvite } from './text.js';

const KEEP = 5 * 60e3;
const cache = new Map(); // origin -> { at, p }
function ask(origin, url, { inst, priv, direct }) {
  const hit = cache.get(origin);
  if (hit && Date.now() - hit.at < KEEP) return hit.p;
  const p = (direct
    ? fetch(`${origin}/info`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) }).then(r => (r.ok ? r.json() : null)).then(d => inviteFromInfo(d, origin))
    : (inst ? apiFetch(`/chat/unfurl?url=${encodeURIComponent(url)}`, { inst }) : apiFetch('/chat/unfurl', { method: 'POST', body: JSON.stringify({ url, private: priv }) })).then(d => inviteFromPage(d.embed))
  ).catch(() => null);
  cache.set(origin, { at: Date.now(), p });
  return p;
}

// look: false = nothing is asked, the card says just the address. inst: the homeserver the message is on (undefined: Nookara)
function OcInviteCard({ url, r, inst, priv, look }) {
  const host = r.origin.replace('https://', '');
  const conn = useChat(s => s.instances.find(i => i.origin === r.origin));
  const mine = useChat(s => s.servers.find(x => x.inst === r.origin));
  const direct = !!conn || ocHosted(host);
  const [d, setD] = useState(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    if (!look) return undefined;
    let live = true;
    ask(r.origin, url, { inst, priv, direct }).then(v => { if (live) setD(v); });
    return () => { live = false; };
  }, [look, r.origin]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = mine?.name || d?.name || host, icon = mine?.icon || d?.icon;
  const open = () => (mine ? openLink(hashFor({ kind: 'server', sid: mine.sid })) : joinAndOpen(r.origin, r.invite, undefined, { oc: true }));
  return (
    <div className="vc-invite-card vl-rise">
      {d?.banner && <div className="vc-invite-banner" style={{ backgroundImage: `url("${d.banner}")` }} />}
      <small className="vc-invite-kicker">You've been invited to join a server</small>
      <div className="vc-invite-main">
        <span className="vc-srv-ico lg">{icon && !bad ? <img src={icon} alt="" onError={() => setBad(true)} /> : initials(name)}</span>
        <div className="vc-invite-info">
          <b title={name}>{name}</b>
          <span className="oc-invite-line">
            {d?.online != null && <><i className="dot on" /> {d.online} online</>}
            {d?.members != null && <><i className="dot" /> {d.members} member{d.members === 1 ? '' : 's'}</>}
            <OcChip />
          </span>
        </div>
        <button type="button" className="btn btn-primary" onClick={open}>{mine ? 'Open' : 'Join'}</button>
      </div>
    </div>
  );
}
export const OcInviteCards = ({ urls, ...rest }) => [...new Map((urls || []).map(u => [u, parseOcInvite(u)]).filter(([, r]) => r).map(([u, r]) => [r.origin + (r.invite || ''), [u, r]])).values()].map(([u, r]) => <OcInviteCard key={u} url={u} r={r} {...rest} />);
