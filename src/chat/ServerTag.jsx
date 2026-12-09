// Server tags (Nookara server-tags.js, ember-server PROTOCOL §6.11). A server picks 1-6 letters; its members can show that tag on their
// Nookara profile. It shows as the server's icon + the letters next to names (messages, member list, profile cards) and opens a small
// card on click: icon, banner, description, categories, members, and Join (when anyone may join) or Open server (when I'm in it).
//
//   <ServerTagChip user={u} />            the chip for a person (their own object, else their Nookara face, else their profile)
//   <ServerTagSettings sid={sid} />       Server settings: set / change / remove the server's tag (Manage server)
//   <MyServerTag />                       Profile settings: pick which server's tag to show, or none
import './ServerTag.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Tag, X, Users, LogIn, ArrowRight, Check, TriangleAlert } from 'lucide-react';
import { TAG_RE, typedTag, tagSource, inviteCodeOf, okTag } from './serverTagCore.js';
import { useChat, getState, patchState, toast, errorText, go, refreshServer } from './store.js';
import { apiFetch } from '../api.js';
import { K, isInst, instOf, bare, normOrigin } from './ids.js';

export { TAG_RE, typedTag, tagSource, inviteCodeOf };
export const useServerTag = user => useChat(s => tagSource(user, s));

export function ServerTagChip({ user, tag: given, small = false, className = '' }) {
  const found = useServerTag(given ? null : user);
  const t = given || found;
  const [card, setCard] = useState(null); // the chip's rect while the card is open
  if (!okTag(t)) return null;
  const open = e => { e.stopPropagation(); e.preventDefault(); setCard(card ? null : e.currentTarget.getBoundingClientRect()); };
  return (
    <>
      <button type="button" className={`vc-stag${small ? ' sm' : ''} ${className}`} onClick={open} title={`${t.tag}${t.home ? ` · ${t.home}` : ''}`} aria-label={`Server tag ${t.tag}`}>
        <TagIcon url={t.icon_url} />
        <b>{t.tag}</b>
      </button>
      {card && <ServerTagCard tag={t} at={card} onClose={() => setCard(null)} />}
    </>
  );
}
function TagIcon({ url }) {
  const [bad, setBad] = useState(false);
  return url && !bad && /^https?:\/\//.test(url) ? <img src={url} alt="" onError={() => setBad(true)} /> : <Tag size={11} />;
}

const cardCache = new Map(); // id -> { at, server }
async function cardInfo(id) {
  const hit = cardCache.get(id);
  if (hit && Date.now() - hit.at < 60000) return hit.server;
  const r = await apiFetch(`/ember/server-tags/${encodeURIComponent(id)}`);
  cardCache.set(id, { at: Date.now(), server: r.server });
  return r.server;
}

export function ServerTagCard({ tag, at, onClose }) {
  const [s, setS] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: at.left, top: at.bottom + 6 });
  const origin = normOrigin(tag.home_url) || null;
  const key = origin ? K(origin, tag.sid) : null;
  const member = useChat(st => !!key && st.servers.some(x => x.sid === key));
  useEffect(() => { let live = true; cardInfo(tag.id).then(v => { if (live) setS(v); }, () => { if (live) setFailed(true); }); return () => { live = false; }; }, [tag.id]);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, at.left));
    const top = at.bottom + 6 + h > window.innerHeight - 8 ? Math.max(8, at.top - h - 6) : at.bottom + 6;
    setPos({ left, top });
  }, [s, failed, at]);
  useEffect(() => {
    const down = e => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const key2 = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', down, true); document.addEventListener('keydown', key2);
    return () => { document.removeEventListener('mousedown', down, true); document.removeEventListener('keydown', key2); };
  }, [onClose]);
  const openIt = () => { onClose(); go({ kind: 'server', sid: key }); };
  const join = async () => {
    if (!origin) return;
    setBusy(true);
    try {
      const { joinAndOpen } = await import('./instances.js');
      if (await joinAndOpen(origin, inviteCodeOf(s.invite_url), s.invite_url ? undefined : tag.sid)) onClose();
    } catch (e) { toast(errorText(e.message)); }
    setBusy(false);
  };
  const members = Number(s?.member_count) || 0;
  return createPortal(
    <div className="vc-stag-card" ref={ref} style={{ left: pos.left, top: pos.top }} role="dialog" aria-label={`Server tag ${tag.tag}`} onClick={e => e.stopPropagation()}>
      <button type="button" className="vc-stag-x" onClick={onClose} aria-label="Close"><X size={14} /></button>
      <div className="vc-stag-banner" style={s?.banner_url ? { backgroundImage: `url("${String(s.banner_url).replace(/"/g, '%22')}")` } : undefined} />
      <div className="vc-stag-head">
        <span className="vc-stag-ico">{(s?.icon_url || tag.icon_url) ? <img src={s?.icon_url || tag.icon_url} alt="" /> : <Tag size={20} />}</span>
        <ServerTagChip tag={tag} className="static" />
      </div>
      {failed ? <p className="vc-stag-gone">This server tag isn't available any more.</p> : !s ? <div className="vc-loading"><i /><i /><i /></div> : (
        <>
          <b className="vc-stag-name">{s.name}</b>
          <span className="vc-stag-meta"><Users size={12} /> {members.toLocaleString()} member{members === 1 ? '' : 's'}{s.home ? ` · ${s.home}` : ''}</span>
          {s.description && <p className="vc-stag-desc">{s.description}</p>}
          {s.categories?.length > 0 && <div className="vc-stag-cats">{s.categories.map(c => <span key={c}>{c}</span>)}</div>}
          <div className="vc-stag-act">
            {member ? <button type="button" className="btn btn-primary" onClick={openIt}><ArrowRight size={14} /> Open server</button>
              : s.joinable ? <button type="button" className="btn btn-primary" disabled={busy} onClick={join}><LogIn size={14} /> {busy ? 'Joining...' : 'Join'}</button>
                : <span className="vc-hint">Joining this server needs an invite.</span>}
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}

// ── Server settings: the server's tag ──
export function ServerTagSettings({ sid }) {
  const srv = useChat(s => s.detail?.[sid]?.server);
  const [val, setVal] = useState(srv?.tag || '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setVal(srv?.tag || ''); }, [srv?.tag]);
  if (!srv || !isInst(sid)) return null;
  const { tag, ok } = typedTag(val);
  const changed = tag !== (srv.tag || '');
  const save = async next => {
    setBusy(true);
    try { await apiFetch(`/chat/servers/${sid}`, { method: 'PATCH', body: JSON.stringify({ tag: next }) }); await refreshServer(sid); toast(next ? `Server tag set to ${next}.` : 'Server tag removed.', true); }
    catch (e) { toast(e.message === 'tag_needs_icon' ? 'Give the server an icon first: the tag shows it.' : e.message === 'tag_revoked' ? "Nookara's staff took this server's tags away." : e.message === 'invalid_tag' ? 'A tag is 1 to 6 letters or digits, with at least one letter.' : errorText(e.message)); }
    setBusy(false);
  };
  const preview = tag && srv.icon ? { id: 'preview', sid, tag, icon_url: srv.icon } : null;
  return (
    <div className="vc-stag-settings">
      {srv.tag_revoked ? (
        <p className="vc-stag-warn"><TriangleAlert size={14} /> Nookara's staff took this server's tags away. Nobody shows it, and it can't have a new one.</p>
      ) : (
        <>
          <p className="vc-hint">Members can show this tag on their Nookara profile: the server's icon and up to 6 letters. Free. It comes off when they leave.</p>
          {!srv.icon && <p className="vc-stag-warn"><TriangleAlert size={14} /> The tag needs a server icon. Upload one above first.</p>}
          {srv.tag && srv.tag_active === false && srv.icon && <p className="vc-stag-warn"><TriangleAlert size={14} /> The tag isn't showing right now.</p>}
          <div className="vc-row">
            <input className="form-input vc-stag-input" maxLength={6} placeholder="e.g. NOOK" value={val} onChange={e => setVal(typedTag(e.target.value).tag)} aria-label="Server tag" disabled={busy} />
            {preview && <ServerTagChip tag={preview} className="static" />}
            <button type="button" className="btn btn-primary" disabled={busy || !changed || !ok || (!!tag && !srv.icon)} onClick={() => save(tag || null)}><Check size={14} /> Save</button>
            {srv.tag && <button type="button" className="btn btn-surface" disabled={busy} onClick={() => save(null)}>Remove</button>}
          </div>
          {!ok && <small className="vc-hint vc-err">1 to 6 letters or digits, with at least one letter.</small>}
        </>
      )}
    </div>
  );
}

// ── Profile settings: the tag I show ──
// servers I'm in that have a tag (on Ember servers; Nookara's own old servers have none), and the one on my profile now
export function MyServerTag() {
  const servers = useChat(s => s.servers);
  const details = useChat(s => s.detail);
  const [mine, setMine] = useState(undefined);
  const [busy, setBusy] = useState(null);
  const load = () => apiFetch('/account/server-tag').then(setMine, () => setMine({ server_tag: null }));
  useEffect(() => { load(); }, []);
  const tagged = servers.filter(x => isInst(x.sid)).map(x => ({ x, srv: details?.[x.sid]?.server || x })).filter(({ srv }) => srv.tag && srv.tag_active !== false && (srv.icon || srv.icon_url));
  const current = mine?.server_tag;
  const isCurrent = sid => !!current && current.sid === bare(sid) && normOrigin(current.home_url) === instOf(sid);
  const wear = async sid => {
    setBusy(sid);
    try { const r = await apiFetch(`/chat/servers/${sid}/tag/wear`, { method: 'POST', body: '{}' }); setMine({ server_tag: r.server_tag }); patchFace(r.server_tag); toast('Server tag on your profile.', true); }
    catch (e) { toast(e.message === 'nookara_account_needed' ? 'Server tags go on Nookara profiles: this account on that server isn\'t a Nookara account.' : e.message === 'not_registered' || e.message === 'not_supported' ? "That server's homeserver can't give out tags yet." : errorText(e.message)); }
    setBusy(null);
  };
  const clear = async () => {
    setBusy('none');
    try { await apiFetch('/account/server-tag', { method: 'DELETE' }); setMine({ server_tag: null }); patchFace(null); }
    catch (e) { toast(errorText(e.message)); }
    setBusy(null);
  };
  return (
    <div className="vc-stag-pick">
      <p className="vc-hint">Show a server's tag next to your name. Only servers you're in that made a tag are here, and it comes off if you leave.</p>
      {mine?.hidden && <p className="vc-stag-warn"><TriangleAlert size={14} /> {mine.hidden.reason === 'revoked' ? `The tag of ${mine.hidden.name || 'that server'} was taken away by Nookara's staff.` : `${mine.hidden.name || 'That server'} doesn't have a tag any more.`}</p>}
      <div className="vc-stag-list" role="radiogroup" aria-label="Server tag">
        <button type="button" role="radio" aria-checked={!current} className={`vc-stag-opt${!current ? ' on' : ''}`} disabled={!!busy} onClick={clear}><span className="vc-stag-none">None</span></button>
        {tagged.map(({ x, srv }) => (
          <button type="button" key={x.sid} role="radio" aria-checked={isCurrent(x.sid)} className={`vc-stag-opt${isCurrent(x.sid) ? ' on' : ''}`} disabled={!!busy} onClick={() => !isCurrent(x.sid) && wear(x.sid)}>
            <ServerTagChip tag={{ id: x.sid, sid: bare(x.sid), tag: srv.tag, icon_url: srv.icon || srv.icon_url }} className="static" />
            <span>{srv.name}</span>
          </button>
        ))}
      </div>
      {mine !== undefined && !tagged.length && <p className="vc-hint">None of your servers has a tag yet.</p>}
    </div>
  );
}
// my own face shows the new tag at once (Nookara's user_update follows)
function patchFace(tag) {
  const st = getState(), id = String(st.me?.id || '');
  if (!/^[1-9]\d*$/.test(id)) return;
  const faces = st.nookaraFaces?.[id] ? { ...st.nookaraFaces, [id]: { ...st.nookaraFaces[id], server_tag: tag } } : st.nookaraFaces;
  const people = st.me?.username && st.people?.[st.me.username] ? { ...st.people, [st.me.username]: { ...st.people[st.me.username], server_tag: tag } } : st.people;
  patchState({ nookaraFaces: faces, people });
}
