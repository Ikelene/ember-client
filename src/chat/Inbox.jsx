// The side panel's Inbox, in sections: people waiting for an answer (cards with Accept and Decline), unread DMs and group chats,
// one section per server with the messages there that notified me (inboxServers.js), Nookara's notifications, then mentions you've already read. Saved messages are the other half of the switch on top.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Bookmark, Check, CheckCheck, Inbox as InboxIco, MessageCircle, Settings, ShieldCheck, UserPlus, UsersRound, X } from 'lucide-react';
import { apiFetch } from '../api.js';
import { answerDmRequest } from './store.js';
import { useChat, getState, mentionsMe, go, jumpToMessage, toast, errorText, effectiveNotify, isBlockedPerson, isMineMsg, isMuted, readNotifs, loadNotifs, closeNotifs, followNotifLink, markServerRead, loadFriends, setHomeRequests, socialFriendAction } from './store.js';
import { notifyingServers, serverMessages } from './inboxServers.js';
import { serverUnreadCount } from './unread.js';
import { instOf, isInst } from './ids.js';
import { Avatar } from './Profile.jsx';
import { NotifIcon, NotifText, notifTone } from './Notifications.jsx';
import { ago } from './ago.js';
import { ServerIcon } from './ServerIcon.jsx';
import { snippet } from './dashboard.js';
import { loadMentions, loadSaved, unsaveMessage } from './inbox.js';
import { requestCards, requestKey, splitNotifs, isRequestNotif } from './inboxRequests.js';
import { tilde, accountName, shownHandle } from './social.js';
import { siteHref } from './hosts.js';
import { shownName } from './aliases.js';

export function Inbox() {
  const [saved, setSavedRaw] = useState(() => { try { return localStorage.getItem('bf_inbox_tab') === 'saved'; } catch { return false; } });
  const setSaved = v => { setSavedRaw(v); try { localStorage.setItem('bf_inbox_tab', v ? 'saved' : 'all'); } catch { /* fine */ } };
  const unreadRows = useUnreadRows();
  const servers = useNotifyingServers();
  // Mark all read also covers new messages that didn't notify, so they don't have to be listed here
  const quiet = useChat(s => s.servers.filter(v => !isMuted(v.sid) && serverUnreadCount(v, { channels: s.detail[v.sid]?.channels, unread: s.unread, unreadN: s.unreadN, muted: cid => effectiveNotify(cid, v.sid).muted })).map(v => v.sid).join(' '));
  const anyUnread = useChat(s => s.notifUnread > 0) || servers.length > 0 || !!quiet;
  const markAll = () => { readNotifs('all'); new Set([...servers.map(s => s.sid), ...quiet.split(' ').filter(Boolean)]).forEach(sid => markServerRead(sid)); };
  return (
    <div className="vc-inbox">
      <div className="vc-in-head">
        <div className="vc-in-seg" role="tablist">
          <button type="button" role="tab" aria-selected={!saved} className={!saved ? 'on' : ''} onClick={() => setSaved(false)}>Inbox</button>
          <button type="button" role="tab" aria-selected={saved} className={saved ? 'on' : ''} onClick={() => setSaved(true)}>Saved</button>
        </div>
        <span className="grow" />
        {!saved && <button type="button" className="vc-ico-btn" disabled={!anyUnread} title="Mark all read" aria-label="Mark all read" onClick={markAll}><CheckCheck size={17} /></button>}
        {!saved && <a className="vc-ico-btn" href={siteHref('/me#settings/notifications')} target="_blank" rel="noopener noreferrer" title="Notification settings" aria-label="Notification settings"><Settings size={17} /></a>}
      </div>
      <div className="vc-panel-scroll">{saved ? <SavedList /> : <InboxFeed unreadRows={unreadRows} servers={servers} />}</div>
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
  const tick = useChat(s => s.reqTick); // (a new message in a message request, or one answered somewhere else)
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
  useEffect(() => { load(); return () => { turn.current++; }; }, [reqIds, waiting, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const cards = useMemo(() => requestCards({ ...(got || {}), far }), [got, far]);
  return { cards, loaded: !!got, asked: got?.asked, reload: load };
}

function RequestCard({ r, onDone }) {
  const domain = useChat(s => s.nkHome?.domain || '');
  const [busy, setBusy] = useState(false);
  const name = r.kind === 'far' ? accountName(r.person, domain) : r.name;
  const handle = r.kind === 'far' ? tilde(shownHandle(r.person, domain)) : '';
  const dm = r.kind === 'dm';
  async function answer(yes) {
    setBusy(true);
    try {
      if (r.kind === 'far') { if (!(await socialFriendAction(yes ? 'accept' : 'remove', r.id))) return; }
      else if (dm) await answerDmRequest(r.id, r.name, yes);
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
        {dm && <button type="button" className="btn btn-surface btn-sm" onClick={() => go({ kind: 'dm', username: r.name })}>View</button>}
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => answer(true)}>Accept</button>
        <button type="button" className="btn btn-surface btn-sm" disabled={busy} onClick={() => answer(false)}>Decline</button>
      </div>
    </div>
  );
}

const messageRow = (m, where, sid = m.server) => ({
  face: m.author, title: shownName(m), where, time: ago(m.created_at), text: snippet(m.body, sid) || (m.sticker ? 'Sent a sticker' : m.attachments?.length ? 'Sent an attachment' : m.embeds?.length ? 'Sent an embed' : ''),
  open: () => jumpToMessage({ kind: 'channel', sid, cid: m.channel }, m.id),
});

// ── servers ──
function useNotifyingServers() {
  const servers = useChat(s => s.servers);
  const detail = useChat(s => s.detail);
  const unread = useChat(s => s.unread);
  const unreadN = useChat(s => s.unreadN);
  const mentions = useChat(s => s.mentions);
  const srvMentions = useChat(s => s.srvMentions);
  const notify = useChat(s => s.notify);
  // (mentions first, in the order of the server list)
  return useMemo(() => notifyingServers({ servers, detail, unread, unreadN, mentions, srvMentions }, effectiveNotify).sort((a, b) => (b.pings > 0) - (a.pings > 0)), [servers, detail, unread, unreadN, mentions, srvMentions, notify]); // eslint-disable-line react-hooks/exhaustive-deps
}
const SHOWN = 4; // messages under a server before "Show more"
const LOOK = 10; // messages asked for per "All messages" channel
const srvCache = new Map(); // sid -> { sig, at, got }: what was last loaded, shown while the panel opens again
function ServerSection({ srv, mentions }) {
  const { sid, sig } = srv;
  const [got, setGot] = useState(() => srvCache.get(sid)?.got || null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const had = srvCache.get(sid);
    if (had?.sig === sig && Date.now() - had.at < 30e3) return undefined;
    let live = true;
    const t = setTimeout(async () => {
      const [pinged, looked, ...chans] = await Promise.all([
        // (Nookara's own servers: their mentions come with the inbox already)
        srv.pings && isInst(sid) ? apiFetch(`/chat/servers/${sid}/search?q=${encodeURIComponent('mentions:me')}`).then(d => d.messages || []).catch(() => []) : [],
        // and a look through the channels the pings are in: the search leaves some out (voice channels' chat, an older
        // server's search), and a mention that only says "1 mention" doesn't tell you anything
        srv.pings ? Promise.all((srv.pingChans || []).slice(0, 4).map(cid => apiFetch(`/chat/channels/${cid}/messages?limit=50`)
          .then(d => (d.messages || []).map(m => ({ ...m, channel: m.channel || cid, server: m.server || sid })).filter(mentionsMe)).catch(() => []))).then(x => x.flat()) : [],
        ...srv.all.slice(0, 8).map(c => apiFetch(`/chat/channels/${c.cid}/messages?limit=${LOOK}`).then(d => [c.cid, d.messages || []]).catch(() => [c.cid, []])),
      ]);
      if (!live) return;
      const next = { pinged: [...pinged, ...looked], byChannel: Object.fromEntries(chans) };
      srvCache.set(sid, { sig, at: Date.now(), got: next });
      setGot(next);
    }, got ? 400 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [sid, sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const inst = isInst(sid) ? instOf(sid) : null;
  const livePings = useChat(s => s.pingMsgs); // (mentions that came in while Ember was open: the messages themselves)
  const rows = useMemo(() => {
    const pinged = [...(got?.pinged || []), ...(srv.pingChans || []).flatMap(cid => livePings[cid] || []), ...(inst ? [] : (mentions || []).filter(m => m.server === sid && m.unread))];
    return serverMessages(srv, { pinged, byChannel: got?.byChannel || {} }, effectiveNotify, m => isMineMsg(m) || isBlockedPerson(m.author, inst));
  }, [srv, got, mentions, inst, sid, livePings]);
  const total = srv.pings || rows.length; // red: mentions, like the server list. grey: new messages
  const shown = more ? rows : rows.slice(0, SHOWN);
  const rest = rows.length - shown.length;
  return (
    <section className="vc-in-server">
      <div className="vc-in-srv">
        <button type="button" className="vc-in-srv-name" onClick={() => go({ kind: 'server', sid })}>
          <span className="vc-in-ico srv"><ServerIcon src={srv.icon} name={srv.name} /></span><b>{srv.name}</b>
        </button>
        {total > 0 && <i className={srv.pings ? 'ping' : ''}>{total > 99 ? '99+' : total}</i>}
        <span className="grow" />
        <button type="button" className="vc-in-srv-read" title="Mark this server read" aria-label={`Mark ${srv.name} read`} onClick={() => markServerRead(sid)}><Check size={15} /></button>
      </div>
      {shown.map(m => { const r = messageRow(m, `#${m.channel_name || srv.names[m.channel] || 'channel'}`, sid); return <InboxRow key={m.id} face={r.face} title={r.title} where={r.where} time={r.time} text={r.text} onClick={r.open} />; })}
      {!rows.length && (got
        ? <button type="button" className="vc-in-srv-more" onClick={() => go({ kind: 'server', sid })}>{srv.pings ? `${srv.pings} mention${srv.pings === 1 ? '' : 's'}` : 'New messages'}</button>
        : <div className="vc-loading"><i /><i /><i /></div>)}
      {rest > 0 && <button type="button" className="vc-in-srv-more" onClick={() => setMore(true)}>Show {rest} more</button>}
    </section>
  );
}

function InboxFeed({ unreadRows, servers }) {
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
  // newest first; a group chat has no time here: after the dated ones
  const fresh = useMemo(() => unreadRows.map(r => ({ ...r, k: `u:${r.k}`, at: r.at || 0, open: () => go(r.go) })).sort((x, y) => y.at - x.at), [unreadRows]);
  const earlier = useMemo(() => (mentions || []).filter(m => !m.unread).map(m => ({ k: `m:${m.id}`, at: msOf(m.created_at), ...messageRow(m, `#${m.channel_name} · ${m.server_name}`) })).sort((x, y) => y.at - x.at), [mentions]);
  const loading = box?.loading || notifs?.loading || !req.loaded;
  const row = r => <InboxRow key={r.k} face={r.face} icon={r.icon} title={r.title} where={r.where} time={r.time} text={r.text} onClick={r.open} />;
  const all = <a className="vc-link-btn" href={siteHref('/me#notifications')} target="_blank" rel="noopener noreferrer">View all</a>;
  return (
    <>
      {req.cards.length > 0 && <Section title="Requests" count={req.cards.length} />}
      {req.cards.map(r => <RequestCard key={r.key} r={r} onDone={req.reload} />)}
      {fresh.length > 0 && <Section title="Messages" count={fresh.length} />}
      {fresh.map(row)}
      {servers.map(v => <ServerSection key={v.sid} srv={v} mentions={mentions} />)}
      {plain.length > 0 && <Section title="Notifications" count={plain.length}>{all}</Section>}
      {plain.map(n => (
        <InboxRow key={n.id} className={`note ${notifTone(n)}`} icon={<NotifIcon n={n} mark />} title={<NotifText text={n.title} />} time={ago(n.created_at)} text={n.body ? <NotifText text={n.body} /> : ''}
          onClick={() => { readNotifs([n.id]); if (n.link) followNotifLink(n.link); }} onRemove={() => readNotifs([n.id])} removeTitle="Mark as read" RemoveIcon={Check} />
      ))}
      {!loading && !req.cards.length && !fresh.length && !servers.length && !plain.length && <InboxNote icon={CheckCheck}>You're all caught up. {all}</InboxNote>}
      {earlier.length > 0 && <Section title="Earlier mentions" />}
      {earlier.map(row)}
      {loading && <div className="vc-loading"><i /><i /><i /></div>}
      {(box?.error || notifs?.error) && <InboxNote icon={InboxIco}>Part of your inbox couldn't load. <button type="button" className="vc-link-btn" onClick={() => { if (box?.error) loadMentions(); if (notifs?.error) loadNotifs(); }}>Try again</button></InboxNote>}
      {!loading && (box?.has_more || notifs?.cursor) && <button type="button" className="vc-more" onClick={() => { if (box?.has_more) loadMentions({ more: true }); if (notifs?.cursor) loadNotifs({ more: true }); }}>Load more</button>}
    </>
  );
}

// conversations waiting: DMs, group chats and the moderator chat
function useUnreadRows() {
  const dms = useChat(s => s.dms);
  const groups = useChat(s => s.groups);
  const unread = useChat(s => s.unread);
  const modmail = useChat(s => s.modmail);
  const people = useChat(s => s.people);
  return useMemo(() => {
    const rows = [];
    if (modmail?.unread) rows.push({ k: 'mm', icon: <span className="vc-in-ico"><ShieldCheck size={17} /></span>, title: 'Nookara Moderator Chat', where: `${modmail.unread} new`, n: modmail.unread, go: { kind: 'modmail' } });
    dms.forEach(c => { if (c.unread || unread[`d:${c.username.toLowerCase()}`]) rows.push({ k: `d:${c.username}`, face: c.username === 'System' ? null : { username: c.username, pfp: c.pfp || people[c.username]?.pfp }, icon: <span className="vc-in-ico"><Bell size={17} /></span>, title: c.username === 'System' ? 'Nookara' : c.username, at: msOf(c.last_message?.sent_at), time: c.last_message?.sent_at ? ago(c.last_message.sent_at) : '', text: snippet(c.last_message?.body), n: c.unread || 1, go: { kind: 'dm', username: c.username } }); });
    groups.forEach(g => { if (unread[`g:${g.room}`]) rows.push({ k: `g:${g.room}`, icon: <span className="vc-in-ico"><UsersRound size={17} /></span>, title: g.name, where: 'Group chat', n: 1, go: { kind: 'group', room: g.room } }); });
    return rows;
  }, [dms, groups, unread, modmail, people]);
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
