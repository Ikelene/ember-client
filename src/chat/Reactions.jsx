// Reactions under a message (server channels): chips with counts, click to add / remove yours, + to pick a new one.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { instOpt, instOf } from './ids.js';
import { isOc } from './instances.js';
import { customEmoji, getState, useChat } from './store.js';
import { personName, displayNameOf, useDisplayNamesVersion, wantDisplayNames } from './displayNames.js';
import { frequentReactions } from './reactionUsage.js';
import { reactionId } from './msg-actions.js';
import EmojiPicker from './EmojiPicker.jsx';
import { Twemoji } from './emoji.jsx';
import { ReactorFaces } from './ReactionsView.jsx';
import { openReactionsView } from './reactionsView.js';
import { openMenu } from './menus.js';
import { Users } from 'lucide-react';
import './Reactions.css';
import { CUSTOM, customId, customInfo, accountOf, stableKey, nameOf, setReaction } from './reactions.js';

function communityOf(id, inst) {
  for (const b of Object.values(getState().msgs)) {
    const m = b?.list?.find(x => x.id === id && (!inst || instOf(x.channel) === inst));
    if (m?.server) return m.server;
  }
  const v = getState().view;
  return v.kind === 'channel' && (!inst || instOf(v.sid) === inst) ? v.sid : null;
}
function EmojiNode({ emoji, info, sid }) {
  const c = CUSTOM.exec(emoji), eid = customId(emoji);
  const meta = info || customInfo(emoji, sid);
  if (eid) {
    const name = meta?.name || c?.[2] || 'deleted_emoji';
    const url = meta ? meta.url : c ? customEmoji(c[3], c[1]) : null;
    return url ? <><img className="vc-react-img" src={url} alt={`:${name}:`} draggable={false} onError={e => { e.currentTarget.hidden = true; e.currentTarget.nextSibling.hidden = false; }} /><span className="vc-react-missing" hidden>:{name}:</span></> : <span className="vc-react-missing">:{name}:</span>;
  }
  return <Twemoji char={emoji} className="vc-react-img" />;
}
export const ReactionEmoji = EmojiNode;

export function QuickReactions({ id, inst, selected = [], onDone, limit = 6, className = 'vc-quick-reactions', sid: sidIn }) {
  const account = accountOf(inst);
  const groups = useChat(s => s.emojis);
  const sid = sidIn !== undefined ? sidIn : communityOf(id, inst);
  const [emojis, setEmojis] = useState(() => frequentReactions(account, limit));
  useEffect(() => {
    const sync = () => setEmojis(frequentReactions(account, limit));
    addEventListener('vc-reaction-usage', sync); addEventListener('storage', sync);
    return () => { removeEventListener('vc-reaction-usage', sync); removeEventListener('storage', sync); };
  }, [account]);
  return <div className={className} role="group" aria-label="Quick reactions">
    {emojis.filter(e => !customId(e) || customInfo(e, sid, groups)).map(emoji => <button type="button" key={emoji} aria-label={`${selected.some(e => stableKey(e) === stableKey(emoji)) ? 'Remove' : 'React with'} ${nameOf(emoji, null, sid)}`} aria-pressed={selected.some(e => stableKey(e) === stableKey(emoji))} title={nameOf(emoji, null, sid)} onClick={() => { onDone(); setReaction(id, emoji, !selected.some(e => stableKey(e) === stableKey(emoji)), inst); }}>
<EmojiNode emoji={emoji} sid={sid} /></button>)}
  </div>;
}

export function Reactions({ m, me, canReact }) {
  useDisplayNamesVersion(); // (the tooltips read display names)
  if (!m.reactions?.length) return null;
  // who reacted, by display name (an Ember server's member list first: its own name for them wins)
  const nameFor = n => { const mem = m.server && getState().members[m.server]?.find(x => x.username === n); return personName(mem || { username: n }, displayNameOf(n)) || n; };
  const rid = reactionId(m);
  return (
    <div className="vc-reacts">
      {m.reactions.map(r => {
        const mine = r.users.includes(me);
        const others = r.count - r.users.length;
        const who = `${r.users.slice(0, 8).map(nameFor).join(', ')}${r.users.length > 8 || others > 0 ? ` and ${r.count - Math.min(8, r.users.length)} more` : ''}`;
        return (
          <button type="button" key={r.emoji} className={`vc-react${mine ? ' on' : ''}`} disabled={!canReact} onMouseEnter={() => wantDisplayNames(r.users.slice(0, 8))} title={`${who} reacted with ${nameOf(r.emoji, r.emoji_id ? r : null, m.server)}`} onClick={() => setReaction(rid, r.emoji, !mine, instOpt(m.channel))}
            onContextMenu={e => { e.preventDefault(); e.stopPropagation(); openMenu(e, [{ label: 'View Reactions', icon: Users, onClick: () => openReactionsView(m, r.emoji) }]); }}>
            <EmojiNode emoji={r.emoji} info={r.emoji_id ? r : null} sid={m.server} /><span>{r.count}</span><ReactorFaces r={r} sid={m.server} />
          </button>
        );
      })}
    </div>
  );
}

// one picker for the whole page, opened from a message's + / hover button / right-click menu
export function ReactionPickerHost() {
  const [at, setAt] = useState(null); // { id, rect }
  useEffect(() => {
    const on = e => setAt(e.detail);
    addEventListener('vc-react-pick', on);
    return () => removeEventListener('vc-react-pick', on);
  }, []);
  if (!at) return null;
  const r = at.rect;
  const W = 352, H = 430;
  const style = { left: Math.max(8, Math.min(r.right - W, innerWidth - W - 8)), top: r.top - H - 8 > 8 ? r.top - H - 8 : Math.min(r.bottom + 8, innerHeight - H - 8) };
  return createPortal(
    <div className="vc-react-pop" style={style}>
      <EmojiPicker reactionSid={at.inst && !isOc(at.inst) ? communityOf(at.id, at.inst) : undefined} onPick={emoji => { setReaction(at.id, emoji, true, at.inst); setAt(null); }} onClose={() => setAt(null)} />
    </div>,
    document.body,
  );
}
