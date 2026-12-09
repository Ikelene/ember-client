// The media picker (the GIF button by Send, and "Attach a Glint clip" in the + menu): search Klipy GIFs, star them into Saved
// Media, Saved Media = starred GIFs + every picture / video / audio file on your Nookara account (minus Glint clip videos), and
// Game Clips = your Glint clips (only when you have some) - picking one sends its link, which shows as the Glint clip card.
import { useEffect, useMemo, useRef, useState } from 'react';
import { viaProxy } from './mediaProxy.js';
import { gifPage } from './linkPatterns.js';
import { rememberGifVideo } from './gifVideo.js';
import { Search, Star, ArrowLeft, X, Upload, Music, Play, Loader2, Eye, Lock, ExternalLink } from 'lucide-react';
import { apiFetch } from '../api.js';
import { useChat, getState, toast, errorText, ask, loadMedia, saveGif, unsaveGif, deleteMedia, saveFilesToMedia, getUploadLimits } from './store.js';
import { GlintMark, NewTag } from './glint.jsx';
import { useMyClips, liveClips, glintMediaMatcher, glintLink, loadMyClips, openOutside, GLINT_BROWSE } from './glintApi.js';
import { fmtTime } from './fmtTime.js';
import { StatusLink } from './StatusLink.jsx';
import { pictureAccept } from './accept.js';
import { desktopBridge } from '../compat.js';

export function GifBadge() { return <span className="vc-gif-badge">GIF</span>; }

// the star on a GIF (picker tiles and GIFs in messages)
export function StarButton({ gif }) {
  const saved = useChat(s => s.savedMedia?.some(m => m.url === gif.url));
  return (
    <button type="button" className={`vc-star${saved ? ' on' : ''}`} title={saved ? 'Remove from Saved Media' : 'Save to Saved Media'}
      onClick={e => { e.preventDefault(); e.stopPropagation(); (saved ? unsaveGif(gif.url) : saveGif(gif)).catch(er => toast(errorText(er.message))); }}>
      <Star size={15} fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}

// onPick(attachment) for GIFs + Saved Media, onSendLink(url) for a Glint clip; tab = the tab to open on ('clips' from the + menu)
// docked: under the chat box on a phone (pickerDock.js): no search focus
export default function MediaPicker({ onPick, onSendLink, onClose, tab: tab0, docked = false }) {
  const [tab, setTab] = useState(tab0 || 'gifs'); // GIFs (the categories) open first
  const clips = useMyClips();
  const hasClips = liveClips(clips).length > 0;
  const box = useRef(null);
  // a file dragged onto the picker is saved to Saved Media (your Nookara account), not sent to the conversation: the picker lights up
  // as the target and the window-wide "Drop to upload" overlay (Messages.jsx) stays out of the way because of data-drop-own.
  const [hot, setHot] = useState(false);
  const [uploading, setUploading] = useState(0);
  const depth = useRef(0);
  const hasFiles = e => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  async function add(files) {
    const list = [...files].slice(0, 10);
    if (!list.length) return;
    setUploading(n => n + list.length);
    await saveFilesToMedia(list);
    setUploading(n => n - list.length);
  }
  useEffect(() => {
    const reset = () => { depth.current = 0; setHot(false); };
    const leave = e => { if (e.relatedTarget == null && (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= innerWidth || e.clientY >= innerHeight)) reset(); };
    addEventListener('dragend', reset, true); addEventListener('drop', reset, true); addEventListener('dragleave', leave, true);
    return () => { removeEventListener('dragend', reset, true); removeEventListener('drop', reset, true); removeEventListener('dragleave', leave, true); };
  }, []);
  useEffect(() => {
    const off = e => { if (box.current && !box.current.contains(e.target) && !e.target.closest('.vc-gif-btn, .vc-modal-back')) onClose(); };
    const key = e => { if (e.key === 'Escape') onClose(); };
    setTimeout(() => addEventListener('mousedown', off), 0);
    addEventListener('keydown', key);
    return () => { removeEventListener('mousedown', off); removeEventListener('keydown', key); };
  }, [onClose]);
  return (
    <div className={`vc-picker${hot ? ' drop-hot' : ''}${docked ? ' docked' : ''}`} ref={box} data-drop-own
      onDragEnter={e => { if (!hasFiles(e)) return; e.preventDefault(); depth.current++; setHot(true); }}
      onDragOver={e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
      onDragLeave={e => { if (!hasFiles(e)) return; depth.current = Math.max(0, depth.current - 1); if (!depth.current) setHot(false); }}
      onDrop={e => { if (!hasFiles(e)) return; e.preventDefault(); depth.current = 0; setHot(false); setTab('saved'); add(e.dataTransfer.files); }}>
      {hot && <div className="vc-picker-drop" aria-hidden="true"><Upload size={30} /><b>Drop to save to your Nookara account</b><span>Kept in Saved Media - up to {getUploadLimits().saved_mb} MB per file</span></div>}
      <div className="vc-picker-tabs">
        <button type="button" className={tab === 'saved' ? 'on' : ''} onClick={() => setTab('saved')}>Saved Media</button>
        <button type="button" className={tab === 'gifs' ? 'on' : ''} onClick={() => setTab('gifs')}>GIFs</button>
        {(hasClips || tab === 'clips') && <button type="button" className={`vc-picker-clips-tab${tab === 'clips' ? ' on' : ''}`} onClick={() => setTab('clips')}>Game Clips <NewTag /></button>}
      </div>
      <div className="vc-picker-body" key={tab}>{tab === 'gifs' ? <Gifs onPick={onPick} docked={docked} onFavorites={() => setTab('saved')} /> : tab === 'clips' ? <Clips clips={clips} onSendLink={onSendLink} /> : <Saved onPick={onPick} onSendLink={onSendLink} add={add} uploading={uploading} clips={clips} />}</div>
    </div>
  );
}

// the category tiles shown before you search: Favorites (your Saved Media) first, then a search each, with its first GIF behind the
// name. The server fetches those once a day for everyone (gif-library.js categories); kept here for the rest of the visit.
let catsCache = null;
function Categories({ onTerm, onFavorites }) {
  const [cats, setCats] = useState(catsCache);
  const [err, setErr] = useState(null);
  const fav = useChat(s => s.savedMedia?.find(m => m.kind === 'gif' || (m.kind === 'image' && /\.gif(?:$|[?#])/i.test(m.url || ''))));
  useEffect(() => {
    if (catsCache) return;
    apiFetch('/chat/gifs/categories').then(d => { catsCache = d.categories || []; setCats(catsCache); }).catch(e => setErr(e.message));
  }, []);
  return (
    <>
      {err === 'gifs_not_configured' && <div className="vc-empty-note">GIF search isn't set up yet (it needs a Klipy API key on the server).</div>}
      <div className="vc-gif-cats">
        <button type="button" className="vc-gif-cat fav vl-rise" onClick={onFavorites} title="Your Saved Media">
          {fav && <img src={viaProxy(fav.preview || fav.url)} alt="" loading="lazy" />}
          <span><Star size={14} fill="currentColor" />Favorites</span>
        </button>
        {(cats || []).map((c, i) => (
          <button type="button" key={c.term} className="vc-gif-cat vl-rise" style={{ '--i': Math.min(i + 1, 12) }} onClick={() => onTerm(c.term)} title={`Search "${c.term}"`}>
            {c.preview && <img src={viaProxy(c.preview)} alt="" loading="lazy" />}
            <span>{c.term}</span>
          </button>
        ))}
      </div>
      {!cats && !err && <div className="vc-loading"><i /><i /><i /></div>}
    </>
  );
}

function Gifs({ onPick, docked = false, onFavorites }) {
  const [q, setQ] = useState('');
  const input = useRef(null);
  const [list, setList] = useState(null);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!q.trim()) { setList(null); setMore(false); setErr(null); return undefined; } // no words: the categories
    const t = setTimeout(async () => {
      setBusy(true); setErr(null);
      try { const d = await apiFetch(`/chat/gifs?q=${encodeURIComponent(q)}&page=1`); setList(d.gifs); setMore(d.has_more); setPage(1); }
      catch (e) { setErr(e.message); setList([]); }
      setBusy(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => { if (!getState().savedMedia) loadMedia(); }, []);
  async function loadMore() {
    if (busy || !more || !q.trim()) return;
    setBusy(true);
    try { const d = await apiFetch(`/chat/gifs?q=${encodeURIComponent(q)}&page=${page + 1}`); setList(l => [...l, ...d.gifs.filter(g => !l.some(x => x.id === g.id))]); setMore(d.has_more); setPage(p => p + 1); }
    catch { /* keep what we have */ }
    setBusy(false);
  }
  return (
    <>
      <label className="vc-search vc-picker-search">{q ? <button type="button" className="vc-gif-back" title="Back to categories" onClick={e => { e.preventDefault(); setQ(''); input.current?.focus(); }}><ArrowLeft size={15} /></button> : <Search size={15} />}<input ref={input} autoFocus={!docked} placeholder="Search KLIPY" value={q} onChange={e => setQ(e.target.value)} /><img className="vc-klipy-logo" src="/assets/klipy/powered-white.png" alt="Powered by KLIPY" /></label>
      <div className="vc-picker-scroll" onScroll={e => { const el = e.currentTarget; if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) loadMore(); }}>
        {!q.trim() && <Categories onTerm={t => { setQ(t); }} onFavorites={onFavorites} />}
        {err === 'gifs_not_configured' && <div className="vc-empty-note">GIF search isn't set up yet (it needs a Klipy API key on the server).</div>}
        {err && err !== 'gifs_not_configured' && <div className="vc-empty-note">Couldn't load GIFs right now.</div>}
        {list && !list.length && !err && <div className="vc-empty-note">No GIFs found.</div>}
        <div className="vc-gif-grid">
          {(list || []).map((g, i) => (
            <button type="button" key={g.id} className="vc-gif-tile vl-rise" style={{ '--i': Math.min(i % 30, 12), aspectRatio: g.width && g.height ? `${g.width} / ${g.height}` : undefined }}
              onClick={() => { rememberGifVideo(g.url, g.mp4); onPick({ url: g.url, type: 'gif', name: g.title, width: g.width, height: g.height }); }} title={g.title}>
              <img src={viaProxy(g.preview)} alt={g.title} loading="lazy" />
              <GifBadge />
              <StarButton gif={g} />
            </button>
          ))}
        </div>
        {busy && <div className="vc-loading"><i /><i /><i /></div>}
        <a className="vc-klipy" href="https://klipy.com" target="_blank" rel="noopener noreferrer"><img src="/assets/klipy/powered-white.png" alt="Powered by KLIPY" /></a>
      </div>
    </>
  );
}

const fmtSize = n => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
function Saved({ onPick, onSendLink, add, uploading, clips }) {
  const all = useChat(s => s.savedMedia);
  const isClip = useMemo(() => glintMediaMatcher(clips), [clips]); // Glint clip videos live in the same uploads: they show under Game Clips instead
  const items = useMemo(() => (all ? all.filter(m => m.kind !== 'video' || !isClip(m)) : all), [all, isClip]);
  const [filter, setFilter] = useState('all');
  const file = useRef(null);
  useEffect(() => { loadMedia(); }, []);
  async function remove(m) {
    if (m.upload && !(await ask({ title: 'Delete this file?', text: `${m.name} is deleted from your Nookara storage. Messages that already have it will show it as missing.`, confirm: 'Delete file', danger: true }))) return;
    try { await deleteMedia(m); } catch (e) { toast(errorText(e.message)); }
  }
  const shown = (items || []).filter(m => filter === 'all' || m.kind === filter || (filter === 'image' && m.kind === 'gif'));
  return (
    <>
      <div className="vc-picker-bar">
        {[['all', 'All'], ['image', 'Pictures + GIFs'], ['video', 'Videos'], ['audio', 'Audio']].map(([k, l]) => <button type="button" key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}
        <span className="grow" />
        <button type="button" className="vc-picker-up" onClick={() => file.current?.click()}>{uploading ? <Loader2 size={14} className="vc-spin" /> : <Upload size={14} />} Save a file</button>
        <input ref={file} type="file" multiple hidden accept={pictureAccept('image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/quicktime,audio/*')} onChange={e => { add(e.target.files); e.target.value = ''; }} />
      </div>
      <div className="vc-picker-scroll">
        {items === null && <div className="vc-loading"><i /><i /><i /></div>}
        {items && !shown.length && <div className="vc-empty-note">Nothing here yet. Star a GIF, or save a picture, video or audio file - they're kept on your Nookara account.</div>}
        <div className="vc-saved-grid">
          {shown.map((m, i) => (
            <div key={m.id} className={`vc-saved vl-rise k-${m.kind}`} style={{ '--i': Math.min(i, 12) }}>
              <button type="button" className="vc-saved-main" title={m.name} onClick={() => (gifPage(m.url) && onSendLink ? onSendLink(m.url) : onPick({ url: m.url, type: m.kind, name: m.name, width: m.width, height: m.height, size: m.size }))}
                onMouseEnter={e => e.currentTarget.querySelector('video')?.play().catch(() => {})} onMouseLeave={e => e.currentTarget.querySelector('video')?.pause()}>
                {(m.kind === 'gif' || m.kind === 'image') && <img src={viaProxy(m.preview || m.url)} alt="" loading="lazy" />}
                {m.kind === 'video' && <><video src={`${m.url}#t=0.1`} muted loop playsInline preload="metadata" /><span className="vc-saved-play"><Play size={14} /></span></>}
                {m.kind === 'audio' && <span className="vc-saved-audio"><Music size={22} /><small>{m.name}</small></span>}
                {m.kind === 'gif' && <GifBadge />}
                {m.size ? <span className="vc-saved-size">{fmtSize(m.size)}</span> : null}
              </button>
              <button type="button" className="vc-saved-x" title={m.upload ? 'Delete from your Nookara storage' : 'Remove from Saved Media'} onClick={() => remove(m)}><X size={12} /></button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// ── Game Clips: your Glint clips. Hover plays a muted preview; a click sends the clip's link (drafts have to be published first). ──
const VIS = { draft: 'Draft', unlisted: 'Unlisted' };
function Clips({ clips, onSendLink }) {
  useEffect(() => { loadMyClips(); }, []);
  const list = liveClips(clips);
  return (
    <>
      <div className="vc-picker-bar vc-clips-bar">
        <span className="vc-clips-title"><GlintMark size={14} />Your Glint clips</span>
        <span className="grow" />
        <a className="vc-picker-up" href={GLINT_BROWSE} target="_blank" rel="noopener noreferrer" onClick={e => { if (desktopBridge()?.openExternal) { e.preventDefault(); openOutside(GLINT_BROWSE); } }}><ExternalLink size={14} /> Open Glint</a>
      </div>
      <div className="vc-picker-scroll">
        {clips === undefined && <div className="vc-loading"><i /><i /><i /></div>}
        {clips === null && <div className="vc-empty-note">Couldn't reach Glint right now. <StatusLink id="nookara-glint" className="vc-status-link" size={13} /></div>}
        {clips && !list.length && <div className="vc-empty-note">No clips yet. Clip a game with Glint (Alt+C) and it shows up here.</div>}
        <div className="vc-clip-grid">
          {list.map((c, i) => {
            const why = c.visibility === 'draft' ? 'Draft - publish it first' : c.status === 'rendering' ? 'Still rendering - try again in a moment' : null;
            return (
              <button type="button" key={c.id} className={`vc-clip vl-rise${why ? ' off' : ''}`} style={{ '--i': Math.min(i, 12) }} aria-disabled={!!why}
                title={why || `Send "${c.title}"`}
                onClick={() => { if (why) { toast(why); return; } onSendLink?.(glintLink(c.id)); }}
                onMouseEnter={e => { if (!why) e.currentTarget.querySelector('video')?.play().catch(() => {}); }}
                onMouseLeave={e => { const v = e.currentTarget.querySelector('video'); if (v) { v.pause(); try { v.currentTime = 0; } catch { /* not loaded */ } } }}>
                <span className="vc-clip-thumb">
                  {c.thumbnail ? <img src={c.thumbnail} alt="" loading="lazy" /> : <span className="vc-clip-nothumb"><GlintMark size={28} /></span>}
                  {!why && c.videoUrl && <video src={c.videoUrl} muted loop playsInline preload="none" />}
                  {c.durationSec != null && <span className="vc-clip-len">{fmtTime(c.durationSec)}</span>}
                  {VIS[c.visibility] && <span className={`vc-clip-vis ${c.visibility}`}>{c.visibility === 'draft' ? <Lock size={10} /> : <Eye size={10} />}{VIS[c.visibility]}</span>}
                  {why && <span className="vc-clip-why">{why}</span>}
                  {!why && <span className="vc-clip-play"><Play size={14} fill="currentColor" /></span>}
                </span>
                <span className="vc-clip-info">
                  <b>{c.title || 'Untitled clip'}</b>
                  <small>{c.gameIcon && <img src={c.gameIcon} alt="" loading="lazy" onError={e => { e.currentTarget.remove(); }} />}{c.game || 'Other'}</small>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
