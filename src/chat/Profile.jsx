import { siteHref } from './hosts.js';
import { Handle, tilde } from './Handle.jsx';
import { viaProxy } from './mediaProxy.js';
// People: square avatars with a status square, the mini profile (the same card as the
// profile editor's preview) and the large profile it expands into.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle, X, UserPlus, Check, Clock, ExternalLink, Globe, Gamepad2, Music, Tv, Trophy, Radio, MoreHorizontal, Pencil, CalendarDays, LogIn, ShieldCheck, Crown, UserMinus, Ban, Link as LinkIcon, Plus, Headphones, Lock, EyeOff } from 'lucide-react';
import { apiFetch, getToken } from '../api.js';
import { BotTag, AddBotButton, TrustedIn } from './Bots.jsx';
import { sendMessage } from './store.js';
import { hiddenEntry, hiddenKeys, nookaraName } from './hidden.js';
import { useChat, lookup, go, wantPresence, toast, errorText, setCustom, ask, loadFriends, toggleBlock, toggleIgnore, toggleHidden, memberRef, faceOf, botPresenceOf, botCustomOf, loadMembers, onUserUpdate, markBotPeer, cleanServerProfile, socialProfileOf, fullHandle } from './store.js';
import { isInst, NOOKARA } from './ids.js';
import { hasAccountProfile, accountTarget } from './accountProfileCore.js';
import { ServerIcon } from './ServerIcon.jsx';
import { elapsed } from './text.jsx';
import { BioText } from './BioText.jsx';
import { userMenu } from './menus.js';
import { RoleChips } from './roles.jsx';
import { PlatformIcon } from './platforms.jsx';
import { bridgedSubtitle, dotOf, handleOf, bridgedFace, PLATFORM_LABEL } from './bridgedMembers.js';
import { PLATFORM_NAMES } from './platformNames.js';
import StatusReply from './StatusReply.jsx';
import { ManageFacts } from './ClientVia.jsx';
import { useInstClients } from './clientVia.js';
import { MaskIcon } from './Alias.jsx';
import { EMBER_API, isNookara, nookaraId, nookaraProfileBadges, faceId } from '../compat.js';
import { playhead, viaApp } from './activityUi.js';
import { STATUS_LABEL, onPlatform, VERB, plainOn, subtitle, openProfileEditor, listenArtist } from './profiles.jsx';
import { FlagTag, FlagNote } from './FlagBadge.jsx';
import { useNookaraFlag } from './nkFlags.js';
import { FieldFacts, NookaraFields, PlayedGames } from './ProfileFields.jsx';

import { homeProfileOf, isRoturPerson, roturPage } from './homeProfiles.js';
import { badgeTipData } from './badgeTip.js';
import { LookName, VideoBg } from './nameLook.jsx';
import { ServerTagChip } from './ServerTag.jsx';
import { EmberLogo } from './EmberLogo.jsx';

const CONN_HOVER = { discord: '#5865F2', fluxer: '#7c78ee', github: '#ffffff', rotur: '#cebfda', spotify: '#1DB954' };
// one linked account: brand icon (tinted like the text) + account name, platform name as the tooltip, links to the account when there is a URL
function Connection({ c }) {
  const label = PLATFORM_NAMES[c.provider] || c.provider;
  const ico = PLATFORM_NAMES[c.provider] ? <PlatformIcon p={c.provider} size={17} mono /> : <LinkIcon size={17} />;
  const body = <>{ico}<span>{c.name}</span></>;
  const style = { '--cc': CONN_HOVER[c.provider] || 'var(--accent)' };
  return /^https?:[/][/]/i.test(c.url || '')
    ? <a href={c.url} target="_blank" rel="noopener noreferrer" className="vc-chip vc-conn" style={style} data-tip={label}>{body}</a>
    : <span className="vc-chip vc-conn" style={style} data-tip={label}>{body}</span>;
}

const ACT_ICON = { playing: Gamepad2, listening: Music, watching: Tv, competing: Trophy, streaming: Radio, custom: Gamepad2 };
// the small icon in front of an activity card's header line
const HEAD_ICON = { playing: Gamepad2, listening: Headphones, watching: Tv, competing: Trophy, streaming: Radio };
const PLAT_BADGE = { spotify: 'spotify', discord: 'discord', minecraft: 'minecraft' };

// the shared status mark: a square dot, or (online / idle / dnd / blue on a phone) a small phone in the same colour
const PHONE_OK = new Set(['online', 'idle', 'dnd', 'blue']);
export function PhoneMark({ sq }) {
  return sq ? (
    <svg viewBox="0 0 12 18" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width="12" height="18" fill="currentColor" /></svg>
  ) : (
    <svg viewBox="0 0 20 30" preserveAspectRatio="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="17" height="27" fill="currentColor" stroke="var(--st-cut)" strokeWidth="3" strokeLinejoin="miter" />
      <rect x="6.5" y="6.5" width="7" height="10" fill="var(--st-cut)" />
      <rect x="8.5" y="20" width="3" height="3" fill="var(--st-cut)" />
    </svg>
  );
}
// console (3DS Nookara Arcade): a gamepad in the status colour; wins over the phone mark and the plain dot
export function ConsoleMark() {
  // the Community Developer badge's blocky gamepad (public/assets/badges/community_developer.svg): solid, no outline
  return (
    <svg viewBox="6 26 88 64" aria-hidden="true">
      <g fill="currentColor"><rect x="10" y="32" width="80" height="40" /><rect x="10" y="64" width="22" height="20" /><rect x="68" y="64" width="22" height="20" /></g>
      <g fill="var(--st-cut)"><rect x="22" y="46" width="20" height="8" /><rect x="28" y="40" width="8" height="20" /><rect x="62" y="40" width="9" height="9" /><rect x="74" y="50" width="9" height="9" /></g>
    </svg>
  );
}
// Nintendo 3DS clamshell (activity.platform === '3ds'): two stacked screens + hinge, solid currentColor like ConsoleMark
export function Icon3DS({ className = 'vc-3ds' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d="M6 1.5h12a2 2 0 0 1 2 2v7.3H4V3.5a2 2 0 0 1 2-2ZM6.5 3.5v5.3h11V3.5Zm-3.5 9h18v7.2a2.8 2.8 0 0 1-2.8 2.8H5.8A2.8 2.8 0 0 1 3 19.7ZM7 14.6v5.8h10v-5.8Z" />
      <rect x="3" y="10.9" width="18" height="1.5" fill="currentColor" />
    </svg>
  );
}
export function StatusSq({ status, username }) {
  const consoleOn = useChat(s => !!s.presence[username]?.console) && PHONE_OK.has(status);
  const mobile = useChat(s => !!s.presence[username]?.mobile) && PHONE_OK.has(status) && !consoleOn;
  const ghost = useChat(s => !!s.presence[username]?.invisible); // seen by Manage users: really online, but set to invisible
  return <i title={ghost ? 'Invisible' : undefined} className={`vc-st-sq ${status === 'invisible' ? 'offline' : status}${consoleOn ? ' console' : mobile ? ' mobile' : ''}${ghost ? ' ghost' : ''}`}>{consoleOn ? <ConsoleMark /> : mobile && <PhoneMark sq />}</i>;
}
// `ghost`: pass it when the presence is not stored under user.username (an instance's Nookara members); otherwise it is looked up
// `marks`: the same for the phone / console marks: the presence that has them
export function Avatar({ user, size = 32, status, className = '', ghost: ghostProp, marks }) {
  const [bad, setBad] = useState(false);
  const consoleOn = useChat(s => !!(marks || s.presence[user?.username])?.console) && PHONE_OK.has(status);
  const mobile = useChat(s => !!(marks || s.presence[user?.username])?.mobile) && PHONE_OK.has(status) && !consoleOn;
  const looked = useChat(s => !!s.presence[user?.username]?.invisible);
  const ghost = ghostProp ?? looked;
  const pfp = user?.pfp;
  useEffect(() => { setBad(false); }, [pfp]); // a new picture gets a fresh try (one failed load kept the letter for good)
  return (
    <span className={`vc-av ${className}`} style={{ width: `calc(${size}px * var(--av-k, 1))`, height: `calc(${size}px * var(--av-k, 1))`, fontSize: `calc(${Math.round(size * 0.42)}px * var(--av-k, 1))` }}>
      {pfp && !bad ? <img src={viaProxy(pfp)} alt="" loading="lazy" onError={() => setBad(true)} /> : <span className="vc-av-l">{(user?.username || '?').charAt(0).toUpperCase()}</span>}
      {status && <i className={`vc-st ${status === 'invisible' ? 'offline' : status}${consoleOn ? ' console' : mobile ? ' mobile' : ''}${ghost ? ' ghost' : ''}`} title={ghost ? 'Invisible (really online)' : STATUS_LABEL[status] + (consoleOn ? ' (console)' : mobile ? ' (mobile)' : '')}>{consoleOn ? <ConsoleMark /> : mobile && <PhoneMark />}</i>}
    </span>
  );
}
// Block / Ignore on the profile of somebody who only exists on a server: this device's list (hidden.js), or Nookara's own
// for a nookara.cc account signed in from its homeserver
function HideButtons({ person, inst, wrap, className }) {
  const domain = useChat(s => s.instances?.find(i => i.origin === inst)?.homeserver?.domain);
  const hid = useChat(s => hiddenEntry(s.hidden, person, inst, domain)?.mode);
  const nk = person?.kind === 'remote' && faceId(person) ? nookaraName(person) : null;
  const nkBlocked = useChat(s => !!nk && !!s.blocks?.some(b => String(b.username).toLowerCase() === nk.toLowerCase()));
  const nkIgnored = useChat(s => !!nk && !!s.ignores?.some(i => String(i.username).toLowerCase() === nk.toLowerCase()));
  if (!inst || (!nk && !hiddenKeys(person, inst, domain).length) || (nk && !getToken())) return null;
  const blocked = nk ? nkBlocked : hid === 'block', ignored = nk ? nkIgnored : hid === 'ignore';
  const buttons = <>
    <button type="button" className={className} onClick={() => (nk ? toggleBlock(nk, blocked) : toggleHidden(person, inst, blocked ? null : 'block'))}><Ban size={14} /> {blocked ? 'Unblock' : 'Block'}</button>
    <button type="button" className={className} onClick={() => (nk ? toggleIgnore(nk, ignored) : toggleHidden(person, inst, ignored ? null : 'ignore'))}><EyeOff size={14} /> {ignored ? 'Stop ignoring' : 'Ignore'}</button>
  </>;
  return wrap ? <div className={wrap}>{buttons}</div> : buttons;
}
// next to "Blocked User" in a server: you blocked this person (only you see it)
export function BlockedMark({ size = 13 }) {
  return <span className="vc-blocked-mark" title="You blocked this person" aria-label="Blocked by you"><Ban size={size} /></span>;
}
export function RoleChip({ role }) {
  if (role === 'owner') return <span className="vc-role owner ico" title="Server owner" aria-label="Server owner"><Crown size={14} /></span>;
  if (role === 'admin') return <span className="vc-role admin" title="Server admin"><ShieldCheck size={11} /> Admin</span>;
  return null;
}

// an activity's own mark, for when it has no picture
export function ActivityIcon({ a, size = 20 }) {
  const I = a.platform === '3ds' ? Icon3DS : ACT_ICON[a.type] || Gamepad2;
  return <I size={size} className={a.platform === '3ds' ? 'vc-3ds' : undefined} />;
}
// an activity, as a little box (the "rich presence")
export function ActivityCard({ a, compact = false }) {
  // Keep the render clock explicit: Spotify corrects this every poll, while
  // the card visibly advances its sampled playhead once per second in between.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const plat = onPlatform(a);
  const duration = Number(a.duration) || 0;
  const progress = playhead(a, now);
  const time = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  const artist = listenArtist(a); // "Listening to <artist>" in the header, like the subtitle line
  const HeadIcon = HEAD_ICON[a.type] || (a.type === 'custom' ? null : Gamepad2);
  const badge = !!(a.image && a.icon && a.icon !== a.image);
  const platBadge = PLAT_BADGE[String(a.app || '').toLowerCase()] || null; // the app's own mark on the art when it sent no icon (Spotify)
  return (
    <div className={`vc-act${compact ? ' compact' : ''}${a.type === 'listening' ? ' listen' : ''}`}>
      <div className="vc-act-head">{plat ? <><Icon3DS /> Playing on {plat}</> : <>{HeadIcon && <HeadIcon size={13} className="vc-act-hico" />}{a.type === 'custom' ? 'Activity' : artist ? <>Listening to <b className="vc-act-who">{artist}</b></> : (VERB[a.type] || 'Playing')}</>}{viaApp(a) && !artist ? <span> via {viaApp(a)}</span> : null}</div>
      <div className="vc-act-row">
        <span className="vc-act-art">{a.image || a.icon ? <img src={viaProxy(a.image || a.icon)} alt="" /> : <ActivityIcon a={a} size={compact ? 28 : 34} />}{badge ? <img className="vc-act-badge" src={viaProxy(a.icon)} alt="" onError={e => { e.currentTarget.hidden = true; }} /> : a.image && platBadge && <span className="vc-act-badge vc-act-plat" title={PLATFORM_NAMES[platBadge]}><PlatformIcon p={platBadge} size={13} /></span>}</span>
        <span className="vc-act-txt">
          <b>{a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer nofollow">{a.name}</a> : a.name}</b>
          {a.details && <span>{a.details}</span>}
          {a.state && <span>{a.state}</span>}
          {a.since && a.type !== 'listening' && a.app !== 'Spotify' && <span className="vc-act-time"><Clock size={11} /> {elapsed(a.since)} elapsed</span>}
          {duration > 0 && <span className="vc-song-progress"><span className="vc-song-times"><span>{time(progress)}</span><span>{time(duration)}</span></span><span className="vc-song-track"><i style={{ width: `${(progress / duration) * 100}%` }} /></span></span>}
        </span>
      </div>
    </div>
  );
}

// A bot on an instance server: the instance gives its description / trusted_in / gallery_id; a gallery-linked one is completed from
// Nookara's public gallery detail (avatar, description, owner, approval state). Cached for a minute.
const galleryCache = new Map();
function galleryDetail(id) {
  const hit = galleryCache.get(id);
  if (hit && Date.now() - hit.at < 60000) return hit.p;
  const t = getToken();
  const p = fetch(`${EMBER_API}/bots/gallery/${encodeURIComponent(id)}`, t ? { headers: { Authorization: `Bearer ${t}` } } : undefined).then(r => (r.ok ? r.json() : null)).catch(() => null);
  galleryCache.set(id, { at: Date.now(), p });
  return p;
}
async function instanceBotInfo(who, username) {
  try {
    if (!who?.inst || !who?.bot) return null;
    let b = { id: String(who?.id || ''), username, public: false, verified: !!who?.verified, avatar_url: who?.pfp || null };
    const d = await apiFetch(`/api/v1/bots/by-name/${encodeURIComponent(username)}`, { inst: who.inst });
    const local = d?.bot ?? d;
    if (!local || typeof local !== 'object' || Array.isArray(local) || d?.error || local.error) return null;
    b = { ...b, ...local, id: b.id, username, avatar_url: local.avatar_url || b.avatar_url, public: false };
    const gid = typeof local.gallery_id === 'string' || typeof local.gallery_id === 'number' ? local.gallery_id : null;
    if (gid) {
      b.id = String(gid);
      const detail = await galleryDetail(gid);
      const g = detail?.bot ?? detail;
      if (g && typeof g === 'object' && !Array.isArray(g) && !detail?.error && !g.error) b = { ...b, description: g.description || b.description, avatar_url: g.avatar_url || b.avatar_url, owner: g.owner || b.owner, trusted_in: g.trusted_in ?? b.trusted_in, verified: !!(g.verified ?? b.verified), public: !!g.verified, ...(g.state ? { state: g.state } : {}), ...(g.can_submit != null ? { mine: true } : {}) };
    }
    // Only render scalar fields; owners may be a username or a user object.
    const owner = typeof b.owner === 'string' ? b.owner : b.owner?.username;
    const bot = { id: b.id, username, gallery_id: gid, public: !!b.public, verified: !!b.verified, mine: !!b.mine,
      avatar_url: typeof b.avatar_url === 'string' ? b.avatar_url : null,
      description: typeof b.description === 'string' ? b.description : '',
      owner: typeof owner === 'string' ? owner : '', trusted_in: Number(b.trusted_in) || 0,
      state: typeof b.state === 'string' ? b.state : undefined };
    // extra.bot is the same { bot, can_add_to } envelope as a Nookara profile.
    return { bot: { bot, can_add_to: null } };
  } catch { return null; } // sign-in needed / unreachable / odd data: keep the plain card
}
// "Message" on a bot's profile. A Nookara bot is DMed by its name; an Ember server's bot only when it's linked to a Nookara bot
// (gallery_id = that bot's Nookara account), since DMs live on Nookara. A bot made only on that server has nowhere to take DMs.
// The DM is never encrypted (bots can't hold keys): markBotPeer makes Ember skip encryption from the first message.
export function MessageBotButton({ name, who, info, className, size = 15, onGo }) {
  const [busy, setBusy] = useState(false);
  const gid = info?.gallery_id;
  if (who?.inst && !gid) return null;
  if (String(name || '').toLowerCase() === 'hyperfocus') return null; // (store notices only, can't read replies)
  const open = async () => {
    let target = name;
    if (who?.inst) {
      setBusy(true);
      const d = await apiFetch(`/chat/bots/by-id/${encodeURIComponent(gid)}`).catch(() => null);
      setBusy(false);
      if (!d?.username || d.dm === false) { toast("This bot can't take DMs."); return; }
      target = d.username;
    }
    markBotPeer(target);
    onGo?.();
    go({ kind: 'dm', username: target });
  };
  return <button type="button" className={className} disabled={busy} onClick={open}><MessageCircle size={size} /> Message</button>;
}
// sid: the server they were clicked on. Their profile on that server (server profiles) wins over their account's there
// the warning flag shown on someone (PROTOCOL §4c.8): the server's member row (kept current live) over the profile asked for
// (someone in Nookara's own chat: what the homeserver speaking for Nookara accounts says, nkFlags.js)
const flagOf = (p, member, who, nk = null) => (member ? member.flag || null : p?.flag || who?.flag || nk || null);
function useProfile(username, who, sid) {
  const [p, setP] = useState(null);
  const rawSp = useChat(s => (sid ? s.members[sid]?.find(m => m.username === username)?.profile : null)) || null;
  const sp = useMemo(() => cleanServerProfile(rawSp), [rawSp]);
  const [extra, setExtra] = useState(null);
  const vid = who?.inst && isNookara(who.kind) ? String(nookaraId(who) || '') : '';
  const vname = useChat(s => (vid ? s.nookaraNames[vid] : null)) || username;
  useEffect(() => {
    let gone = false;
    setP(null); setExtra(null);
    if (plainOn(who)) {
      setP({ username, plain: true });
      // an account that is not on an Ember homeserver (Rotur, or someone on an originChats server): asked where it lives
      homeProfileOf(who).then(hp => { if (!gone && hp) setP({ ...hp, username, plain: true, server_profile: true, pfp_url: hp.pfp_url || who.pfp || null }); });
      // on a homeserver session: their account's own profile, from their homeserver (bio, pronouns, picture, colour)
      if (!isRoturPerson(who)) socialProfileOf(who).then(sp => { if (!gone && sp) setP({ username, plain: true, server_profile: true, social: true, handle: sp.handle || null, display_name: sp.display_name || '', pfp_url: sp.avatar_url || who.pfp || null, banner_url: sp.banner_url || null, color: sp.color || null, bio: sp.bio || '', pronouns: sp.pronouns || '', flag: sp.flag || null, fields: sp.fields || null }); }).catch(() => {});
      if (who?.bot) instanceBotInfo(who, username).then(x => !gone && setExtra(x)).catch(() => {});
      return () => { gone = true; };
    }
    const fallback = { username, pfp_url: vid ? faceOf(who)?.pfp || null : null, missing: true };
    lookup(vname).then(d => { if (!gone) setP(d && (!vid || String(d?.id) === vid) ? d : fallback); }).catch(() => !gone && setP(fallback));
    if (getToken()) apiFetch(`/chat/users/${encodeURIComponent(vname)}`).then(d => !gone && setExtra(d)).catch(() => {});
    wantPresence(vname);
    return () => { gone = true; };
  }, [username, vname, plainOn(who)]); // eslint-disable-line react-hooks/exhaustive-deps
  // Nookara says this person changed their profile: re-read it in place (no blanking)
  useEffect(() => onUserUpdate(m => {
    if (!p || p.plain || p.missing || String(p.id) !== String(m.user.id)) return;
    lookup(m.user.username).then(d => { if (d && String(d.id) === String(m.user.id)) setP(d); }).catch(() => {});
  }), [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => (p && sp ? { ...p, pfp_url: sp.pfp || p.pfp_url, banner_url: sp.banner ? viaProxy(sp.banner) : p.banner_url, color: sp.color || p.color, bio: sp.bio || p.bio, pronouns: sp.pronouns || p.pronouns, server_profile: true } : p), [p, sp]);
  return [shown, extra, vname];
}
// servers we both are in: Nookara's own (the server says) plus the ones on Ember instances (only this browser knows who is in those:
// a Nookara account is matched by its Nookara id, an instance's own account by its id on that instance)
function useMutualServers(extra, who, vid) {
  const servers = useChat(s => s.servers);
  const members = useChat(s => s.members);
  const instServers = servers.filter(s => s.inst && isInst(s.sid));
  useEffect(() => { instServers.forEach(s => { if (!members[s.sid]) loadMembers(s.sid); }); }, [instServers.map(s => s.sid).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const accountId = String(isNookara(who?.kind) ? nookaraId(who) || '' : vid || '');
  const here = [];
  for (const s of instServers) {
    const hit = (members[s.sid] || []).find(m => (isNookara(m.kind) && accountId && String(nookaraId(m)) === accountId) || (who?.inst === s.inst && !isNookara(who.kind) && who.id != null && String(m.id) === String(who.id)));
    if (hit) here.push({ sid: s.sid, name: s.name, icon: s.icon || s.icon_url || null, role: hit.role });
  }
  const seen = new Set();
  return [...(extra?.mutual_servers || []), ...here].filter(s => !seen.has(s.sid) && seen.add(s.sid));
}
const isHex = c => /^#[0-9a-f]{6}$/i.test(c || '');

// Badge Arcade badges placed on someone's mini profile (their own board, same as the editor preview)
function useArcadeBoard(cardRef, username, kind = 'mini') {
  useEffect(() => {
    if (!username) return undefined; // (an instance's own account: no Nookara profile, no board)
    let board = null, gone = false;
    const ready = nookaraProfileBadges() ? Promise.resolve() : new Promise(res => {
      let sc = document.getElementById('vpb-js');
      if (!sc) { sc = document.createElement('script'); sc.id = 'vpb-js'; sc.src = '/assets/js/profile-badges.js?v=6'; document.head.appendChild(sc); }
      sc.addEventListener('load', res);
    });
    Promise.all([ready, fetch(`/arcade/profile/${encodeURIComponent(username)}`, { headers: { Authorization: `Bearer ${getToken()}` } }).then(r => r.json()).catch(() => null)])
      .then(([, a]) => {
        if (gone || !a || a.error || !cardRef.current || !nookaraProfileBadges()) return;
        board = nookaraProfileBadges().mount(cardRef.current, a, { isMe: false, kind });
      });
    return () => { gone = true; board?.destroy(); };
  }, [username]); // eslint-disable-line react-hooks/exhaustive-deps
}

// the card itself (mini profile)
// their local time (only the UTC offset is shared, never the timezone itself)
function localTimeOf(p) {
  if (!p || !Number.isFinite(p.tz_offset_min)) return '';
  const d = new Date(Date.now() + (p.tz_offset_min + new Date().getTimezoneOffset()) * 60000);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
// under their local time: how far that is from yours ("3 hours ahead of you", "Same time as you")
export function timeGapOf(p) {
  if (!p || !Number.isFinite(p.tz_offset_min)) return '';
  const m = p.tz_offset_min + new Date().getTimezoneOffset(); // (getTimezoneOffset is minus your offset)
  if (!m) return 'Same time as you';
  const a = Math.abs(m), h = Math.floor(a / 60), mm = a % 60;
  const n = mm ? `${h ? `${h} h ` : ''}${mm} min` : `${h} hour${h === 1 ? '' : 's'}`;
  return `${n} ${m > 0 ? 'ahead of' : 'behind'} you`;
}
// under the name on profiles: @username (only when a display name is shown instead) and the pronouns, in one smaller line
export function HandleLine({ name, handle, pronouns, cls = 'vc-pronouns' }) {
  const at = !!handle && !!name && name !== handle;
  if (!at && !pronouns) return null;
  return <div className={`${cls} vc-handle-line`}>{at && <span className="vc-handle" title="Username"><Handle handle={handle} at /></span>}{pronouns && <span title="Pronouns">{pronouns}</span>}</div>;
}
import { useAlts, AltsStrip, AltsList } from './possibleAlts.jsx';

let openOnTab = null; // the tab the large profile starts on (set by the small card's possible-alts row)

export function ProfileCard({ username, sid, who, dm = false, onExpand, onClose, cardRef: outerRef }) {
  const [p, extra, vname] = useProfile(username, who, sid);
  const plain = plainOn(who); // an instance's own account / bot: name, roles, joined - nothing from Nookara
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 30000); return () => clearInterval(t); }, []);
  const localTime = localTimeOf(p);
  const me = useChat(s => s.me);
  const instMe = useChat(s => (who?.inst ? s.instances?.find(i => i?.origin === who.inst)?.user?.id : null));
  const presence = useChat(s => (plain ? null : s.presence[vname])) || (plain ? null : extra?.presence);
  const member = useChat(s => (sid ? s.members[sid]?.find(m => m.username === username) : null));
  const instClients = useInstClients(who, sid); // an Ember server's view of their clients (me / Manage users there only)
  const ref = useRef(null);
  const setRef = el => { ref.current = el; if (outerRef) outerRef.current = el; };
  useArcadeBoard(ref, plain ? null : vname, 'mini');
  const alts = useAlts(plain ? null : vname);
  const isMe = who?.inst ? !!instMe && instMe === who?.id : me?.username === username;
  const nkFlag = useNookaraFlag(!plain && !isMe ? vname : null);
  const ownAccount = useChat(s => plain && isMe && !who?.bot && hasAccountProfile(s.instances?.find(i => i?.origin === who.inst))); // my account on a server with its own: its profile is edited there
  const color = (!plain || p?.server_profile) && isHex(p?.color) ? p.color : '';
  const botSt = plain && who?.kind === 'bot' ? botPresenceOf(member) || botPresenceOf(who) : null; // an instance bot: its presence comes with the member row
  const there = plain ? member?.there || null : null; // somebody on an originChats server: the status that server says
  const botCustom = plain && who?.kind === 'bot' ? botCustomOf(member) || botCustomOf(who) : null; // an instance bot's custom status
  const status = botSt || presence?.status || 'offline';
  const sub = subtitle(presence);
  const subShown = typeof sub === 'string' && !!presence?.custom && sub === presence.custom ? '' : sub; // (the bubble by the avatar already says it)
  const role = member?.role;
  useChat(s => (sid ? s.detail[sid] : null)); useChat(s => (sid ? s.members[sid] : null)); // (redraw when roles / members change)
  // display name big, @username small beside the pronouns (displayNames.js). An Ember server's own name for them wins there.
  // (in a DM: always username@domain, my own homeserver's people too)
  // always username@domain (Matrix-style): which homeserver someone is on is part of who they are, DM or server
  const handle = tilde(fullHandle(plain ? who?.handle || p?.handle || username : p?.username || vname, plain ? who.inst : NOOKARA));
  const serverName = who?.inst && who?.display_name && who.display_name !== who.username ? who.display_name : '';
  const rotur = plain && isRoturPerson(who), roturName = rotur ? p?.account_name || String(who.username || '').replace(/@[^@]*$/, '') : '';
  // (an originChats server knows no display names: theirs from home, unless they have a nickname there)
  const homeName = plain && p?.account_name && !who?.nick && String(who?.username || '').split('@')[0] === who?.display_name ? p.display_name : '';
  const bigName = homeName || (plain ? who?.display_name : serverName || p?.display_name) || handle;

  const showProfile = !plain || !!p?.server_profile; // (an instance's own account shows only what its server or home says)
  const pfp = plain ? (who?.bot ? extra?.bot?.bot?.avatar_url || who.pfp || null : p?.server_profile ? p.pfp_url || null : who?.kind === 'remote' ? who.pfp || null : null) : p?.pfp_url;
  // under the name: pronouns and their local time, joined by dots
  const meta = [showProfile && !p?.private ? p?.pronouns : ''].filter(Boolean); // (their local time has its own section, Fluxer-style)
  const badges = !plain ? (p?.badges || []).filter(b => b.icon_url) : [];
  const bios = p?.private ? [] : [showProfile ? p?.bio : '', plain && who?.bot ? extra?.bot?.bot?.description : ''].filter(Boolean);
  // a Nookara account's number (its id there); instance accounts have none worth showing
  const accountNo = !plain && p && !p.missing && /^\d{1,9}$/.test(String(p.id ?? '')) ? String(p.id) : '';
  const since = p?.private ? null : !plain || rotur ? p?.created_at || null : null;
  // "..." opens the same menu as right-clicking the card (message, friend, nickname, roles, moderation, copy...), under the button
  // their name font / hover animation / gradient + video background (Nookara profile-cosmetics.js; a Nookara account's own profile only)
  const look = !plain && !p?.private ? p : null;
  const video = look?.video_bg || null;
  const moreMenu = e => { const r = e.currentTarget.getBoundingClientRect(); userMenu({ preventDefault() {}, stopPropagation() {}, clientX: r.left, clientY: r.bottom + 4 }, username, { sid }); };

  return (
    <div className={`pe-card vc-card vc-pc${plain ? ' plain' : ''}${color ? ' tinted' : ''}${video ? ' has-video' : ''}`} ref={setRef} style={color ? { '--pe-accent': color } : undefined} onContextMenu={e => { if (!e.target.closest('input, textarea')) userMenu(e, username, { sid }); }}>
      {video && <VideoBg video={video} />}
      <div className={`pe-banner${showProfile && p?.banner_url ? ' has-img' : ''}`} style={color ? { background: color } : undefined}>
        {showProfile && p?.banner_url && <img src={p.banner_url} alt="" />}
        <div className="vc-card-tools">
          {onExpand && !plain && <button type="button" title="Open the full profile" aria-label="Open the full profile" onClick={() => onExpand(ref.current?.getBoundingClientRect())}><ExternalLink size={14} /></button>}
          <button type="button" title="More" aria-label="More" onClick={moreMenu}><MoreHorizontal size={15} /></button>
        </div>
      </div>
      <div className="pe-body">
        <div className="pe-avatar-row">
          <div className="pe-avatar vc-card-av" data-vpb-protect="">
            <Avatar user={{ username, pfp }} size={80} status={plain ? botSt || (member && 'there' in member ? there?.status || 'offline' : undefined) : status} marks={there || undefined} />
          </div>
          <div className="vc-av-side">
          {there?.custom && <span className="vc-bubble-wrap vc-pc-thought"><div className="vc-bubble" title={there.custom}>{there.custom}</div></span>}
          {!there?.custom && botCustom && <span className="vc-bubble-wrap vc-pc-thought"><div className="vc-bubble" title={botCustom}>{botCustom}</div></span>}
          {!plain && presence?.custom && !isMe && (
            <span className="vc-bubble-wrap vc-pc-thought">
              <div className="vc-bubble" title={presence.custom}>{presence.custom}</div>
              {!extra?.bot && <StatusReply username={vname} custom={presence.custom} onOpenDm={onClose} />}
            </span>
          )}
          {!plain && presence?.custom && isMe && (
            <span className="vc-bubble-wrap vc-pc-thought">
              <button type="button" className="vc-bubble mine" title="Edit your custom status" onClick={() => window.dispatchEvent(new CustomEvent('vc-custom-status'))}><span className="bf-pp-bubble-t">{presence.custom}</span><Pencil size={11} /></button>
              <button type="button" className="vc-bubble-x" title="Clear your custom status" onClick={() => setCustom('').catch(() => toast(errorText('')))}><X size={12} /></button>
            </span>
          )}
          {!plain && !presence?.custom && isMe && !who?.inst && <span className="vc-bubble-wrap vc-pc-thought"><button type="button" className="vc-bubble empty" onClick={() => window.dispatchEvent(new CustomEvent('vc-custom-status'))}><Plus size={12} /> What's on your mind?</button></span>}
          </div>
        </div>
        <div className="vc-pc-id">
          <div className="pe-name" data-vpb-protect="" style={color ? { color } : undefined}><LookName user={look} color={color || undefined} always>{bigName === handle ? <Handle handle={handle} /> : bigName}</LookName>{look && <ServerTagChip user={look} />}{(extra?.bot || (plain && who?.bot)) && <BotTag verified={!!(extra?.bot?.bot?.verified || (plain && who?.verified))} />}{!isMe && <FlagTag flag={flagOf(p, member, who, nkFlag)} />}<RoleChip role={role} /></div>
          {(bigName !== handle || /[~@]/.test(handle)) && <span className="vc-pc-alt" title="Username"><span className="vc-pc-alt-n"><Handle handle={handle} /></span></span>}
          {meta.length > 0 && <div className="vc-pc-meta">{meta.map(m => <span key={m}>{m}</span>)}</div>}
          {!plain && vname !== username && <div className="vc-card-sub">{username} on this server</div>}
          {rotur && <div className="vc-bridged-from"><PlatformIcon p="rotur" size={14} /><span>Rotur account</span></div>}
          {who?.alias_name && <div className="vc-card-sub vc-card-alias"><MaskIcon size={13} /> Posting as alias: <b>{who.alias_name}</b></div>}
          {extra?.bot?.bot?.owner && <div className="vc-card-sub">Bot made by @{extra.bot.bot.owner}</div>}
          {extra?.bot?.bot && extra.bot.bot.trusted_in != null && <TrustedIn n={extra.bot.bot.trusted_in} verified={!!extra.bot.bot.verified} />}
          {(plain ? sub : !presence?.activities?.length && subShown) && <div className="vc-card-sub">{plain ? sub : subShown}</div>}{/* (an activity's card is right below: no "Listening to" line too) */}
        </div>
        {!isMe && <FlagNote flag={flagOf(p, member, who, nkFlag)} />}
        {alts.length > 0 && onExpand && <AltsStrip alts={alts} onOpen={() => { openOnTab = 'alts'; onExpand(ref.current?.getBoundingClientRect()); }} />}
        {badges.length > 0 && (
          <section className="vc-pc-sec" data-vpb-protect="">
            <div className="vc-sec-t">Badges</div>
            <div className="vc-pc-badges">
              {badges.slice(0, BADGES_SHOWN).map(b => <span key={b.slug || b.name} className="vc-pc-badge" data-tip-badge={badgeTipData(b)}><img src={b.icon_url} alt={b.name} /></span>)}
              {badges.length > BADGES_SHOWN && (
                <button type="button" className="vc-pc-more-badges" data-tip={badges.slice(BADGES_SHOWN).map(b => b.name).join(', ')} disabled={!onExpand}
                  onClick={() => onExpand?.(ref.current?.getBoundingClientRect())}>+{badges.length - BADGES_SHOWN} other badge{badges.length - BADGES_SHOWN === 1 ? '' : 's'}</button>
              )}
            </div>
          </section>
        )}
        {p?.private ? (
          <div className="vc-private"><Lock size={18} /><span><b>This profile is private</b><span>Only their friends can see it.</span></span></div>
        ) : (
          <>
            {bios.length > 0 && (
              <section className="vc-pc-sec vc-pc-about">
                <ShortBio bios={bios} onMore={onExpand ? () => onExpand(ref.current?.getBoundingClientRect()) : null} />
              </section>
            )}
            {localTime && (
              <section className="vc-pc-sec vc-pc-time">
                <div className="vc-sec-t">Local time</div>
                <span className="vc-pc-time-v">{localTime}</span>
                <small>{timeGapOf(p)}</small>
              </section>
            )}
            {presence?.activities?.length > 0 && (
              <div className={`vc-pc-acts${presence.activities.length > 1 ? ' stacked' : ''}`}>
                <div className="vc-pc-act-stack"><ActivityCard a={presence.activities[0]} compact /></div>
                {presence.activities.length > 1 && (
                  <button type="button" className="vc-pc-more-acts" disabled={!onExpand} onClick={() => onExpand?.(ref.current?.getBoundingClientRect())}>
                    +{presence.activities.length - 1} more {presence.activities.length - 1 === 1 ? 'activity' : 'activities'}
                  </button>
                )}
              </div>
            )}
            <CardFooter since={since} sinceLabel={rotur ? 'On Rotur since' : 'On Nookara since'} rotur={rotur} account={accountNo} joined={member?.joined_at} sid={sid} />
            {sid && <RoleChips sid={sid} username={username} max={4} />}
            <ManageFacts presence={plain ? null : presence} inst={instClients} member={plain ? member : null} />
          </>
        )}
        {rotur && <p className="vc-bridged-note">{isMe ? 'You are signed in with your Rotur account here. Change your profile on Rotur.' : "They use a Rotur account, the kind originChats uses, not an Ember one. You can talk in servers, but they can't be added as a friend or messaged directly."}</p>}
        {rotur && roturName && (
          <div className="vc-card-btns">
            <a className="vc-pc-btn" href={p?.page || roturPage(roturName)} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open on Rotur</a>
          </div>
        )}
        {!p && <div className="vc-skel" />}
        {!isMe && plain && <HideButtons person={member || who} inst={who.inst} wrap="vc-card-btns" className="vc-pc-btn" />}
        {ownAccount && (
          <div className="vc-card-btns">
            <button type="button" className="vc-pc-btn primary" onClick={() => { onClose?.(); openProfileEditor(accountTarget(who.inst)); }}><Pencil size={14} /> Edit profile</button>
          </div>
        )}
        {(!plain || (who?.bot && extra?.bot)) && getToken() && (
          <div className="vc-card-btns">
            {isMe
              ? <button type="button" className="vc-pc-btn primary" onClick={() => { onClose?.(); openProfileEditor(); }}><Pencil size={14} /> Edit profile</button>
              : extra?.bot ? <><AddBotButton username={vname} info={extra.bot} className="vc-pc-btn primary" /><MessageBotButton name={vname} who={who} info={extra.bot.bot} className="vc-pc-btn" size={14} onGo={onClose} /></>
              : <QuickMessage username={vname} label={bigName === handle ? String(handle).split(/[~@]/)[0] : bigName} onGo={onClose} />}
          </div>
        )}
      </div>
    </div>
  );
}

const BADGES_SHOWN = 7; // the rest: "+2 other badges" (the full profile has them all)
// About Me on the small card: two lines, fading out, and "Read more" opens the full profile (or the rest, here, when there's none)
function ShortBio({ bios, onMore }) {
  const box = useRef(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const check = () => setLong(el.scrollHeight > el.clientHeight + 2);
    check();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(check) : null;
    ro?.observe(el);
    el.querySelectorAll('img').forEach(i => i.addEventListener('load', check, { once: true }));
    return () => ro?.disconnect();
  }, [bios.join('|')]);
  return (
    <>
      <div ref={box} className={`vc-pc-bio${open ? ' open' : ' short'}${long && !open ? ' faded' : ''}`}>{bios.map((t, i) => <BioText key={i} text={t} />)}</div>
      {long && !open && <button type="button" className="vc-pc-readmore" onClick={() => (onMore ? onMore() : setOpen(true))}>Read more</button>}
    </>
  );
}
// "Message @name" you can type in: Enter opens the DM with them and sends it (an empty Enter just opens the DM)
function QuickMessage({ username, label, onGo }) {
  const [text, setText] = useState('');
  const send = () => {
    const t = text.trim();
    onGo?.();
    go({ kind: 'dm', username });
    if (t) setTimeout(() => sendMessage({ kind: 'dm', username }, t), 0);
    setText('');
  };
  return (
    <label className="vc-pc-btn msg vc-pc-quick">
      <MessageCircle size={14} />
      <input value={text} onChange={e => setText(e.target.value)} placeholder={`Message @${label}`} aria-label={`Message @${label}`} maxLength={4000}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
    </label>
  );
}

// "Member since" (Fluxer-style): the day their account was made (the Ember mark; Rotur's for a Rotur account) and the day they joined
// this server (its icon), side by side. The account number is on hover.
function CardFooter({ since, sinceLabel, rotur, account, joined, sid }) {
  const srv = useChat(s => (sid ? s.servers?.find(x => x.sid === sid) : null));
  if (!since && !joined) return null;
  const day = t => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  return (
    <section className="vc-pc-sec vc-pc-foot">
      <div className="vc-sec-t">Member since</div>
      <div className="vc-pc-since">
        {since && <span data-tip={`${sinceLabel} ${day(since)}${account ? ` - account #${account}` : ''}`}>{rotur ? <PlatformIcon p="rotur" size={16} /> : <EmberLogo size={16} />}{day(since)}</span>}
        {joined && <span data-tip={`Joined ${srv?.name || 'this server'} ${day(joined)}`}><i className="vc-pc-srv">{srv ? <ServerIcon src={srv.icon} name={srv.name} /> : <LogIn size={12} />}</i>{day(joined)}</span>}
      </div>
    </section>
  );
}

// someone in a bridged Discord / Fluxer / Matrix server (BridgedMembers.jsx): not an Ember account, so just who they are over
// there - name, picture, platform, status and activity, and a link to their profile there
export function BridgedCard({ who }) {
  const p = who.bridged;
  const label = PLATFORM_LABEL[who.platform] || PLATFORM_NAMES[who.platform] || who.platform;
  const sub = bridgedSubtitle(p);
  const handle = handleOf(p);
  return (
    <div className="pe-card vc-card vc-pc plain vc-bridged-card">
      <div className="pe-banner" />
      <div className="pe-body">
        <div className="pe-avatar-row">
          <div className="pe-avatar vc-card-av"><Avatar user={bridgedFace(p)} size={80} status={dotOf(p)} ghost={false} /></div>
        </div>
        <div className="pe-name">{p.name}{p.bot && <BotTag />}</div>
        {handle && handle !== p.name && <div className="vc-card-sub">{handle}</div>}
        <div className="vc-bridged-from"><PlatformIcon p={who.platform} size={14} /><span>Bridged from {label}{who.guild ? <> - <b>{who.guild}</b></> : null}</span></div>
        {dotOf(p) && <div className="vc-card-sub">{STATUS_LABEL[p.status]}</div>}
        {sub && <div className="vc-card-sub">{sub}</div>}
        {p.activity?.detail && sub !== p.activity.detail && <div className="vc-card-sub vc-bridged-detail">{p.activity.detail}</div>}
        <p className="vc-bridged-note">A bridged profile, not an Ember account: they see this server through the {label} bridge and can't be messaged here.</p>
        {p.url && /^https:\/\//.test(p.url) && (
          <div className="vc-card-btns">
            <a className="vc-pc-btn" href={p.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open on {label}</a>
          </div>
        )}
      </div>
    </div>
  );
}

// the mini profile as a pop-up next to whatever was clicked
export function MiniProfile({ username, anchor, side = 'right', sid, who, dm, onClose, onExpand }) {
  const box = useRef(null);
  const [pos, setPos] = useState(null);
  const [closing, setClosing] = useState(false);
  const close = () => { setClosing(true); setTimeout(onClose, 140); };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !anchor) return undefined;
    // placed next to what was clicked, kept on screen - again whenever the card grows (it fills in as it loads)
    const place = () => {
      const w = el.offsetWidth, h = el.offsetHeight, gap = 10;
      let x = side === 'left' ? anchor.left - w - gap : anchor.right + gap;
      if (x + w > innerWidth - 8) x = anchor.left - w - gap;
      if (x < 8) x = Math.min(innerWidth - w - 8, Math.max(8, anchor.left));
      const y = Math.min(anchor.top, innerHeight - h - 10);
      setPos({ x, y: Math.max(10, y) });
    };
    place();
    const ro = window.ResizeObserver ? new ResizeObserver(place) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [anchor, side]);
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') close(); };
    const onDown = e => { if (box.current && !box.current.contains(e.target) && !e.target.closest('.vpb-drawer')) close(); };
    addEventListener('keydown', onKey);
    setTimeout(() => addEventListener('mousedown', onDown), 0);
    return () => { removeEventListener('keydown', onKey); removeEventListener('mousedown', onDown); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div ref={box} className={`vc-pop${closing ? ' out' : ''}`} style={pos ? { left: pos.x, top: pos.y } : { left: -9999, top: 0 }}>
      {who?.bridged ? <BridgedCard who={who} /> : <ProfileCard username={username} sid={sid} who={who} dm={dm} onClose={close} onExpand={rect => { onExpand?.(username, rect); onClose(); }} />}
    </div>,
    document.body,
  );
}

// the large profile: grows out of the mini card it was opened from
export function ProfileModal({ username: shown, from, sid, who, dm = false, onClose }) {
  const [p, extra, username] = useProfile(shown, who, sid); // (username: their Nookara name - on an instance it can differ from the one it shows)
  const bigName = (who?.inst && who?.display_name && who.display_name !== who.username ? who.display_name : p?.display_name) || p?.username || username; // (display names: see ProfileCard)
  const me = useChat(s => s.me);
  const presence = useChat(s => s.presence[username]) || extra?.presence;
  const member = useChat(s => (sid ? s.members[sid]?.find(m => m.username === shown) : null));
  const instClients = useInstClients(who, sid);
  const [tab, setTab] = useState(() => openOnTab || 'about');
  useEffect(() => { openOnTab = null; }, []);
  const alts = useAlts(plainOn(who) ? null : username);
  const [friend, setFriend] = useState(null);
  const [closing, setClosing] = useState(false);
  const card = useRef(null);
  const isMe = me?.username === username;
  const nkFlag = useNookaraFlag(!plainOn(who) && !isMe ? username : null);
  const color = isHex(p?.color) ? p.color : '';
  const botSt = who?.inst && who?.kind === 'bot' ? botPresenceOf(member) || botPresenceOf(who) : null;
  const status = botSt || presence?.status || 'offline';
  const bigCustom = presence?.custom || (who?.inst && who?.kind === 'bot' ? botCustomOf(member) || botCustomOf(who) : null); // (an instance bot's comes with its member row)
  const close = () => { setClosing(true); setTimeout(onClose, 200); };

  useLayoutEffect(() => {
    const el = card.current;
    if (!el || !from || !el.animate || document.documentElement.classList.contains('vl-reduce')) return;
    const to = el.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
    el.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})`, opacity: 0.6 },
      { transform: 'none', opacity: 1 },
    ], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    if (!isMe && getToken()) apiFetch(`/friends/status/${encodeURIComponent(username)}`).then(d => setFriend(d.status)).catch(() => {});
    return () => removeEventListener('keydown', onKey);
  }, [username]); // eslint-disable-line react-hooks/exhaustive-deps

  async function addFriend() {
    try { const d = await apiFetch('/friends/request', { method: 'POST', body: JSON.stringify({ username }) }); setFriend(d.status === 'accepted' ? 'friends' : 'pending_outgoing'); }
    catch (e) { toast(e.message === 'already_friends' ? "You're already friends." : errorText(e.message)); }
  }
  // already friends: the Friends button turns red on hover ("Remove friend"), asks, then unfriends
  const [removing, setRemoving] = useState(false);
  const blocks = useChat(s => s.blocks);
  const blocked = blocks ? blocks.some(b => b.username === username) : !!extra?.blocked_by_me;
  const ignored = useChat(s => !!s.ignores?.some(i => i.username === username)) || !!p?.ignored_by_me;
  async function removeFriend() {
    if (!(await ask({ title: `Remove ${username} as a friend?`, text: "They won't be told. You can send them a friend request again later.", confirm: 'Remove friend', danger: true }))) return;
    setRemoving(true);
    try {
      await apiFetch(`/friends/${encodeURIComponent(username)}`, { method: 'DELETE' });
      setFriend('none');
      loadFriends();
      apiFetch(`/friends/status/${encodeURIComponent(username)}`).then(d => setFriend(d.status)).catch(() => {});
    } catch (e) { toast(errorText(e.message)); }
    setRemoving(false);
  }
  let localTime = '';
  if (p && Number.isFinite(p.tz_offset_min)) {
    const d = new Date(Date.now() + (p.tz_offset_min + new Date().getTimezoneOffset()) * 60000);
    localTime = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  const mutual = useMutualServers(extra, who, p?.id != null && !p.missing ? String(p.id) : '');
  const bigLook = !p?.private && !p?.plain ? p : null; // (name font / gradient / animation / video background: nameLook.jsx)
  const tabs = [['about', 'About'], ['activity', `Activity${presence?.activities?.length ? ` (${presence.activities.length})` : ''}`], ['servers', `Mutual servers (${mutual.length})`], ...(alts.length ? [['alts', `Possible alts (${alts.length})`]] : [])];

  return createPortal(
    <div className={`vc-modal-back${closing ? ' out' : ''}`} onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div className={`vc-big${bigLook?.video_bg ? ' has-video' : ''}`} ref={card} style={color ? { '--pe-accent': color } : undefined}>
        {bigLook?.video_bg && <VideoBg video={bigLook.video_bg} />}
        <button type="button" className="vc-big-x" onClick={close} title="Close"><X size={18} /></button>
        <div className={`vc-big-banner${p?.banner_url ? ' has-img' : ''}`} style={color ? { background: `linear-gradient(135deg, ${color}66, ${color}11)` } : undefined}>
          {p?.banner_url && <img src={p.banner_url} alt="" />}
        </div>
        <div className="vc-big-head">
          <Avatar user={{ username, pfp: p?.pfp_url }} size={112} status={status} className="vc-big-av" />
          <div className="vc-big-btns">
            {extra?.bot && <AddBotButton username={username} info={extra.bot} />}
            {!isMe && extra?.bot && <MessageBotButton name={username} who={who} info={extra.bot.bot} className="btn btn-surface" onGo={close} />}
            {!isMe && !extra?.bot && <button type="button" className="btn btn-primary" onClick={() => { close(); go({ kind: 'dm', username }); }}><MessageCircle size={15} /> Message</button>}
            {!isMe && !extra?.bot && friend === 'none' && <button type="button" className="btn btn-surface" onClick={addFriend}><UserPlus size={15} /> Add friend</button>}
            {!isMe && friend === 'pending_outgoing' && <span className="vc-chip">Request sent</span>}
            {!isMe && friend === 'pending_incoming' && <a className="btn btn-surface" href={siteHref("/me#people")} target="_blank" rel="noopener noreferrer">Answer their request</a>}
            {!isMe && friend === 'friends' && <button type="button" className="btn btn-surface vc-friend-btn" onClick={removeFriend} disabled={removing} aria-label={`Remove ${username} as a friend`}><span className="is"><Check size={14} /> Friends</span><span className="rm"><UserMinus size={14} /> Remove friend</span></button>}
            {!isMe && !extra?.bot && !plainOn(who) && getToken() && <button type="button" className="btn btn-surface" onClick={() => toggleBlock(username, blocked)}><Ban size={14} /> {blocked ? 'Unblock' : 'Block'}</button>}
            {!isMe && !extra?.bot && !plainOn(who) && getToken() && <button type="button" className="btn btn-surface" onClick={() => toggleIgnore(username, ignored)}><EyeOff size={14} /> {ignored ? 'Stop ignoring' : 'Ignore'}</button>}
            {!isMe && plainOn(who) && <HideButtons person={member || who} inst={who.inst} className="btn btn-surface" />}
            {isMe && <button type="button" className="btn btn-surface" onClick={() => { close(); openProfileEditor(); }}><Pencil size={15} /> Edit profile</button>}
            <a className="btn btn-surface" href={siteHref(`/u/${encodeURIComponent(username)}`)} target="_blank" rel="noopener"><ExternalLink size={15} /> Profile page</a>
          </div>
        </div>
        <div className="vc-big-id">
          <h2 style={color ? { color } : undefined}><LookName user={bigLook} color={color || undefined} always>{bigName === (p?.username || username) ? <Handle handle={bigName} /> : bigName}</LookName>{bigLook && <ServerTagChip user={bigLook} />}{extra?.bot && <BotTag verified={!!extra.bot.bot?.verified} />}{!isMe && <FlagTag flag={flagOf(p, member, who, nkFlag)} />}</h2>
          <HandleLine name={bigName} handle={fullHandle(p?.username || username, plainOn(who) ? who.inst : NOOKARA)} pronouns={!p?.private ? p?.pronouns : ''} />
          {extra?.bot?.bot?.owner && <div className="vc-card-sub">Bot made by @{extra.bot.bot.owner}</div>}
          {extra?.bot?.bot && <TrustedIn n={extra.bot.bot.trusted_in} verified={!!extra.bot.bot.verified} />}
          {!isMe && <FlagNote flag={flagOf(p, member, who, nkFlag)} />}
          {/* (no "Listening to ..." or status line here: the activity is on its tab, and the dot on the picture is the status) */}
          {member?.role && <div className="pe-sub"><RoleChip role={member.role} /></div>}
          {p?.badges?.length > 0 && (
            <div className="vc-big-badges">
              {p.badges.map(b => (b.icon_url ? <span key={b.slug || b.name} className="vc-big-badge" data-tip-badge={badgeTipData(b)} aria-label={b.name} role="img"><img src={b.icon_url} alt="" /></span> : null))}
            </div>
          )}
        </div>
        {p?.private ? (
          <div className="vc-big-body"><div className="vc-private"><b>This profile is private</b><span>Only their friends can see it.</span></div></div>
        ) : (
          <>
            <div className="vc-tabs">
              {tabs.map(([k, label]) => <button type="button" key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}
            </div>
            <div className="vc-big-body" key={tab}>
              {tab === 'about' && (
                <div className="vc-about">
                  {bigCustom && (
                    <span className="vc-bubble-wrap big">
                      <div className="vc-bubble big">{bigCustom}</div>
                      {!isMe && !extra?.bot && who?.kind !== 'bot' && <StatusReply username={username} custom={bigCustom} onOpenDm={close} />}
                    </span>
                  )}
                  <div className="vc-sec-t">About me</div>
                  {p?.bio ? <BioText text={p.bio} /> : <p className="pe-bio empty">No bio yet.</p>}
                  {sid && <RoleChips sid={sid} username={shown} />}
                  <div className="vc-facts">
                    {p?.country_code && <div className="pe-fact"><b>Country</b><span className="pe-country"><img className="pe-flag" src={`/assets/flags/${p.country_code.toLowerCase()}.png`} alt="" onError={e => { e.currentTarget.style.display = 'none'; }} /> {regionName(p.country_code)}</span></div>}
                    {localTime && <div className="pe-fact"><b>Local time</b><span>{localTime}</span></div>}
                    <ManageFacts presence={presence} inst={instClients} />
                    {p?.created_at && <div className="pe-fact vc-fact-classic"><b>Nookara member since</b><span>{new Date(p.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</span></div>}
                    <ProfileDates since={p?.created_at} />
                    {p?.website && <div className="pe-fact"><b>Website</b><span><a className="pe-link" href={/^https?:/i.test(p.website) ? p.website : `https://${p.website}`} target="_blank" rel="noopener noreferrer nofollow"><Globe size={13} /> {p.website.replace(/^https?:\/\/(www\.)?/i, '')}</a></span></div>}
                    {p?.plain ? <FieldFacts fields={p.fields} /> : !p?.missing && p?.id != null && <NookaraFields id={p.id} />}
                  </div>
                  {p?.connections?.length > 0 && (
                    <>
                      <div className="vc-sec-t">Connections</div>
                      <div className="vc-conns">{p.connections.map(c => <Connection key={c.provider} c={c} />)}</div>
                    </>
                  )}
                </div>
              )}
              {tab === 'activity' && (presence?.activities?.length
                ? presence.activities.map((a, i) => <ActivityCard key={`${a.name}${i}`} a={a} />)
                : <div className="vc-empty-note">{status === 'offline' ? `${username} is offline.` : `${username} isn't doing anything right now.`}</div>)}
              {tab === 'activity' && p && !p.plain && !p.missing && <PlayedGames username={username} listening={!!presence?.activities?.some(a => a.type === 'listening')} />}
              {tab === 'alts' && <AltsList alts={alts} />}
              {tab === 'servers' && (mutual.length
                ? <div className="vc-mutual">{mutual.map(s => (
                    <button type="button" key={s.sid} className="vc-mutual-row" onClick={() => { close(); go({ kind: 'server', sid: s.sid }); }}>
                      <span className="vc-srv-ico sm"><ServerIcon src={s.icon} name={s.name} /></span>
                      <b>{s.name}</b><RoleChip role={s.role} />
                    </button>))}</div>
                : <div className="vc-empty-note">No servers in common.</div>)}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
function regionName(cc) {
  try { return new Intl.DisplayNames(undefined, { type: 'region' }).of(cc.toUpperCase()); } catch { return cc; }
}

// Modern look: the dates as one quiet line of icons (month + year; the full date on hover) instead of labelled rows.
// Classic keeps the labelled rows (.vc-fact-classic); CSS shows one or the other.
function ProfileDates({ joined, since }) {
  if (!joined && !since) return null;
  const month = t => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'long' });
  const full = t => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  return (
    <div className="vc-pf-dates">
      {since && <span data-tip={`On Nookara since ${full(since)}`}><CalendarDays size={15} /> {month(since)}</span>}
      {joined && <span data-tip={`Joined this server ${full(joined)}`}><LogIn size={15} /> {month(joined)}</span>}
    </div>
  );
}
