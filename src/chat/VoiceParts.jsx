// Voice UI: who's in each voice channel (sidebar), the "voice connected" panel, the voice channel
// view, the DM call bar and incoming call popups. Voice settings live in right-click / long-press menus on
// the mic (input), deafen (output + soundboard) and camera buttons. Speaking rings: data-vlevel (levels.js).
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Signal, Mic, MicOff, Headphones, HeadphoneOff, PhoneOff, Phone, PhoneIncoming, UserPlus, Volume2, VolumeX, Search, AudioLines, Video, VideoOff, MonitorUp, MonitorOff, MonitorPlay, Eye, Maximize2, Minimize2, X, Podcast, Hand, Music, MicVocal, ArrowDownToLine, Users, Pencil, Check, ClipboardList } from 'lucide-react';
import { useChat, getState, go, syncRing, isBlockedName, BLOCKED_NAME, faceOf } from './store.js';
import { voicePfp } from './voiceFaces.js';
import { NameText, displayNameOf } from './displayNames.js';
import { Avatar, BlockedMark } from './Profile.jsx';
import { joinVoice, leaveVoice, setMute, setDeafen, answer, callDm, callInto, cancelCall, prefs, setPrefs, toggleCamera, toggleScreen, desktopScreenSources, watchStream, unwatchStream, muteStream, streamPreview, raiseHand, goOnStage, leaveStage, declineStage, inviteToStage, moveToAudience, setStageTopic, setStageMusic, stageMusicOn, stageSync } from './voice.js';
import './Stage.css';
import { levelKey } from './levels.js';
import { voiceSince, fmtVoiceTime, voiceLimit } from './voiceRow.js';
import { serverVoiceUsers } from './voiceRail.js';
import { serverNow } from './server-clock.js';
import { subtitle } from './profiles.jsx';
import { Dialog } from './Dialogs.jsx';
import { SoundboardButton } from './Soundboard.jsx';
import { PlatformIcon } from './platforms.jsx';
import { PLATFORM_NAMES } from './platformNames.js';
import { desktopBridge } from '../compat.js';
import { micMenu, outputMenu, cameraMenu } from './voiceMenus.js';
import { useVoiceCan, useCanIn, VOICE_DENIED } from './channelPerms.js';

const roomOf = cid => `bf_${cid}`;
// your own picture comes from `me` (nothing puts you in `people` until a message of yours is seen, e.g. right after a reload);
// the components below subscribe to `people` so a picture that arrives late still shows
// in a server's voice channel, somebody I blocked shows as "Blocked User" with the default picture (sid null = a DM call: as is)
const maskedIn = (sid, name) => !!sid && isBlockedName(sid, name);
const faceIn = (sid, name) => (maskedIn(sid, name) ? { username: BLOCKED_NAME, pfp: null } : { username: name, pfp: pfpOf(name, sid) });
// the person behind a voice name: the server's member (an Ember server's own name wins) or just the username (displayNames.js)
const personIn = (sid, name) => (sid && getState().members[sid]?.find(m => m.username === name)) || { username: name };
const pfpOf = (name, sid = null) => voicePfp(getState(), sid, name, faceOf); // (sid: bots and a server's own accounts only have a picture there)
// draw again when one of those pictures arrives
const useVoiceFaces = sid => { useChat(s => s.people); useChat(s => (sid ? s.members[sid] : null)); useChat(s => s.nookaraFaces); };
// someone bridged in from another platform (a voice channel linked to a Discord one): no account here, so their own name +
// picture from over there and the platform's mark, never a member card or a block mask
const extOf = x => (x?.platform ? { platform: x.platform, name: x.name || 'Someone', avatar: x.avatar || null } : null);
const extFace = ext => ({ username: ext.name, pfp: ext.avatar });
const ExtName = ({ ext, size = 12 }) => <span className="vc-ext-name" title={`In ${PLATFORM_NAMES[ext.platform] || ext.platform}`}><span className="vc-ext-txt">{ext.name}</span><PlatformIcon p={ext.platform} size={size} className="vc-ext-mark" /></span>;

// ── voice control menus ──
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const moreHint = what => `${coarse() ? 'Hold' : 'Right-click'} for ${what}`;
// a voice control button: left-click as before, right-click (or a long press on touch) opens its menu
function VBtn({ className, tip, menu, onClick, children, disabled = false }) {
  const h = useRef({ t: 0, x: 0, y: 0, fired: 0 }).current;
  const cancel = () => { clearTimeout(h.t); h.t = 0; };
  const recent = () => Date.now() - h.fired < 800;
  return (
    <button type="button" className={className} data-tip={tip} aria-label={tip} disabled={disabled}
      onClick={e => { if (recent() || disabled) { e.preventDefault(); return; } onClick(e); }}
      onContextMenu={e => {
        if (recent()) { e.preventDefault(); e.stopPropagation(); return; }
        const touch = !!h.t; // the browser's own long-press beat our timer
        cancel();
        if (touch) h.fired = Date.now();
        menu(touch ? { clientX: e.clientX, clientY: e.clientY, touch, preventDefault: () => e.preventDefault(), stopPropagation: () => e.stopPropagation() } : e);
      }}
      onPointerDown={e => {
        if (e.pointerType !== 'touch') return;
        cancel();
        h.x = e.clientX; h.y = e.clientY;
        h.t = setTimeout(() => { h.t = 0; h.fired = Date.now(); navigator.vibrate?.(12); menu({ clientX: h.x, clientY: h.y, touch: true }); }, 480);
      }}
      onPointerMove={e => { if (h.t && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) cancel(); }}
      onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel}>
      {children}
    </button>
  );
}
function MicBtn({ v, big, bar }) {
  const s = big ? 20 : 17;
  const may = useVoiceCan('speak'); // (Speak denied in this voice channel: the mic stays off)
  if (!may && v.info) return <VBtn className={`${bar ? 'vc-ico-btn' : big ? 'vc-vbig' : 'vc-vbtn'} off`} tip={VOICE_DENIED.speak} menu={micMenu} disabled onClick={() => {}}><MicOff size={s} /></VBtn>;
  return <VBtn className={`${bar ? 'vc-ico-btn' : big ? 'vc-vbig' : 'vc-vbtn'}${v.muted ? ' off' : ''}`} tip={`${v.muted ? 'Unmute' : 'Mute'} (${moreHint('mic settings')})`} menu={micMenu} onClick={() => setMute(!v.muted)}>{v.muted ? <MicOff size={s} /> : <Mic size={s} />}</VBtn>;
}
function DeafenBtn({ v, big, bar }) {
  const s = big ? 20 : 17;
  return <VBtn className={`${bar ? 'vc-ico-btn' : big ? 'vc-vbig' : 'vc-vbtn'}${v.deafened ? ' off' : ''}`} tip={`${v.deafened ? 'Undeafen' : 'Deafen'} (${moreHint('sound settings')})`} menu={outputMenu} onClick={() => setDeafen(!v.deafened)}>{v.deafened ? <HeadphoneOff size={s} /> : <Headphones size={s} />}</VBtn>;
}
function CameraBtn({ v, big }) {
  const s = big ? 20 : 17;
  const may = useVoiceCan('video');
  if (!may && !v.camera) return <VBtn className={big ? 'vc-vbig' : 'vc-vbtn'} tip={VOICE_DENIED.video} menu={cameraMenu} disabled onClick={() => {}}><VideoOff size={s} /></VBtn>;
  return <VBtn className={`${big ? 'vc-vbig' : 'vc-vbtn'}${v.camera ? ' on' : ''}`} tip={`${v.camera ? 'Turn camera off' : 'Turn camera on'} (${moreHint('camera settings')})`} menu={cameraMenu} onClick={() => toggleCamera().catch(() => {})}>{v.camera ? <Video size={s} /> : <VideoOff size={s} />}</VBtn>;
}

// sharing their screen / camera on, next to somebody in a call
const LiveTag = () => <span className="vc-live-tag" title="Streaming">LIVE</span>;
const CamIcon = ({ size = 13 }) => <span className="vc-cam-on" title="Camera on"><Video size={size} /></span>;

// on a voice channel's row while people are in it: how long it's been going (since the first one joined) and how many are in it,
// "3/10" when it has a user limit (the limit part darker)
export function VoiceRowStat({ c }) {
  const users = useChat(s => s.voiceStates[c.cid]);
  const n = users?.length || 0;
  const since = n ? voiceSince(users) : null;
  const [, tick] = useState(0);
  useEffect(() => { if (!since) return undefined; const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, [since]);
  if (!n) return null;
  const max = voiceLimit(c);
  // no user limit: just the timer, the count pill only shows n/max
  if (!max && !since) return null;
  return (
    <span className="vc-vrow-stat">
      {since && <span className="vc-vrow-time" title="In use for">{fmtVoiceTime(serverNow() - since)}</span>}
      {max ? (
        <span className={`vc-vrow-count has-max${n >= max ? ' full' : ''}`} title={`${n} of ${max} people`}>
          <span className="vc-vrow-n">{n}</span><span className="vc-vrow-max">/{max}</span>
        </span>
      ) : null}
    </span>
  );
}

// hovering a voice channel with people in it: who's there and what they're doing, and each screen share's latest preview with
// what's being shared (the previews come from the server, so this works without being in the call)
function HoverStream({ room, u, sid }) {
  const pic = useStreamPreview(room, u.id ?? personIn(sid, u.username)?.id, u.preview_at);
  const label = pic?.label || u.stream_label;
  return (
    <div className="vc-vhover-stream">
      <span className="vc-vhover-pic">{pic ? <img src={pic.image} alt="" /> : <MonitorPlay size={22} />}<span className="vc-stream-live">LIVE</span></span>
      <span className="vc-vhover-what"><b>{maskedIn(sid, u.username) ? BLOCKED_NAME : u.username} is sharing</b>{label ? <small>{label}</small> : <small>their screen</small>}</span>
    </div>
  );
}
export function VoiceHoverCard({ c, sid, rect }) {
  useChat(s => s.blocks); useChat(s => s.hidden);
  const users = useChat(s => s.voiceStates[c.cid]);
  const presence = useChat(s => s.presence);
  if (!users?.length || !rect) return null;
  const room = roomOf(c.cid);
  const since = voiceSince(users);
  const sharing = users.filter(u => u.streaming || u.preview_at || u.stream_label);
  const top = Math.max(8, Math.min(rect.top, innerHeight - 80 - users.length * 40 - sharing.length * 90));
  return createPortal(
    <div className="vc-vhover" style={{ left: rect.right + 8, top }} role="tooltip">
      <div className="vc-vhover-head"><Volume2 size={14} /><b>{c.name}</b><span className="grow" />{since && <span className="vc-vrow-time">{fmtVoiceTime(serverNow() - since)}</span>}</div>
      {sharing.map(u => <HoverStream key={`s${u.username}`} room={room} u={u} sid={sid} />)}
      <div className="vc-vhover-people">
        {users.map(u => {
          const ext = extOf(u), masked = !ext && maskedIn(sid, u.username);
          const what = !ext && !masked ? subtitle(presence[u.username] || personIn(sid, u.username)?.presence) : null;
          return (
            <div key={u.username} className="vc-vhover-person">
              <Avatar user={ext ? extFace(ext) : faceIn(sid, u.username)} size={26} />
              <span className="vc-vhover-txt">
                {ext ? <ExtName ext={ext} size={11} /> : masked ? <span className="vc-blocked-name">{BLOCKED_NAME}</span> : <b><NameText u={personIn(sid, u.username)} fallback={u.username} /></b>}
                {what ? <small>{what}</small> : null}
              </span>
              <span className="vc-vhover-flags">{u.camera && <Video size={13} />}{u.streaming && <LiveTag />}{u.deafened ? <HeadphoneOff size={13} /> : u.muted ? <MicOff size={13} /> : null}</span>
            </div>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}

// on a server's rail hover card: how many are in voice there, and their faces
export function ServerTipVoice({ sid }) {
  useVoiceFaces(sid);
  useChat(s => s.blocks); useChat(s => s.hidden);
  const voiceStates = useChat(s => s.voiceStates);
  const voiceSrv = useChat(s => s.voiceSrv);
  const users = serverVoiceUsers(voiceStates, voiceSrv, sid);
  if (!users.length) return null;
  return (
    <div className="vc-tip-voice">
      <span className="vc-tip-voice-n"><Volume2 size={12} />{users.length} in voice</span>
      <span className="vc-tip-voice-faces">
        {users.slice(0, 7).map(u => { const ext = extOf(u); return <Avatar key={u.id || u.username} user={ext ? extFace(ext) : faceIn(sid, u.username)} size={22} />; })}
        {users.length > 7 && <i>+{users.length - 7}</i>}
      </span>
    </div>
  );
}

// under a voice channel in the list: the people in it (speaking ring = how loud they are, while you're in a call)
export function VoiceChannelUsers({ cid, sid, onUser }) {
  useVoiceFaces(sid);
  useChat(s => s.blocks); useChat(s => s.hidden);
  const all = useChat(s => s.voiceStates[cid]);
  const stage = useChat(s => !!s.voiceStages?.[cid]) || (all || []).some(u => 'speaker' in u);
  if (!all?.length) return null;
  const users = stage ? all.filter(u => u.speaker) : all, listening = all.length - users.length; // (a stage: the speakers, then how many listen)
  return (
    <div className="vc-vusers">
      {users.map(u => {
        const ext = extOf(u), click = onUser && !ext;
        return (
          <div key={u.username} className={`vc-vuser${click ? ' clickable' : ''}${ext ? ' vc-ext' : ''}`} role={click ? 'button' : undefined} tabIndex={click ? 0 : undefined}
            onClick={click ? e => onUser(u.username, e.currentTarget) : undefined} onKeyDown={click ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onUser(u.username, e.currentTarget); } } : undefined}>
            <span className="vc-vuser-av vc-vlvl" data-vlevel={levelKey(u.username)}><Avatar user={ext ? extFace(ext) : faceIn(sid, u.username)} size={20} /></span>
            {ext ? <span className="vc-vuser-name"><ExtName ext={ext} size={11} /></span> : maskedIn(sid, u.username) ? <span className="vc-vuser-name vc-blocked-name">{BLOCKED_NAME}<BlockedMark size={11} /></span> : <span className="vc-vuser-name"><NameText u={personIn(sid, u.username)} fallback={u.username} /></span>}
            {u.camera && <CamIcon />}
            {u.deafened ? <HeadphoneOff size={13} /> : u.muted ? <MicOff size={13} /> : null}
            {u.streaming && <LiveTag />}
          </div>
        );
      })}
      {stage && listening > 0 && <div className="vc-vuser vc-stage-listening"><span className="vc-vuser-av"><Users size={14} /></span><span className="vc-vuser-name">{listening} listening</span></div>}
    </div>
  );
}

// the mute / deafen pair in your user bar (next to the settings cog): always there, in a call or not; out of a call they set what you join with
// only while in a voice channel or call: outside one they just squeezed your name next to the bell + settings
// always there (bottom left): out of voice they set how you'll join next time (kept in the voice prefs)
export function QuickVoiceBtns() {
  const v = useChat(s => s.voice);
  const p = useChat(s => s.voicePrefs) || prefs();
  const shown = v || { muted: !!(p.muted || p.deafened), deafened: !!p.deafened };
  return <><MicBtn v={shown} bar /><DeafenBtn v={shown} bar /></>;
}

// bottom left, above your name: where you're connected + mute / deafen / hang up
export function VoicePanel() {
  const v = useChat(s => s.voice);
  const mayStream = useVoiceCan('stream');
  const [callIn, setCallIn] = useState(false);
  const [shareSources, setShareSources] = useState(null);
  const startShare = async () => { if (v.screen) return toggleScreen().catch(() => {}); if (!desktopBridge()?.isDesktop) return toggleScreen().catch(() => {}); try { setShareSources(await desktopScreenSources()); } catch { setShareSources([]); } };
  if (!v) return null;
  const where = v.info.kind === 'call' ? `Call with ${v.info.with}` : `${v.info.name}${v.info.server ? ` / ${v.info.server}` : ''}`;
  const open = () => (v.info.kind === 'channel' && v.info.sid ? go({ kind: 'channel', sid: v.info.sid, cid: v.info.cid }) : v.info.with && go({ kind: 'dm', username: v.info.with }));
  const sid = v.info.kind === 'channel' ? v.info.sid : null;
  const people = v.users || [];
  // (Fluxer-style: the state in green, then where, then who's in it as faces, then the camera / screen buttons as a row of wide ones)
  return (
    <div className={`vc-vpanel ${v.status}`}>
      <div className="vc-vpanel-top">
        <span className="vc-vpanel-sig"><Signal size={16} /></span>
        <button type="button" className="vc-vpanel-where" onClick={open}>
          <b>{v.status === 'connected' ? 'In voice chat' : v.status === 'reconnecting' ? 'Reconnecting...' : 'Connecting...'}</b>
        </button>
        <SoundboardButton />
        <button type="button" className="vc-ico-btn danger" title="Disconnect" onClick={() => leaveVoice()}><PhoneOff size={17} /></button>
      </div>
      <button type="button" className="vc-vpanel-place" onClick={open} title={where}><Volume2 size={13} /><span>{where}</span></button>
      {people.length > 0 && (
        <div className="vc-vpanel-faces">
          {people.slice(0, 8).map(u => <span key={u.id || u.name} className="vc-vlvl" data-vlevel={levelKey(u.name)} title={displayNameOf(u.name) || u.name}><Avatar user={u.ext ? extFace(u.ext) : faceIn(sid, u.name)} size={26} /></span>)}
          {people.length > 8 && <span className="vc-vpanel-more">+{people.length - 8}</span>}
        </div>
      )}
      {v.ringing?.length > 0 && (
        <div className="vc-vpanel-ring">
          {v.ringing.map(r => <span key={r.callId}><PhoneIncoming size={13} /> Ringing {r.to}... <button type="button" onClick={() => cancelCall(r.callId)}>Cancel</button></span>)}
        </div>
      )}
      <div className="vc-vpanel-btns">
        <CameraBtn v={v} />
        <button type="button" className={`vc-vbtn${v.screen ? ' on' : ''}`} title={v.screen ? 'Stop sharing screen' : mayStream ? 'Share screen' : VOICE_DENIED.stream} disabled={!v.screen && !mayStream} onClick={startShare}>{v.screen ? <MonitorUp size={17} /> : <MonitorOff size={17} />}</button>
        {v.info.kind === 'channel' && v.info.allowCallIn && <button type="button" className="vc-vbtn" title="Call someone in" onClick={() => setCallIn(true)}><UserPlus size={17} /></button>}
      </div>
      {callIn && <CallInDialog sid={v.info.sid} onClose={() => setCallIn(false)} />}
      {shareSources && <ScreenSharePicker sources={shareSources} onClose={() => setShareSources(null)} onChoose={source => { setShareSources(null); toggleScreen(source).catch(() => {}); }} />}
    </div>
  );
}

function ScreenSharePicker({ sources, onClose, onChoose }) {
  const monitors = sources.filter(s => s.kind === 'screen');
  const windows = sources.filter(s => s.kind === 'window');
  const renderSources = list => list.map(s => <button type="button" key={s.id} className="vc-share-source" onClick={() => onChoose(s)}><img src={s.thumbnail} alt="" /><span><b>{s.name || (s.kind === 'screen' ? 'Screen' : 'Window')}</b><small>{s.kind === 'screen' ? 'Entire screen' : 'Window'}</small></span></button>);
  return <Dialog title="Share your screen" onClose={onClose}>{() => <div className="vc-share-picker">{sources.length ? <>{monitors.length > 0 && <section className="vc-share-group"><h4>Monitors</h4><div className="vc-share-picker-grid">{renderSources(monitors)}</div></section>}{windows.length > 0 && <section className="vc-share-group"><h4>Windows</h4><div className="vc-share-picker-grid">{renderSources(windows)}</div></section>}</> : <p className="vc-empty-note">No shareable windows or screens found.</p>}</div>}</Dialog>;
}

function CallInDialog({ sid, onClose }) {
  const members = useChat(s => s.members[sid]);
  const presence = useChat(s => s.presence);
  const inRoom = useChat(s => s.voice?.users);
  const [q, setQ] = useState('');
  const me = getState().me?.username;
  const list = useMemo(() => (members || [])
    .filter(m => m.username !== me && !inRoom?.some(u => u.name === m.username) && m.username.toLowerCase().includes(q.toLowerCase()))
    .map(m => ({ ...m, status: presence[m.username]?.status || m.presence?.status || 'offline' }))
    .sort((a, b) => ((b.status !== 'offline') - (a.status !== 'offline')) || a.username.localeCompare(b.username)).slice(0, 50), [members, presence, inRoom, q, me]);
  return (
    <Dialog title="Call someone in" onClose={onClose}>
      {close => (
        <>
          <p className="vc-dialog-sub">They get a call; answering drops them straight into this voice channel. People can turn this off in their Ember settings.</p>
          <label className="vc-search"><Search size={15} /><input autoFocus placeholder="Find someone" value={q} onChange={e => setQ(e.target.value)} /></label>
          <div className="vc-callin-list">
            {list.map(m => (
              <div key={m.username} className="vc-callin-row">
                <Avatar user={m} size={30} status={m.status} />
                <b><NameText u={m} fallback={m.username} /></b>
                <span className="grow" />
                <button type="button" className="btn btn-primary btn-sm" onClick={() => { callInto(m.username); close(); }}><Phone size={13} /> Call</button>
              </div>
            ))}
            {!list.length && <div className="vc-empty-note">Nobody to call.</div>}
          </div>
        </>
      )}
    </Dialog>
  );
}

// one tile per person, even if an old connection of theirs is still on its way out
function dedupeTiles(all) {
  return Object.values(all.reduce((acc, t) => {
    const k = String(t.name).toLowerCase();
    const had = acc[k];
    acc[k] = had ? { ...had, me: had.me || t.me, speaking: had.speaking || t.speaking } : t;
    return acc;
  }, {}));
}

function useScreenShare(v) {
  const [sources, setSources] = useState(null);
  const start = async () => {
    if (v?.screen) return toggleScreen().catch(() => {});
    if (!desktopBridge()?.isDesktop) return toggleScreen().catch(() => {});
    try { setSources(await desktopScreenSources()); } catch { setSources([]); }
  };
  const picker = sources && <ScreenSharePicker sources={sources} onClose={() => setSources(null)} onChoose={source => { setSources(null); toggleScreen(source).catch(() => {}); }} />;
  return [start, picker];
}

const Vid = ({ stream, muted = false }) => <video autoPlay playsInline muted={muted} ref={el => { if (el && el.srcObject !== stream) el.srcObject = stream; }} />;

// who is watching a stream (the streamer sees this on their own card)
function StreamViewers({ watchers, mine, names, sid }) {
  useVoiceFaces(sid);
  if (!watchers?.length) return mine ? <span className="vc-stream-viewers none"><Eye size={13} /> Nobody is watching yet</span> : null;
  return (
    <span className="vc-stream-viewers">
      <Eye size={13} />
      <span className="vc-stream-avs">{watchers.slice(0, 6).map(w => <span key={w.userId} title={w.username}><Avatar user={{ username: w.username, pfp: pfpOf(w.username, sid) }} size={20} /></span>)}</span>
      <span>{names ? watchers.map(w => w.username).join(', ') : `${watchers.length} watching`}</span>
    </span>
  );
}

// a screen share's latest preview picture (the streamer's client sends one about once a minute; voice.js streamPreview)
export function useStreamPreview(room, userId, at) {
  const [pic, setPic] = useState(null);
  useEffect(() => {
    let live = true;
    if (!room || !at) { setPic(null); return undefined; }
    streamPreview(room, userId, at).then(p => { if (live) setPic(p); });
    return () => { live = false; };
  }, [room, userId, at]);
  return pic;
}

// a stream you aren't watching: its last preview darkened behind the Watch button
function StreamCard({ e, sid, room, compact, onWatch }) {
  const pic = useStreamPreview(room, e.userId, e.previewAt);
  const label = pic?.label || e.label;
  return (
    <button type="button" className={`vc-vtile vc-stream-card${pic ? ' has-pic' : ''}`} onClick={onWatch} title="Watch">
      {pic && <img className="vc-stream-pic" src={pic.image} alt="" />}
      <span className="vc-stream-live">LIVE</span>
      <Avatar user={faceIn(sid, e.name)} size={compact ? 40 : 52} />
      <b>{maskedIn(sid, e.name) ? BLOCKED_NAME : e.name}'s screen</b>
      {label && <small className="vc-stream-label">{label}</small>}
      <span className="vc-stream-cta"><MonitorPlay size={15} /> Watch</span>
      <StreamViewers sid={sid} watchers={e.watchers} />
    </button>
  );
}

// The call stage. Everyone (and every screen share) is a tile. Clicking one puts it big on top with everybody else in a strip
// below; clicking someone in the strip swaps them in, clicking the big one goes back to the grid. A screen share you watch is
// just another small tile (apart from the person sharing it) until you click it; right-click it to stop watching.
function CallStage({ v, tiles, compact, sid, room }) {
  useVoiceFaces(sid);
  useChat(s => s.blocks); useChat(s => s.hidden);
  const flash = useChat(s => s.boardFlash);
  const p = useChat(s => s.voicePrefs);
  const [spot, setSpot] = useState(null); // null | 's:<userId>' | 'u:<lowercase name>'
  const [preview, setPreview] = useState(false);
  const stageRef = useRef(null);
  const vols = (p || prefs()).volumes;
  const myName = getState().me?.username || 'You';
  const myId = v?.myId;
  const watching = v?.watching || [];
  const hushed = v?.streamMuted || [];
  const remote = v?.remoteVideo || [];
  const screens = new Map(remote.filter(x => x.kind === 'screen').map(x => [x.userId, x.stream]));
  const cameras = new Map(remote.filter(x => x.kind === 'camera').map(x => [String(x.name).toLowerCase(), { stream: x.stream }]));
  if (v?.cameraVideo) cameras.set(String(myName).toLowerCase(), { stream: v.cameraVideo, mine: true });
  const low = n => String(n).toLowerCase();

  const streams = [...(v?.streams || [])];
  if (v?.screen && !streams.some(s => s.userId === myId)) streams.push({ userId: myId, name: myName, watchers: [] }); // shown before the server confirms
  const entries = streams.map(s => {
    const mine = s.userId === myId;
    const active = mine ? preview && !!v?.screenVideo : watching.includes(s.userId);
    return { ...s, mine, active, quiet: !mine && hushed.includes(s.userId), stream: mine ? (active ? v.screenVideo : null) : (active ? screens.get(s.userId) : null) };
  });
  const spotStream = spot?.startsWith('s:') ? entries.find(e => `s:${e.userId}` === spot && e.active) : null;
  const spotUser = spot?.startsWith('u:') ? tiles.find(t => `u:${low(t.name)}` === spot) : null;
  useEffect(() => { if (spot && !spotStream && !spotUser) setSpot(null); }, [spot, spotStream, spotUser]); // (they left / it ended)
  useEffect(() => { if (!v?.screen) setPreview(false); }, [v?.screen]);

  const stop = e => { if (e.mine) setPreview(false); else unwatchStream(e.userId); if (spot === `s:${e.userId}`) setSpot(null); };
  const [isFull, setIsFull] = useState(() => !!document.fullscreenElement);
  useEffect(() => { const f = () => setIsFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const fullscreen = () => {
    if (document.fullscreenElement) { document.exitFullscreen?.().catch(() => {}); return; }
    const el = stageRef.current?.querySelector('.vc-stage-focus');
    if (el?.requestFullscreen) el.requestFullscreen().catch(() => {});
  };
  const keyed = fn => ev => { if (ev.target === ev.currentTarget && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); fn(); } };
  const nameOf = e => (e.mine ? 'Your screen' : `${maskedIn(sid, e.name) ? BLOCKED_NAME : e.name}'s screen`);

  const streamTile = e => {
    if (e.active) { // one you watch: a small live tile, right-click = stop watching
      const go = () => setSpot(`s:${e.userId}`);
      return (
        <div key={`s${e.userId}`} className="vc-vtile vc-stream-thumb" onClick={go} onKeyDown={keyed(go)} role="button" tabIndex={0}
          title={`Click to make it big - right-click to ${e.mine ? 'hide the preview' : 'stop watching'}`} onContextMenu={ev => { ev.preventDefault(); stop(e); }}>
          {e.stream ? <Vid stream={e.stream} muted /> : <span className="vc-stream-wait">Connecting...</span>}
          <b className="vc-vtile-name"><MonitorPlay size={12} /> {nameOf(e)}</b>
          <span className="vc-stream-live">LIVE</span>
          {!e.mine && <button type="button" className={`vc-stream-mute${e.quiet ? ' on' : ''}`} title={e.quiet ? 'Unmute stream' : 'Mute stream'} onClick={ev => { ev.stopPropagation(); muteStream(e.userId); }}>{e.quiet ? <VolumeX size={14} /> : <Volume2 size={14} />}</button>}
        </div>
      );
    }
    if (e.mine) {
      return (
        <div key={`s${e.userId}`} className="vc-vtile vc-stream-card mine has-pic">
          {v?.screenVideo && <span className="vc-stream-pic"><Vid stream={v.screenVideo} muted /></span>}
          <span className="vc-stream-live">LIVE</span>
          <b>You're sharing your screen</b>
          <StreamViewers sid={sid} watchers={e.watchers} mine names />
          <span className="vc-stream-actions">
            <button type="button" className="btn btn-sm" onClick={() => setPreview(true)}>Preview</button>
            <button type="button" className="btn btn-danger-solid btn-sm" onClick={() => toggleScreen().catch(() => {})}>Stop</button>
          </span>
        </div>
      );
    }
    return <StreamCard key={`s${e.userId}`} e={e} sid={sid} room={room} compact={compact} onWatch={() => watchStream(e.userId)} />;
  };

  const liveNames = new Set(entries.map(e => low(e.name)));
  const face = (t, size) => <Avatar user={t.ext ? extFace(t.ext) : t.me ? { username: t.name, pfp: pfpOf(t.name, sid) } : faceIn(sid, t.name)} size={size} />;
  const nameTag = t => (t.ext ? <b className="vc-vtile-name"><ExtName ext={t.ext} size={13} /></b> : !t.me && maskedIn(sid, t.name) ? <b className="vc-vtile-name vc-blocked-name">{BLOCKED_NAME}<BlockedMark size={12} /></b> : <b className="vc-vtile-name"><NameText u={personIn(sid, t.name)} fallback={t.name} />{t.me ? ' (you)' : ''}</b>);
  const states = (t, cam, n = 15) => <span className="vc-vtile-state">{cam && <CamIcon size={n} />}{t.deafened ? <HeadphoneOff size={n} /> : t.muted ? <MicOff size={n} /> : null}{liveNames.has(low(t.name)) && <LiveTag />}</span>;
  const userTile = t => {
    const cam = cameras.get(low(t.name));
    const go = () => setSpot(`u:${low(t.name)}`);
    return (
      <div key={t.name} className={`vc-vtile vc-person${cam ? ' vc-video vc-vlvl' : ''}${flash && flash.by === t.name ? ' sb-flash' : ''}`} data-vlevel={cam && v ? levelKey(t.name) : undefined}
        role="button" tabIndex={0} onClick={go} onKeyDown={keyed(go)} title="Click to make them big">
        {flash && flash.by === t.name && <span className="vc-vtile-sound" key={flash.at}><AudioLines size={12} /><span>{flash.name}</span></span>}
        {cam ? <Vid stream={cam.stream} muted={!!cam.mine} /> : <span className="vc-vlvl-av vc-vlvl" data-vlevel={v ? levelKey(t.name) : undefined}>{face(t, compact ? 48 : 72)}</span>}
        {nameTag(t)}
        {states(t, cam)}
        {v && !t.me && (
          <label className="vc-vtile-vol" title={`${t.ext ? t.ext.name : maskedIn(sid, t.name) ? BLOCKED_NAME : t.name}'s volume`} onClick={ev => ev.stopPropagation()} onKeyDown={ev => ev.stopPropagation()}>
            <Volume2 size={13} />
            <input type="range" min={0} max={200} value={vols[t.name] ?? 100} onChange={ev => setPrefs({ volumes: { ...vols, [t.name]: Number(ev.target.value) } })} />
          </label>
        )}
      </div>
    );
  };

  // the big one on top: a screen share (with its bar) or a person (their camera, or just them)
  const back = () => setSpot(null);
  let big = null;
  if (spotStream) {
    const f = spotStream;
    big = (
      <div className="vc-stage-focus" onClick={back} title="Click to go back to everyone">
        {f.stream ? <Vid stream={f.stream} muted /> : <span className="vc-stream-wait">Connecting to stream...</span>}
        <div className="vc-stage-bar" onClick={ev => ev.stopPropagation()}>
          <span className="vc-stage-title"><MonitorPlay size={15} /> <b>{nameOf(f)}</b>{f.label && <small className="vc-stream-label">{f.label}</small>}</span>
          <StreamViewers sid={sid} watchers={f.watchers} mine={f.mine} names={f.mine} />
          <span className="grow" />
          {!f.mine && <button type="button" className={`vc-stage-btn${f.quiet ? ' on' : ''}`} title={f.quiet ? 'Unmute stream' : 'Mute stream (keeps watching)'} onClick={() => muteStream(f.userId)}>{f.quiet ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>}
          <button type="button" className="vc-stage-btn" title={isFull ? 'Exit fullscreen' : 'Fullscreen'} onClick={fullscreen}>{isFull ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
          <button type="button" className="vc-stage-btn stop" title={f.mine ? 'Hide preview' : 'Stop watching'} onClick={() => stop(f)}><X size={16} /> {f.mine ? 'Hide preview' : 'Stop watching'}</button>
        </div>
      </div>
    );
  } else if (spotUser) {
    const t = spotUser, cam = cameras.get(low(t.name));
    big = (
      <div className={`vc-stage-focus vc-stage-person${cam ? ' vc-vlvl' : ''}`} data-vlevel={cam && v ? levelKey(t.name) : undefined} onClick={back} title="Click to go back to everyone">
        {cam ? <Vid stream={cam.stream} muted={!!cam.mine} /> : <span className="vc-vlvl-av vc-vlvl" data-vlevel={v ? levelKey(t.name) : undefined}>{face(t, compact ? 96 : 140)}</span>}
        {nameTag(t)}
        {states(t, cam, 18)}
      </div>
    );
  }
  const rest = [
    ...entries.filter(e => !(spotStream && e.userId === spotStream.userId)).map(streamTile),
    ...tiles.filter(t => t !== spotUser).map(userTile),
  ];

  return (
    <div ref={stageRef} className={`vc-stage${big ? ' has-focus' : ''}${compact ? ' compact' : ''}`}>
      {big}
      <div className="vc-vtiles">
        {rest}
        {!tiles.length && !entries.length && <div className="vc-vempty"><Volume2 size={40} /><b>No one's here yet</b><span>Hop in - people see you in the channel list.</span></div>}
      </div>
    </div>
  );
}

// the main area of a voice channel: the stage + your controls
export function VoiceView({ channel, sid }) {
  if (channel.config?.stage) return <StageView channel={channel} sid={sid} />;
  return <PlainVoiceView channel={channel} sid={sid} />;
}
function PlainVoiceView({ channel, sid }) {
  const room = roomOf(channel.cid);
  const v = useChat(s => (s.voice?.room === room ? s.voice : null));
  const mayConnect = useCanIn(sid, channel.cid, 'connect'); // (Connect denied here: the Join button says so)
  const mayStream = useVoiceCan('stream');
  const others = useChat(s => s.voiceStates[channel.cid]);
  const [startShare, picker] = useScreenShare(v);
  const flags = name => (others || []).find(o => String(o.username).toLowerCase() === String(name).toLowerCase());
  // (people bridged in from Discord who have nothing to say yet aren't in the call's list: they come from the channel's voice state)
  const inCall = v ? v.users.map(u => ({ name: u.name, ext: u.ext || extOf(flags(u.name)), muted: u.id === v.myId ? !!v.muted : !!flags(u.name)?.muted, deafened: u.id === v.myId ? !!v.deafened : !!flags(u.name)?.deafened, speaking: u.id === v.myId ? v.speaking : u.speaking, me: u.id === v.myId })) : [];
  const waiting = (others || []).filter(u => extOf(u) && !inCall.some(t => String(t.name).toLowerCase() === String(u.username).toLowerCase()));
  const tiles = dedupeTiles(v ? [...inCall, ...waiting.map(u => ({ name: u.username, ext: extOf(u), muted: u.muted, deafened: u.deafened }))]
    : (others || []).map(u => ({ name: u.username, ext: extOf(u), muted: u.muted, deafened: u.deafened })));
  // nobody here and you're not in it: the channel's name and one big Join button in the middle (Fluxer-style)
  if (!v && !tiles.length) {
    return (
      <div className="vc-voiceview vc-vlobby">
        <span className="vc-vlobby-ico"><Volume2 size={28} /></span>
        <b>{channel.name}</b>
        <span>No one's here yet. People see you in the channel list once you join.</span>
        <button type="button" className="btn btn-primary vc-vjoin" disabled={!mayConnect} title={mayConnect ? undefined : VOICE_DENIED.connect} onClick={() => joinVoice(room, { kind: 'channel', sid, cid: channel.cid })}>{mayConnect ? 'Join voice channel' : "You can't join this channel"}</button>
      </div>
    );
  }
  return (
    <div className="vc-voiceview">
      <CallStage v={v} tiles={tiles} sid={sid} room={room} />
      <div className="vc-vview-foot">
        {v ? (
          <>
            <MicBtn v={v} big />
            <DeafenBtn v={v} big />
            <CameraBtn v={v} big />
            <button type="button" className={`vc-vbig${v.screen ? ' on' : ''}`} title={v.screen ? 'Stop sharing screen' : mayStream ? 'Share screen' : VOICE_DENIED.stream} disabled={!v.screen && !mayStream} onClick={startShare}>{v.screen ? <MonitorUp size={20} /> : <MonitorOff size={20} />}</button>
            <button type="button" className="vc-vbig hang" title="Disconnect" onClick={() => leaveVoice()}><PhoneOff size={20} /></button>
          </>
        ) : (
          <button type="button" className="btn btn-primary vc-vjoin" disabled={!mayConnect} title={mayConnect ? undefined : VOICE_DENIED.connect} onClick={() => joinVoice(room, { kind: 'channel', sid, cid: channel.cid })}><Volume2 size={16} /> {mayConnect ? 'Join voice channel' : "Can't join"}</button>
        )}
      </div>
      {picker}
    </div>
  );
}

// top of a DM: start a call / join the one going on / who's in it
export function DmCallBar({ username }) {
  useChat(s => s.people);
  const call = useChat(s => s.dmCalls[String(username).toLowerCase()]);
  const v = useChat(s => s.voice);
  const inIt = v && call && v.room === call.room;
  const [startShare, picker] = useScreenShare(inIt ? v : null);
  if (!call) return null;
  const showStage = inIt && (v.streams?.length || v.remoteVideo?.length || v.camera || v.screen);
  const tiles = inIt ? dedupeTiles(v.users.map(u => ({ name: u.name, muted: u.muted, deafened: u.deafened, speaking: u.id === v.myId ? v.speaking : u.speaking, me: u.id === v.myId }))) : [];
  return (
    <>
      <div className={`vc-dmcall${inIt ? ' in' : ''}`}>
        <div className="vc-dmcall-people">
          {call.users.filter((u, i, a) => a.findIndex(x => String(x.username).toLowerCase() === String(u.username).toLowerCase()) === i).map(u => {
            return <span key={u.username} className="vc-dmcall-av vc-vlvl" data-vlevel={inIt ? levelKey(u.username) : undefined} title={displayNameOf(u.username) || u.username}><Avatar user={{ username: u.username, pfp: pfpOf(u.username) }} size={44} />{u.muted && <MicOff size={12} />}</span>;
          })}
        </div>
        <span className="vc-dmcall-txt">{inIt ? (call.users.length > 1 ? 'In a call' : `Calling ${username}...`) : `${username} is in a call with you`}</span>
        {inIt && (
          <span className="vc-dmcall-ctl">
            <MicBtn v={v} />
            <CameraBtn v={v} />
            <button type="button" className={`vc-vbtn${v.screen ? ' on' : ''}`} title={v.screen ? 'Stop sharing screen' : 'Share screen'} onClick={startShare}>{v.screen ? <MonitorUp size={17} /> : <MonitorOff size={17} />}</button>
          </span>
        )}
        {inIt
          ? <button type="button" className="btn btn-danger-solid btn-sm" onClick={() => leaveVoice()}><PhoneOff size={14} /> Hang up</button>
          : <button type="button" className="btn btn-primary btn-sm" onClick={() => joinVoice(call.room, { kind: 'call', with: username })}><Phone size={14} /> Join call</button>}
      </div>
      {showStage && <CallStage v={v} tiles={tiles} compact room={v?.room} />}
      {picker}
    </>
  );
}
export function DmCallButton({ username }) {
  const call = useChat(s => s.dmCalls[String(username).toLowerCase()]);
  const v = useChat(s => s.voice);
  if (username === 'System') return null;
  return (
    <button type="button" className="vc-ico-btn" title={call ? 'Join the call' : `Call ${username}`} disabled={!!(call && v?.room === call.room)}
      onClick={() => (call ? joinVoice(call.room, { kind: 'call', with: username }) : callDm(username))}><Phone size={18} /></button>
  );
}

// a call ringing me (top of the window)
export function IncomingCalls() {
  useChat(s => s.people);
  const list = useChat(s => s.incoming);
  const ringIds = list.map(c => c.callId).join('|');
  useEffect(() => { syncRing(ringIds ? ringIds.split('|') : []); return () => syncRing([]); }, [ringIds]);
  if (!list.length) return null;
  return (
    <div className="vc-incoming-wrap">
      {list.map(c => {
        const m = /^bf_(c[0-9a-f]{10})$/.exec(c.room);
        let where = null;
        if (m) for (const d of Object.values(getState().detail)) { const ch = d?.channels.find(x => x.cid === m[1]); if (ch) where = `${ch.name} in ${d.server.name}`; }
        return (
          <div key={c.callId} className="vc-incoming">
            <span className="vc-incoming-av"><Avatar user={{ username: c.from, pfp: pfpOf(c.from) }} size={46} /></span>
            <div className="vc-incoming-txt">
              <b>{c.from}</b>
              <span>{m ? `wants you in ${where || 'a voice channel'}` : 'is calling you'}</span>
            </div>
            <button type="button" className="vc-incoming-btn no" title="Decline" onClick={() => answer(c, false)}><PhoneOff size={18} /></button>
            <button type="button" className="vc-incoming-btn yes" title="Answer" onClick={() => answer(c, true)}><Phone size={18} /></button>
          </div>
        );
      })}
    </div>
  );
}

// ── a stage channel (ember-server PROTOCOL §6.12): the speakers up top on coloured cards, the audience below, hands up ──
const STAGE_COLORS = ['#cfe0ff', '#5d82f2', '#f2728f', '#f6e1b0', '#9fdcc4', '#c9b6f4', '#f4b98c', '#8fd0ee', '#e7a6d8', '#b8d98a'];
const stageColor = name => { let h = 0; for (const ch of String(name).toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) | 0; return STAGE_COLORS[Math.abs(h) % STAGE_COLORS.length]; };
const lightBg = c => { const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return r * 0.299 + g * 0.587 + b * 0.114 > 160; };
export function StageView({ channel, sid }) {
  const room = roomOf(channel.cid);
  useVoiceFaces(sid);
  useChat(s => s.blocks); useChat(s => s.hidden);
  useChat(s => s.voicePrefs);
  const v = useChat(s => (s.voice?.room === room ? s.voice : null));
  const list = useChat(s => s.voiceStates[channel.cid]) || [];
  const stage = useChat(s => s.voiceStages?.[channel.cid]) || {};
  const mod = useCanIn(sid, channel.cid, 'manage_channel');
  const mayConnect = useCanIn(sid, channel.cid, 'connect');
  const [audOpen, setAudOpen] = useState(true);
  const [handsOpen, setHandsOpen] = useState(false);
  const [topic, setTopic] = useState(null); // null = not editing
  const myName = v ? (v.users.find(u => u.id === v.myId)?.name || getState().me?.username) : null;
  const isMe = u => !!myName && String(u.username).toLowerCase() === String(myName).toLowerCase();
  const speakers = list.filter(u => u.speaker), audience = list.filter(u => !u.speaker);
  const hands = audience.filter(u => u.hand).sort((a, b) => a.hand - b.hand);
  const join = () => joinVoice(room, { kind: 'channel', sid, cid: channel.cid, stage: true });
  const userKey = u => u.id || u.username;
  const nameOf = u => (extOf(u) ? <ExtName ext={extOf(u)} size={12} /> : !isMe(u) && maskedIn(sid, u.username) ? <>{BLOCKED_NAME}</> : <NameText u={personIn(sid, u.username)} fallback={u.username} />);
  const face = (u, size) => <Avatar user={extOf(u) ? extFace(extOf(u)) : isMe(u) ? { username: u.username, pfp: pfpOf(u.username, sid) } : faceIn(sid, u.username)} size={size} />;
  const saveTopic = () => { setStageTopic(topic); setTopic(null); };
  const music = stageMusicOn();
  useEffect(() => { if (v) stageSync(); }, [channel.config?.stage_music]); // eslint-disable-line react-hooks/exhaustive-deps -- (new wait music: play that one)

  const speakerCard = u => {
    const bg = stageColor(u.username), light = lightBg(bg);
    return (
      <div key={userKey(u)} className={`st-card${light ? ' light' : ''}`} style={{ '--st-bg': bg }}>
        <span className="st-card-av vc-vlvl" data-vlevel={v ? levelKey(u.username) : undefined}>{face(u, 76)}</span>
        <span className="st-card-name">{nameOf(u)}{isMe(u) ? ' (you)' : ''}</span>
        {(u.muted || u.deafened) && <span className="st-card-state" title={u.deafened ? 'Deafened' : 'Muted'}>{u.deafened ? <HeadphoneOff size={15} /> : <MicOff size={15} />}</span>}
        {v && mod && !isMe(u) && !extOf(u) && <button type="button" className="st-card-act" title="Move to the audience" onClick={() => moveToAudience(u.id || u.username)}><ArrowDownToLine size={15} /></button>}
      </div>
    );
  };
  const audienceTile = u => (
    <div key={userKey(u)} className={`st-aud${u.invited ? ' invited' : ''}`}>
      <span className="st-aud-av">{face(u, 52)}{u.hand && <span className="st-hand" title="Hand raised"><Hand size={13} /></span>}</span>
      <span className="st-aud-name">{nameOf(u)}</span>
      {u.invited && <small className="st-aud-tag">Invited</small>}
      {v && mod && !isMe(u) && !extOf(u) && !u.invited && <button type="button" className="st-aud-act" title="Invite to speak" onClick={() => inviteToStage(u.id || u.username)}><MicVocal size={14} /></button>}
    </div>
  );

  // nobody here and you're not in it: the lobby
  if (!v && !list.length) {
    return (
      <div className="vc-voiceview vc-vlobby st-view">
        <span className="vc-vlobby-ico"><Podcast size={28} /></span>
        <b>{channel.name}</b>
        <span>A stage: speakers talk, everyone else listens and can raise a hand to speak.</span>
        <button type="button" className="btn btn-primary vc-vjoin" disabled={!mayConnect} title={mayConnect ? undefined : VOICE_DENIED.connect} onClick={join}>{mayConnect ? 'Join stage' : "You can't join this stage"}</button>
      </div>
    );
  }
  return (
    <div className="vc-voiceview st-view">
      <div className="st-scroll">
        <div className="st-head">
          <span className="st-head-line"><Podcast size={16} /><b>{channel.name}</b><i className="st-dot" /><Mic size={13} /> {speakers.length} speaking<i className="st-dot" /><Users size={13} /> {audience.length} in audience</span>
          {topic != null ? (
            <form className="st-topic-edit" onSubmit={e => { e.preventDefault(); saveTopic(); }}>
              <input className="form-input" autoFocus maxLength={120} placeholder="What is the stage about?" value={topic} onChange={e => setTopic(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setTopic(null); }} />
              <button type="submit" className="btn btn-primary btn-sm"><Check size={14} /> Save</button>
            </form>
          ) : stage.topic ? (
            <h2 className="st-topic">{stage.topic}{v && mod && <button type="button" className="st-topic-pen" title="Change the topic" onClick={() => setTopic(stage.topic)}><Pencil size={14} /></button>}</h2>
          ) : v && mod ? <button type="button" className="st-topic-add" onClick={() => setTopic('')}><Pencil size={14} /> Add a topic</button> : null}
          <small className="st-count"><Users size={12} /> {list.length} {list.length === 1 ? 'person' : 'people'} ({speakers.length} speaking)</small>
        </div>

        {v?.stageInvited && (
          <div className="st-invite">
            <MicVocal size={18} />
            <span><b>You've been invited to speak</b><small>Everyone in the stage will hear you.</small></span>
            <button type="button" className="btn btn-primary btn-sm" onClick={goOnStage}>Join the stage</button>
            <button type="button" className="btn btn-sm" onClick={declineStage}>Not now</button>
          </div>
        )}

        {speakers.length ? <div className="st-cards">{speakers.map(speakerCard)}</div> : (
          <div className="st-waiting">
            <span className="st-waiting-ico"><Music size={26} /></span>
            <b>Waiting for the stage to start</b>
            <span>{v ? (music ? 'Enjoy the music while you wait.' : 'The wait music is off.') : 'Nobody is on the stage yet.'}{v && mod ? ' You can go up yourself with the microphone button.' : ''}</span>
          </div>
        )}

        <div className="st-aud-head" role="button" tabIndex={0} onClick={() => setAudOpen(o => !o)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAudOpen(o => !o); } }}>
          <Users size={15} /><b>Audience — {audience.length}</b><span className="grow" /><span className={`st-chev${audOpen ? ' open' : ''}`}>›</span>
        </div>
        {audOpen && (audience.length ? <div className="st-auds">{audience.map(audienceTile)}</div> : <div className="st-aud-empty">Nobody in the audience yet.</div>)}
      </div>

      {handsOpen && v && mod && (
        <div className="st-hands">
          <div className="st-hands-head"><Hand size={15} /><b>Raised hands — {hands.length}</b><span className="grow" /><button type="button" className="st-x" title="Close" onClick={() => setHandsOpen(false)}><X size={15} /></button></div>
          {hands.length ? hands.map(u => (
            <div key={userKey(u)} className="st-hands-row">
              {face(u, 28)}<span className="st-hands-name">{nameOf(u)}</span>
              {isMe(u) ? <button type="button" className="btn btn-primary btn-sm" onClick={goOnStage}>Go up</button> : <button type="button" className="btn btn-primary btn-sm" onClick={() => inviteToStage(u.id || u.username)}>Invite to speak</button>}
            </div>
          )) : <div className="st-aud-empty">No hands up right now.</div>}
        </div>
      )}

      <div className="vc-vview-foot st-foot">
        {v ? (
          <>
            {v.stageSpeaker ? <MicBtn v={v} big /> : (
              <button type="button" className={`vc-vbig st-music${music ? ' on' : ''}`} title={music ? 'Turn the wait music off' : 'Turn the wait music on'} onClick={() => setStageMusic(!music)}><Music size={20} /></button>
            )}
            {!v.stageSpeaker && <button type="button" className={`vc-vbig${v.stageHand ? ' on' : ''}`} title={v.stageHand ? 'Lower your hand' : 'Raise your hand to speak'} onClick={() => raiseHand(!v.stageHand)}><Hand size={20} /></button>}
            {!v.stageSpeaker && mod && <button type="button" className="vc-vbig" title="Go up on the stage" onClick={goOnStage}><MicVocal size={20} /></button>}
            {v.stageSpeaker && <button type="button" className="vc-vbig" title="Move yourself to the audience" onClick={leaveStage}><ArrowDownToLine size={20} /></button>}
            {mod && <button type="button" className={`vc-vbig st-hands-btn${handsOpen ? ' on' : ''}`} title="Raised hands" onClick={() => setHandsOpen(o => !o)}><ClipboardList size={20} />{hands.length > 0 && <span className="st-badge">{hands.length}</span>}</button>}
            <DeafenBtn v={v} big />
            <button type="button" className="vc-vbig hang" title="Leave the stage" onClick={() => leaveVoice()}><PhoneOff size={20} /></button>
          </>
        ) : (
          <button type="button" className="btn btn-primary vc-vjoin" disabled={!mayConnect} title={mayConnect ? undefined : VOICE_DENIED.connect} onClick={join}><Podcast size={16} /> {mayConnect ? 'Join stage' : "Can't join"}</button>
        )}
      </div>
    </div>
  );
}
