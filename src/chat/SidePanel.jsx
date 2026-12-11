// The right-hand side panel: one place for the people here, pinned messages, your Inbox and search, switched by the icon
// tabs along its top. Server channel: Members / Pins / Inbox / Search. DM: Profile / Pins / Inbox. Group chat: Members / Pins / Inbox.
// The Inbox (Inbox.jsx) has requests, unread messages and notifications, plus Saved; it took over the bell.
import { useEffect, useRef, useState } from 'react';
import { Inbox as InboxIco, Pin, Search, UserRound, Users, X, Hash } from 'lucide-react';
import { apiFetch } from '../api.js';
import { getState, jumpToMessage, toast, errorText, keyOf } from './store.js';
import { MemberList } from './Parts.jsx';
import { PinsPanel } from './MsgTools.jsx';
import { ProfileCard, Avatar } from './Profile.jsx';
import { snippet } from './dashboard.js';
import { stampOf } from './text.jsx';
import { shownName } from './aliases.js';
import { Inbox, InboxRow, InboxNote } from './Inbox.jsx';
import { useInboxCount } from './inboxCount.js';
import { SearchOptions, SearchMirror, hasFilters } from './SearchOptions.jsx';

const TAB_KEY = 'bf_panel_tab';
const savedTab = () => { try { return localStorage.getItem(TAB_KEY) || 'people'; } catch { return 'people'; } };

export function SidePanel({ view, channel, detail, group, onUser, onLeaveGroup, onClose }) {
  const [tab, setTabRaw] = useState(savedTab);
  const setTab = t => { setTabRaw(t); try { localStorage.setItem(TAB_KEY, t); } catch { /* fine */ } };
  const isServer = view.kind === 'channel';
  const pinnable = isServer ? channel && (['text', 'logs', 'welcome', undefined].includes(channel.type) || (channel.type === 'dynamic' && channel.config?.mode === 'chat') || (channel.type === 'game' && channel.config?.purpose === 'chat')) : view.kind === 'dm' || view.kind === 'group';
  const tabs = [
    ['people', view.kind === 'dm' ? UserRound : Users, view.kind === 'dm' ? 'Profile' : 'Members'],
    pinnable && ['pins', Pin, 'Pinned messages'],
    ['inbox', InboxIco, 'Inbox'],
    isServer && ['search', Search, 'Search'],
  ].filter(Boolean);
  const cur = tabs.some(t => t[0] === tab) ? tab : 'people';
  const curTab = tabs.find(t => t[0] === cur);
  const inboxN = useInboxCount();
  // "See all pinned messages" (system line) and other places that want the pins open
  useEffect(() => { const f = () => setTab('pins'); addEventListener('vc-open-pins', f); return () => removeEventListener('vc-open-pins', f); }, []);
  useEffect(() => { const f = e => setTab(e.detail || 'inbox'); addEventListener('vc-panel-tab', f); return () => removeEventListener('vc-panel-tab', f); }, []);
  return (
    <aside className="vc-panel" aria-label="Side panel">
      {/* the header (Nat 2026-12-09: not originChats' row of equal tabs): what's open, by name, on the left; the switch as
          small icons on the right, the open one marked by a short accent line under it */}
      <div className="vc-panel-tabs vc-ptabs" role="tablist">
        <span className="vc-ptitle">
          <b>{curTab[2]}</b>
          {cur === 'people' && view.kind === 'group' && group && <span className="vc-panel-count">{group.members.length}</span>}
        </span>
        <span className="vc-ptabs-btns">
          {tabs.map(([k, Icon, label]) => (
            <button type="button" key={k} role="tab" aria-selected={cur === k} className={cur === k ? 'on' : ''} title={label} aria-label={label} onClick={() => setTab(k)}>
              <Icon size={17} />
              {k === 'inbox' && inboxN > 0 && <span className="vc-panel-dot">{inboxN > 99 ? '99+' : inboxN}</span>}
            </button>
          ))}
          {onClose && <button type="button" className="vc-panel-close" aria-label="Close the side panel" onClick={onClose}><X size={17} /></button>}
        </span>
      </div>
      <div className="vc-panel-body" key={`${cur}-${view.sid || view.username || view.room}`}>
        {cur === 'people' && isServer && <MemberList sid={view.sid} cid={view.cid} onUser={onUser} embedded />}
        {cur === 'people' && view.kind === 'dm' && <div className="vc-panel-profile"><ProfileCard username={view.username} dm onExpand={rect => dispatchEvent(new CustomEvent('vc-open-big', { detail: { username: view.username, rect, dm: true } }))} /></div>}
        {cur === 'people' && view.kind === 'group' && group && (
          <div className="vc-panel-scroll">
            {group.members.map((u, i) => (
              <button type="button" key={u} className="vc-member vl-rise" style={{ '--i': i }} onClick={e => onUser(u, e.currentTarget, 'left')}>
                <Avatar user={{ username: u, pfp: getState().people[u]?.pfp }} size={32} status={getState().presence[u]?.status || undefined} />
                <span className="vc-member-txt"><b>{u}</b>{u === group.owner && <small>Group owner</small>}</span>
              </button>
            ))}
            <button type="button" className="vc-more danger" onClick={onLeaveGroup}>Leave group</button>
          </div>
        )}
        {cur === 'pins' && <div className="vc-panel-scroll"><PinsPanel channel={channel} sid={view.sid} view={isServer ? undefined : view} dm={!!view.dm} onClose={() => setTab('people')} embedded /></div>}
        {cur === 'inbox' && <Inbox />}
        {cur === 'search' && isServer && <SearchTab view={view} channel={channel} detail={detail} />}
      </div>
    </aside>
  );
}

// ── Search (this server, or just this channel) ──
function SearchTab({ view, channel, detail }) {
  const [q, setQ] = useState('');
  const [scope, setScope] = useState('server');
  const [res, setRes] = useState(null); // { q, results, total }
  const [opts, setOpts] = useState(false);
  const input = useRef(null);
  async function run(e) {
    e?.preventDefault();
    setOpts(false);
    const text = q.trim();
    if (!text || !channel) { setRes(null); return; }
    setRes({ q: text, results: null });
    if (view.dm) { // a homeserver DM is sealed: the homeserver can't search it, so this device searches what it has opened
      const words = text.toLowerCase().split(/\s+/).filter(Boolean);
      const list = (getState().msgs[keyOf(view)]?.list || []).filter(m => !m.pending && words.every(w => String(m.body || '').toLowerCase().includes(w))).reverse();
      setRes({ q: text, results: list.map(m => ({ ...m, channel: m.channel || view.cid })), total: list.length, local: true });
      return;
    }
    try {
      const tz = `&tz=${new Date().getTimezoneOffset()}`;
      const d = scope === 'server' ? await apiFetch(`/chat/servers/${view.sid}/search?q=${encodeURIComponent(text)}${tz}`)
        : hasFilters(text) ? await apiFetch(`/chat/servers/${view.sid}/search?q=${encodeURIComponent(`${text} in:${channel.name}`)}${tz}`)
          : await apiFetch(`/chat/channels/${channel.cid}/search?q=${encodeURIComponent(text)}`);
      setRes({ q: text, results: d.messages, total: d.total ?? d.messages.length });
    } catch (er) { toast(errorText(er.message)); setRes(null); }
  }
  return (
    <div className="vc-inbox">
      <div className="vc-panel-search-wrap">
      <form className="vc-panel-search" onSubmit={run}>
        <Search size={15} />
        <span className={`vc-search-field${q && /(?:^|\s)(?:from|mentions|has|in|before|after|pinned):/i.test(q) ? ' chips' : ''}`}><SearchMirror q={q} inputRef={input} /><input ref={input} autoFocus value={q} onFocus={() => setOpts(true)} onClick={() => setOpts(true)} onChange={e => { setQ(e.target.value); setOpts(true); }} placeholder={view.dm ? 'Search this conversation' : scope === 'server' ? `Search ${detail?.server.name || 'this server'}` : `Search #${channel?.name || ''}`} /></span>
        {q && <button type="button" className="vc-ico-btn" title="Clear" onClick={() => { setQ(''); setRes(null); input.current?.focus(); }}><X size={14} /></button>}
      </form>
      {!view.dm && <SearchOptions sid={view.sid} q={q} setQ={setQ} open={opts} setOpen={setOpts} inputRef={input} />}
      </div>
      {!view.dm && <div className="vc-panel-scope">
        <button type="button" className={scope === 'server' ? 'on' : ''} onClick={() => setScope('server')}>Whole server</button>
        <button type="button" className={scope === 'channel' ? 'on' : ''} onClick={() => setScope('channel')}><Hash size={12} />{channel?.name || 'channel'}</button>
      </div>}
      <div className="vc-panel-scroll">
        {res && !res.results && <div className="vc-loading"><i /><i /><i /></div>}
        {res?.results && <div className="vc-panel-sub">{res.total} result{res.total === 1 ? '' : 's'}{res.local ? ' in messages loaded here (encrypted DMs are searched on this device)' : ''}</div>}
        {res?.results?.map(m => (
          <InboxRow key={m.id} face={m.author} title={shownName(m)} where={m.channel_name ? `#${m.channel_name}` : ''} time={stampOf(m.created_at)} text={snippet(m.body, view.sid) || (m.attachments?.length ? `[${m.attachments.length} attachment${m.attachments.length === 1 ? '' : 's'}]` : '')}
            onClick={() => jumpToMessage({ kind: 'channel', sid: view.sid, cid: m.channel, ...(view.dm ? { dm: view.dm } : {}) }, m.id)} />
        ))}
        {res?.results && !res.results.length && <InboxNote icon={Search}>Nothing found.</InboxNote>}
      </div>
    </div>
  );
}
