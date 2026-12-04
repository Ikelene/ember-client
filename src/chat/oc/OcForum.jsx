// A forum on an originChats server: its posts as a list, and making a new one. A post itself is an ordinary channel (map.js layout).
import { useMemo, useState } from 'react';
import { ChevronRight, Lock, MessageCircle, MessagesSquare, Pin, Plus, Search } from 'lucide-react';
import { apiFetch } from '../../api.js';
import { Dialog } from '../Dialogs.jsx';
import { Avatar } from '../Profile.jsx';
import { NameText } from '../displayNames.js';
import { ChannelIcon } from '../roles.jsx';
import { K, instOf } from '../ids.js';
import { useChat, go, toast, errorText, effectiveNotify } from '../store.js';
import { ago } from '../ago.js';
import { activeAt, listPosts } from './posts.js';

const NONE = [];
const Tag = ({ t }) => <span className="oc-tag" style={t.color ? { '--tag': t.color } : undefined}>{t.icon && <img src={t.icon} alt="" onError={e => { e.currentTarget.style.display = 'none'; }} />}{t.name}</span>;

// over a post: the forum it's in, and back to it
export function ForumCrumb({ sid, forum }) {
  const f = useChat(s => s.detail[sid]?.channels.find(c => c.cid === forum));
  if (!f) return null;
  return <><button type="button" className="oc-crumb" title={`Back to ${f.name}`} onClick={() => go({ kind: 'channel', sid, cid: f.cid })}><ChannelIcon c={f} size={18} /><span>{f.name}</span></button><ChevronRight size={15} className="oc-crumb-sep" /></>;
}

function PostRow({ c, sid }) {
  const unread = useChat(s => c.unread || s.unread[`c:${c.cid}`]), pings = useChat(s => (c.mentions || 0) + (s.mentions[c.cid] || 0));
  useChat(s => s.notify);
  const p = c.post || {}, muted = effectiveNotify(c.cid, sid).muted, at = activeAt(c);
  return (
    <button type="button" className={`oc-post${unread && !muted ? ' unread' : ''}`} onClick={() => go({ kind: 'channel', sid, cid: c.cid })}>
      <Avatar user={p.by || { username: '?' }} size={34} />
      <span className="oc-post-main">
        <span className="oc-post-title">{p.pinned && <Pin size={14} aria-label="Pinned" />}{(p.locked || p.archived) && <Lock size={14} aria-label={p.locked ? 'Locked' : 'Archived'} />}<b>{c.name}</b></span>
        {p.tags?.length > 0 && <span className="oc-post-tags">{p.tags.map(t => <Tag key={t.id} t={t} />)}</span>}
        <small>{p.by && <span className="oc-post-by"><NameText u={p.by} fallback={p.by.display_name || p.by.username} /></span>}{at > 0 && <span title={new Date(at).toLocaleString()}>{`active ${ago(at)}${/\d[mhd]$/.test(ago(at)) ? ' ago' : ''}`}</span>}</small>
      </span>
      {pings > 0 && !muted && <span className="vc-ping">{pings > 99 ? '99+' : pings}</span>}
      <span className="oc-post-n" title={`${p.count || 0} message${p.count === 1 ? '' : 's'}`}><MessageCircle size={15} />{p.count || 0}</span>
    </button>
  );
}

export function OcForum({ channel, sid }) {
  const all = useChat(s => s.detail[sid]?.channels) || NONE;
  const posts = useMemo(() => all.filter(c => c.forum === channel.cid), [all, channel.cid]);
  const [q, setQ] = useState(''), [tag, setTag] = useState(null), [sort, setSort] = useState('active');
  const [making, setMaking] = useState(false), [busy, setBusy] = useState(false);
  const shown = useMemo(() => listPosts(posts, { q, tag, sort }), [posts, q, tag, sort]);
  const tags = channel.tags || NONE;
  async function more() {
    setBusy(true);
    try { await apiFetch(`/chat/channels/${channel.cid}/posts`); } catch (e) { toast(errorText(e.message)); }
    setBusy(false);
  }
  return (
    <div className="oc-forum">
      <div className="oc-forum-in">
        <div className="oc-forum-bar">
          <label className="vc-search"><Search size={15} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search posts" aria-label={`Search posts in ${channel.name}`} /></label>
          <div className="oc-sort" role="group" aria-label="Order">
            <button type="button" className={sort === 'active' ? 'on' : ''} aria-pressed={sort === 'active'} onClick={() => setSort('active')}>Active</button>
            <button type="button" className={sort === 'new' ? 'on' : ''} aria-pressed={sort === 'new'} onClick={() => setSort('new')}>New</button>
          </div>
          {channel.can_create && <button type="button" className="btn btn-primary" onClick={() => setMaking(true)}><Plus size={15} /> New post</button>}
        </div>
        {tags.length > 0 && <div className="oc-forum-tags">{tags.map(t => <button type="button" key={t.id} className={tag === t.id ? 'on' : ''} aria-pressed={tag === t.id} onClick={() => setTag(x => (x === t.id ? null : t.id))}><Tag t={t} /></button>)}</div>}
        {shown.map(c => <PostRow key={c.cid} c={c} sid={sid} />)}
        {!shown.length && <div className="oc-forum-none"><MessagesSquare size={30} /><p>{posts.length ? 'No posts match that.' : 'No posts here yet.'}</p></div>}
        {channel.more && <button type="button" className="btn btn-surface oc-forum-more" disabled={busy} onClick={more}>{busy ? 'Loading...' : 'Show older posts'}</button>}
      </div>
      {making && <NewPost channel={channel} sid={sid} tags={tags} onClose={() => setMaking(false)} />}
    </div>
  );
}

function NewPost({ channel, sid, tags, onClose }) {
  const max = useChat(s => s.detail[sid]?.server.max_message_length) || 2000;
  const [name, setName] = useState(''), [message, setMessage] = useState(''), [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  async function make(e, close) {
    e.preventDefault();
    if (busy || !name.trim() || !message.trim()) return;
    setBusy(true); setErr('');
    try {
      const r = await apiFetch(`/chat/channels/${channel.cid}/posts`, { method: 'POST', body: JSON.stringify({ name: name.trim(), message, tags: picked }) });
      if (r.failed) {
        const copied = await navigator.clipboard?.writeText(message).then(() => true, () => false);
        toast(`Your post is up, but its first message didn't send: ${errorText(r.failed)}${copied ? ' The text is on your clipboard.' : ''}`);
      }
      close();
      go({ kind: 'channel', sid, cid: K(instOf(sid), r.cid) });
    } catch (x) { setErr(errorText(x.message)); setBusy(false); }
  }
  return (
    <Dialog title={`New post in ${channel.name}`} onClose={onClose} wide>
      {close => (
        <form className="oc-post-form" onSubmit={e => make(e, close)}>
          <label className="vc-field"><span>Title</span><input className="form-input" autoFocus maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="What's it about?" /></label>
          <label className="vc-field"><span>Message</span><textarea className="form-input oc-post-text" rows={6} maxLength={max} value={message} onChange={e => setMessage(e.target.value)} placeholder="Write the first message" /><small className="vc-field-hint">You can add pictures and files once the post is up.</small></label>
          {tags.length > 0 && <div className="vc-field"><span>Tags</span><div className="oc-forum-tags">{tags.map(t => { const on = picked.includes(t.id); return <button type="button" key={t.id} className={on ? 'on' : ''} aria-pressed={on} onClick={() => setPicked(p => (on ? p.filter(x => x !== t.id) : [...p, t.id].slice(0, 12)))}><Tag t={t} /></button>; })}</div></div>}
          {err && <p className="oc-err">{err}</p>}
          <div className="vc-dialog-btns"><span className="grow" /><button type="button" className="btn btn-surface" onClick={close}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy || !name.trim() || !message.trim()}>{busy ? 'Posting...' : 'Post'}</button></div>
        </form>
      )}
    </Dialog>
  );
}
