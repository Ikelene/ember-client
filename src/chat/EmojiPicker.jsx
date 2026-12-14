// The emoji picker (smiley button by Send): recent, custom emojis from every server you're in
// (usable anywhere), then all the standard emoji by group. Custom emojis go into text as <:name:eid>.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Clock, Smile, Users, Cat, Apple, Plane, Trophy, Lightbulb, Heart, Flag, Upload, Trash2, UserRound, Sticker, ChevronDown } from 'lucide-react';
import PickerTabs from './PickerTabs.jsx';
import { apiFetch, uploadFetch } from '../api.js';
import { useChat, getState, loadEmojis, toast, errorText } from './store.js';
import { imgHint, warnImage } from './imgHints.js';
import { isInst } from './ids.js';
import { Twemoji } from './emoji.jsx';
import { shortName, allNames } from './emojiNames.js';
import { PlanGate, PlanNotice, PlanUsage } from './PlanGate.jsx';
import { usePlan } from './plans.js';
import { NewTag } from './glint.jsx';
import { useMyClips, liveClips } from './glintApi.js';
import { emojiMenuItems } from './cloneEmoji.js';
import { loadPersonalEmojis, loadStickers, loadPersonalStickers } from './personal.js';
import { openMenu } from './menus.js';
import { CloneSetting } from './PersonalPages.jsx';
import { pictureAccept } from './accept.js';
import { recents, dataSync, loadData, emojiToken, textToken } from './emojiData.js';

const GROUPS = [
  [0, 'Smileys', Smile], [1, 'People', Users], [3, 'Animals and nature', Cat], [4, 'Food and drink', Apple],
  [5, 'Travel and places', Plane], [6, 'Activities', Trophy], [7, 'Objects', Lightbulb], [8, 'Symbols', Heart], [9, 'Flags', Flag],
];

let shutSecs = []; // (the folded sections, for the rest of the visit)
function addRecent(item) {
  try { localStorage.setItem('nookara_chat_emoji_recent', JSON.stringify([item, ...recents().filter(x => x.k !== item.k)].slice(0, 24))); } catch { /* fine */ }
}

// a section of the grid that only draws its emojis once it's near the visible part (opening the picker stays instant)
function LazyGrid({ items, render, root }) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || on) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setOn(true); return undefined; }
    const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { setOn(true); io.disconnect(); } }, { root: root.current, rootMargin: '400px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [on, root]);
  const rows = Math.ceil(items.length / 9);
  return <div ref={ref} className="vc-em-grid" style={on ? undefined : { height: rows * 38 }}>{on && items.map(render)}</div>;
}

// stickerSid + onSticker: on an Ember server's channel, that server's stickers (onSticker(tid)) in the Stickers tab
// onPersonalSticker: your personal stickers (anywhere you can send) in the Stickers tab (onPersonalSticker(sticker))
// personalOnly: standard emojis + your personal emojis only (the bio editor: a server's emojis live on that server, so they
// wouldn't show on your profile everywhere; personal ones are on Nookara and do)
// docked: under the chat box on a phone (pickerDock.js): no search focus (it would bring the keyboard back)
// onGifs / onMedia: the composer's GIFs and Media tabs (they swap to the GIF picker; PickerTabs.jsx); tab: 'stickers' to open there
export default function EmojiPicker({ onPick, onClose, reactionSid, stickerSid, onSticker, onPersonalSticker, docked = false, personalOnly = false, onGifs, onMedia, onClips, tab: tab0 }) {
  const hasClips = liveClips(useMyClips()).length > 0; // (the composer's Game Clips tab: same rule as MediaPicker.jsx, only when you have clips)
  const [data, setData] = useState(dataSync);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState(tab0 === 'stickers' ? 'stickers' : 'emoji');
  // folded sections (the chevron by a section's name, Fluxer-style); kept for the visit
  const [shut, setShut] = useState(() => new Set(shutSecs));
  const fold = id => setShut(o => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); shutSecs = [...n]; return n; });
  // your personal emojis (personal.js): in the composer's picker only (an Ember server only takes its own emojis as reactions)
  const personalAll = useChat(s => s.personalEmojis?.list);
  // (reactions on an Ember server take every emoji too since 2026-12-11: other servers' and personal ones need Use external emojis)
  const personal = personalAll || [];
  const stickers = useChat(s => (stickerSid ? s.stickers?.[stickerSid]?.list : null));
  useEffect(() => { if (!getState().personalEmojis) loadPersonalEmojis(); }, []);
  useEffect(() => { if (stickerSid) loadStickers(stickerSid); }, [stickerSid]);
  const mine = useChat(s => (onPersonalSticker ? s.personalStickers?.list : null));
  useEffect(() => { if (onPersonalSticker && !getState().personalStickers) loadPersonalStickers(); }, [onPersonalSticker]);
  const stickerTab = !!(stickerSid || onPersonalSticker);
  const [hover, setHover] = useState(null);
  const allCustom = useChat(s => s.emojis);
  // (on an Ember server its own emojis come first)
  const custom = useMemo(() => (personalOnly ? [] : reactionSid === undefined ? allCustom : [...(allCustom || []).filter(s => s.sid === reactionSid), ...(allCustom || []).filter(s => s.sid !== reactionSid)]), [allCustom, reactionSid, personalOnly]);
  const box = useRef(null);
  const scroller = useRef(null);
  useEffect(() => { if (!data) loadData().then(setData); if (!getState().emojis) loadEmojis(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const off = e => { if (box.current && !box.current.contains(e.target) && !e.target.closest('.vc-emoji-btn')) onClose(); };
    const key = e => { if (e.key === 'Escape') onClose(); };
    const attach = setTimeout(() => addEventListener('mousedown', off), 0);
    addEventListener('keydown', key);
    return () => { clearTimeout(attach); removeEventListener('mousedown', off); removeEventListener('keydown', key); };
  }, [onClose]);
  const t = q.trim().toLowerCase().replace(/^:|:$/g, '');
  const found = useMemo(() => {
    if (!t || !data) return null;
    const cus = [...personal.map(e => ({ ...e, server: 'your personal emojis' })), ...(custom || []).flatMap(s => s.emojis.map(e => ({ ...e, server: s.name })))].filter(e => e.name.toLowerCase().includes(t)).slice(0, 40);
    const words = t.replace(/_/g, ' ');
    const uni = data.filter(e => allNames(e).some(n => n.includes(t)) || e[1].includes(words) || String(e[3] || '').includes(words)).slice(0, 120);
    return { cus, uni };
  }, [t, data, custom, personal]);
  const groups = useMemo(() => (data ? GROUPS.map(([g, label, Icon]) => [g, label, Icon, data.filter(e => e[2] === g)]) : []), [data]);
  function pickUni(e) { addRecent({ k: e[0], u: e[0], label: e[1], n: shortName(e) }); onPick(e[0]); }
  function pickCustom(e) { addRecent({ k: e.eid, c: e }); onPick(reactionSid === undefined ? textToken(e) : emojiToken(e)); }
  // the section you're looking at, lit in the rail on the left (the last heading scrolled up to the top)
  const [active, setActive] = useState(null);
  const nav = useRef(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el || t) return undefined;
    let raf = 0;
    const look = () => {
      raf = 0;
      const top = el.getBoundingClientRect().top + 6;
      let cur = null;
      for (const h of el.querySelectorAll('[data-sec]')) {
        const box = (h.parentElement === el ? h : h.parentElement).getBoundingClientRect();
        if (box.top <= top || cur === null) cur = h.dataset.sec; else break;
      }
      setActive(cur);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(look); };
    look();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => { el.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [t, data, custom, personal.length, shut]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { nav.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [active]);
  const navBtn = id => ({ className: active === id ? 'on' : undefined, 'aria-current': active === id || undefined, onClick: () => { setActive(id); jump(id); } });
  const jump = id => { if (shut.has(id)) fold(id); requestAnimationFrame(() => scroller.current?.querySelector(`[data-sec="${id}"]`)?.scrollIntoView({ block: 'start' })); };
  // a custom emoji that's gone (deleted from your personal emojis, or from its server) isn't shown in Recent once both lists
  // have loaded (it would only be a broken picture). Only hidden, not forgotten: a server that's just disconnected comes back
  const known = useMemo(() => {
    if (!allCustom || !personalAll) return null;
    return new Set([...personalAll.map(e => e.eid), ...allCustom.flatMap(s => s.emojis.map(e => e.eid))]);
  }, [allCustom, personalAll]);
  const rec = recents().filter(r => !r.c || (personalOnly ? personal.some(e => e.eid === r.c.eid) : (!known || known.has(r.c.eid)) && (reactionSid === undefined || personal.some(e => e.eid === r.c.eid) || (custom || []).some(s => s.emojis.some(e => e.eid === r.c.eid)))));
  const cell = (e, c) => (c
    ? <button type="button" key={e.eid} className="vc-em" onClick={() => pickCustom(e)} onContextMenu={ev => { const items = emojiMenuItems(e); if (items.length) openMenu(ev, items); else ev.preventDefault(); }} onMouseEnter={() => setHover({ name: `:${e.name}:`, img: e.url, sub: e.server })}><img src={e.url} alt={e.name} loading="lazy" /></button>
    : <button type="button" key={e[0]} className="vc-em" onClick={() => pickUni(e)} onMouseEnter={() => setHover({ name: `:${shortName(e)}:`, char: e[0] })}><Twemoji char={e[0]} className="vc-em-tw" lazy /></button>);
  // a section's name: its icon, the name and a chevron that folds it away
  const head = (id, label, Icon, img) => (
    <button type="button" className={`vc-em-sec${shut.has(id) ? ' shut' : ''}`} data-sec={id} aria-expanded={!shut.has(id)} onClick={() => fold(id)}>
      {img ? <img src={img} alt="" /> : Icon ? <Icon size={14} /> : null}<span>{label}</span><ChevronDown size={14} className="vc-em-chev" />
    </button>
  );
  return (
    <div className={`vc-picker vc-emoji-picker${docked ? ' docked' : ''}${onGifs ? ' vc-xpick' : ''}`} ref={box}>
      {onGifs && (
        <PickerTabs on={tab === 'stickers' && stickerTab ? 'stickers' : 'emoji'} tabs={[
          ['gifs', 'GIFs', onGifs],
          onMedia && ['saved', 'Media', onMedia],
          onClips && hasClips && ['clips', 'Game Clips', onClips, <NewTag key="n" />],
          stickerTab && ['stickers', 'Stickers', () => setTab('stickers')],
          ['emoji', 'Emojis', () => setTab('emoji')],
        ]} />
      )}
      {stickerTab && !onGifs && (
        <div className="vc-em-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'emoji'} className={tab === 'emoji' ? 'on' : ''} onClick={() => setTab('emoji')}><Smile size={15} /> Emoji</button>
          <button type="button" role="tab" aria-selected={tab === 'stickers'} className={tab === 'stickers' ? 'on' : ''} onClick={() => setTab('stickers')}><Sticker size={15} /> Stickers</button>
        </div>
      )}
      {tab === 'stickers' && stickerTab ? (
        <div className="vc-stk-body">
          {onPersonalSticker && <>
            <div className="vc-em-sec">Your stickers</div>
            {!mine && <div className="vc-loading"><i /><i /><i /></div>}
            {mine && !mine.length && <div className="vc-empty-note">No personal stickers yet. Add some in Settings &gt; Personal stickers, or right-click a sticker someone sent and pick Save to my stickers.</div>}
            {mine && mine.length > 0 && (
              <div className="vc-stk-grid">
                {mine.map(s => <button type="button" key={s.sid} className="vc-stk" title={s.name} onClick={() => { onPersonalSticker(s); onClose(); }}><img src={s.url} alt={s.name} loading="lazy" /><span>{s.name}</span></button>)}
              </div>
            )}
          </>}
          {stickerSid && <>
            {onPersonalSticker && <div className="vc-em-sec">This server</div>}
            {!stickers && <div className="vc-loading"><i /><i /><i /></div>}
            {stickers && !stickers.length && <div className="vc-empty-note">This server has no stickers yet. People with Manage server can add them in Server settings &gt; Stickers.</div>}
            {stickers && stickers.length > 0 && (
              <div className="vc-stk-grid">
                {stickers.map(s => <button type="button" key={s.tid} className="vc-stk" title={s.name} onClick={() => { onSticker?.(s.tid); onClose(); }}><img src={s.url} alt={s.name} loading="lazy" /><span>{s.name}</span></button>)}
              </div>
            )}
          </>}
        </div>
      ) : <>
      <label className="vc-search vc-picker-search"><Search size={15} /><input autoFocus={!docked} placeholder="Find the emoji you need" value={q} onChange={e => setQ(e.target.value)} /></label>
      <div className="vc-em-body">
        {!t && (
          <nav className="vc-em-nav" ref={nav}>
            {rec.length > 0 && <button type="button" title="Recent" {...navBtn('recent')}><Clock size={20} /></button>}
            {personal.length > 0 && <button type="button" title="Your personal emojis" {...navBtn('personal')}><UserRound size={20} /></button>}
            {(custom || []).map(s => <button type="button" key={s.sid} title={s.name} {...navBtn(s.sid)}>{s.icon ? <img src={s.icon} alt="" /> : <span>{s.name.slice(0, 2)}</span>}</button>)}
            {GROUPS.map(([g, label, Icon]) => <button type="button" key={g} title={label} {...navBtn(`g${g}`)}><Icon size={20} /></button>)}
          </nav>
        )}
        <div className="vc-em-scroll" ref={scroller}>
          {!data && <div className="vc-loading"><i /><i /><i /></div>}
          {found && (
            <>
              {found.cus.length > 0 && <div className="vc-em-sec">Custom</div>}
              <div className="vc-em-grid">{found.cus.map(e => cell(e, true))}</div>
              <div className="vc-em-grid">{found.uni.map(e => cell(e))}</div>
              {!found.cus.length && !found.uni.length && <div className="vc-empty-note">No emoji found.</div>}
            </>
          )}
          {!found && data && (
            <>
              {rec.length > 0 && <>{head('recent', 'Recently used', Clock)}
                {!shut.has('recent') && <div className="vc-em-grid">{rec.map(r => (r.c ? cell(r.c, true) : cell([r.u, r.label, 0, '', r.n ? [r.n] : undefined])))}</div>}</>}
              {personal.length > 0 && <div>{head('personal', 'Personal', UserRound)}
                {!shut.has('personal') && <LazyGrid root={scroller} items={personal.map(e => ({ ...e, server: 'your personal emojis' }))} render={e => cell(e, true)} />}</div>}
              {(custom || []).map(s => (
                <div key={s.sid}>{head(s.sid, s.name, null, s.icon)}
                  {!shut.has(s.sid) && <LazyGrid root={scroller} items={s.emojis.map(e => ({ ...e, server: s.name }))} render={e => cell(e, true)} />}</div>
              ))}
              {groups.map(([g, label, Icon, list]) => (
                <div key={g}>{head(`g${g}`, label, Icon)}
                  {!shut.has(`g${g}`) && <LazyGrid root={scroller} items={list} render={e => cell(e)} />}</div>
              ))}
            </>
          )}
        </div>
      </div>
      <div className="vc-em-foot">
        {hover ? <>{hover.img ? <img src={hover.img} alt="" /> : <Twemoji char={hover.char} className="vc-em-big" />}<b>{hover.name}</b>{hover.sub && <small>from {hover.sub}</small>}</> : <small>{personalOnly ? 'Your personal emojis show on your profile for everyone.' : reactionSid === undefined ? 'Custom emojis from your servers and your personal emojis work everywhere.' : 'React with this community’s custom emojis.'}</small>}
      </div>
      </>}
    </div>
  );
}

// Server settings > Emojis (Manage server)
export function EmojiManager({ sid }) {
  const [list, setList] = useState(null);
  const [max, setMax] = useState(100);
  const [busy, setBusy] = useState(0);
  const file = useRef(null);
  const plan = usePlan('emojis', list ? list.length : undefined);
  const reload = () => plan.gate ? setList([]) : apiFetch(`/chat/servers/${sid}/emojis`).then(d => { setList(d.emojis); setMax(d.max); }).catch(e => { plan.catchPlan(e); setList([]); });
  useEffect(() => { reload(); }, [sid]); // eslint-disable-line react-hooks/exhaustive-deps
  async function add(files) {
    for (const f of [...files].slice(0, 20)) {
      warnImage(f, 'emoji', isInst(sid));
      setBusy(n => n + 1);
      const fd = new FormData();
      fd.append('file', f);
      fd.append('name', f.name.replace(/\.[^.]+$/, ''));
      try { await uploadFetch(`/chat/servers/${sid}/emojis`, fd); } catch (e) { if (plan.catchPlan(e)) { setBusy(n => n - 1); break; } toast(e.message === 'invalid_emoji' ? 'That emoji could not be read. Try another PNG, JPG, GIF or WebP file.' : e.message === 'file_too_large' ? 'Emoji files can be up to 2 MB.' : errorText(e.message)); }
      setBusy(n => n - 1);
    }
    reload(); loadEmojis();
  }
  async function rename(e, name) {
    if (!name.trim() || name === e.name) return;
    await apiFetch(`/chat/servers/${sid}/emojis/${e.eid}`, { method: 'PATCH', body: JSON.stringify({ name }) }).catch(() => {});
    reload(); loadEmojis();
  }
  async function del(e) {
    await apiFetch(`/chat/servers/${sid}/emojis/${e.eid}`, { method: 'DELETE' }).catch(() => {});
    reload(); loadEmojis();
  }
  return (
    <PlanGate block={plan.gate}>
    <div className="vc-emoji-man">
      {!plan.gate && <PlanUsage what="emojis" used={list ? list.length : undefined} />}
      <PlanNotice block={plan.full} />
      <p className="vc-dialog-sub">{imgHint('emoji', isInst(sid))} Everyone in Ember can use your server's emojis anywhere. {list ? `${list.length} / ${max} used.` : ''}</p>
      <CloneSetting sid={sid} />
      <button type="button" className="btn btn-primary" disabled={busy > 0 || !!plan.full || !!plan.gate || (list && list.length >= max)} onClick={() => file.current?.click()}><Upload size={14} /> {busy ? 'Uploading...' : 'Upload emoji'}</button>
      <input ref={file} type="file" multiple hidden accept={pictureAccept('image/png,image/jpeg,image/gif,image/webp')} onChange={e => { add(e.target.files); e.target.value = ''; }} />
      <div className="vc-emoji-list" data-drop-own onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); add(e.dataTransfer.files); }}>
        {list === null && <div className="vc-loading"><i /><i /><i /></div>}
        {list?.map((e, i) => (
          <div key={e.eid} className="vc-emoji-row vl-rise" style={{ '--i': Math.min(i, 12) }}>
            <img src={e.url} alt="" />
            <span className="vc-emoji-colon">:</span>
            <input className="form-input" defaultValue={e.name} maxLength={32} onBlur={ev => rename(e, ev.target.value)} />
            <span className="vc-emoji-colon">:</span>
            {e.animated && <small className="vc-chip">animated</small>}
            <button type="button" className="vc-ico-btn" title="Delete" onClick={() => del(e)}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
    </div>
    </PlanGate>
  );
}
