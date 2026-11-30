// The member list's bridged groups (ember-server PROTOCOL §16.8): for each linked Discord / Fluxer guild or Matrix rooms, who is
// online (part "on", above Ember's own Offline group) and who is offline (part "off", below it). A bridged person opens a small bridged-profile card
// (Profile.jsx BridgedCard), not an Ember profile: they aren't members here (no roles, no DMs).
import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useChat } from './store.js';
import { Avatar } from './Profile.jsx';
import { BotTag } from './Bots.jsx';
import { PlatformIcon } from './platforms.jsx';
import { sectionsFor, splitBridge, bridgedSubtitle, dotOf, bridgedFace, PLATFORM_LABEL } from './bridgedMembers.js';

export function BridgedSections({ sid, cid, onUser, part }) {
  const bridges = useChat(s => s.bridged[sid]);
  const sections = useMemo(() => sectionsFor(bridges, cid).map(b => ({ b, groups: splitBridge(b) })), [bridges, cid]);
  const [shut, setShut] = useState(() => new Set());
  const [shown, setShown] = useState({}); // group key -> how many show (offline groups start at 60)
  const flip = k => setShut(x => { const n = new Set(x); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  if (!sections.length) return null;
  return sections.flatMap(({ b, groups }) => groups.filter(g => !part || (part === 'off') === !!g.offline).map(g => {
    const label = PLATFORM_LABEL[b.platform];
    const max = g.offline ? shown[g.key] || 60 : Infinity;
    return (
      <div key={g.key} className="vc-mgroup vc-mgroup-bridged">
        <button type="button" className="vc-cat-name vc-mgroup-head" aria-expanded={!shut.has(g.key)} onClick={() => flip(g.key)}
          title={b.big ? `Bridged from ${label}. A big server: only people online are listed.` : `Bridged from ${label}`}>
          <PlatformIcon p={b.platform} size={13} /><span className="vc-mgroup-t">{g.label}</span>
          <span className="vc-mgroup-n"> - {g.members.length}</span>
          <span className="grow" /><ChevronDown size={14} className={shut.has(g.key) ? 'shut' : ''} />
        </button>
        {!shut.has(g.key) && g.members.slice(0, max).map(p => {
          const sub = bridgedSubtitle(p);
          const who = { bridged: p, platform: b.platform, guild: b.guild };
          return (
            <button type="button" key={p.id} className={`vc-member vc-member-bridged vl-rise${p.status === 'offline' ? ' off' : ''}`} onClick={e => onUser?.(p.name, e.currentTarget, 'left', who)}>
              <Avatar user={bridgedFace(p)} size={34} status={dotOf(p)} ghost={false} />
              <span className="vc-member-txt">
                <b><span className="vc-member-bname">{p.name}</span><PlatformIcon p={b.platform} size={12} />{p.bot && <BotTag small />}</b>
                {sub && <small>{sub}</small>}
              </span>
            </button>
          );
        })}
        {!shut.has(g.key) && g.members.length > max && <button type="button" className="vc-more" onClick={() => setShown(x => ({ ...x, [g.key]: max + 100 }))}>Show more</button>}
      </div>
    );
  }));
}
