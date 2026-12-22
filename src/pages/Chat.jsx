import { PHONE_MAX } from '../chat/phoneMax.js';
import { clientUrl, routeHash } from '../chat/hosts.js';
import { StatusLink } from '../chat/StatusLink.jsx';
// Ember (/chat): servers + channels, DMs and group chats in one place, with presence.
import { ForwardDialog } from '../chat/MsgTools.jsx';
import { SidePanel } from '../chat/SidePanel.jsx';
import { useInboxCount } from '../chat/inboxCount.js';
import DiscoverPage, { DiscoverSidebar } from '../chat/DiscoverPage.jsx';

import { TooltipHost } from '../chat/Tooltip.jsx';
import { OcAbout, OcInvite, OcJoin } from '../chat/oc/OcDialogs.jsx';
import { EditPost, ForumCrumb, OcForum, PostMenuButton } from '../chat/oc/OcForum.jsx';
import { DynamicOffline, DynamicPage, DynamicStrip, showsPage } from '../chat/dynamic/DynamicChannel.jsx';
import { useDynamic } from '../chat/dynamic/state.js';
import { RoturAskHost } from '../chat/RoturSignIn.jsx';
import { CaptchaHost } from '../chat/Captcha.jsx';
import { isOc } from '../chat/instances.js';
import { MediaViewerHost } from '../chat/MediaViewer.jsx';
import { viewPicture, copyImage, downloadImage } from '../chat/mediaViewer.js';
import { VoicePanel, VoiceView, DmCallBar, DmCallButton, IncomingCalls } from '../chat/VoiceParts.jsx';
import { ChannelIcon } from '../chat/roles.jsx';
import { RoleShop } from '../chat/ChannelTypes.jsx';
import { openLinkChannel, lockedTextFor } from '../chat/channelTypes.js';
import { Starboard } from '../chat/Starboard.jsx';
import { GameChannel, GameChatStrip, GameOfflineNote } from '../chat/GameServer.jsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { initSheets } from '../chat/sheets.js';
import { Hash, Lock, Users, Menu, ChevronLeft, Search, X, AtSign, UsersRound, LogOut, Megaphone, PanelRight, ExternalLink, ShieldCheck, ShieldAlert, Bell, Ban, Flag, NotebookPen } from 'lucide-react';
import { reportDmUser } from '../chat/report.js';
import { api, getToken, cachedMe, apiFetch, isWebEmber } from '../api.js';
import { applyAccentColor } from '../theme.js';
import { jumpToMessage, loginAgain, retryNow, useBotPeer, isMobileDevice, cachedMessages, fullHandle } from '../chat/store.js';
import { BotTag } from '../chat/Bots.jsx';
import { useChat, init, open, go, readHash, keyOf, loadGroups, loadMembers, toast, errorText, getState, ask, unreadTotals, meFromHome, homeFrom, socialAccount } from '../chat/store.js';
import { dmTitle, tilde } from '../chat/social.js';
import SocialHome, { SocialSidebar, SocialDmHead } from '../chat/SocialHome.jsx';
import { Rail, ServerSidebar, HomeSidebar, MemberList, UserPanel, VoiceQuotaNote, OutdatedNote } from '../chat/Parts.jsx';
import { useConnLost } from '../chat/connLost.js';

import { MessageList, Composer } from '../chat/Messages.jsx';
import { ProfileCard, Avatar } from '../chat/Profile.jsx';
import { useProfiles, subtitle } from '../chat/profiles.jsx';
import { ImportServer } from '../chat/Bridge.jsx';
import { PlatformIcon } from '../chat/platforms.jsx';
import { CrashGuard } from '../chat/Crash.jsx';
import { EmojiInfoHost } from '../chat/EmojiInfo.jsx';
import { StickerInfoHost } from '../chat/StickerInfo.jsx';
import { ReactionPickerHost } from '../chat/Reactions.jsx';
import { ReactionsViewHost } from '../chat/ReactionsView.jsx';
import { QuoteMakerHost } from '../chat/QuoteMaker.jsx';
import { UpdatePopup } from '../chat/UpdatePopup.jsx';
import { MobileAppPromo } from '../chat/MobileAppPromo.jsx';
import { AppDownload, AppDownloadTip } from '../chat/AppDownload.jsx';
import { WhatsNew } from '../chat/WhatsNew.jsx';
import { E2eeGate } from '../chat/E2ee.jsx';
import RockEgg from '../chat/RockEgg.jsx';
import { PermissionPrompts } from '../chat/Permissions.jsx';
import { RadioHost } from '../chat/Radio.jsx';
import SettingsDialog from '../chat/SettingsDialog.jsx';
import { useDesktopMac } from '../components/tabs/chatSettings.js';
import { ServerSettings } from '../chat/ServerSettings.jsx';
import { ChannelSettings } from '../chat/ChannelSettings.jsx';
import { OverwritesEditor } from '../chat/OverwritesEditor.jsx';
import { channelBits, loadMyChannelPerms } from '../chat/channelPerms.js';
import { NameText, displayNameOf } from '../chat/displayNames.js';
import { ExportButton } from '../chat/Community.jsx';

import { isInst, instOf } from '../chat/ids.js';
import { E2eeHeadLock } from '../chat/E2eeMessage.jsx';
import { forgetIfEmpty, joinByAddress } from '../chat/instances.js';
import { CreateOnHomeserver } from '../chat/CreateOnHomeserver.jsx';
import { AddressInvite } from '../chat/AddressInvite.jsx';
import { takeInvite } from '../chat/addressInvites.js';
import { AddAccount } from '../chat/AddAccount.jsx';
// a left Ember server goes off the list (the server list is updated by the leave's own event, or in a moment)
const forgetLeft = sid => { const o = instOf(sid); setTimeout(() => forgetIfEmpty(o), 400); };


import { Discover, Invite, JoinInvite, ChannelEditor, NewDM, NewGroup, QuickSwitcher, AskHost, Dialog } from '../chat/Dialogs.jsx';
import { GiftPopup, GiftInventory } from '../chat/Gifts.jsx';
import { UploadDestHost } from '../chat/UploadDest.jsx';
import Home from '../chat/Home.jsx';
import { TestBotDialog } from '../chat/BotTest.jsx';
import { AddInstance } from '../chat/Instances.jsx';
import { InstanceGate, LockedScreen, SignInPrompt, SignedOutSidebar } from '../chat/Gate.jsx';
import { RetryIn } from '../chat/RetryIn.jsx';
import { SUPPORT_URL } from '../chat/gateText.jsx';
import { finishSignIn, finishHomeLogin, homeLoginText, SIGNIN_TEXT, publishSigninHint } from '../chat/session.js';
import { probeDefault, currentSession } from '../chat/homeserver.js';
import { parseLinkReturn, stripLinkReturn, loginErrorText } from '../chat/homeAdmin.js';
import { parsePaymentsReturn, stripPaymentsReturn } from '../chat/payments.js';
import { SetupWizard } from '../chat/Setup.jsx';
import { MenuHost } from '../chat/Menu.jsx';
import { openMenu, copy } from '../chat/menus.js';
import { InteractionModalHost } from '../chat/Commands.jsx';
import { stampOf } from '../chat/text.jsx';
import { pushSupported, browserSubscribed, enablePush, blockedHint } from '../push.js';
import { BootScreen } from '../chat/Boot.jsx';
import { applyDesign, clearDesign } from '../chat/design.js';
import '../chat/chat.css';
import '../chat/rounded.css';
import '../chat/modern.css';
import '../chat/panel.css';
import '../chat/inbox.css';
import '../chat/light.css';
import '../chat/bubbles.css';
import '../chat/theme-wall.css';
import { ThemeLinkHost } from '../chat/ThemeShare.jsx';
import '../chat/boot.css';
import '../chat/fluxer.css'; // (Fluxer-style pickers, mini profile, voice, audit log: last, so it wins)
import { MaskIcon } from '../chat/Alias.jsx';
import { aliasOf, shownName } from '../chat/aliases.js';
import { EMBER_ASSETS, desktopBridge, NOTIF_DISMISSED_COOKIE, notifDismissed } from '../compat.js';
import { DmFlagBanner, NookaraDmFlagBanner } from '../chat/FlagBadge.jsx';
import { initDrawerSwipe } from '../chat/drawerSwipe.js';
import { MembersView, useMembersOpen, closeMembers } from '../chat/MembersView.jsx';

function meFrom(d) {
  return { id: d.account.id != null ? String(d.account.id) : undefined, username: d.account.username, pfp: d.profile.pfp || null, color: d.profile.color || null, rank: d.account.rank, pro: !!d.account.pro };
}

// a server still connecting: its kept messages greyed behind the loader. Once it's connected and the real messages are in, this layer
// fills with color and fades away over them (no remount, no slide), so the switch is one smooth change
function WakeOverlay({ view, title, waking }) {
  const loaded = useChat(s => !!s.msgs[keyOf(view)]?.loaded);
  const [phase, setPhase] = useState(waking ? 'on' : 'gone');
  useEffect(() => { if (waking) setPhase('on'); }, [waking]);
  useEffect(() => {
    if (waking || phase !== 'on') return undefined;
    if (loaded) { setPhase('out'); return undefined; }
    const t = setTimeout(() => setPhase('out'), 5000); // (the messages are taking a while: don't hold the cover up)
    return () => clearTimeout(t);
  }, [waking, loaded, phase]);
  useEffect(() => {
    if (phase !== 'out') return undefined;
    const t = setTimeout(() => setPhase('gone'), 700);
    return () => clearTimeout(t);
  }, [phase]);
  if (phase === 'gone') return null;
  return (
    <div className={`vc-wake-overlay${phase === 'out' ? ' out' : ''}`} aria-hidden={phase === 'out' || undefined}>
      <KeptMessages view={view} title={title} />
      <div className="vc-convo-wait" role="status"><i className="vc-ring vc-gate-ring" aria-hidden="true" /><span>Establishing connection to chat server</span></div>
    </div>
  );
}
// a server still connecting: the messages kept from last time (msgCache.js), greyed and black and white behind the loader
function KeptMessages({ view, title }) {
  const [list, setList] = useState(null);
  useEffect(() => {
    let live = true;
    setList(null);
    cachedMessages(view).then(l => { if (live) setList(l && l.length ? l : null); }).catch(() => {});
    return () => { live = false; };
  }, [view.sid, view.cid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list) return null;
  return <div className="vc-frozen" aria-hidden="true"><MessageList view={view} title={title} frozen={list} onUser={() => {}} onReply={() => {}} canPost={false} canMod={false} /></div>;
}

// desktop app: the middle of its title bar says where you are (server / DM / group)
function DesktopTitle() {
  const view = useChat(s => s.view);
  const server = useChat(s => (view.sid ? s.detail[view.sid]?.server.name || s.servers.find(x => x.sid === view.sid)?.name : null));
  const srvIcon = useChat(s => (view.sid ? s.detail[view.sid]?.server.icon || s.servers.find(x => x.sid === view.sid)?.icon : null));
  const pfp = useChat(s => (view.kind === 'dm' && view.username !== 'System' ? s.people[view.username]?.pfp || s.dms.find(c => c.username === view.username)?.pfp : null));
  const group = useChat(s => (view.kind === 'group' ? s.groups.find(g => g.room === view.room)?.name : null));
  const text = view.kind === 'channel' || view.kind === 'server' ? server || ''
    : view.kind === 'dm' ? (view.username === 'System' ? 'Nookara' : displayNameOf(view.username) || view.username)
      : view.kind === 'group' ? group || 'Group chat'
        : view.kind === 'modmail' ? 'Nookara Moderator Chat'
          : view.kind === 'notes' ? 'Personal Notes'
          : view.kind === 'home' ? 'Home' : '';
  const raw = view.kind === 'channel' || view.kind === 'server' ? srvIcon : view.kind === 'dm' ? (view.username === 'System' ? `${EMBER_ASSETS}/logo-256.png?v=4` : pfp) : view.kind === 'modmail' ? `${EMBER_ASSETS}/logo-256.png?v=4` : null;
  const icon = raw ? new URL(raw, location.origin).href : '';
  useEffect(() => { desktopBridge()?.setTitle?.(text, icon); }, [text, icon]);
  return null;
}
// desktop app: Discord holds the RPC connection while it runs, so games' status can't reach Ember
function RpcWarning() {
  const s = useChat(st => st.rpcStatus);
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem('bf_rpc_warn') === '1'; } catch { return false; } });
  if (!s || !s.enabled || !s.discordRunning || hidden) return null;
  return (
    <div className="vc-rpc-warn" role="status">
      <b>Discord is running</b>
      <span>Ember can't pick up your game status from Discord RPC while Discord is open - games send it to Discord instead. Close Discord (from its tray icon too) and Ember takes over.</span>
      <button type="button" className="vc-ico-btn" title="Hide until Ember restarts" onClick={() => { setHidden(true); try { sessionStorage.setItem('bf_rpc_warn', '1'); } catch { /* fine */ } }}><X size={15} /></button>
    </div>
  );
}

// Browser push is separate per device and keeps working after the tab closes.
// Desktop Ember 1.5.1 already has its own interactive notifications.
function NotificationBanner() {
  const [show, setShow] = useState(false);
  const [desktopUpdate, setDesktopUpdate] = useState(false);
  const [desktop, setDesktop] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const macDesktop = useDesktopMac(); // the Mac app: say macOS, not Windows
  useEffect(() => {
    if (notifDismissed()) return;
    // no desktop pop-ups (2026-11-13): only a phone's browser is offered push; the desktop app and computers never ask
    if (desktopBridge()?.isDesktop || !isMobileDevice()) return;
    // Old desktop shells do not have Ember's notification bridge yet. Put
    // the update call-to-action in the chat app itself, not account settings.
    if (desktopBridge()?.isDesktop) {
      if (!desktopBridge().notify) { setDesktopUpdate(true); setShow(true); return; }
      if (!desktopBridge().notificationStatus) { setDesktopUpdate(true); setShow(true); return; }
      desktopBridge().notificationStatus().then(s => {
        setDesktop(true); setUnsupported(!s?.supported); setShow(!s?.enabled || !s?.supported);
      }).catch(() => { setDesktop(true); setShow(true); });
      return;
    }
    if (!pushSupported()) { setUnsupported(true); setShow(true); return; }
    if (Notification.permission === 'denied') { setBlocked(true); setShow(true); return; }
    browserSubscribed().then(on => setShow(!on)).catch(() => {});
  }, []);
  if (!show) return null;
  const turnOn = async () => {
    if (unsupported) { setError(desktop ? `Desktop notifications are not supported by this installation or are disabled by ${macDesktop ? 'macOS' : 'Windows'}.` : "This browser doesn't support background push notifications. Try a current Chrome, Edge, Firefox, or Safari browser."); return; }
    if (blocked) { setError(/Android/.test(navigator.userAgent) && matchMedia('(display-mode: standalone)').matches ? blockedHint() : 'Notifications are blocked in this browser. Allow notifications for ' + location.hostname + ' in your browser settings, then reload Ember.'); return; }
    setBusy(true); setError('');
    try {
      if (desktop) await desktopBridge().enableNotifications();
      else await enablePush();
      setShow(false);
    }
    catch (e) { setError(e.message || "Couldn't enable notifications."); }
    setBusy(false);
  };
  return (
    <div className="vc-notify-banner" role="status">
      <Bell size={18} />
      <span><b>{desktopUpdate ? 'Enable desktop notifications' : unsupported ? 'Notifications unavailable' : blocked ? 'Notifications are blocked' : desktop ? 'Enable desktop notifications' : 'Turn on notifications?'}</b> {desktopUpdate ? 'Update Ember, then restart it to receive DMs and incoming-call actions.' : unsupported ? (desktop ? `Enable ${macDesktop ? 'macOS' : 'Windows'} notifications for Ember, then restart the app.` : "This browser can't receive background push notifications.") : blocked ? (/Android/.test(navigator.userAgent) && matchMedia('(display-mode: standalone)').matches ? 'Turn them on in Settings > Apps > Ember > Notifications, then reopen Ember.' : 'Allow notifications for Nookara in your browser settings, then reload Ember.') : desktop ? 'Get DM reply boxes and incoming-call actions while Ember is inactive.' : 'Get DMs, calls and mentions even when Ember is closed.'}</span>
      {error && <small>{error}</small>}
      {!blocked && !unsupported && <button type="button" onClick={() => desktopUpdate ? desktopBridge()?.checkForUpdates?.() : turnOn()} disabled={busy}>{desktopUpdate ? 'Check for update' : busy ? 'Turning on…' : desktop ? 'Enable & test' : 'Turn on'}</button>}
      <button type="button" className="dismiss" title="Not now" onClick={() => { document.cookie = `${NOTIF_DISMISSED_COOKIE}=1; Max-Age=2592000; Path=/; SameSite=Lax`; setShow(false); }}><X size={15} /></button>
    </div>
  );
}
// Signed in to Nookara but this login can't sign messages: people on other servers can't verify them (chat/signing.js).
// Dismissing hides it for this browser session only.
function SigningBanner() {
  const state = useChat(s => s.signing?.state);
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem('ember_sign_banner_off') === '1'; } catch { return false; } });
  if (state !== 'no_scope' || hidden) return null;
  return (
    <div className="vc-sign-banner" role="status">
      <ShieldAlert size={16} />
      <span>Your messages aren't being signed. People on other servers can't verify they came from you.</span>
      <button type="button" onClick={loginAgain}>Sign in again to allow</button>
      <button type="button" className="dismiss" title="Dismiss for now" aria-label="Dismiss" onClick={() => { try { sessionStorage.setItem('ember_sign_banner_off', '1'); } catch { /* fine */ } setHidden(true); }}><X size={15} /></button>
    </div>
  );
}
// Ember is switched off for this account on that server (the server's own view is a notice, see Gate.jsx; this covers a channel opened anyway)
function RestrictedBar() {
  const note = useChat(s => { const v = s.view; const o = v.kind === 'channel' && v.sid && isInst(v.sid) ? instOf(v.sid) : null; return o ? s.instances.find(i => i.origin === o)?.restricted : null; });
  if (!note) return null;
  return <div className="vc-sign-banner" role="status"><Ban size={14} /><span>{note} Contact Nookara support if you think this is a mistake.</span><a className="vc-sign-link" href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">Nookara support</a></div>;
}
// a server hosted by Nookara whose paid time ran out is read-only for everyone until its owner buys more time
function ReadOnlyBar() {
  const ro = useChat(s => { const v = s.view; const o = v.kind === 'channel' && v.sid && isInst(v.sid) ? instOf(v.sid) : null; return !!(o && s.instances.find(i => i.origin === o)?.readOnly); });
  if (!ro) return null;
  return <div className="vc-sign-banner vc-reconnect-bar" role="status"><Lock size={14} /><span>This server is read-only for now - its owner needs to renew it.</span></div>;
}
// a server hosted inside Nookara itself (the old kind) is read-only now: where it went, and its owner's way out
function LegacyReadOnlyBar() {
  const view = useChat(s => s.view);
  const srv = useChat(s => (s.view.kind === 'channel' && s.view.sid && !isInst(s.view.sid) ? s.detail[s.view.sid]?.server : null));
  const [busy, setBusy] = useState('');
  if (!srv?.read_only) return null;
  const owner = srv.role === 'owner';
  const moved = srv.moved_to ? srv.moved_to.replace(/^https?:\/\//, '') : '';
  const open = () => dispatchEvent(new CustomEvent('vc-dialog', { detail: { kind: 'add-instance', url: srv.moved_to } }));
  async function keep() {
    setBusy('keep');
    try { await apiFetch(`/chat/servers/${view.sid}/export-to-account`, { method: 'POST' }); toast('Saved to your Nookara account - restore it from Create a server.', true); }
    catch (e) { toast(errorText(e.message)); }
    setBusy('');
  }
  return (
    <div className="vc-sign-banner vc-legacy-bar" role="status">
      <Lock size={14} />
      <span>{moved ? <>This server moved to <b>{moved}</b>. This copy is read-only.</> : <>Servers hosted inside Nookara are read-only now.{owner ? ' Move it to an Ember server to keep going.' : ''}</>}</span>
      {moved && <button type="button" onClick={open}>Open {moved}</button>}
      {owner && !moved && <button type="button" disabled={!!busy} onClick={keep}>{busy === 'keep' ? 'Saving...' : 'Save to my Nookara account'}</button>}
      {owner && !moved && <ExportButton sid={view.sid} />}
    </div>
  );
}
// the home socket has been down for a while: a popup while it reconnects by itself (it never signs you out for that)
function ReconnectPopup() {
  const lost = useConnLost();
  const connecting = useChat(s => s.conn === 'connecting');
  const connected = useChat(s => s.connected);
  const at = useChat(s => s.connRetryAt);
  if (!lost || !connected) return null;
  return (
    <div className="vc-upd vc-reconnect-pop" role="status" onClick={e => { if (innerWidth <= PHONE_MAX && !e.target.closest('a, button')) retryNow(); }}>
      <span className="vc-upd-ico"><i className="vc-gate-spin" /></span>
      <div className="vc-upd-txt"><b>Reconnecting to Nookara...</b><span>Messages may not send or arrive until it's back. <RetryIn at={at} busy={connecting} /></span></div>
      <div className="vc-upd-btns"><button type="button" className="btn btn-surface btn-sm" onClick={retryNow}>Retry now</button><StatusLink id="ember" className="btn btn-surface btn-sm" /></div>
    </div>
  );
}
// Browsers do not expose a real pause control for GIF decoding. Replace an
// inactive GIF with a PNG snapshot instead: it stays visible but cannot keep
// decoding/animating in the background.  Some third-party hosts do not permit
// canvas snapshots (CORS); those are left alone rather than made invisible.
function GifPauseGate() {
  useEffect(() => {
    let desktopFocused = true;
    const gif = img => /\.gif(?:[?#]|$)/i.test(img.dataset.vcGifSrc || img.currentSrc || img.src || '') || img.closest('.vc-att.gif, .vc-gif-tile') || img.classList.contains('vc-gif-image');
    const snapshot = img => {
      const w = img.naturalWidth, h = img.naturalHeight;
      if (!w || !h) return '';
      try {
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        return canvas.toDataURL('image/png');
      } catch { return ''; }
    };
    const setStill = (img, original, still) => {
      if (!still || !img.isConnected || img.dataset.vcGifSrc) return;
      img.dataset.vcGifSrc = original;
      img.src = still;
      img.classList.add('vc-gif-paused');
    };
    const freezeImage = img => {
      if (img.dataset.vcGifSrc || img.dataset.vcGifPending || !gif(img)) return;
      const original = img.currentSrc || img.src;
      const still = snapshot(img);
      if (still) { setStill(img, original, still); return; }
      // The displayed image was loaded in no-CORS mode, which makes its canvas
      // unreadable even when its host does support CORS. Load a temporary CORS
      // copy for the snapshot without risking the visible image.
      img.dataset.vcGifPending = '1';
      const copy = new Image();
      copy.crossOrigin = 'anonymous';
      copy.onload = () => {
        delete img.dataset.vcGifPending;
        if (inactive()) setStill(img, original, snapshot(copy));
      };
      copy.onerror = () => { delete img.dataset.vcGifPending; };
      copy.src = original;
    };
    const freeze = root => root.querySelectorAll?.('img').forEach(freezeImage);
    const resume = () => {
      document.querySelectorAll('img[data-vc-gif-src]').forEach(img => { img.src = img.dataset.vcGifSrc; delete img.dataset.vcGifSrc; img.classList.remove('vc-gif-paused'); });
      document.querySelectorAll('img[data-vc-gif-pending]').forEach(img => { delete img.dataset.vcGifPending; });
    };
    const inactive = () => document.visibilityState !== 'visible' || (desktopBridge()?.isDesktop ? !desktopFocused : !document.hasFocus());
    const sync = () => { if (inactive()) freeze(document); else resume(); };
    const observer = new MutationObserver(list => { if (inactive()) list.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches?.('img')) freeze(n.parentElement || document); else freeze(n); } })); });
    observer.observe(document.body, { childList: true, subtree: true });
    const off = desktopBridge()?.onWindowFocus?.(v => { desktopFocused = v; sync(); });
    document.addEventListener('visibilitychange', sync); window.addEventListener('blur', sync); window.addEventListener('focus', sync); sync();
    return () => { observer.disconnect(); off?.(); document.removeEventListener('visibilitychange', sync); window.removeEventListener('blur', sync); window.removeEventListener('focus', sync); resume(); };
  }, []);
  return null;
}
// a crash anywhere in Ember shows the crash screen (reload / report) instead of a blank page
export default function Chat() {
  useLayoutEffect(() => { applyDesign(); return clearDesign; }, []); // rounded / square (chat/design.js)
  // Ember's own tab title + icon, always (Ikelene 2026-12-08: it kept turning into Nookara's): never put back on the way out,
  // and anything that swaps the icon for another (the host page, an extension) gets Ember's put straight back
  useEffect(() => { document.title = 'Ember'; return keepEmberIcon(); }, []);
  return <CrashGuard><ChatPage /></CrashGuard>;
}
// the tab icon with what's waiting on it: a white dot for unread messages, a red one with the count when you're pinged
let faceImg = null;
const EMBER_ICON = `${EMBER_ASSETS}/favicon-circle-64.png?v=4`;
let tabIcon = EMBER_ICON; // what the tab shows now: Ember's icon, or Ember's icon with the unread dot / count drawn on it
// one <link rel=icon> (png, so a browser never skips it for a type it doesn't match), pointing at tabIcon; any other icon link goes
function setTabIcon(href = tabIcon) {
  tabIcon = href;
  const links = [...document.querySelectorAll('link[rel~="icon"]')];
  let link = links.shift();
  links.forEach(l => l.remove());
  if (!link) { link = document.createElement('link'); document.head.appendChild(link); }
  if (link.rel !== 'icon') link.rel = 'icon';
  if (link.type !== 'image/png') link.type = 'image/png';
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
}
function keepEmberIcon() {
  setTabIcon();
  const watch = new MutationObserver(() => { const l = document.querySelectorAll('link[rel~="icon"]'); if (l.length !== 1 || l[0].getAttribute('href') !== tabIcon || l[0].type !== 'image/png') setTabIcon(); });
  watch.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'rel', 'type'] });
  return () => watch.disconnect();
}
function drawTabIcon(count, pings) {
  if (!count && !pings) { setTabIcon(EMBER_ICON); return; }
  const paint = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.drawImage(faceImg, 0, 0, 64, 64);
    if (pings) {
      const text = pings > 99 ? '99+' : String(pings);
      const r = 17, w = Math.max(r * 2, text.length * 13 + 12), x = 64 - w, y = 64 - r * 2;
      g.fillStyle = '#f23f43';
      g.strokeStyle = '#1e1f22';
      g.lineWidth = 4;
      g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, r * 2 - 4, r - 2); g.fill(); g.stroke();
      g.fillStyle = '#fff';
      g.font = `bold ${text.length > 2 ? 18 : 24}px system-ui, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, x + w / 2, y + r + 1);
    } else {
      g.fillStyle = '#fff';
      g.strokeStyle = '#1e1f22';
      g.lineWidth = 4;
      g.beginPath(); g.arc(50, 50, 11, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    try { setTabIcon(c.toDataURL('image/png')); } catch { /* fine */ }
  };
  if (faceImg?.complete && faceImg.naturalWidth) { paint(); return; }
  if (!faceImg) { faceImg = new Image(); faceImg.src = EMBER_ICON; }
  faceImg.addEventListener('load', () => { const t = drawTabIcon.want; if (t) drawTabIcon(t[0], t[1]); }, { once: true });
}
function useTabBadge() {
  const totals = useChat(s => { const t = unreadTotals(s); return `${t.count}|${t.pings}`; });
  const [count, pings] = totals.split('|').map(Number);
  useEffect(() => { drawTabIcon.want = [count, pings]; drawTabIcon(count, pings); }, [count, pings]);
  return count;
}
// the phone layout's menu / back button (opens the server rail + channel list): what's waiting behind it. DMs + mentions as a
// red count (99+ at most), only plain unread channels as a dot; muted servers / channels don't count (unreadTotals). It follows
// the store, so it changes as messages come in and clears as they're read; the conversation on screen is already marked read.
function DrawerBadge() {
  const totals = useChat(s => { const t = unreadTotals(s); return `${t.count}|${t.pings}`; });
  const [count, pings] = totals.split('|').map(Number);
  if (pings > 0) return <span className="vc-drawer-badge" aria-label={`${pings} unread mention${pings === 1 ? '' : 's'} or message${pings === 1 ? '' : 's'}`}>{pings > 99 ? '99+' : pings}</span>;
  if (count > 0) return <span className="vc-drawer-badge dot" aria-label="Unread messages" />;
  return null;
}
function ChatPage() {
  const [ready, setReady] = useState(false);
  const view = useChat(s => s.view);
  const error = useChat(s => s.error);
  const [dialog, setDialog] = useState(null); // { kind, ... }
  const [discover, setDiscover] = useState(false); // the full-page Discovery (DiscoverPage.jsx) instead of the conversation
  const [discoverTab, setDiscoverTab] = useState('servers'); // its section (Servers / Bots), picked in the sidebar or under its header
  const [showMembers, setShowMembers] = useState(() => { try { return innerWidth >= 1100 && localStorage.getItem('nookara_chat_members') !== '0'; } catch { return innerWidth >= 1100; } });
  const [drawer, setDrawer] = useState(false);
  useEffect(() => initSheets(), []); // phones: pop-ups and menus open as bottom sheets
  // phones: the menu drawer is a history entry, so the browser / Android back button closes it, and going back from a chat shows the chat list again
  const openDrawer = () => { if (innerWidth <= PHONE_MAX && !history.state?.vcDrawer) history.pushState({ vcDrawer: 1 }, '', location.href); setDrawer(true); };
  const closing = useRef(0); // (a swipe and the Android app's own gesture can both close it: only one history.back)
  const closeDrawer = () => { if (history.state?.vcDrawer) { if (Date.now() - closing.current < 600) return; closing.current = Date.now(); history.back(); } else setDrawer(false); };
  const drawerRef = useRef(drawer); drawerRef.current = drawer;
  const drawerActs = useRef(null); drawerActs.current = { openDrawer, closeDrawer };
  // phones: swipe right anywhere on the conversation and the list comes out under your finger (chat/drawerSwipe.js)
  useEffect(() => initDrawerSwipe({ isOpen: () => drawerRef.current, open: () => drawerActs.current.openDrawer(), close: () => drawerActs.current.closeDrawer() }), []);
  useEffect(() => {
    const sync = () => setDrawer(!!history.state?.vcDrawer && innerWidth <= PHONE_MAX);
    const onResize = () => { if (innerWidth > PHONE_MAX) setDrawer(false); };
    addEventListener('popstate', sync); addEventListener('resize', onResize);
    return () => { removeEventListener('popstate', sync); removeEventListener('resize', onResize); };
  }, []);
  // phones: when the keyboard opens the browser may pan the page up and hide the header / menus; keep the app glued to the visible area
  useEffect(() => {
    const vv = window.visualViewport; const root = document.documentElement;
    if (!vv) return undefined;
    const fit = () => {
      if (vv.scale > 1.01) { root.style.removeProperty('--vc-vh'); return; }
      root.style.setProperty('--vc-vh', `${Math.round(vv.height)}px`);
      if (window.scrollY || vv.offsetTop) window.scrollTo(0, 0);
    };
    fit(); vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); root.style.removeProperty('--vc-vh'); };
  }, []);
  const [replyTo, setReplyTo] = useState(null);
  useEffect(() => { const f = () => setShowMembers(true); addEventListener('vc-open-pins', f); addEventListener('vc-panel-tab', f); return () => { removeEventListener('vc-open-pins', f); removeEventListener('vc-panel-tab', f); }; }, []);
  const staff = useChat(s => s.staff); // Nookara staff: Moderator chat button in DMs
  const { openMini, ui: profileUI } = useProfiles();

  const signin = useRef(null), homeSignin = useRef(null), linkBack = useRef(null), payBack = useRef(null);
  useEffect(() => {
    document.title = 'Ember';
    document.documentElement.classList.add('vc-page');
    const web = isWebEmber(); // in a browser Ember works without a Nookara sign-in; the desktop / Android apps always have one
    (async () => {
      // back from linking a login to the account after a full-page trip (?linked= / ?link_error=, the pop-up was blocked)
      linkBack.current = parseLinkReturn(location.search);
      if (linkBack.current) history.replaceState(history.state, '', stripLinkReturn(location.href));
      // back from Nookara's page for linking a Nookara account for payments (?payments_linked=1 | 0)
      payBack.current = parsePaymentsReturn(location.search);
      if (payBack.current) history.replaceState(history.state, '', stripPaymentsReturn(location.href));
      if (web) { probeDefault(); homeSignin.current = await finishHomeLogin(); } // (does nookara.cc speak v2 yet? | back from a homeserver's login page, #/auth/callback)
      signin.current = await finishSignIn(); // back from Nookara's approve-this-app screen (#/signin?code=...)
      if (!getToken()) {
        if (!web) { location.href = '/login'; return; }
        // no Nookara sign-in: a v2 homeserver session runs the app (my account, friends and DMs are on that homeserver)
        const hs = currentSession(), home = homeFrom(hs);
        if (home) init(meFromHome(hs.account), home); else { publishSigninHint(); init(null); }
        setReady(true);
        return;
      }
      const cached = cachedMe();
      if (web && cached?.account?.username) try { localStorage.setItem('ember_user', cached.account.username); } catch { /* fine */ } // (the per-account storage keys follow it)
      if (cached) { applyAccentColor(cached.profile?.color); init(meFrom(cached)); setReady(true); }
      api.getMe().then(d => {
        // signed in as someone else on Nookara's own sign-in page (same site): the per-account storage keys follow the new name,
        // and a page already running on the old one's (its servers' sessions) starts over
        const name = d?.account?.username;
        if (web && name && localStorage.getItem('ember_user') !== name) {
          const was = localStorage.getItem('ember_user');
          try { localStorage.setItem('ember_user', name); } catch { /* fine */ }
          if (was && getState().me) { location.reload(); return; }
        }
        applyAccentColor(d.profile?.color);
        if (!getState().me) { init(meFrom(d)); setReady(true); }
      }).catch(e => {
        if (web) { if (e.status !== 401 && !getState().me) { init({ username: localStorage.getItem('ember_user') || 'you' }); setReady(true); } return; } // (a 401 already dropped to signed-out mode)
        if (e.status === 401 || e.status === 403) location.href = '/login';
      });
    })();
    return () => document.documentElement.classList.remove('vc-page');
  }, []);
  // notes from the sign-in round trip
  useEffect(() => {
    if (!ready) return;
    const r = signin.current;
    if (r) { if (r.ok) toast('Signed in with Nookara.', true); else toast(SIGNIN_TEXT[r.error]); if (r.back?.add) setDialog({ kind: 'add-instance', url: r.back.add }); else if (r.back?.create) setDialog({ kind: 'create-server', tab: 'create' }); }
    const h = homeSignin.current;
    if (h) { if (h.ok) toast(`Signed in as ${tilde(h.session.account.handle)}.`, true); else toast(homeLoginText(h.error, '')); if (h.back?.add) setDialog({ kind: 'add-instance', url: h.back.add, invite: h.back.invite, server: h.back.server }); else if (h.back?.create) setDialog({ kind: 'create-server', tab: 'create' }); }
    const l = linkBack.current;
    if (l) { if (l.linked) toast('That sign-in is linked to your account.', true); else toast(loginErrorText(l.error)); setDialog({ kind: 'chat-settings', page: 'homeaccount' }); }
    const pb = payBack.current;
    if (pb) {
      toast(pb.linked ? 'Your Nookara account is linked for payments.' : 'Linking was cancelled. Nothing was shared.', pb.linked);
      if (pb.back?.sid) setDialog({ kind: 'settings', sid: pb.back.sid, tab: pb.back.tab || 'plan', keepUntil: Date.now() + 5000 }); else setDialog({ kind: 'chat-settings', page: 'homeaccount' });
    }
    try { if (sessionStorage.getItem('ember_notice')) { sessionStorage.removeItem('ember_notice'); toast('Your Nookara sign-in ended - sign in again to get your messages back.'); } } catch { /* fine */ }
  }, [ready]);

  // where to start: the address, or where you were last time
  useEffect(() => {
    if (!ready) return;
    const tb = /^#\/test-bot\/(\d{1,20})\/?$/.exec(routeHash()); // admin: /chat#/test-bot/<bot id> opens the test-install dialog
    if (tb) { setDialog({ kind: 'test-bot', id: tb[1] }); history.replaceState(null, '', clientUrl('#/home')); open({ kind: 'home' }); return; }
    // an invite kept across a sign-in (AddressInvite.jsx): signed in now, so join it
    const kept = takeInvite();
    if (kept && (getState().signedIn || getState().home)) { history.replaceState(null, '', clientUrl('#/home')); open({ kind: 'home' }); joinByAddress(kept); return; }
    let v = readHash();
    if (v.kind === 'invite') { setDialog({ kind: 'invite-join', code: v.code, inst: v.inst }); history.replaceState(null, '', clientUrl('#/home')); open({ kind: 'home' }); return; }
    if (v.kind === 'home' && !routeHash()) {
      try { const last = localStorage.getItem('nookara_chat_last'); if (last) { history.replaceState(null, '', clientUrl(last)); v = readHash(); } } catch { /* fine */ }
    }
    open(v);
  }, [ready]);
  useEffect(() => { setDiscover(false); }, [view]); // any navigation (even to where you already are) leaves Discovery
  // a server's (or channel's) settings belong to the server that was open: going somewhere else closes them
  const viewWhere = view.dm || view.sid || view.kind;
  useEffect(() => { setDialog(d => (d && (d.kind === 'settings' || d.kind === 'channel') && !(d.keepUntil > Date.now()) ? null : d)); }, [viewWhere]);
  // what I may do in the channel I open, as its server says (member overwrites aren't shown to members: channelPerms.js)
  useEffect(() => { if (view.kind === 'channel' && view.sid && view.cid) loadMyChannelPerms(view.sid, view.cid); }, [view.sid, view.cid]); // eslint-disable-line react-hooks/exhaustive-deps // (keepUntil: opened on start-up, before the first view settles)
  useEffect(() => { setReplyTo(null); setDrawer(!!history.state?.vcDrawer && innerWidth <= PHONE_MAX); }, [view.kind, view.cid, view.username, view.room]);
  // invite links (from messages, the address bar...) open the invite pop-up here
  useEffect(() => {
    const on = e => setDialog(e.detail?.address ? { kind: 'address-invite', address: e.detail.address } : { kind: 'invite-join', code: e.detail?.code ?? e.detail, inst: e.detail?.inst });
    addEventListener('vc-invite', on);
    const add = () => setDialog({ kind: 'add-account' }); // (the account switchers' Add account)
    addEventListener('vc-add-account', add);
    // Nookara Pro gifts (Gifts.jsx): a gift link or card opens its popup, the profile pop-out opens your gifts
    const gift = e => setDialog({ kind: 'gift', code: e.detail?.code });
    const gifts = () => setDialog({ kind: 'gifts' });
    addEventListener('vc-gift', gift);
    addEventListener('vc-gifts', gifts);
    return () => { removeEventListener('vc-invite', on); removeEventListener('vc-add-account', add); removeEventListener('vc-gift', gift); removeEventListener('vc-gifts', gifts); };
  }, []);
  const settings = useChat(s => s.settings);
  const toastOk = useChat(s => s.toastOk);
  // dialogs opened from right-click menus (they may be about another server than the one you're in)
  useEffect(() => {
    const on = async e => {
      const { kind, sid, room } = e.detail;
      if (kind === 'leave') {
        const srv = getState().servers.find(x => x.sid === sid);
        if (!srv || !(await ask({ title: `Leave ${srv.name}?`, text: srv.inst ? (srv.join_policy === 'open' ? 'You can join again whenever you like.' : "You'll need to ask again, or have an invite, to get back in.") : srv.discoverable || srv.is_default ? 'You can join again from Discover.' : "You'll need an invite to get back in.", confirm: 'Leave server', danger: true }))) return;
        apiFetch(`/chat/servers/${sid}/leave`, { method: 'POST' }).then(() => { if (isInst(sid)) forgetLeft(sid); }).catch(er => toast(errorText(er.message)));
        return;
      }
      if (kind === 'leave-group') {
        const g = getState().groups.find(x => x.room === room);
        if (!g || !(await ask({ title: `Leave ${g.name}?`, text: 'Someone in the group will have to add you back.', confirm: 'Leave group', danger: true }))) return;
        apiFetch(`/groups/${room}/members/${encodeURIComponent(getState().me.username)}`, { method: 'DELETE' }).then(loadGroups).then(() => { if (getState().view.room === room) go({ kind: 'home' }); }).catch(er => toast(errorText(er.message)));
        return;
      }
      if (sid && getState().view.sid !== sid) await open({ kind: 'server', sid });
      setDialog({ ...e.detail, kind, sid });
    };
    addEventListener('vc-dialog', on);
    return () => removeEventListener('vc-dialog', on);
  }, []);
  // Ctrl+K: quick switcher
  useEffect(() => {
    const k = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setDialog(d => (d?.kind === 'quick' ? null : { kind: 'quick' })); } };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  // the member list stays fresh on its own (joins / leaves come live; this catches anything missed)
  useEffect(() => {
    if (view.kind !== 'channel') return undefined;
    const t = setInterval(() => loadMembers(view.sid), 90000);
    return () => clearInterval(t);
  }, [view.kind, view.sid]);
  useEffect(() => { if (innerWidth >= 1100) try { localStorage.setItem('nookara_chat_members', showMembers ? '1' : '0'); } catch { /* fine */ } }, [showMembers]);

  const detail = useChat(s => (view.sid ? s.detail[view.sid] : null));
  const channel = detail?.channels.find(c => c.cid === view.cid);
  const group = useChat(s => (view.kind === 'group' ? s.groups.find(g => g.room === view.room) : null));
  const dmPresence = useChat(s => (view.kind === 'dm' ? s.presence[view.username] : null));
  const dmIsBot = useBotPeer(view.kind === 'dm' ? view.username : null);
  const unreadCount = useTabBadge();
  const gateName = useChat(s => (view.kind === 'instance' ? s.instances.find(i => i.origin === view.inst)?.name : null));
  const signedIn = useChat(s => s.signedIn);
  const homeMode = useChat(s => !!s.home); // on a v2 homeserver session (SocialHome.jsx)
  const sdm = view.kind === 'channel' && view.dm ? view.dm : null; // a DM on a homeserver: a one-channel server underneath
  // a homeserver DM's name: who it is with (username@domain), from the DM list; the host's own name for it until that's there
  const sdmName = useChat(s => { if (!sdm) return null; const d = s.social.dms.find(x => x.id === sdm); return (d && dmTitle(d, socialAccount(s)?.domain || '')) || s.detail[view.sid]?.server?.name || null; });
  useEffect(() => { document.title = `${unreadCount ? `(${unreadCount > 999 ? '999+' : unreadCount}) ` : ''}${sdm ? sdmName || 'Conversation' : channel ? `${channel.forum || channel.type === 'forum' ? '' : '#'}${channel.name} - ${detail.server.name}` : view.kind === 'instance' ? gateName || 'Server' : view.kind === 'dm' ? displayNameOf(view.username) || view.username : view.kind === 'notes' ? 'Personal Notes' : group ? group.name : 'Home'} | Ember`; }, [unreadCount, channel, detail, view, group, gateName, sdmName]);
  const locked = useChat(s => s.locked); // staff switched Ember and DMs off for the account (store.js lockAccount)
  const waking = view.kind === 'channel' && !!detail?.cached; // its kept channel list: still connecting
  const wakeStatus = useChat(s => { if (!waking || !isInst(view.sid)) return null; const i = s.instances.find(x => x.origin === instOf(view.sid)); return i && ['insufficient_scope', 'unauthorized', 'invalid_session'].includes(i.error) ? 'error' : i?.status; });

  const membersOpen = useMembersOpen(view.sid); // the Members page (MembersView.jsx): picking a channel or leaving the server closes it
  useEffect(() => { closeMembers(); }, [view.sid, view.cid]);
  useEffect(() => { const h = e => { if (e.target.closest?.('.vc-ch:not(.vc-members-link)')) closeMembers(); }; addEventListener('click', h, true); return () => removeEventListener('click', h, true); }, []);
  const dyn = useDynamic(!waking && channel?.type === 'dynamic' ? channel.cid : null); // what a plugin draws there

  if (!ready) return <BootScreen />;
  if (locked) return <div className="vc"><LockedScreen /></div>; // (no rail, lists, dialogs or toasts: just the notice)

  const isServer = view.kind === 'channel' && !sdm;
  const wakeGate = waking && !!wakeStatus && !['connecting', 'closed', 'open'].includes(wakeStatus); // signed out / banned / refused: its own screen
  const sysDM = view.kind === 'dm' && view.username === 'System';
  const modView = view.kind === 'modmail';
  const notesView = view.kind === 'notes';
  // this channel's permissions, overwrites applied (channelPerms.js); the server's own where they aren't known
  const chBits = isServer && view.sid && view.cid ? channelBits(getState(), view.sid, view.cid) : null;
  const canMod = ((chBits ?? detail?.server.perms ?? 0) & 64) === 64; // Manage messages
  const canPinHere = chBits == null ? canMod : (chBits & (64 | 1048576)) !== 0; // Manage messages or Pin messages
  const canReactHere = chBits == null || (chBits & 65536) !== 0; // Add reactions
  const canPost = channel ? channel.can_post !== false && !detail?.server?.read_only : true; // the server works it out per channel type (a read-only server: nobody)

  const ChIcon = ({ size, className }) => <span className={className} style={{ display: 'inline-flex' }}><ChannelIcon c={channel} size={size} /></span>; // the channel's own icon / type icon

  async function leaveServer() {
    const srv = detail.server;
    if (!(await ask({ title: `Leave ${srv.name}?`, text: srv.inst ? (srv.join_policy === 'open' ? 'You can join again whenever you like.' : "You'll need to ask again, or have an invite, to get back in.") : srv.discoverable || srv.is_default ? 'You can join again from Discover.' : "You'll need an invite to get back in.", confirm: 'Leave server', danger: true }))) return;
    try { await apiFetch(`/chat/servers/${view.sid}/leave`, { method: 'POST' }); if (isInst(view.sid)) forgetLeft(view.sid); } catch (e) { toast(errorText(e.message)); }
  }
  async function leaveGroup() {
    if (!(await ask({ title: `Leave ${group.name}?`, text: "Someone in the group will have to add you back.", confirm: 'Leave group', danger: true }))) return;
    try { await apiFetch(`/groups/${group.room}/members/${encodeURIComponent(getState().me.username)}`, { method: 'DELETE' }); await loadGroups(); go({ kind: 'home' }); } catch (e) { toast(errorText(e.message)); }
  }

  const title = sdm
    ? { icon: <AtSign size={34} />, big: sdmName || 'Conversation', sub: 'This is the start of the conversation. The lock at the top shows if it is end-to-end encrypted.' }
    : isServer
    ? channel?.forum ? { icon: <ChIcon size={34} />, big: channel.name, sub: channel.post?.by ? `A post by ${channel.post.by.display_name || channel.post.by.username}` : 'This is the start of the post.' } : { icon: <ChIcon size={34} />, big: `Welcome to #${channel?.name || ''}`, sub: channel?.topic || `This is the start of the #${channel?.name} channel.` }
    : modView
      ? { icon: <ShieldCheck size={34} />, big: view.username ? `Moderator chat with ${view.username}` : 'Nookara Moderator Chat', sub: view.username ? `They see these as "Nookara Administrator" - never who sent them. Only Nookara staff see the names.` : "Messages from Nookara's admins. You can't reply here - if you need to answer, use nookara.cc/support." }
    : notesView
      ? { icon: <NotebookPen size={34} />, big: 'Personal Notes', sub: 'A chat with yourself. Drop anything in here and it shows up on your other devices too. Only you can see these.' }
    : view.kind === 'dm'
      ? (sysDM ? { icon: <AtSign size={34} />, big: 'Nookara', sub: 'Notices about your account: credits, reports and more.' } : { icon: <AtSign size={34} />, big: view.username, sub: `This is the start of your conversation with ${view.username}.` })
      : { icon: <UsersRound size={34} />, big: group?.name || 'Group chat', sub: 'This is the start of the group chat.' };
  const sideKey = discover ? 'discover' : view.kind === 'channel' && !sdm ? view.sid : 'home';

  return (
    <div className={`vc${drawer ? ' drawer' : ''}${settings.compact ? ' compact' : ''}${settings.animations === false ? ' still' : ''}`}
      onContextMenu={e => {
        // anything without its own menu: copy selected text / links / pictures, and nothing else (no browser menu)
        if (e.target.closest('input, textarea, [contenteditable]')) return;
        const sel = String(getSelection?.() || '').trim();
        const link = e.target.closest('a[href]');
        const img = e.target.closest('img');
        openMenu(e, [
          sel && { label: 'Copy', onClick: () => copy(sel, 'Text copied') },
          link && { label: 'Open link', onClick: () => window.open(link.href, '_blank', 'noopener') },
          link && { label: 'Copy link', onClick: () => copy(link.href, 'Link copied') },
          img && { label: 'Open picture', onClick: () => viewPicture(img.src) },
          img && { label: 'Copy image', onClick: () => copyImage(img.src) },
          img && { label: 'Download image', onClick: () => downloadImage(img.src) },
        ]);
        e.preventDefault();
      }}>
      {(signedIn || homeMode) && <NotificationBanner />}
      <GifPauseGate />
      <div className="vc-left" onClick={e => { const t = e.target.closest?.('.vc-dm, .vc-ch, .vc-home-link, .vc-rail-item'); if (!t || !drawer) return; const h = routeHash(); setTimeout(() => { if (routeHash() === h) closeDrawer(); }, 60); }}>
        <Rail discoverOn={discover} onDiscover={() => { if (drawer) { closeDrawer(); setTimeout(() => setDiscover(true), 320); } else setDiscover(true); }} onAddInstance={() => setDialog({ kind: 'add-instance' })} onCreate={() => setDialog({ kind: 'create-server' })} />
        <div className="vc-side-col">
          <div className="vc-side-swap" key={sideKey}>
            {discover ? <DiscoverSidebar tab={discoverTab} onTab={setDiscoverTab} />
              : sdm ? (signedIn ? <HomeSidebar onNewDM={() => setDialog({ kind: 'dm' })} onNewGroup={() => setDialog({ kind: 'group' })} onQuick={() => setDialog({ kind: 'quick' })} /> : <SocialSidebar />) // (a DM on a homeserver; signed in with Nookara it sits in the usual list)
              : view.kind === 'channel'
              ? <ServerSidebar sid={view.sid} onInvite={() => setDialog({ kind: 'invite' })} onSettings={() => setDialog({ kind: 'settings' })} onChannel={c => setDialog({ kind: 'channel', channel: c })} onLeave={leaveServer} onUser={openMini} />
              : view.kind === 'instance' ? <div className="vc-side" /> // a server that isn't connected yet: no channel list
                : signedIn ? <HomeSidebar onNewDM={() => setDialog({ kind: 'dm' })} onNewGroup={() => setDialog({ kind: 'group' })} onQuick={() => setDialog({ kind: 'quick' })} /> : homeMode ? <SocialSidebar /> : <SignedOutSidebar />}
          </div>
          <VoicePanel />
          <VoiceQuotaNote />
          <OutdatedNote />
        </div>
        {signedIn && <WhatsNew />}
        {/* (under both the rail and the channel list, like Fluxer: .vc-left is a grid, chat.css) */}
        <UserPanel onSettings={() => setDialog({ kind: 'chat-settings' })} onEditProfile={() => setDialog({ kind: 'chat-settings', page: 'profile' })} />
      </div>
      <div className="vc-scrim" onClick={closeDrawer} />

      <main className="vc-main">
        {membersOpen && isServer && !discover && <MembersView sid={view.sid} onUser={openMini} />}
        {signedIn && <ReconnectPopup />}
        {signedIn && !isOc(view.sid || view.inst) && <SigningBanner />}
        <RestrictedBar />
        <ReadOnlyBar />
        <LegacyReadOnlyBar />
        {discover ? <DiscoverPage onClose={() => setDiscover(false)} tab={discoverTab} onTab={setDiscoverTab} /> : view.kind === 'home' || view.kind === 'instance' ? (
          <>
            <button type="button" className="vc-ico-btn vc-burger floating" onClick={openDrawer} title="Menu"><Menu size={19} /><DrawerBadge /></button>
            {view.kind === 'instance' ? <InstanceGate origin={view.inst} /> : signedIn ? <Home onUser={openMini} /> : homeMode ? <SocialHome /> : <SignInPrompt />}
          </>
        ) : (
          <>
            <div className="vc-mainrow">
            <div className="vc-maincol">
            <header className="vc-head">
              <button type="button" className="vc-ico-btn vc-burger" onClick={openDrawer} title="Menu"><Menu size={19} /><DrawerBadge /></button>
              <button type="button" className="vc-ico-btn vc-back" onClick={openDrawer} title="Back to your chats" aria-label="Back to your chats"><ChevronLeft size={22} /><DrawerBadge /></button>
              {sdm && <SocialDmHead id={sdm} />}
              {isServer && <>{channel?.forum ? <ForumCrumb sid={view.sid} forum={channel.forum} /> : <ChIcon size={20} className="vc-head-ico" />}<b className="vc-head-name">{channel?.name || ''}</b>{(channel?.bridges || (channel?.bridged ? [channel.bridged] : [])).map(link => <span key={link.platform} className="vc-bridge-tag" title={link.platform === 'matrix' ? `Bridged with the Matrix room ${link.name}` : `Bridged with #${link.name} in the linked ${link.platform === 'discord' ? 'Discord' : 'Fluxer'} community`}><PlatformIcon p={link.platform} size={14} /> {link.platform === 'matrix' ? '' : '#'}{link.name}</span>)}{['text', 'logs'].includes(channel?.type) && channel.config?.mode === 'cloudlink' && <span className="vc-bridge-tag" title={`Bridged with CloudLink (${channel.config.url}${channel.config.room ? `, room ${channel.config.room}` : ''}) - messages go both ways. Type !online to see who's there.`}><PlatformIcon p="cloudlink" size={14} /> CloudLink</span>}{channel?.topic && <span className="vc-head-topic" title={channel.topic}>{channel.topic}</span>}</>}
              {sysDM && <><b className="vc-head-name">Nookara</b><span className="vc-head-topic">Notices about your account</span></>}
              {modView && <><ShieldCheck size={20} className="vc-head-ico" /><b className="vc-head-name">{view.username ? `Moderator chat: ${view.username}` : 'Nookara Moderator Chat'}</b><span className="vc-head-topic">{view.username ? 'You write as Nookara Administrator' : 'From Nookara\'s admins - read only'}</span></>}
              {view.kind === 'dm' && !sysDM && (
                <>
                  <button type="button" className="vc-head-user" onClick={e => openMini(view.username, e.currentTarget)}>
                    <Avatar user={{ username: view.username, pfp: getState().people[view.username]?.pfp }} size={26} status={dmPresence?.status || 'offline'} />
                    <b className="vc-head-name" title={tilde(fullHandle(view.username))}><NameText u={{ username: view.username }} fallback={view.username} /></b>
                    {dmIsBot && <BotTag small />}
                  </button>
                  <E2eeHeadLock view={view} />
                  {subtitle(dmPresence) && <span className="vc-head-topic">{subtitle(dmPresence)}</span>}
                </>
              )}
              {notesView && <><NotebookPen size={20} className="vc-head-ico" /><b className="vc-head-name">Personal Notes</b><span className="vc-head-topic">Only you can see these</span></>}
              {view.kind === 'group' && <><UsersRound size={20} className="vc-head-ico" /><b className="vc-head-name">{group?.name || 'Group chat'}</b><E2eeHeadLock view={view} /><span className="vc-head-topic">{group ? `${group.members.length} members` : ''}</span></>}
              <span className="grow" />
              {view.kind === 'dm' && !sysDM && staff && <button type="button" className="vc-ico-btn" title="Message them as Nookara Administrator (Nookara Moderator Chat)" onClick={() => go({ kind: 'modmail', username: view.username })}><ShieldCheck size={19} /></button>}
              {view.kind === 'dm' && !sysDM && <DmCallButton username={view.username} />}
              {view.kind === 'dm' && !sysDM && <button type="button" className="vc-ico-btn" title={`Report @${view.username} to Nookara staff`} aria-label={`Report @${view.username}`} onClick={() => reportDmUser(view.username)}><Flag size={19} /></button>}
              {isServer && channel?.forum && <PostMenuButton c={channel} sid={view.sid} />}
              {(isServer || sdm || (view.kind === 'dm' && !sysDM) || view.kind === 'group') && <PanelToggle on={showMembers} onClick={() => setShowMembers(x => !x)} />}
            </header>
            <div className="vc-body">
              <div className="vc-convo" key={keyOf(view)}>
                {view.kind === 'dm' && !sysDM && <DmCallBar username={view.username} />}
                {sdm && <DmFlagBanner id={sdm} />}
                {view.kind === 'dm' && !sysDM && view.username && <NookaraDmFlagBanner username={view.username} />}
                {wakeGate ? <InstanceGate origin={instOf(view.sid)} /> : !waking && channel?.type === 'game' && !(channel.config?.setup && channel.config?.purpose === 'chat') ? <GameChannel channel={channel} sid={view.sid} /> : !waking && channel?.type === 'dynamic' && showsPage(channel, dyn) ? <DynamicPage key={channel.cid} channel={channel} sid={view.sid} d={dyn} /> : !waking && channel?.type === 'voice' ? <VoiceView channel={channel} sid={view.sid} /> : !waking && channel?.type === 'roles' ? <RoleShop channel={channel} /> : !waking && channel?.type === 'starboard' ? <Starboard channel={channel} sid={view.sid} /> : !waking && channel?.type === 'forum' ? <OcForum channel={channel} sid={view.sid} /> : !waking && channel?.type === 'link' ? (
                  <div className="vc-linkch">
                    <ExternalLink size={34} />
                    <h2>#{channel.name}</h2>
                    <p>{channel.topic || 'This channel opens a website.'}</p>
                    <button type="button" className="btn btn-primary" onClick={() => openLinkChannel(channel)}>Open {(() => { try { return new URL(channel.config?.url).host; } catch { return 'the link'; } })()}</button>
                  </div>
                ) : <>
                {!waking && channel?.type === 'game' && <GameChatStrip channel={channel} />}
                {!waking && channel?.type === 'dynamic' && <DynamicStrip key={channel.cid} channel={channel} sid={view.sid} d={dyn} />}
                <div className="vc-convo-stack">
                  {!waking && <MessageList view={view} onUser={openMini} onReply={setReplyTo} canPost={canPost} canMod={canMod} canPin={canPinHere} canReact={canReactHere} channels={detail?.channels} title={title} />}
                  {(isServer || sdm) && <WakeOverlay view={view} title={title} waking={waking} />}
                </div>
                {!waking && channel?.type === 'game' && <GameOfflineNote channel={channel} />}
                {!waking && channel?.type === 'dynamic' && canPost && <DynamicOffline d={dyn} />}
                <Composer view={view} sendOff={waking} locked={!waking && ((isServer && !canPost) || sysDM || (modView && !view.username))} lockedText={sysDM ? "These are Nookara's own notices - there's no one to reply to here." : modView ? "This is a message from Nookara's admins - you can't reply here." : detail?.server?.read_only ? 'This server is read-only.' : lockedTextFor(channel)}
 replyTo={replyTo} setReplyTo={setReplyTo}
                  placeholder={waking ? 'Connecting to the chat server...' : modView ? `Message ${view.username} as Nookara Administrator` : notesView ? 'Write a note to yourself' : sdm ? `Message ${sdmName || ''}` : isServer && channel?.forum ? 'Reply to this post' : isServer && channel?.type === 'dynamic' && dyn?.view?.placeholder ? dyn.view.placeholder : isServer ? `Message #${channel?.name || ''}${channel?.type === 'game' ? ' (also shows in Minecraft)' : ''}` : view.kind === 'dm' ? `Message @${view.username}` : `Message ${group?.name || 'the group'}`} /></>}
              </div>
            </div>
            </div>
              {showMembers && (isServer || sdm || (view.kind === 'dm' && view.username !== 'System') || (view.kind === 'group' && group)) && (
                <><div className="vc-panel-scrim" onClick={() => setShowMembers(false)} /><SidePanel view={view} channel={channel} detail={detail} group={group} onUser={openMini} onLeaveGroup={leaveGroup} onClose={() => setShowMembers(false)} /></>
              )}
            </div>
          </>
        )}
      </main>

      {error && <div className={`vc-toast${toastOk ? ' ok' : ''}`} key={error}>{error}</div>}
      <MenuHost />
      <ThemeLinkHost />
      <InteractionModalHost />
      <TooltipHost />
      <MediaViewerHost />
      <EmojiInfoHost />
      <StickerInfoHost />

      <ReactionPickerHost />
      <ReactionsViewHost />
      <QuoteMakerHost />
      <RpcWarning />
      <UpdatePopup />
      <MobileAppPromo />
      <AppDownloadTip onOpen={() => setDialog({ kind: 'app-download' })} />
      <RockEgg enabled={!!settings.rock_easter_egg} />
      <PermissionPrompts />
      <DesktopTitle />
      <IncomingCalls />
      <RadioHost />
      {profileUI}
      <BigFromEvent />
      {dialog?.kind === 'discover' && <DiscoverOpener onOpen={() => { setDialog(null); setDiscover(true); }} />}
      {dialog?.kind === 'app-download' && <AppDownload onClose={() => setDialog(null)} />}
      {dialog?.kind === 'test-bot' && <TestBotDialog key={dialog.id} id={dialog.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'post' && <EditPost key={dialog.cid} sid={dialog.sid} cid={dialog.cid} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'import' && <ImportServer onClose={() => setDialog(null)} />}
      {dialog?.kind === 'add-instance' && <AddInstance url={dialog.url} invite={dialog.invite} server={dialog.server} onClose={() => setDialog(null)} onSetup={origin => setDialog({ kind: 'setup', origin })} />}

      {dialog?.kind === 'setup' && <SetupWizard origin={dialog.origin} name={dialog.name} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'create-server' && <CreateOnHomeserver start={dialog.tab || 'join'} onClose={() => setDialog(null)} />}

      {dialog?.kind === 'invite' && (isOc(dialog.sid || view.sid) ? <OcInvite sid={dialog.sid || view.sid} onClose={() => setDialog(null)} /> : <Invite sid={dialog.sid || view.sid} onClose={() => setDialog(null)} />)}
      {dialog?.kind === 'oc-join' && <OcJoin key={dialog.origin} origin={dialog.origin} info={dialog.info} invite={dialog.invite} then={dialog.then} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'oc-about' && <OcAbout origin={dialog.origin} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'invite-join' && <JoinInvite code={dialog.code} inst={dialog.inst} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'gift' && dialog.code && <GiftPopup code={dialog.code} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'gifts' && <GiftInventory onClose={() => setDialog(null)} />}
      {dialog?.kind === 'address-invite' && <AddressInvite address={dialog.address} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'add-account' && <AddAccount onClose={() => setDialog(null)} />}
      {dialog?.kind === 'settings' && <ServerSettings key={`${dialog.sid || view.sid}-${dialog.tab || ''}`} sid={dialog.sid || view.sid} tab={dialog.tab} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'cat-perms' && <Dialog title={`${dialog.category}: permissions`} sub="Channels that follow this category (Synced) use these. A channel with its own permissions keeps them." wide onClose={() => setDialog(null)}>{() => <OverwritesEditor sid={dialog.sid} category={dialog.category} />}</Dialog>}
      {dialog?.kind === 'channel' && (dialog.channel?.cid
        ? <ChannelSettings key={dialog.channel.cid} sid={dialog.sid || view.sid} channel={dialog.channel} tab={dialog.tab} onClose={() => setDialog(null)} />
        : <ChannelEditor sid={dialog.sid || view.sid} channel={dialog.channel} onClose={() => setDialog(null)} />)}
      {dialog?.kind === 'dm' && <NewDM onClose={() => setDialog(null)} />}
      {dialog?.kind === 'group' && <NewGroup onClose={() => setDialog(null)} />}
      {dialog?.kind === 'quick' && <QuickSwitcher onClose={() => setDialog(null)} />}
      {dialog?.kind === 'chat-settings' && <SettingsDialog key={`${dialog.page || 'settings'}${dialog.target || ''}${dialog.hs?.origin || ''}${dialog.hs?.tab || ''}`} page={dialog.page} target={dialog.target} hs={dialog.hs} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'forward' && <ForwardDialog message={dialog.message} from={dialog.from} onClose={() => setDialog(null)} />}
      <AskHost />
      <CaptchaHost />
      <RoturAskHost />
      {(signedIn || homeMode) && <E2eeGate />}
      <UploadDestHost />
    </div>
  );
}

// the DM side panel's card expands into the large profile too
function BigFromEvent() {
  const { openBig, ui } = useProfiles();
  const ref = useRef(openBig);
  ref.current = openBig;
  useEffect(() => {
    const on = e => ref.current(e.detail.username, e.detail.rect, !!e.detail.dm);
    addEventListener('vc-open-big', on);
    return () => removeEventListener('vc-open-big', on);
  }, []);
  return ui;
}

// the conversation header's side-panel button (members, pins, inbox, search); the dot = waiting in the Inbox
function PanelToggle({ on, onClick }) {
  const n = useInboxCount();
  return (
    <button type="button" className={`vc-ico-btn vc-panel-toggle${on ? ' on' : ''}`} title={on ? 'Hide the side panel' : 'Members, pins, inbox and search'} aria-pressed={on} onClick={onClick}>
      <PanelRight size={19} />{!on && n > 0 && <i className="vc-panel-toggle-dot" />}
    </button>
  );
}

// anything that still asks for the old Discover pop-up (vc-dialog 'discover') opens the page
function DiscoverOpener({ onOpen }) {
  useEffect(() => { onOpen(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
