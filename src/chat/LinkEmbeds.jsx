import { siteHref } from './hosts.js';
// Link previews under messages. The server makes them (GET /chat/unfurl: Nookara, or the instance a message is on) - the
// browser never visits the linked site; pictures come from that server too. YouTube gets Ember's own player (YouTube's
// embed, or streamed through the instance / Nookara), Ember invites + Nookara profiles get their own cards.
import { VideoPlayer } from './MediaPlayer.jsx';
import { fmtTime } from './fmtTime.js';
import { viewPicture } from './mediaViewer.js';
import { useEffect, useRef, useState } from 'react';
import { HomeChip } from './homeLabels.jsx';
import { Play, Download, ShieldCheck, Eye, Loader2, Users, ExternalLink, BookmarkPlus, BookmarkCheck, Coins, Heart, Clock, HardDrive, Folder, File as FileIcon, FileArchive, FileCode, FileText, Image as ImageIcon, Film, Music, MessagesSquare, MessageSquare, ArrowBigUp, Pin, Lock, Ban, Globe, KeyRound, FileX } from 'lucide-react';
import { joinAndOpen, joinByAddress } from './instances.js';
import { apiFetch } from '../api.js';
import { useChat, getState, toast, errorText, openLink, saveSettings, loadMedia, hashFor, ask } from './store.js';
import { K } from './ids.js';
import { openFile as openSealedFile } from './e2ee/session.js';
import { inviteRef, addressInviteRef, giftRef, paymentRef, glintRef, driveRef, forumRef, siteRef, loadSiteHosts, onSiteHosts } from './inviteLink.js';
import { GiftEmbed } from './Gifts.jsx';
import { themeRef } from './themeShare.js';
import { GlintMark } from './glint.jsx';
import { GLINT_DOWNLOAD, clipLikes, setClipLike, openOutside } from './glintApi.js';
import { fmtSize, RISKY, KIND_OF } from './fileKinds.js';
import { NOOKARA_WIRE, isNookara, NOOKARA_INST, desktopBridge } from '../compat.js';

const cache = new Map(); // inst|url -> promise of the embed
// a Drive or Forums card can stop being true (link turned off, post removed), so those are only trusted for a little while. maxAge: 0 = for good
const LIVE_CARD_MS = 2 * 60 * 1000;
const cachedEntry = (k, maxAge) => {
  const entry = cache.get(k);
  if (entry?.done && maxAge && Date.now() - entry.at > maxAge) { cache.delete(k); return null; }
  return entry || null;
};
function useUnfurl(url, inst, maxAge = 0, priv = false) {
  const k = `${inst || ''}|${url}`;
  const [e, setE] = useState(() => { const hit = cachedEntry(k, maxAge); return hit?.done ? hit.value : undefined; });
  useEffect(() => {
    let live = true;
    if (!cachedEntry(k, maxAge)) {
      const entry = { done: false };
      // Nookara takes the link in the body, which keeps it out of web server logs. Instances only have the GET
      const asked = inst ? apiFetch(`/chat/unfurl?url=${encodeURIComponent(url)}`, { inst }) : apiFetch('/chat/unfurl', { method: 'POST', body: JSON.stringify({ url, private: priv }) });
      entry.p = asked.then(d => d.embed).catch(() => null)
        .then(v => { entry.done = true; entry.at = Date.now(); entry.value = v; return v; });
      cache.set(k, entry);
    }
    cache.get(k).p.then(v => { if (live) setE(v); });
    return () => { live = false; };
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  return e;
}

// inst: the instance a message is on (its previews come from there), undefined for Nookara's own. priv: from a DM or group chat, so Nookara doesn't store the link
// custom site addresses: Nookara's list, asked for the first time a link preview is drawn (and now and then after)
const askSiteHosts = () => loadSiteHosts(() => apiFetch('/sites/api/hosts'));
function useSiteHosts() {
  const [, bump] = useState(0);
  useEffect(() => { askSiteHosts(); return onSiteHosts(() => bump(n => n + 1)); }, []);
}
export function LinkEmbeds({ urls, inst, priv }) {
  useSiteHosts();
  if (!urls?.length) return null;
  // (theme links carry their theme inside: ThemeShare.jsx draws them, nothing is fetched)
  return urls.filter(u => !themeRef(u)).slice(0, 3).map(u => (giftRef(u) ? <GiftEmbed key={u} code={giftRef(u).code} url={u} /> : addressInviteRef(u) ? <AddressInviteEmbed key={u} r={addressInviteRef(u)} /> : <OneEmbed key={u} url={u} inst={inst} priv={priv} />)); // (a Nookara Pro gift asks Nookara itself: Gifts.jsx)
}
// A link's card in a homeserver DM. Nothing is fetched for it: the sender's device made it and it came inside the sealed
// message (e2ee/homedm.js). Its picture is a sealed upload, opened here like any other file of the message.
export function SealedPreview({ p }) {
  const [img, setImg] = useState(null);
  useEffect(() => {
    let live = true;
    setImg(null);
    if (p?.image) openSealedFile(p.image, { max: 2 * 1024 * 1024 }).then(u => { if (live) setImg(u); }).catch(() => {});
    return () => { live = false; };
  }, [p?.image]);
  if (!p) return null;
  let site = ''; try { site = new URL(p.url).hostname.replace(/^www\./, ''); } catch { return null; }
  return (
    <div className="vc-embed vc-link-embed vl-rise">
      <div className="vc-embed-main">
        <div className="vc-embed-site">{site}</div>
        {p.title && <a className="vc-embed-title" href={p.url} target="_blank" rel="noopener noreferrer nofollow">{p.title}</a>}
        {p.description && <div className="vc-embed-desc">{p.description}</div>}
      </div>
      {img && <img className="vc-embed-thumb vc-viewable" src={img} alt="" onClick={() => viewPicture(img)} />}
    </div>
  );
}
function OneEmbed({ url, inst, priv }) {
  const service = driveRef(url) || forumRef(url) || siteRef(url);
  const ref = service || inviteRef(url) || paymentRef(url) || glintRef(url);
  // invite + payment + Glint + Drive + Forums cards are made by Nookara even for a message on an instance (an invite asks the invited instance, see unfurl.js)
  const e = useUnfurl(url, ref ? undefined : inst, service ? LIVE_CARD_MS : 0, priv);
  if (!e) return e === null && ref?.sure ? <a className="vc-invite-fallback" href={url} target="_blank" rel="noopener noreferrer nofollow">{url}</a> : null; // (its link hides in the text, so show it if there is no card)
  // these two only ever show for the real hosts, whatever an instance answers for some other link
  if (e.type === 'drive') return service?.service === 'drive' ? <DriveEmbed e={e} url={url} /> : null;
  if (e.type === 'forum') return service?.service === 'forum' ? <ForumEmbed e={e} url={url} /> : null;
  // a site's card: an s- address, or a custom address when the card came from Nookara itself (never an instance's word for it)
  if (e.type === 'site') return service?.service === 'site' || !inst ? <SiteEmbed e={e} url={url} /> : null;
  if (e.type === 'youtube') return <YouTubeEmbed e={e} inst={inst} />;
  if (e.type === 'glint') return <GlintEmbed e={e} />;
  if (e.type === 'invite') return <InviteEmbed e={e} />;
  if (e.type === 'profile') return <ProfileEmbed e={e} />;
  if (e.type === 'payment') return <PaymentEmbed e={e} url={url} />;
  return <LinkCard e={e} />;
}
// A page's preview: { site, title, url, description, color, image, large }. Its picture sits small beside the text, and only a wide
// one goes under it. large: what the server says about it (undefined: it didn't look, so that's seen once the picture is here)
export function LinkCard({ e }) {
  const [wide, setWide] = useState(null);
  const under = wide ?? e.large === true;
  const look = ev => { const { naturalWidth: w, naturalHeight: h } = ev.currentTarget; if (e.large !== false && w) setWide(w >= 400 && w > h * 1.3); };
  const pic = e.image && <img className={`${under ? 'vc-embed-image' : 'vc-embed-thumb'} vc-viewable`} src={e.image} alt="" loading="lazy" onLoad={look} onClick={() => viewPicture(e.image)} />;
  return (
    <div className="vc-embed vc-link-embed vl-rise" style={e.color != null ? { '--ec': `#${Number(e.color).toString(16).padStart(6, '0')}` } : undefined}>
      <div className="vc-embed-main">
        {e.site && <div className="vc-embed-site">{e.site}</div>}
        {e.title && <a className="vc-embed-title" href={e.url} target="_blank" rel="noopener noreferrer nofollow">{e.title}</a>}
        {e.description && <div className="vc-embed-desc">{e.description}</div>}
        {under && pic}
      </div>
      {!under && pic}
    </div>
  );
}

// ── YouTube ──
const isPro = () => !!getState().me?.pro; // membership, not rank: being staff doesn't include Pro
// who streams it: the instance (when its yt-dlp player works), else Nookara (signed in), else nobody (YouTube's own player only)
function useYtVia(inst) {
  const instYt = useChat(s => !!inst && !!s.instances.find(i => i.origin === inst)?.features?.youtube);
  const signedIn = useChat(s => s.signedIn);
  return instYt ? inst : signedIn ? NOOKARA_INST : null;
}
const viaOpt = via => (via && !isNookara(via) ? { inst: via } : {});
async function prepare(id, via, onProgress) {
  for (let i = 0; i < 400; i++) {
    const d = await apiFetch(i ? `/chat/yt/${id}/status` : `/chat/yt/${id}/prepare`, i ? viaOpt(via) : { method: 'POST', ...viaOpt(via) });
    if (d.status === 'ready') return d;
    if (d.status === 'error') throw new Error(d.error);
    onProgress?.(d);
    await new Promise(r => setTimeout(r, 1500));
  }
  throw new Error('failed');
}
const YT_ERR = { too_long: 'That video is too long to stream here (2 hours max) - watch it on YouTube.', not_available: "That video can't be fetched (private, age-restricted or blocked).", server_busy: 'The player is busy right now - try again in a bit.', failed: "Couldn't get that video." };

function YouTubeEmbed({ e, inst }) {
  const via = useYtVia(inst);
  const onInst = !!via && !isNookara(via);
  const mode0 = useChat(s => s.settings.yt_mode || 'ask');
  const mode = !via ? 'youtube' : mode0;
  const [playing, setPlaying] = useState(null); // null | 'ask' | 'youtube' | NOOKARA_WIRE
  const [remember, setRemember] = useState(false);
  const [dl, setDl] = useState(null); // download progress
  const [sv, setSv] = useState(null); // saving to Saved Media: null | { progress } | 'done'
  async function saveToMedia() {
    if (sv) return;
    setSv({ progress: 0 });
    try {
      for (let i = 0; i < 400; i++) {
        const d = await apiFetch(`/chat/yt/${e.id}/save`, { method: 'POST', body: JSON.stringify({ title: e.title || '' }) }); // (Nookara only: an instance's copy wouldn't be in Saved Media)
        if (d.status === 'saved') { setSv('done'); loadMedia(); toast('Saved to Saved Media.', true); return; }
        if (d.status === 'error') throw new Error(d.error);
        setSv({ progress: d.progress || 0 });
        await new Promise(r => setTimeout(r, 1500));
      }
      throw new Error('failed');
    } catch (er) { setSv(null); toast(YT_ERR[er.message] || errorText(er.message)); }
  }
  function choose(m) {
    if (remember) saveSettings({ yt_mode: m }).catch(() => {});
    setPlaying(m);
  }
  async function download() {
    if (dl) return;
    setDl({ progress: 0 });
    try {
      const d = await prepare(e.id, via, p => setDl({ progress: p.progress || 0 }));
      if (!d.download) throw new Error('pro_only');
      const a = document.createElement('a');
      a.href = d.download; a.download = `${e.title || e.id}.mp4`;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (er) { toast(er.message === 'pro_only' ? 'Downloading is a Nookara Pro perk.' : YT_ERR[er.message] || errorText(er.message)); }
    setDl(null);
  }
  return (
    <div className="vc-yt vl-rise">
      <div className="vc-yt-head">
        <div className="vc-yt-titles">
          <span className="vc-yt-channel">{e.channel || 'YouTube'}</span>
          <a className="vc-yt-title" href={e.url} target="_blank" rel="noopener noreferrer nofollow">{e.title || 'YouTube video'}</a>
        </div>
        {isNookara(via) && <button type="button" className={`vc-yt-dl${sv === 'done' ? ' done' : ''}`} title={sv === 'done' ? 'Saved to Saved Media' : 'Save to Saved Media (a copy in your Nookara storage)'} onClick={saveToMedia} disabled={!!sv}>
          {sv === 'done' ? <BookmarkCheck size={16} /> : sv ? <><Loader2 size={15} className="vc-spin" />{sv.progress ? ` ${sv.progress}%` : ''}</> : <BookmarkPlus size={16} />}
        </button>}
        {(onInst || (isNookara(via) && isPro())) && (
          <button type="button" className="vc-yt-dl" title={onInst ? 'Download' : 'Download (Nookara Pro)'} onClick={download} disabled={!!dl}>
            {dl ? <><Loader2 size={15} className="vc-spin" />{dl.progress ? ` ${dl.progress}%` : ''}</> : <Download size={16} />}
          </button>
        )}
      </div>
      <div className="vc-yt-stage">
        {playing === 'youtube' && (
          <iframe title={e.title || 'YouTube'} src={`https://www.youtube-nocookie.com/embed/${e.id}?autoplay=1&rel=0`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        )}
        {isNookara(playing) && <NookaraPlayer id={e.id} via={via} />}
        {!playing || playing === 'ask' ? (
          <>
            {e.image && <img src={e.image} alt="" loading="lazy" />}
            {playing === 'ask' ? (
              <div className="vc-yt-ask">
                <b>How do you want to watch?</b>
                <button type="button" className="vc-yt-opt good" onClick={() => choose(NOOKARA_WIRE)}>
                  <ShieldCheck size={18} /><span><b>{onInst ? 'Through this server' : 'Through Nookara'}</b><small>{onInst ? 'This server' : 'Nookara'} streams it for you - no ads, no trackers. Can take a moment to start.</small></span>
                </button>
                <button type="button" className="vc-yt-opt" onClick={() => choose('youtube')}>
                  <Eye size={18} /><span><b>YouTube's player</b><small>Starts straight away, but YouTube can track you and show ads.</small></span>
                </button>
                <label className="vc-check sm"><input type="checkbox" checked={remember} onChange={ev => setRemember(ev.target.checked)} /><span>Remember my choice (change it in My Account &gt; Chat)</span></label>
              </div>
            ) : (
              <button type="button" className="vc-yt-play" title="Play" onClick={() => setPlaying(mode === 'ask' ? 'ask' : mode)}><Play size={26} fill="currentColor" /></button>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
function NookaraPlayer({ id, via }) {
  const [src, setSrc] = useState(null);
  const [p, setP] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    let live = true;
    prepare(id, via, d => live && setP(d)).then(d => live && setSrc(d.src)).catch(er => live && setErr(YT_ERR[er.message] || (er.message === 'youtube_unavailable' ? errorText(er.message) : YT_ERR.failed)));
    return () => { live = false; };
  }, [id, via]);
  if (err) return <div className="vc-yt-wait error">{err}</div>;
  if (!src) {
    return (
      <div className="vc-yt-wait">
        <Loader2 size={26} className="vc-spin" />
        <b>{via && !isNookara(via) ? 'The server' : 'Nookara'} is getting the video ready</b>
        <span>{p?.status === 'queued' ? 'Waiting for a free slot...' : `${p?.progress || 0}%${p?.part > 1 ? ' (audio)' : ''}`}</span>
        <i className="vc-yt-bar"><i style={{ width: `${p?.progress || 0}%` }} /></i>
      </div>
    );
  }
  return <VideoPlayer src={src} autoPlay className="vc-yt-video" onError={() => setErr('That video stopped working - try playing it again.')} />;
}

// ── Glint clips (clips.nookara.cc/c/<id>) ──
// Nookara reads the clip page (its glint:* meta, or just its OpenGraph video) and re-hosts the pictures; the video itself is a
// file on Nookara / ikelene.net and plays in Ember's player only after a click (nothing loads before that). Likes go to
// Glint's API with Ember's token; whether I liked it is asked once the card scrolls into view.
const GLINT_MEDIA = /^https:\/\/((?:(?:ember\.)?nookara\.cc|velora\.ikelene\.net)|(www\.)?ikelene\.net)\//i;
const compact = n => (n >= 1e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace(/\.0$/, '')}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n < 1e4 ? 1 : 0).replace(/\.0$/, '')}K` : String(n));
const outside = url => ev => { if (desktopBridge()?.openExternal) { ev.preventDefault(); openOutside(url); } }; // the desktop app opens https links in the browser
function GlintLike({ id, initial }) {
  const box = useRef(null);
  const [st, setSt] = useState({ liked: false, likes: initial ?? 0, known: false });
  const [pop, setPop] = useState(0);
  const [tip, setTip] = useState(null);
  const signedIn = useChat(s => s.signedIn);
  useEffect(() => {
    const el = box.current;
    if (!el || !id) return undefined;
    let live = true;
    const io = new IntersectionObserver(es => {
      if (!es.some(x => x.isIntersecting)) return;
      io.disconnect();
      clipLikes(id).then(v => { if (live && v) setSt(s => (s.known ? s : { ...v, known: true })); });
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => { live = false; io.disconnect(); };
  }, [id]);
  async function toggle() {
    if (!signedIn) { setTip('Sign in to like clips'); return; }
    const was = st;
    const on = !was.liked;
    setSt({ liked: on, likes: Math.max(0, was.likes + (on ? 1 : -1)), known: true });
    if (on) setPop(p => p + 1);
    setTip(null);
    try { const v = await setClipLike(id, on); setSt({ ...v, known: true }); }
    catch (er) { setSt(was); setTip(er.status === 401 ? 'Sign in again to like clips' : er.status === 429 ? 'Slow down a little' : "Couldn't like that right now"); }
  }
  return (
    <button ref={box} type="button" className={`vc-glint-like${st.liked ? ' on' : ''}`} onClick={toggle} title={tip || (st.liked ? 'Unlike' : 'Like')} aria-pressed={st.liked}
      onMouseLeave={() => tip && setTimeout(() => setTip(null), 1500)}>
      <Heart key={pop} size={15} fill={st.liked ? 'currentColor' : 'none'} className={pop ? 'pop' : undefined} />
      <span>{compact(st.likes)}</span>
      {tip && <small className="vc-glint-tip" role="status">{tip}</small>}
    </button>
  );
}
function GlintEmbed({ e }) {
  const [playing, setPlaying] = useState(false);
  const [err, setErr] = useState(false);
  const video = GLINT_MEDIA.test(e.video || '') ? e.video : null;
  const ratio = e.width && e.height ? Math.min(2.4, Math.max(0.5, e.width / e.height)) : 16 / 9;
  const stats = [
    e.duration != null && <span key="d" title="Length"><Clock size={13} />{fmtTime(e.duration)}</span>,
    e.views != null && <span key="v" title={`${e.views.toLocaleString()} view${e.views === 1 ? '' : 's'}`}><Eye size={13} />{compact(e.views)}</span>,
  ].filter(Boolean);
  return (
    <div className="vc-glint vl-rise">
      <div className="vc-glint-head">
        {e.avatar ? <img className="vc-glint-av" src={e.avatar} alt="" loading="lazy" onError={ev => { ev.currentTarget.style.visibility = 'hidden'; }} />
          : <span className="vc-glint-av none"><GlintMark size={18} /></span>}
        <div className="vc-glint-titles">
          <span className="vc-glint-line">{e.user ? <><b>{e.user}</b> shared <b>{e.title}</b>!</> : <b>{e.title}</b>}</span>
          {(e.game || stats.length > 0) && (
            <span className="vc-glint-meta">
              {e.game && <span className="vc-glint-game">{e.game_icon && <img src={e.game_icon} alt="" loading="lazy" onError={ev => { ev.currentTarget.remove(); }} />}{e.game}</span>}
              {stats}
            </span>
          )}
        </div>
        <a className="vc-glint-badge" href={GLINT_DOWNLOAD} target="_blank" rel="noopener noreferrer" onClick={outside(GLINT_DOWNLOAD)} title="Glint clip - get Glint"><GlintMark size={12} />CLIP</a>
      </div>
      <div className="vc-yt-stage vc-glint-stage" style={{ aspectRatio: String(ratio) }}>
        {playing && video && !err ? (
          <VideoPlayer src={video} poster={e.thumb || undefined} autoPlay className="vc-glint-video" onError={() => setErr(true)} />
        ) : (
          <>
            {e.thumb ? <img src={e.thumb} alt="" loading="lazy" /> : <span className="vc-glint-nothumb"><GlintMark size={40} /></span>}
            {err ? <span className="vc-glint-err">This clip can't be played here - open it in the browser.</span>
              : video && <button type="button" className="vc-glint-play" title="Play clip" onClick={() => setPlaying(true)}><Play size={24} fill="currentColor" /></button>}
            {e.duration != null && <span className="vc-glint-len">{fmtTime(e.duration)}</span>}
          </>
        )}
      </div>
      <div className="vc-glint-foot">
        <a className="vc-glint-site" href={GLINT_DOWNLOAD} target="_blank" rel="noopener noreferrer" onClick={outside(GLINT_DOWNLOAD)} title="Get Glint"><GlintMark size={12} />Glint</a>
        <span className="grow" />
        {e.id && <GlintLike id={e.id} initial={e.likes} />}
        <a className="vc-glint-open" href={e.url} target="_blank" rel="noopener noreferrer nofollow" onClick={outside(e.url)}><ExternalLink size={14} />Open in browser</a>
      </div>
    </div>
  );
}

// ── Ember invites ──
function InviteEmbed({ e }) {
  const [busy, setBusy] = useState(false);
  const mine = useChat(st => (e.server && e.inst ? st.servers.some(x => x.sid === K(e.inst, e.server.sid)) : false));
  if (e.invalid) return <div className="vc-invite-card bad vl-rise"><b>Invalid invite</b><span>This invite link doesn't work any more.</span></div>;
  const s = e.server;
  const names = (e.people || []).map(p => p.username);
  const others = Math.max(0, s.member_count - names.length);
  const line = names.length ? `Join ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}${others ? ` and ${others} other${others === 1 ? '' : 's'}` : ''}` : '';
  return (
    <div className="vc-invite-card vl-rise">
      {s.banner && <div className="vc-invite-banner" style={{ backgroundImage: `url(${s.banner})` }} />}
      <small className="vc-invite-kicker">You've been invited to join a server</small>
      <div className="vc-invite-main">
        <span className="vc-srv-ico lg">{s.icon ? <img src={s.icon} alt="" /> : s.name.slice(0, 2)}</span>
        <div className="vc-invite-info">
          <b>{s.name}</b>
          <span>{s.online != null && <><i className="dot on" /> {s.online} online </>}<i className="dot" /> {s.member_count} member{s.member_count === 1 ? '' : 's'}{e.inst && <small className="vc-invite-host">{e.inst.replace('https://', '')}</small>}</span>
        </div>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => {
          setBusy(true);
          if (e.inst && !mine) await joinAndOpen(e.inst, e.code); // (an Ember server: joined with the invite code and opened, no invite pop-up)
          else openLink(e.inst ? hashFor({ kind: 'server', sid: K(e.inst, s.sid) }) : e.joined ? `#/s/${s.sid}` : `#/invite/${e.code}`);
          setBusy(false);
        }}>{busy ? 'Joining...' : e.joined || mine ? 'Open' : 'Join'}</button>
      </div>
      {line && (
        <div className="vc-invite-people">
          <span className="vc-invite-faces">{e.people.map(p => p.pfp ? <img key={p.username} src={p.pfp} alt="" onError={ev => { ev.currentTarget.style.visibility = 'hidden'; }} /> : <span key={p.username} style={{display:'inline-flex',alignItems:'center',justifyContent:'center',width:22,height:22,borderRadius:'50%',background:'#6b6f76',color:'#fff',fontSize:12,fontWeight:600}}>{(p.username || '?').charAt(0).toUpperCase()}</span>)}</span>
          <span><Users size={13} /> {line}</span>
        </div>
      )}
    </div>
  );
}
// An invite by a server's address. Its homeserver is asked for the card (GET /api/v1/invite/<code>, public) only when this device
// already uses that homeserver; for any other, nothing is fetched until Join, and the card says just the address.
const addrCards = new Map(); // origin|code -> promise of { server } | { invalid: true } | null
function AddressInviteEmbed({ r }) {
  const origin = useChat(s => r.hsOrigin || r.origin || (s.instances || []).find(i => i.v2 && (i.homeserver?.domain || i.host) === r.domain)?.origin || null);
  const known = !!origin && r.sure;
  const homeDomain = useChat(st => (st.instances || []).find(i => i.origin === origin)?.homeserver?.domain || null);
  const [e, setE] = useState(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!known) { setE(null); return undefined; }
    let live = true;
    const k = `${origin}|${r.code}`;
    if (!addrCards.has(k)) {
      addrCards.set(k, fetch(`${origin}/api/v1/invite/${encodeURIComponent(r.code)}`, { credentials: 'omit', headers: { Accept: 'application/json' } })
        .then(res => (res.ok ? res.json() : res.status === 404 && !(r.link && r.slug) ? { invalid: true } : null)).catch(() => null)); // (a lowercase one may be an older /i/<slug> link)
    }
    addrCards.get(k).then(d => { if (live) setE(d || null); });
    return () => { live = false; };
  }, [known, origin, r.code]);
  const s = e?.server;
  const mine = useChat(st => (s && origin ? st.servers.some(x => x.sid === K(origin, s.sid)) : false));
  if (e?.invalid) return <div className="vc-invite-card bad vl-rise"><b>Invalid invite</b><span>This invite link doesn't work any more.</span></div>;
  const domain = r.domain || (() => { try { return new URL(origin).host; } catch { return ''; } })();
  const abs = u => { try { return u ? new URL(u, origin).href : null; } catch { return null; } };
  const icon = abs(s?.icon), banner = abs(s?.banner);
  return (
    <div className="vc-invite-card vl-rise">
      {banner && <div className="vc-invite-banner" style={{ backgroundImage: `url(${banner})` }} />}
      <small className="vc-invite-kicker">You've been invited to join a server</small>
      <div className="vc-invite-main">
        <span className="vc-srv-ico lg">{icon ? <img src={icon} alt="" /> : (s?.name || r.slug || '?').slice(0, 2)}</span>
        <div className="vc-invite-info">
          <b>{s?.name || 'A server'} <HomeChip domain={homeDomain || domain} /></b>
          <span>{s && <><i className="dot" /> {s.member_count} member{s.member_count === 1 ? '' : 's'} </>}</span>
        </div>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => { setBusy(true); await joinByAddress(r); setBusy(false); }}>{busy ? 'Joining...' : mine ? 'Open' : 'Join'}</button>
      </div>
    </div>
  );
}
function ProfileEmbed({ e }) {
  return (
    <a className="vc-profile-card vl-rise" href={siteHref(`/u/${encodeURIComponent(e.username)}`)} target="_blank" rel="noopener noreferrer">
      {e.banner && <span className="vc-profile-banner" style={{ backgroundImage: `url(${e.banner})` }} />}
      <span className="vc-profile-row">
        {e.pfp ? <img src={e.pfp} alt="" /> : <span className="vc-profile-noav" />}
        <span><b style={e.color ? { color: e.color } : undefined}>{e.username}</b><small>{e.bio || 'Nookara profile'}</small></span>
        <ExternalLink size={14} />
      </span>
    </a>
  );
}

// ── Nookara Drive share links + Nookara Forums links ──
// Nookara makes the data (service-embeds.js) and says no more than opening the link would. An unavailable card has nothing in it to show: no name, no owner, no way to tell why.
const safeColor = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : undefined);
const fmtDay = v => { const d = new Date(v); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };
const plural = (n, word, many = `${word}s`) => `${Number(n).toLocaleString()} ${n === 1 ? word : many}`;
const hideBroken = ev => { ev.currentTarget.style.visibility = 'hidden'; };
function SvcKicker({ icon, label }) {
  return <small className="vc-svc-kicker">{icon}<span>{label}</span></small>;
}
function SvcOpen({ url }) {
  return <a className="vc-svc-btn" href={url} target="_blank" rel="noopener noreferrer" onClick={outside(url)}><ExternalLink size={14} />Open</a>;
}
function SvcGone({ icon, service, title, text }) {
  return (
    <div className="vc-svc gone vl-rise">
      <SvcKicker icon={icon} label={service} />
      <div className="vc-svc-gone-row"><Ban size={18} /><span><b>{title}</b><small>{text}</small></span></div>
    </div>
  );
}
function SvcFace({ pfp, name }) {
  const [broken, setBroken] = useState(false);
  return pfp && !broken ? <img className="vc-svc-face" src={pfp} alt="" loading="lazy" onError={() => setBroken(true)} /> : <span className="vc-svc-face none">{String(name || '?').charAt(0).toUpperCase()}</span>;
}
const extOf = name => (/\.([a-z0-9]{1,10})$/i.exec(name || '')?.[1] || '').toLowerCase();
function driveIcon(ext) {
  if (/^(png|jpe?g|gif|webp|avif|bmp|svg)$/.test(ext)) return ImageIcon;
  if (/^(mp4|mkv|webm|mov|avi|m4v|mpe?g)$/.test(ext)) return Film;
  if (/^(mp3|m4a|wav|ogg|flac|opus|aac)$/.test(ext)) return Music;
  if (/^(zip|rar|7z|tar|gz|xz|bz2)$/.test(ext)) return FileArchive;
  if (/^(js|ts|jsx|tsx|py|json|html|css|c|cpp|cs|java|lua|sb3|pmp|sh|ps1)$/.test(ext)) return FileCode;
  if (/^(txt|md|pdf|doc|docx|rtf|odt|log)$/.test(ext)) return FileText;
  return FileIcon;
}
const DRIVE_KICKER = <HardDrive size={13} />;
function DriveEmbed({ e, url }) {
  const [busy, setBusy] = useState(false);
  const [noThumb, setNoThumb] = useState(false);
  if (e.unavailable) return <SvcGone icon={DRIVE_KICKER} service="Nookara Drive" title="Not available" text="This item is private, or its link was turned off or removed." />;
  const folder = e.kind === 'folder';
  const ext = folder ? '' : extOf(e.name);
  const Ico = folder ? Folder : driveIcon(ext);
  const line = folder ? ['Folder', plural(e.items || 0, 'item')] : [ext && KIND_OF(ext) === 'File' ? `${ext.toUpperCase()} file` : KIND_OF(ext), fmtSize(e.size)];
  // the file's link is short-lived and the owner can turn it all off, so a click asks again rather than trusting what this card was given
  async function download() {
    if (busy) return;
    setBusy(true);
    try {
      const d = await apiFetch(`/chat/unfurl?url=${encodeURIComponent(url)}`);
      const fresh = d.embed;
      if (!fresh || fresh.unavailable || !fresh.download) { toast('That file is not available any more.'); return; }
      if (RISKY.test(extOf(fresh.name)) && !(await ask({ title: 'Download this program?', text: `${fresh.name} can run code on your computer. Only open files from people you trust.`, confirm: 'Download' }))) return;
      if (desktopBridge()?.openExternal) { openOutside(fresh.download); return; }
      const a = document.createElement('a');
      a.href = fresh.download; a.download = fresh.name;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (er) { toast(er.status === 429 ? 'Slow down a little.' : "Couldn't get that file right now."); }
    finally { setBusy(false); }
  }
  return (
    <div className="vc-svc vl-rise">
      <SvcKicker icon={DRIVE_KICKER} label="Nookara Drive" />
      <div className="vc-svc-main">
        <span className="vc-svc-ico">{e.thumb && !noThumb ? <img src={e.thumb} alt="" loading="lazy" onError={() => setNoThumb(true)} /> : <Ico size={26} />}</span>
        <div className="vc-svc-info">
          <a className="vc-svc-title" href={url} target="_blank" rel="noopener noreferrer" onClick={outside(url)} title={e.name}>{e.name}</a>
          <span className="vc-svc-meta">{line.filter(Boolean).join(' - ')}</span>
          {e.owner?.username && <span className="vc-svc-by"><SvcFace pfp={e.owner.pfp} name={e.owner.username} />Shared by <b style={{ color: safeColor(e.owner.color) }}>{e.owner.username}</b></span>}
        </div>
        <div className="vc-svc-actions">
          {e.download && <button type="button" className="vc-svc-btn main" onClick={download} disabled={busy}>{busy ? <Loader2 size={14} className="vc-spin" /> : <Download size={14} />}Download</button>}
          <SvcOpen url={url} />
        </div>
      </div>
    </div>
  );
}
const FORUM_KICKER = <MessagesSquare size={13} />;
function RankChip({ who }) {
  return who?.rank_label && who.rank_label !== 'Member' ? <span className={`vc-svc-rank r-${String(who.rank || '').replace(/[^a-z]/g, '')}`}>{who.rank_label}</span> : null;
}
function ForumEmbed({ e, url }) {
  if (e.unavailable) return <SvcGone icon={FORUM_KICKER} service="Nookara Forums" title="Not available" text="This was removed, is waiting for review, or isn't visible to you." />;
  if (e.kind === 'community') {
    return (
      <div className="vc-svc vl-rise">
        <SvcKicker icon={FORUM_KICKER} label="Nookara Forums community" />
        <div className="vc-svc-main">
          <span className="vc-svc-ico">{e.icon ? <img src={e.icon} alt="" loading="lazy" onError={hideBroken} /> : <MessagesSquare size={26} />}</span>
          <div className="vc-svc-info">
            <a className="vc-svc-title" href={url} target="_blank" rel="noopener noreferrer" onClick={outside(url)} title={e.name}>{e.name}</a>
            {e.description && <span className="vc-svc-desc">{e.description}</span>}
            <span className="vc-svc-meta">{plural(e.topics, 'topic')} - {plural(e.posts, 'post')}{e.locked && <span title="Locked"><Lock size={12} /></span>}</span>
          </div>
          <div className="vc-svc-actions"><SvcOpen url={url} /></div>
        </div>
      </div>
    );
  }
  if (e.kind === 'user') {
    return (
      <div className="vc-svc vl-rise">
        <SvcKicker icon={FORUM_KICKER} label="Nookara Forums profile" />
        <div className="vc-svc-main">
          <span className="vc-svc-ico bare"><SvcFace pfp={e.pfp} name={e.username} /></span>
          <div className="vc-svc-info">
            <span className="vc-svc-nameline"><a className="vc-svc-title" href={url} target="_blank" rel="noopener noreferrer" onClick={outside(url)} style={{ color: safeColor(e.color) }}>{e.username}</a><RankChip who={e} /></span>
            <span className="vc-svc-meta">{plural(e.posts || 0, 'post')}{e.joined ? ` - joined ${fmtDay(e.joined)}` : ''}</span>
          </div>
          <div className="vc-svc-actions"><SvcOpen url={url} /></div>
        </div>
      </div>
    );
  }
  const c = e.community;
  return (
    <div className="vc-svc topic vl-rise">
      <small className="vc-svc-kicker">
        {c?.icon ? <img src={c.icon} alt="" loading="lazy" onError={hideBroken} /> : FORUM_KICKER}
        <span>{c?.name || 'Nookara Forums'}</span>
        {e.pinned && <span title="Pinned"><Pin size={12} /></span>}
        {e.locked && <span title="Locked"><Lock size={12} /></span>}
      </small>
      <div className="vc-svc-topic">
        <div className="vc-svc-info">
          <a className="vc-svc-title wrap" href={url} target="_blank" rel="noopener noreferrer" onClick={outside(url)}>{e.title}</a>
          {e.excerpt && <span className="vc-svc-desc">{e.excerpt}</span>}
        </div>
        {e.image && <img className="vc-svc-pic" src={e.image} alt="" loading="lazy" onError={ev => { ev.currentTarget.remove(); }} />}
      </div>
      <div className="vc-svc-foot">
        {e.author && <span className="vc-svc-by"><SvcFace pfp={e.author.pfp} name={e.author.username} /><b style={{ color: safeColor(e.author.color) }}>{e.author.username}</b><RankChip who={e.author} /></span>}
        <span className="vc-svc-stat" title={plural(e.replies || 0, 'reply', 'replies')}><MessageSquare size={13} />{compact(e.replies || 0)}</span>
        <span className="vc-svc-stat" title={plural(e.score || 0, 'upvote')}><ArrowBigUp size={15} />{compact(e.score || 0)}</span>
        <span className="grow" />
        <SvcOpen url={url} />
      </div>
    </div>
  );
}

// ── Nookara Sites: what the page says (public sites only), who made it and a little about the site ──
const SITE_KICKER = <Globe size={13} />;
const SITE_ACCESS = { signed_in: 'Only for people signed in to Nookara', people: 'Only for people its owner picked', password: 'Needs a password', private: 'Private' };
function SiteEmbed({ e, url }) {
  const [noPic, setNoPic] = useState(false);
  if (e.unavailable) return <SvcGone icon={SITE_KICKER} service="Nookara Sites" title="Not available" text="There's no site here, or it's turned off or taken down." />;
  const info = [plural(e.pages || 0, 'page'), e.updated ? `updated ${fmtDay(e.updated)}` : ''].filter(Boolean).join(' - ');
  const by = e.owner?.username && <span className="vc-svc-by"><SvcFace pfp={e.owner.pfp} name={e.owner.username} />By <b style={{ color: safeColor(e.owner.color) }}>{e.owner.username}</b></span>;
  const kicker = <small className="vc-svc-kicker">{SITE_KICKER}<span>{e.host}</span>{e.host !== `${e.label}.nookara.cc` && <span className="vc-svc-sub">{e.label}</span>}</small>;
  if (e.kind === 'closed') {
    return (
      <div className="vc-svc vl-rise">
        {kicker}
        <div className="vc-svc-main">
          <span className="vc-svc-ico">{e.access === 'password' ? <KeyRound size={26} /> : <Lock size={26} />}</span>
          <div className="vc-svc-info">
            <a className="vc-svc-title" href={url} target="_blank" rel="noopener noreferrer" onClick={outside(url)}>{e.host}</a>
            <span className="vc-svc-meta">{SITE_ACCESS[e.access] || 'Not public'}</span>
            {by}
          </div>
          <div className="vc-svc-actions"><SvcOpen url={url} /></div>
        </div>
      </div>
    );
  }
  if (e.kind === 'missing' || e.kind === 'file') {
    return (
      <div className="vc-svc vl-rise">
        {kicker}
        <div className="vc-svc-main">
          <span className="vc-svc-ico">{e.kind === 'file' && e.image && !noPic ? <img src={e.image} alt="" loading="lazy" onError={() => setNoPic(true)} /> : e.kind === 'file' ? (() => { const I = driveIcon(extOf(e.name)); return <I size={26} />; })() : <FileX size={26} />}</span>
          <div className="vc-svc-info">
            <a className="vc-svc-title" href={url} target="_blank" rel="noopener noreferrer" onClick={outside(url)}>{e.kind === 'file' ? e.name : 'Page not found'}</a>
            <span className="vc-svc-meta">{e.kind === 'file' ? fmtSize(e.size) : `Nothing at ${e.path} on ${e.host}`}</span>
            {by}
          </div>
          <div className="vc-svc-actions"><SvcOpen url={url} /></div>
        </div>
      </div>
    );
  }
  return (
    <div className="vc-svc topic site vl-rise" style={safeColor(e.color) ? { borderLeftColor: e.color } : undefined}>
      {kicker}
      {e.image && !noPic && <img className="vc-svc-banner vc-viewable" src={e.image} alt="" loading="lazy" onError={() => setNoPic(true)} onClick={() => viewPicture(e.image)} />}
      <div className="vc-svc-topic">
        <div className="vc-svc-info">
          <a className="vc-svc-title wrap" href={url} target="_blank" rel="noopener noreferrer" onClick={outside(url)}>{e.title || e.heading || e.host}</a>
          {e.heading && e.title && <span className="vc-svc-meta">{e.heading}</span>}
          {(e.description || e.excerpt) && <span className="vc-svc-desc">{e.description || e.excerpt}</span>}
        </div>
      </div>
      <div className="vc-svc-foot">
        {by}
        <span className="vc-svc-stat">{info}</span>
        <span className="grow" />
        <SvcOpen url={url} />
      </div>
    </div>
  );
}

// ── Nookara payment links (user pay links, payment requests, bot payment requests) ──
const PAY_STATE = { pending: 'Waiting for payment', paid: 'Paid', cancelled: 'Cancelled', expired: 'Expired', failed: 'Failed' };
function PaymentEmbed({ e, url }) {
  if (e.invalid) return <div className="vc-invite-card bad vl-rise"><b>Payment link</b><span>This payment link doesn't work any more.</span></div>;
  const credits = n => `${Number(n).toLocaleString()} credits`;
  const done = e.status && e.status !== 'pending';
  let title, sub, ico;
  if (e.kind === 'user') { title = `Pay ${e.username}`; sub = 'Send Nookara credits to this person.'; ico = e.pfp ? <img src={e.pfp} alt="" /> : <Coins size={20} />; }
  else if (e.kind === 'bot') { title = `${credits(e.amount)} to ${e.bot}`; sub = e.description || 'Payment request from a bot.'; ico = e.pfp ? <img src={e.pfp} alt="" /> : <Coins size={20} />; }
  else { title = `${credits(e.amount)} to ${e.to}`; sub = `Requested by ${e.project}.`; ico = <Coins size={20} />; }
  return (
    <div className="vc-invite-card vc-pay-card vl-rise">
      <small className="vc-invite-kicker">{e.kind === 'user' ? 'Payment link' : 'Payment request'}</small>
      <div className="vc-invite-main">
        <span className="vc-srv-ico lg vc-pay-ico">{ico}</span>
        <div className="vc-invite-info">
          <b>{title}</b>
          <span>{sub}{e.status && <small className={`vc-pay-state ${e.status}`}>{PAY_STATE[e.status] || e.status}</small>}</span>
        </div>
        <a className={`btn ${done ? 'btn-surface' : 'btn-primary'}`} href={url} target="_blank" rel="noopener noreferrer">{e.kind === 'user' ? 'Pay' : done ? 'View' : 'Review'}</a>
      </div>
    </div>
  );
}
