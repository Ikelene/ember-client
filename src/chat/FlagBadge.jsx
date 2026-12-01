// Warning flags on accounts (PROTOCOL §4c.8): the badge on a profile, and the warning at the top of a DM with a flagged account.
import { useEffect, useState } from 'react';
import { ShieldAlert, X, Ban } from 'lucide-react';
import { useChat, socialFriendAction, ask, toggleBlock } from './store.js';
import { useNookaraFlag } from './nkFlags.js';
import { cleanFlag, flagTitle, flagSourceText, flaggedOthers, dismissKey, WARNING_TEXT } from './accountFlags.js';
import { accountName } from './social.js';
import './FlagBadge.css';

const tipOf = f => [flagTitle(f), f.reason, flagSourceText(f)].filter(Boolean).join('\n');
// the small badge next to a name
export function FlagTag({ flag }) {
  const f = cleanFlag(flag);
  if (!f) return null;
  return <span className="vc-flag-tag" title={tipOf(f)} role="note" aria-label={`Warning: ${f.label}`}><ShieldAlert size={13} /> {f.label}</span>;
}
// the box under a name on a profile: what it is, why, and who said so
export function FlagNote({ flag }) {
  const f = cleanFlag(flag);
  if (!f) return null;
  return (
    <div className="vc-flag-note" role="note">
      <ShieldAlert size={16} />
      <div><b>{f.label}</b><span>{f.reason || WARNING_TEXT}</span><small>{flagSourceText(f)}</small></div>
    </div>
  );
}

const dismissed = key => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
// the warning at the top of a DM: flagged = the people in it with a flag, key = what dismissing it remembers
function FlagBanner({ flagged, dmKey, domain, group, blocked, onBlock }) {
  const key = flagged.length ? dismissKey(dmKey, flagged) : '';
  const [hidden, setHidden] = useState(() => !!key && dismissed(key));
  useEffect(() => { setHidden(!!key && dismissed(key)); }, [key]);
  if (!flagged.length || hidden) return null;
  const one = flagged.length === 1 ? flagged[0] : null, f = one ? cleanFlag(one.flag) : null;
  const who = one ? accountName(one, domain) : flagged.map(o => accountName(o, domain)).join(', ');
  const dismiss = () => { try { localStorage.setItem(key, '1'); } catch { /* private mode: for now only */ } setHidden(true); };
  return (
    <div className="vc-flag-banner" role="alert">
      <ShieldAlert size={18} />
      <div className="vc-flag-banner-t">
        <b>{one ? `${who} is flagged: ${f.label}` : `Flagged accounts in this group: ${who}`}</b>
        <span>{WARNING_TEXT}</span>
        {one && f.reason && <span className="why">Reason: {f.reason}</span>}
        <small>{one ? flagSourceText(f) : 'Flagged by homeserver moderators'}</small>
      </div>
      {one && !group && !blocked && onBlock && <button type="button" className="block" onClick={async () => { if (await ask({ title: `Block ${who}?`, text: "They can't send you friend requests or start conversations with you. They aren't told.", confirm: 'Block', danger: true })) onBlock(one); }}><Ban size={14} /> Block</button>}
      <button type="button" className="dismiss" aria-label="Dismiss" title="Dismiss" onClick={dismiss}><X size={15} /></button>
    </div>
  );
}
// a homeserver DM whose other side (anyone in it, in a group) is flagged
export function DmFlagBanner({ id }) {
  const dm = useChat(s => s.social.dms.find(x => x.id === id));
  const domain = useChat(s => s.home?.domain || s.nkHome?.domain || '');
  const blockedList = useChat(s => s.social.blocked);
  const flagged = dm ? flaggedOthers(dm) : [];
  const blocked = flagged.length === 1 && blockedList.some(b => b.id === flagged[0].id);
  return <FlagBanner flagged={flagged} dmKey={id} domain={domain} group={!!dm?.group} blocked={blocked} onBlock={o => socialFriendAction('block', o.id)} />;
}
// one of Nookara's own DMs (view.kind 'dm'): the flag comes from the homeserver that speaks for Nookara accounts (nkFlags.js)
export function NookaraDmFlagBanner({ username }) {
  const flag = useNookaraFlag(username);
  const blocked = useChat(s => !!s.blocks?.some(b => b.username === username));
  const flagged = flag ? [{ id: username, display_name: username, flag }] : [];
  return <FlagBanner flagged={flagged} dmKey={`nk:${String(username).toLowerCase()}`} domain="" blocked={blocked} onBlock={() => toggleBlock(username, false)} />;
}
