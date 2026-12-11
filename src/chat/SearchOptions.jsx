// The "Search options" list under the side panel's search box: pick a filter, then a value (a member, a role, a date...).
import { useEffect, useRef, useState } from 'react';
import { AtSign, Bell, CalendarDays, Hash, Paperclip, Pin, UserRound, Plus, Filter, Search } from 'lucide-react';
import { useChat } from './store.js';
import { Avatar } from './Profile.jsx';

const OPTIONS = [
  { key: 'from', icon: UserRound, hint: 'a user' },
  { key: 'mentions', icon: AtSign, hint: 'a user or role' },
  { key: 'has', icon: Paperclip, hint: 'link, file, image, video, embed, sound' },
  { key: 'in', icon: Hash, hint: 'a channel' },
  { key: 'before', icon: CalendarDays, hint: 'a date' },
  { key: 'after', icon: CalendarDays, hint: 'a date' },
  { key: 'pinned', icon: Pin, hint: 'yes or no' },
  { key: 'mentions me', icon: Bell, hint: 'messages that ping you', insert: 'mentions:me ' },
];
const HAS = ['link', 'file', 'image', 'video', 'embed', 'sound'];
const KEYS = new Set(['from', 'mentions', 'has', 'in', 'before', 'after', 'pinned']);

export const hasFilters = q => /(?:^|\s)(from|mentions|has|in|before|after|pinned):\S/i.test(q);
const lastToken = q => /(\S*)$/.exec(q)[1];
const quote = s => (/\s/.test(s) ? `"${s}"` : s);
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function suggestions(tok, { members, roles, channels }) {
  const at = tok.indexOf(':');
  if (at < 0) {
    const t = tok.toLowerCase();
    return { title: 'Search filters', filters: true, items: OPTIONS.filter(o => !t || o.key.startsWith(t)).map(o => ({ ...o, label: o.key === 'mentions me' ? o.key : o.key + ':', value: o.insert || o.key + ':' })) };
  }
  const key = tok.slice(0, at).toLowerCase();
  const val = tok.slice(at + 1).replace(/^["@#]/, '').toLowerCase();
  if (!KEYS.has(key)) return null;
  const hit = s => String(s || '').toLowerCase().includes(val);
  const people = (members || []).filter(u => u?.username && (hit(u.username) || hit(u.display_name))).slice(0, 8)
    .map(u => ({ face: u, label: u.display_name || u.username, sub: u.display_name && u.display_name !== u.username ? u.username : '', value: `${key}:${u.username} ` }));
  if (key === 'from') return { title: 'Users', items: people };
  if (key === 'mentions') {
    const own = 'me'.startsWith(val) ? [{ icon: Bell, label: 'me', sub: 'messages that ping you', value: 'mentions:me ' }] : [];
    const rs = (roles || []).filter(r => r.name && r.name !== '@everyone' && !r.is_default && hit(r.name)).slice(0, 6)
      .map(r => ({ icon: AtSign, color: r.color, label: r.name, sub: 'role', value: `mentions:${quote(r.name)} ` }));
    return { title: 'Mentions', items: [...own, ...people, ...rs] };
  }
  if (key === 'has') return { title: 'Has', items: HAS.filter(h => h.startsWith(val)).map(h => ({ icon: Paperclip, label: h, value: `has:${h} ` })) };
  if (key === 'pinned') return { title: 'Pinned', items: ['yes', 'no'].filter(v => v.startsWith(val)).map(v => ({ icon: Pin, label: v, value: `pinned:${v} ` })) };
  if (key === 'in') return { title: 'In channel', items: (channels || []).filter(c => c.name && hit(c.name)).slice(0, 8).map(c => ({ icon: Hash, label: c.name, value: `in:${c.name} ` })) };
  const today = new Date(), yest = new Date(Date.now() - 864e5), week = new Date(Date.now() - 7 * 864e5);
  return { title: key === 'before' ? 'Before' : 'After', date: key, items: [['Today', today], ['Yesterday', yest], ['A week ago', week]].map(([l, d]) => ({ icon: CalendarDays, label: l, sub: ymd(d), value: `${key}:${ymd(d)} ` })) };
}

export function SearchOptions({ sid, q, setQ, open, setOpen, inputRef }) {
  const members = useChat(s => s.members[sid]);
  const detail = useChat(s => s.detail[sid]);
  const [active, setActive] = useState(-1);
  const box = useRef(null);
  const tok = lastToken(q);
  const sug = open ? suggestions(tok, { members, roles: detail?.roles, channels: (detail?.channels || []).filter(c => !['voice', 'link', 'category'].includes(c.type)) }) : null;
  const items = sug?.items || [];
  useEffect(() => { setActive(-1); }, [tok, open]);

  const pick = value => {
    setQ(q.slice(0, q.length - tok.length) + value);
    setActive(-1);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return undefined;
    const onKey = e => {
      if (!sug || !items.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => (a + 1) % items.length); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (a <= 0 ? items.length - 1 : a - 1)); }
      else if ((e.key === 'Enter' && active >= 0) || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); e.stopPropagation(); pick(items[Math.max(active, 0)].value); }
      else if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (!open) return undefined;
    const down = e => { if (!box.current?.contains(e.target) && e.target !== inputRef.current) setOpen(false); };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sug || (!items.length && !sug.date)) return null;
  return (
    <div className="vc-search-opts" ref={box} onMouseDown={e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); }}>
      <div className="vc-search-opts-t">{sug.filters ? <Filter size={13} /> : <Search size={13} />}{sug.title}</div>
      {items.map((o, i) => (
        <button type="button" key={o.value + i} className={`${i === active ? 'on' : ''}${sug.filters ? ' filter' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => pick(o.value)}>
          {sug.filters ? <span className="vc-search-chip">{o.label}</span>
            : <>{o.face ? <Avatar user={o.face} size={20} /> : o.icon && <o.icon size={16} style={o.color ? { color: o.color } : undefined} />}<b>{o.label}</b></>}
          {(o.hint || o.sub) && <span className="vc-search-opts-sub">{o.hint || o.sub}</span>}
          <Plus size={15} className="vc-search-opts-add" />
        </button>
      ))}
      {sug.date && <label className="vc-search-opts-date"><CalendarDays size={16} /><span className="vc-search-opts-sub">Pick a date</span><input type="date" onChange={e => e.target.value && pick(`${sug.date}:${e.target.value} `)} /></label>}
    </div>
  );
}

// the filters in the search box drawn as chips (Nat 2026-12-11, like Fluxer): a copy of the text sits behind the input with each
// filter on a chip; the input's own text goes see-through while there is one. The chips only colour the letters (no padding), so
// the caret stays lined up.
const FILTER_RE = /((?:^|(?<=\s))(?:from|mentions|has|in|before|after|pinned):(?:"[^"]*"?|\S*))/gi;
export function SearchMirror({ q, inputRef }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = inputRef.current, m = ref.current;
    if (!el || !m) return undefined;
    const sync = () => { m.scrollLeft = el.scrollLeft; };
    sync();
    el.addEventListener('scroll', sync); el.addEventListener('input', sync); el.addEventListener('keyup', sync); el.addEventListener('click', sync);
    return () => { el.removeEventListener('scroll', sync); el.removeEventListener('input', sync); el.removeEventListener('keyup', sync); el.removeEventListener('click', sync); };
  });
  if (!hasFilters(q) && !/(?:^|\s)(?:from|mentions|has|in|before|after|pinned):/i.test(q)) return null;
  const parts = q.split(FILTER_RE);
  return (
    <div className="vc-search-mirror" ref={ref} aria-hidden="true">
      {parts.map((p, i) => {
        const at = p.indexOf(':');
        return i % 2 && at > 0 ? <span key={i} className="vc-search-tok"><span className="k">{p.slice(0, at + 1)}</span>{p.slice(at + 1)}</span> : <span key={i}>{p}</span>;
      })}
    </div>
  );
}
