// The media picker (the GIF button by Send, and "Attach a Glint clip" in the + menu): search Klipy GIFs, star them into Saved
// Media, Saved Media = starred GIFs + every picture / video / audio file on your Nookara account (minus Glint clip videos), and
// Game Clips = your Glint clips (always there: with none yet it offers Glint's download) - picking one sends its link, which shows as the Glint clip card.
import { useEffect, useMemo, useRef, useState } from 'react';
import { viaProxy } from './mediaProxy.js';
import { gifPage, ocGif } from './linkPatterns.js';
import { ocGifs, ocGifsOrNone, mixGifs } from './ocGifs.js';
import { OcIcon } from './oc/OcMark.jsx';
import { rememberGifVideo } from './gifVideo.js';
import { Search, Star, ArrowLeft, X, Upload, Music, Play, Loader2, Eye, Lock, ExternalLink, Download } from 'lucide-react';
import PickerTabs from './PickerTabs.jsx';
import { apiFetch } from '../api.js';
import { useChat, getState, toast, errorText, ask, loadMedia, saveGif, unsaveGif, deleteMedia, saveFilesToMedia, getUploadLimits } from './store.js';
import { GlintMark, NewTag } from './glint.jsx';
import { useMyClips, liveClips, glintMediaMatcher, glintLink, loadMyClips, openOutside, GLINT_BROWSE, GLINT_DOWNLOAD } from './glintApi.js';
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
// onStickers / onEmojis: the composer's Stickers and Emojis tabs (they swap to the emoji picker; PickerTabs.jsx)
export default function MediaPicker({ onPick, onSendLink, onClose, tab: tab0, docked = false, onStickers, onEmojis }) {
  const [tab, setTab] = useState(tab0 || 'gifs'); // GIFs (the categories) open first
  const clips = useMyClips();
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
      <PickerTabs on={tab} tabs={[
        ['gifs', 'GIFs', () => setTab('gifs')],
        ['saved', 'Media', () => setTab('saved')],
        ['clips', 'Game Clips', () => setTab('clips'), <NewTag key="n" />],
        onStickers && ['stickers', 'Stickers', onStickers],
        onEmojis && ['emoji', 'Emojis', onEmojis],
      ]} />
      <div className="vc-picker-body" key={tab}>{tab === 'gifs' ? <Gifs onPick={onPick} onSendLink={onSendLink} docked={docked} onFavorites={() => setTab('saved')} /> : tab === 'clips' ? <Clips clips={clips} onSendLink={onSendLink} /> : <Saved onPick={onPick} onSendLink={onSendLink} add={add} uploading={uploading} clips={clips} />}</div>
    </div>
  );
}

// the category tiles shown before you search: Favorites (your Saved Media) first, then a search each, with its first GIF behind the
// name. The server fetches those once a day for everyone (gif-library.js categories); kept here for the rest of the visit.
let catsCache = null, ocFirst; // (ocFirst: the newest originChats GIF, for its tile; null when there was none)
function Categories({ onTerm, onFavorites, onOc }) {
  const [ocPic, setOcPic] = useState(ocFirst);
  useEffect(() => {
    if (ocFirst !== undefined) return;
    ocGifsOrNone({ limit: 1 }).then(d => { ocFirst = d.gifs[0] || null; setOcPic(ocFirst); });
  }, []);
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
        <button type="button" className="vc-gif-cat oc vl-rise" onClick={onOc} title="The newest GIFs on originChats Gifs">
          {ocPic && <img src={ocPic.preview} alt="" loading="lazy" />}
          <span><OcIcon size={14} />originChats GIFs</span>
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

const OC_PAGE = 30, OC_IN_SEARCH = 24;
function Gifs({ onPick, onSendLink, docked = false, onFavorites }) {
  const [q, setQ] = useState('');
  const [oc, setOc] = useState(false); // the newest originChats GIFs instead of the categories
  const input = useRef(null);
  const [list, setList] = useState(null);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!q.trim() && !oc) { setList(null); setMore(false); setErr(null); return undefined; } // no words: the categories
    let live = true;
    const t = setTimeout(async () => {
      setBusy(true); setErr(null);
      if (!q.trim()) { // the originChats category: theirs, newest first
        try { const d = await ocGifs({ limit: OC_PAGE }); if (live) { setList(d.gifs); setMore(d.gifs.length < d.total); setPage(1); } }
        catch { if (live) { setErr('oc_failed'); setList([]); } }
      } else { // a search: their matches on top, then Klipy's
        const [k, o] = await Promise.all([apiFetch(`/chat/gifs?q=${encodeURIComponent(q)}&page=1`).catch(e => ({ error: e.message })), ocGifsOrNone({ q, limit: OC_IN_SEARCH })]);
        if (!live) return;
        if (k.error && !o.gifs.length) setErr(k.error);
        setList(mixGifs(o.gifs, k.gifs || [])); setMore(!k.error && !!k.has_more); setPage(1);
      }
      if (live) setBusy(false);
    }, q.trim() ? 300 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [q, oc]);
  useEffect(() => { if (!getState().savedMedia) loadMedia(); }, []);
  async function loadMore() {
    if (busy || !more || (!q.trim() && !oc)) return;
    setBusy(true);
    if (!q.trim()) { // (more of theirs)
      try { const d = await ocGifs({ limit: OC_PAGE, offset: list?.length || 0 }); setList(l => mixGifs(l, d.gifs)); setMore(d.gifs.length > 0 && (list?.length || 0) + d.gifs.length < d.total); }
      catch { /* keep what we have */ }
      setBusy(false);
      return;
    }
    try { const d = await apiFetch(`/chat/gifs?q=${encodeURIComponent(q)}&page=${page + 1}`); setList(l => [...l, ...d.gifs.filter(g => !l.some(x => x.id === g.id))]); setMore(d.has_more); setPage(p => p + 1); }
    catch { /* keep what we have */ }
    setBusy(false);
  }
  return (
    <>
      <label className="vc-search vc-picker-search">{q || oc ? <button type="button" className="vc-gif-back" title="Back to categories" onClick={e => { e.preventDefault(); setQ(''); setOc(false); input.current?.focus(); }}><ArrowLeft size={15} /></button> : <Search size={15} />}<input ref={input} autoFocus={!docked} placeholder="Search KLIPY and originChats" value={q} onChange={e => setQ(e.target.value)} /><img className="vc-klipy-logo" src="/assets/klipy/powered-white.png" alt="Powered by KLIPY" /></label>
      <div className="vc-picker-scroll" onScroll={e => { const el = e.currentTarget; if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) loadMore(); }}>
        {!q.trim() && !oc && <Categories onTerm={t => { setQ(t); }} onFavorites={onFavorites} onOc={() => setOc(true)} />}
        {!q.trim() && oc && <div className="vc-gif-oc-head"><OcIcon size={14} />The newest on <a href="https://gifs.originchats.com" target="_blank" rel="noopener noreferrer">originChats Gifs</a></div>}
        {err === 'gifs_not_configured' && <div className="vc-empty-note">GIF search isn't set up yet (it needs a Klipy API key on the server).</div>}
        {err && err !== 'gifs_not_configured' && <div className="vc-empty-note">{err === 'oc_failed' ? "Couldn't reach originChats Gifs right now." : "Couldn't load GIFs right now."}</div>}
        {list && !list.length && !err && <div className="vc-empty-note">No GIFs found.</div>}
        <div className="vc-gif-grid">
          {(list || []).map((g, i) => (
            <button type="button" key={g.id} className={`vc-gif-tile vl-rise${g.oc ? ' oc' : ''}`} style={{ '--i': Math.min(i % 30, 12), aspectRatio: g.width && g.height ? `${g.width} / ${g.height}` : undefined }}
              onClick={() => { if (g.link && onSendLink) { onSendLink(g.link); return; } rememberGifVideo(g.url, g.mp4); onPick({ url: g.url, type: 'gif', name: g.title, width: g.width, height: g.height }); }} title={g.oc ? `${g.title} (originChats)` : g.title}>
              <img src={viaProxy(g.preview)} alt={g.title} loading="lazy" />
              {g.oc ? <span className="vc-gif-badge oc"><OcIcon size={10} />GIF</span> : <GifBadge />}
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
  const [q, setQ] = useState('');
  const file = useRef(null);
  useEffect(() => { loadMedia(); }, []);
  async function remove(m) {
    if (m.upload && !(await ask({ title: 'Delete this file?', text: `${m.name} is deleted from your Nookara storage. Messages that already have it will show it as missing.`, confirm: 'Delete file', danger: true }))) return;
    try { await deleteMedia(m); } catch (e) { toast(errorText(e.message)); }
  }
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean); // every word has to match the file name (or a GIF's title)
  const shown = (items || []).filter(m => (filter === 'all' || m.kind === filter || (filter === 'image' && m.kind === 'gif')) && (!words.length || words.every(w => `${m.name || ''} ${m.title || ''}`.toLowerCase().includes(w))));
  return (
    <>
      <label className="vc-search vc-picker-search"><Search size={15} /><input autoFocus={false} placeholder="Search your saved media" value={q} onChange={e => setQ(e.target.value)} />{q && <button type="button" className="vc-gif-back" title="Clear search" onClick={e => { e.preventDefault(); setQ(''); }}><X size={14} /></button>}</label>
      <div className="vc-picker-bar">
        {[['all', 'All'], ['image', 'Pictures + GIFs'], ['video', 'Videos'], ['audio', 'Audio']].map(([k, l]) => <button type="button" key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}
        <span className="grow" />
        <button type="button" className="vc-picker-up" onClick={() => file.current?.click()}>{uploading ? <Loader2 size={14} className="vc-spin" /> : <Upload size={14} />} Save a file</button>
        <input ref={file} type="file" multiple hidden accept={pictureAccept('image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/quicktime,audio/*')} onChange={e => { add(e.target.files); e.target.value = ''; }} />
      </div>
      <div className="vc-picker-scroll">
        {items === null && <div className="vc-loading"><i /><i /><i /></div>}
        {items && !shown.length && words.length > 0 && <div className="vc-empty-note">No saved media matches "{q.trim()}".</div>}
        {items && !shown.length && !words.length && <div className="vc-empty-note">Nothing here yet. Star a GIF, or save a picture, video or audio file - they're kept on your Nookara account.</div>}
        <div className="vc-saved-grid">
          {shown.map((m, i) => (
            <div key={m.id} className={`vc-saved vl-rise k-${m.kind}`} style={{ '--i': Math.min(i, 12) }}>
              <button type="button" className="vc-saved-main" title={m.name} onClick={() => ((gifPage(m.url) || ocGif(m.url)) && onSendLink ? onSendLink(m.url) : onPick({ url: m.url, type: m.kind, name: m.name, width: m.width, height: m.height, size: m.size }))}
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
        {clips && !list.length && (
          <div className="vc-clips-empty vl-rise">
            <span className="vc-clips-empty-mark"><GlintMark size={30} /></span>
            <b>No clips yet</b>
            <span>Glint records your games in the background. Press Alt+C after a great moment and the clip shows up here, ready to send.</span>
            <a className="btn btn-primary btn-sm" href={GLINT_DOWNLOAD} target="_blank" rel="noopener noreferrer" onClick={e => { e.preventDefault(); openOutside(GLINT_DOWNLOAD); }}><Download size={14} /> Download Glint</a>
          </div>
        )}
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
