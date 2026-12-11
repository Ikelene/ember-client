// The Members page (Nat 2026-12-11, like Fluxer's): a table of everyone in a server, for people with Manage users. It opens from
// "Members" at the top of the channel list and covers the chat until you pick a channel. Search by name or ID, sort, pages.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Users, Search, ArrowDownUp, RefreshCw, MoreVertical, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useChat, loadMembers, loadMoreMembers } from './store.js';
import { rolesOf, useNameStyle, colorFrom } from './perms.js';
import { useNameLook } from './useLook.js';
import { LookName } from './nameLook.jsx';
import { Avatar } from './Profile.jsx';
import { userMenu, openMenu } from './menus.js';
import { useName } from './displayNames.js';
import { isInst } from './ids.js';
import { tilde } from './social.js';
import './MembersView.css';

// which server's Members page is open (one at a time; null = none)
let openSid = null;
const subs = new Set();
const setOpen = v => { if (openSid === v) return; openSid = v; subs.forEach(f => f()); };
export const openMembers = sid => setOpen(sid);
export const closeMembers = () => setOpen(null);
const sub = f => { subs.add(f); return () => subs.delete(f); };
export const useMembersOpen = sid => useSyncExternalStore(sub, () => !!sid && openSid === sid);

// "3 weeks ago", "last month", "2 years ago"
export function since(t, now = Date.now()) {
  const at = new Date(t).getTime();
  if (!at) return '';
  const d = Math.floor(Math.max(0, now - at) / 86400000);
  if (d < 1) return 'today';
  if (d < 2) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  if (d < 14) return 'last week';
  if (d < 30) return `${Math.floor(d / 7)} weeks ago`;
  const mo = Math.floor(d / 30.44);
  if (mo < 2) return 'last month';
  if (mo < 12) return `${mo} months ago`;
  const y = Math.floor(d / 365.25);
  return y < 2 ? 'last year' : `${y} years ago`;
}
const dayOf = t => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '');
const stamp = t => new Date(t || 0).getTime() || 0;

const SORTS = [
  ['new', 'Newest members'],
  ['old', 'Oldest members'],
  ['az', 'Name, A to Z'],
  ['za', 'Name, Z to A'],
  ['acc-new', 'Newest accounts'],
  ['acc-old', 'Oldest accounts'],
];

function NameCell({ sid, m }) {
  const shown = useName(m) || m.username;
  const key = useNameStyle(sid, m);
  const look = useNameLook(sid, m);
  const color = colorFrom(key);
  return (
    <span className="mv-name">
      <b style={color ? { color } : undefined}>{look ? <LookName user={look} color={color}>{shown}</LookName> : shown}{m.bot && <span className="mv-bot">BOT</span>}</b>
      <small>{tilde(m.handle || m.username)}</small>
    </span>
  );
}

function RolesCell({ sid, m }) {
  useChat(s => s.detail[sid]); // (redraw when roles change)
  const roles = [...(m.role === 'owner' ? [{ name: 'Owner', color: '#f0b232' }] : []), ...rolesOf(sid, m.username)];
  if (!roles.length) return null;
  const [first, ...rest] = roles;
  return (
    <span className="mv-roles">
      <span className="mv-role"><i style={{ background: first.color || 'var(--dim)' }} />{first.name}</span>
      {rest.length > 0 && <span className="mv-role more" data-tip={rest.map(r => r.name).join(', ')}>+{rest.length}</span>}
    </span>
  );
}

export function MembersView({ sid, onUser }) {
  const members = useChat(s => s.members[sid]);
  const more = useChat(s => s.membersMore?.[sid]);
  const people = useChat(s => s.people);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('new');
  const [per, setPer] = useState(25);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadMembers(sid); }, [sid]);
  useEffect(() => { setPage(0); }, [q, sort, per, sid]);
  useEffect(() => { const k = e => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.vc-ctx, .vc-modal-back')) closeMembers(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);

  const accountOf = m => m.created_at || m.account_created_at || people[m.username]?.created_at || null;
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/^@/, '');
    const all = (members || []).filter(m => !needle || [m.username, m.nick, m.display_name, m.handle, m.id != null ? String(m.id) : ''].some(x => x && String(x).toLowerCase().includes(needle)));
    const name = m => (m.nick || m.display_name || m.username || '').toLowerCase();
    const by = {
      new: (a, b) => stamp(b.joined_at) - stamp(a.joined_at),
      old: (a, b) => (stamp(a.joined_at) || Infinity) - (stamp(b.joined_at) || Infinity),
      az: (a, b) => name(a).localeCompare(name(b)),
      za: (a, b) => name(b).localeCompare(name(a)),
      'acc-new': (a, b) => stamp(accountOf(b)) - stamp(accountOf(a)),
      'acc-old': (a, b) => (stamp(accountOf(a)) || Infinity) - (stamp(accountOf(b)) || Infinity),
    }[sort];
    return [...all].sort(by);
  }, [members, people, q, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const pages = Math.max(1, Math.ceil(list.length / per));
  const at = Math.min(page, pages - 1);
  const rows = list.slice(at * per, at * per + per);
  const total = members?.length || 0;
  const refresh = async () => { setBusy(true); try { await loadMembers(sid); } finally { setBusy(false); } };
  const sortMenu = e => openMenu(e, SORTS.map(([id, label]) => ({ label, checked: sort === id, onClick: () => setSort(id) })));
  const perMenu = e => openMenu(e, [10, 25, 50, 100].map(n => ({ label: String(n), checked: per === n, onClick: () => setPer(n) })));
  const rowMenu = (e, m, el) => { e.preventDefault(); e.stopPropagation(); userMenu(e, m.username, { sid, onProfile: () => onUser?.(m.username, el, 'left', isInst(sid) ? m : undefined) }); };
  const showAccount = (members || []).some(m => accountOf(m));

  return (
    <section className="mv" aria-label="Members">
      <header className="mv-top">
        <Users size={20} /><b>Members</b>
        <span className="grow" />
        <button type="button" className="vc-ico-btn" data-tip="Refresh" onClick={refresh} disabled={busy}><RefreshCw size={18} className={busy ? 'mv-spin' : ''} /></button>
        <button type="button" className="vc-ico-btn" data-tip="Close" onClick={closeMembers}><X size={18} /></button>
      </header>
      <div className="mv-body">
        <div className="mv-bar">
          <h2>{sort === 'new' ? 'Recent members' : 'Members'} <small>{members ? `Showing ${rows.length} of ${list.length === total ? `${total} total` : `${list.length} found, ${total} total`} members` : 'Loading…'}</small></h2>
          <span className="grow" />
          <label className="mv-search"><Search size={15} /><input placeholder="Search by username or ID" value={q} onChange={e => setQ(e.target.value)} />{q && <button type="button" aria-label="Clear" onClick={() => setQ('')}><X size={13} /></button>}</label>
          <button type="button" className="mv-btn" onClick={sortMenu}><ArrowDownUp size={15} /> Sort</button>
        </div>
        <div className="mv-table-wrap">
          <table className="mv-table">
            <thead><tr><th>Name</th><th>Member since</th>{showAccount && <th>Account made</th>}<th>Roles</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {!members && <tr><td colSpan={5}><div className="vc-loading"><i /><i /><i /></div></td></tr>}
              {members && !rows.length && <tr><td colSpan={5} className="mv-empty">{q ? 'No one matches that.' : 'No members yet.'}</td></tr>}
              {rows.map(m => (
                <tr key={m.id ?? m.username} onClick={e => onUser?.(m.username, e.currentTarget.querySelector('.vc-av') || e.currentTarget, 'left', isInst(sid) ? m : undefined)} onContextMenu={e => rowMenu(e, m, e.currentTarget)}>
                  <td><span className="mv-who"><Avatar user={m} size={34} /><NameCell sid={sid} m={m} /></span></td>
                  <td title={dayOf(m.joined_at)}>{since(m.joined_at) || '—'}</td>
                  {showAccount && <td title={dayOf(accountOf(m))}>{since(accountOf(m)) || '—'}</td>}
                  <td><RolesCell sid={sid} m={m} /></td>
                  <td className="mv-act"><button type="button" className="mv-dots" aria-label={`More for ${m.username}`} onClick={e => rowMenu(e, m, e.currentTarget.closest('tr'))}><MoreVertical size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mv-foot">
          <span>Rows per page</span>
          <button type="button" className="mv-btn" onClick={perMenu}>{per}</button>
          {more != null && <button type="button" className="mv-btn" onClick={() => loadMoreMembers(sid)}>Load more members</button>}
          <span className="grow" />
          {pages > 1 && (
            <span className="mv-pages">
              <button type="button" className="mv-pg" disabled={at === 0} aria-label="Previous page" onClick={() => setPage(at - 1)}><ChevronLeft size={16} /></button>
              {Array.from({ length: pages }, (_, i) => i).filter(i => i === 0 || i === pages - 1 || Math.abs(i - at) <= 1).map((i, k, arr) => (
                <span key={i} className="mv-pg-wrap">{k > 0 && i - arr[k - 1] > 1 && <span className="mv-gap">…</span>}<button type="button" className={`mv-pg${i === at ? ' on' : ''}`} onClick={() => setPage(i)}>{i + 1}</button></span>
              ))}
              <button type="button" className="mv-pg" disabled={at >= pages - 1} aria-label="Next page" onClick={() => setPage(at + 1)}><ChevronRight size={16} /></button>
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
