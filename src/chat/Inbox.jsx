// The side panel's Inbox, in sections: people waiting for an answer (cards with Accept and Decline), unread messages,
// Nookara's notifications, then mentions you've already read. Saved messages are the other half of the switch on top.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Bookmark, Check, CheckCheck, Inbox as InboxIco, MessageCircle, Settings, ShieldCheck, UserPlus, UsersRound, X } from 'lucide-react';
import { apiFetch } from '../api.js';
import { useChat, getState, go, jumpToMessage, toast, errorText, isMuted, readNotifs, loadNotifs, closeNotifs, followNotifLink, markChannelRead, markServerRead, loadFriends, setHomeRequests, socialFriendAction } from './store.js';
import { serverUnreadCount } from './unread.js';
import { Avatar } from './Profile.jsx';
import { NotifIcon, NotifText, notifTone } from './Notifications.jsx';
import { ago } from './ago.js';
import { ServerIcon } from './ServerIcon.jsx';
import { snippet } from './dashboard.js';
import { loadMentions, loadSaved, unsaveMessage } from './inbox.js';
import { requestCards, requestKey, splitNotifs, isRequestNotif } from './inboxRequests.js';
import { accountName, shownHandle } from './social.js';
import { siteHref } from './hosts.js';
import { shownName } from './aliases.js';

export function Inbox() {
  const [saved, setSavedRaw] = useState(() => { try { return localStorage.getItem('bf_inbox_tab') === 'saved'; } catch { return false; } });
  const setSaved = v => { setSavedRaw(v); try { localStorage.setItem('bf_inbox_tab', v ? 'saved' : 'all'); } catch { /* fine */ } };
  const unreadRows = useUnreadRows();
  const anyUnread = useChat(s => s.notifUnread > 0 || !!s.inboxMentions?.list?.some(m => m.unread)) || unreadRows.length > 0;
  const markAll = () => {
    readNotifs('all');
    unreadRows.forEach(r => { if (r.go.kind === 'channel') markChannelRead(r.go.cid, r.go.sid); else if (r.go.kind === 'server') markServerRead(r.go.sid); });
  };
  return (
    <div className="vc-inbox">
      <div className="vc-in-head">
        <div className="vc-in-seg" role="tablist">
          <button type="button" role="tab" aria-selected={!saved} className={!saved ? 'on' : ''} onClick={() => setSaved(false)}>Inbox</button>
          <button type="button" role="tab" aria-selected={saved} className={saved ? 'on' : ''} onClick={() => setSaved(true)}>Saved</button>
        </div>
        <span className="grow" />
        {!saved && <button type="button" className="vc-ico-btn" disabled={!anyUnread} title="Mark all read" aria-label="Mark all read" onClick={markAll}><CheckCheck size={17} /></button>}
        {!saved && <a className="vc-ico-btn" href={siteHref('/me#settings/notifications')} target="_blank" rel="noopener noreferrer" title="Notification settings" aria-label="Notification settings"><Settings size={16} /></a>}
      </div>
      <div className="vc-panel-scroll">{saved ? <SavedList /> : <InboxFeed unreadRows={unreadRows} />}</div>
    </div>
  );
}

// one line of the inbox, the saved list or search results: a face on the left, who and when, where, what
export function InboxRow({ face, icon, title, where, time, text, onClick, onRemove, removeTitle = 'Remove from saved', RemoveIcon = X, className = '' }) {
  return (
    <div className={`vc-in-row${className ? ` ${className}` : ''}`}>
      <button type="button" className="vc-in-main" onClick={onClick}>
        <span className="vc-in-face">{face ? <Avatar user={face} size={34} /> : icon}</span>
        <span className="vc-in-txt">
          <span className="vc-in-top"><b>{title}</b>{time && <time>{time}</time>}</span>
          {where && <small className="vc-in-where">{where}</small>}
          {text && <span className="vc-in-text">{text}</span>}
        </span>
      </button>
      {onRemove && <button type="button" className="vc-in-x" title={removeTitle} aria-label={removeTitle} onClick={onRemove}><RemoveIcon size={14} /></button>}
    </div>
  );
}
export const InboxNote = ({ icon: Icon, children }) => <div className="vc-inbox-empty"><Icon size={22} /><span>{children}</span></div>;
const Section = ({ title, count, children }) => <div className="vc-in-sec"><b>{title}</b>{count > 0 && <i>{count}</i>}<span className="grow" />{children}</div>;
const msOf = t => { const n = typeof t === 'number' ? t : Date.parse(t || ''); return Number.isFinite(n) ? (n < 1e12 ? n * 1000 : n) : 0; };

// friend and message requests waiting for me. Asked again when a new request comes in or one is answered somewhere else
function useRequests() {
  const far = useChat(s => s.social.incoming);
  const waiting = useChat(s => s.homeRequests);
  const notifs = useChat(s => s.notifs?.list);
  const [got, setGot] = useState(null); // { friends, dms, asked }
  const turn = useRef(0);
  const reqIds = (notifs || []).filter(isRequestNotif).map(n => String(n.id)).join(',');
  const load = async () => {
    const t = ++turn.current;
    const asked = new Set((getState().notifs?.list || []).map(n => String(n.id)));
    const [f, d] = await Promise.all([apiFetch('/friends/requests').catch(() => null), apiFetch('/account/dm-requests').catch(() => null)]);
    if (t !== turn.current) return;
    setGot(g => ({ friends: f?.incoming || g?.friends || [], dms: d?.requests || g?.dms || [], asked: f && d ? asked : new Set() })); // (one didn't load: nothing counts as answered)
    setHomeRequests({ ...(f ? { friends: f.incoming?.length || 0 } : {}), ...(d ? { dms: d.requests?.length || 0 } : {}) });
  };
  useEffect(() => { load(); return () => { turn.current++; }; }, [reqIds, waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  const cards = useMemo(() => requestCards({ ...(got || {}), far }), [got, far]);
  return { cards, loaded: !!got, asked: got?.asked, reload: load };
}

function RequestCard({ r, onDone }) {
  const domain = useChat(s => s.nkHome?.domain || '');
  const [busy, setBusy] = useState(false);
  const name = r.kind === 'far' ? accountName(r.person, domain) : r.name;
  const handle = r.kind === 'far' ? shownHandle(r.person, domain) : '';
  const dm = r.kind === 'dm';
  async function answer(yes) {
    setBusy(true);
    try {
      if (r.kind === 'far') { if (!(await socialFriendAction(yes ? 'accept' : 'remove', r.id))) return; }
      else if (dm) await apiFetch(`/account/dm-requests/${r.id}/${yes ? 'accept' : 'decline'}`, { method: 'POST' });
      else { await apiFetch(`/friends/request/${r.id}/${yes ? 'accept' : 'decline'}`, { method: 'PATCH' }); if (yes) loadFriends(); }
      if (yes) toast(dm ? `${name} can message you now.` : `You and ${name} are friends now!`, true);
      const ids = (getState().notifs?.list || []).filter(n => requestKey(n) === r.key).map(n => n.id);
      if (ids.length) readNotifs(ids);
    } catch (e) { toast(errorText(e.message)); } finally { await onDone(); setBusy(false); }
  }
  return (
    <div className={`vc-in-req${dm ? ' dm' : ''}`}>
      <div className="vc-in-req-who">
        <Avatar user={{ username: name, pfp: r.pfp }} size={42} />
        <span className="vc-in-txt">
          <span className="vc-in-top"><b>{name}</b>{r.at > 0 && <time>{ago(r.at)}</time>}</span>
          {handle && handle !== name && <small className="vc-in-where">{handle}</small>}
          <span className="vc-in-req-what">{dm ? <MessageCircle size={13} /> : <UserPlus size={13} />}{dm ? 'Wants to message you' : 'Wants to be your friend'}</span>
        </span>
      </div>
      {r.note && <p>{r.note}</p>}
      <div className="vc-in-req-btns">
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => answer(true)}>Accept</button>
        <button type="button" className="btn btn-surface btn-sm" disabled={busy} onClick={() => answer(false)}>Decline</button>
      </div>
    </div>
  );
}

function InboxFeed({ unreadRows }) {
  const box = useChat(s => s.inboxMentions);
  const notifs = useChat(s => s.notifs);
  const req = useRequests();
  useEffect(() => { if (!box || Date.now() - (box.at || 0) > 15000) loadMentions(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadNotifs(); return () => closeNotifs(); }, []);
  const mentions = box?.list;
  const nlist = notifs?.list;
  const { list: plain, done } = useMemo(() => splitNotifs(nlist, req.loaded ? req.cards : null, req.asked), [nlist, req.cards, req.loaded, req.asked]);
  // a request that was answered somewhere else: its notification is read too, or the badge would keep counting it
  const doneKey = done.join(',');
  useEffect(() => { if (doneKey) readNotifs(done); }, [doneKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { fresh, earlier } = useMemo(() => {
    const now = [], old = [];
    (mentions || []).forEach(m => (m.unread ? now : old).push({ k: `m:${m.id}`, at: msOf(m.created_at), face: m.author, title: shownName(m), where: `#${m.channel_name} · ${m.server_name}`, time: ago(m.created_at), text: snippet(m.body, m.server) || (m.attachments?.length ? 'Sent an attachment' : ''), open: () => jumpToMessage({ kind: 'channel', sid: m.server, cid: m.channel }, m.id) }));
    unreadRows.forEach(r => now.push({ ...r, k: `u:${r.k}`, at: r.at || 0, open: () => go(r.go) }));
    // newest first; chats/channels with no time go after the dated ones, the ones with pings first
    now.sort((a, b) => (b.at - a.at) || ((b.ping || 0) - (a.ping || 0)));
    old.sort((a, b) => b.at - a.at);
    return { fresh: now, earlier: old };
  }, [mentions, unreadRows]);
  const loading = box?.loading || notifs?.loading || !req.loaded;
  const row = r => <InboxRow key={r.k} face={r.face} icon={r.icon} title={r.title} where={r.where} time={r.time} text={r.text} onClick={r.open} />;
  const all = <a className="vc-link-btn" href={siteHref('/me#notifications')} target="_blank" rel="noopener noreferrer">View all</a>;
  return (
    <>
      {req.cards.length > 0 && <Section title="Requests" count={req.cards.length} />}
      {req.cards.map(r => <RequestCard key={r.key} r={r} onDone={req.reload} />)}
      {fresh.length > 0 && <Section title="Messages" count={fresh.length} />}
      {fresh.map(row)}
      {plain.length > 0 && <Section title="Notifications" count={plain.length}>{all}</Section>}
      {plain.map(n => (
        <InboxRow key={n.id} className={`note ${notifTone(n)}`} icon={<NotifIcon n={n} mark />} title={<NotifText text={n.title} />} time={ago(n.created_at)} text={n.body ? <NotifText text={n.body} /> : ''}
          onClick={() => { readNotifs([n.id]); if (n.link) followNotifLink(n.link); }} onRemove={() => readNotifs([n.id])} removeTitle="Mark as read" RemoveIcon={Check} />
      ))}
      {!loading && !req.cards.length && !fresh.length && !plain.length && <InboxNote icon={CheckCheck}>You're all caught up. {all}</InboxNote>}
      {earlier.length > 0 && <Section title="Earlier mentions" />}
      {earlier.map(row)}
      {loading && <div className="vc-loading"><i /><i /><i /></div>}
      {(box?.error || notifs?.error) && <InboxNote icon={InboxIco}>Part of your inbox couldn't load. <button type="button" className="vc-link-btn" onClick={() => { if (box?.error) loadMentions(); if (notifs?.error) loadNotifs(); }}>Try again</button></InboxNote>}
      {!loading && (box?.has_more || notifs?.cursor) && <button type="button" className="vc-more" onClick={() => { if (box?.has_more) loadMentions({ more: true }); if (notifs?.cursor) loadNotifs({ more: true }); }}>Load more</button>}
    </>
  );
}

// everything waiting: DMs, group chats, moderator chat, and channels (or whole servers whose channels aren't loaded yet)
function useUnreadRows() {
  const dms = useChat(s => s.dms);
  const groups = useChat(s => s.groups);
  const unread = useChat(s => s.unread);
  const modmail = useChat(s => s.modmail);
  const servers = useChat(s => s.servers);
  const detail = useChat(s => s.detail);
  const unreadN = useChat(s => s.unreadN);
  const mentions = useChat(s => s.mentions);
  const people = useChat(s => s.people);
  useChat(s => s.notify);
  return useMemo(() => {
    const rows = [];
    if (modmail?.unread) rows.push({ k: 'mm', icon: <span className="vc-in-ico"><ShieldCheck size={17} /></span>, title: 'Nookara Moderator Chat', where: `${modmail.unread} new`, n: modmail.unread, go: { kind: 'modmail' } });
    dms.forEach(c => { if (c.unread || unread[`d:${c.username.toLowerCase()}`]) rows.push({ k: `d:${c.username}`, face: c.username === 'System' ? null : { username: c.username, pfp: c.pfp || people[c.username]?.pfp }, icon: <span className="vc-in-ico"><Bell size={17} /></span>, title: c.username === 'System' ? 'Nookara' : c.username, at: msOf(c.last_message?.sent_at), time: c.last_message?.sent_at ? ago(c.last_message.sent_at) : '', text: snippet(c.last_message?.body), n: c.unread || 1, go: { kind: 'dm', username: c.username } }); });
    groups.forEach(g => { if (unread[`g:${g.room}`]) rows.push({ k: `g:${g.room}`, icon: <span className="vc-in-ico"><UsersRound size={17} /></span>, title: g.name, where: 'Group chat', n: 1, go: { kind: 'group', room: g.room } }); });
    servers.forEach(s => {
      if (isMuted(s.sid)) return;
      const icon = <span className="vc-in-ico srv"><ServerIcon src={s.icon} name={s.name} /></span>;
      const chans = detail[s.sid]?.channels;
      if (chans) {
        chans.forEach(c => {
          if (isMuted(c.cid)) return;
          const n = (c.unread ? c.unread_count || 0 : 0) + (unreadN[c.cid]?.n || 0);
          const ping = (c.mentions || 0) + (mentions[c.cid] || 0);
          if (n || c.unread || unread[`c:${c.cid}`]) rows.push({ k: c.cid, icon, title: `#${c.name}`, where: `${s.name} · ${ping ? `${ping} mention${ping === 1 ? '' : 's'} · ${n || 'new'} message${n === 1 ? '' : 's'}` : `${n || 'New'} message${n === 1 ? '' : 's'}`}`, n: n || 1, ping, go: { kind: 'channel', sid: s.sid, cid: c.cid } });
        });
      } else {
        // channels not loaded: muted channels don't count here either (unread.js; Ikelene 2026-11-22)
        const n = serverUnreadCount(s, { unread, unreadN, muted: cid => isMuted(cid) });
        if (n || s.mentions) rows.push({ k: s.sid, icon, title: s.name, where: `${n || 'New'} message${n === 1 ? '' : 's'}`, n: n || 1, ping: s.mentions || 0, go: { kind: 'server', sid: s.sid } });
      }
    });
    return rows.sort((a, b) => (b.ping || 0) - (a.ping || 0));
  }, [dms, groups, unread, modmail, servers, detail, unreadN, mentions, people]);
}
export function SavedList() {
  const box = useChat(s => s.savedMsgs);
  useEffect(() => { loadSaved(); }, []);
  const list = box?.list || [];
  const open = x => {
    const m = x.message;
    if (x.kind === 'channel') jumpToMessage({ kind: 'channel', sid: m.server, cid: m.channel }, m.id);
    else if (x.kind === 'dm') jumpToMessage({ kind: 'dm', username: x.with }, m.id);
    else go({ kind: 'group', room: m.room });
  };
  return (
    <>
      {list.map(x => {
        if (x.missing || x.hidden || !x.message) return <InboxRow key={x.id} icon={<span className="vc-in-ico"><Bookmark size={17} /></span>} title={x.hidden ? 'A direct message' : 'Message unavailable'} text={x.hidden ? "This app can't read your DMs." : 'It was deleted, or you no longer have access to it.'} time={ago(x.saved_at)} onRemove={() => unsaveMessage(x.id)} />;
        const m = x.message;
        const where = x.kind === 'channel' ? `#${m.channel_name} · ${m.server_name}` : x.kind === 'dm' ? `DM with ${x.with}` : m.room_name || 'Group chat';
        const author = x.kind === 'group' ? { username: m.user, pfp: getState().people[m.user]?.pfp } : m.author;
        return <InboxRow key={x.id} face={author} title={author?.username || 'Someone'} where={where} time={ago(m.created_at || x.saved_at)} text={snippet(m.body ?? m.message) || 'Attachment'} onClick={() => open(x)} onRemove={() => unsaveMessage(x.id)} />;
      })}
      {box?.loading && <div className="vc-loading"><i /><i /><i /></div>}
      {box && !box.loading && !list.length && !box.error && <InboxNote icon={Bookmark}>Nothing saved yet. Right-click a message and pick Save message.</InboxNote>}
      {box?.error && <InboxNote icon={Bookmark}>Couldn't load your saved messages.</InboxNote>}
      {box?.has_more && !box.loading && <button type="button" className="vc-more" onClick={() => loadSaved({ more: true })}>Load more</button>}
    </>
  );
}
