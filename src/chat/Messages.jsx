import { tilde } from './social.js';
import { siteHref } from './hosts.js';
// The conversation: messages (grouped by person, with day dividers), the composer and who's typing.
import { canAttachInChannel } from './attachment-permissions.js';
import { signedOnHost } from './signing-payload.js';
import { canIn } from './channelPerms.js';
import { apiFetch } from '../api.js';
import { instOpt, isInst, instOf, NOOKARA } from './ids.js';
import { isOc } from './instances.js';
import { isLegacyMessage, plainText } from './tokens.js';
import { sigId } from './signing.js';
import { VideoPlayer, AudioPlayer, VoicePlayer } from './MediaPlayer.jsx';
import { VoiceBar } from './VoiceNote.jsx';
import { useVoiceRecorder } from './voiceRecorder.js';
import { holdOutcome, isVoiceAtt, isVoiceLink } from './voice-note.js';
import { viewMedia } from './mediaViewer.js';
import { Fragment, createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AudioLines, Eye, EyeOff, Reply, Pencil, Trash2, Copy, Plus, X, SmilePlus, Lock, SendHorizontal, AlertCircle, ImageIcon, CornerUpRight, Music, Film, ArrowRight, ArrowLeft, Webhook, Phone, Pin, ChevronUp, Star, Upload, RotateCw, Camera } from 'lucide-react';
import { Embeds } from './ChannelTypes.jsx';
import { LinkEmbeds } from './LinkEmbeds.jsx';
import { SealedPreview } from './LinkEmbeds.jsx';
import { E2eeMessageNote, OpenedAttachments, PreviewOnAsk, E2eeComposerNotes, E2eeLockedPanel } from './E2eeMessage.jsx';
import { GameInvites } from './GameInvite.jsx';
import { inviteSummary } from './gameInvite.js';
import { PlatformIcon } from './platforms.jsx';
import { PLATFORM_NAMES } from './platformNames.js';
import { GameEventLine } from './GameServer.jsx';
import { MessageParts } from './dynamic/DynamicChannel.jsx';
import { NewPoll, Poll } from './Polls.jsx';
import { MessageCaptcha } from './Captcha.jsx';
import { endPoll, isOver, usePolls } from './polls.js';
import { ChartBar } from 'lucide-react';
import { Badge as PluginBadge } from './dynamic/Parts.jsx';
import { PluginIcon } from './dynamic/icons.jsx';
import { BotTag } from './Bots.jsx';
import { AliasMark } from './Alias.jsx';
import { aliasOf, replyAliasOf, aliasKey, aliasFace, isUnmarked, aliasMemberOf } from './aliases.js';
import { CommandPicker, CommandBar, MessageComponents, InteractionLine, Thinking, EphemeralNote } from './Commands.jsx';
import { noteCommandUse, frequentEntries } from './cmdUses.js';
import { slashEntries, matchEntries } from './commands.js';
import { ViaBadge } from './ClientVia.jsx';
import { usePronouns } from './pronouns.js';
import { useName, NameText } from './displayNames.js';
import { Reactions, QuickReactions } from './Reactions.jsx';
import { openReactionPicker, setReaction } from './reactions.js';
import MediaPicker, { GifBadge, StarButton } from './MediaPicker.jsx';
import { GlintMark } from './glint.jsx';
import { loadMyClips } from './glintApi.js';
import EmojiPicker from './EmojiPicker.jsx';
import { loadEmojiData } from './emojiData.js';
import { useDocked, watchKeyboard, dockHeight, closeKeyboard, withoutKeyboard, useBackCloses } from './pickerDock.js';
import { TriangleAlert, Shield, ShieldCheck, Clock, HardDrive } from 'lucide-react';
import { expiryAt, expiryLabel } from './temp-expiry.js';
import { TempAttPopover } from './TempAttPopover.jsx';
import { shortDays, daysText } from './temp-pick.js';
import { viaProxy } from './mediaProxy.js';
import { Ellipsis, Languages } from 'lucide-react';
import { saveRef, savedIdOf, saveMessage, unsaveMessage, translate, langName } from './inbox.js';
import { getLook, subscribeLook } from './look.js';
import { ThemeLinks } from './ThemeShare.jsx';
import { Smile, File as FileIcon, Coins, MessageSquareQuote, Forward } from 'lucide-react';
import { messageCaps, reactionId, pinPath } from './msg-actions.js';

const askEndPoll = m => ask({ title: 'End this poll?', text: 'Nobody can vote after that, and the result is posted here.', confirm: 'End poll' }).then(yes => yes && endPoll(m).catch(e => toast(errorText(e.message))));

// a "GIF" picture-frame icon (drawn, not text) for the GIF picker button
function GifIcon() {
  return (
    <svg width="22" height="18" viewBox="0 0 22 18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="1" y="1" width="20" height="16" />
      <path d="M8.2 6.6H6.4c-.9 0-1.4.6-1.4 1.4v2c0 .8.5 1.4 1.4 1.4h1.8V9.2H7" strokeLinecap="square" />
      <path d="M11 6.6v4.8" strokeLinecap="square" />
      <path d="M17 6.6h-3v4.8M14 9h2.4" strokeLinecap="square" />
    </svg>
  );
}
import { hasMessageSound } from './messageSounds.js';
import JumpDown from './JumpDown.jsx';
import { playSound, loadEmojis, loadMembers, loadCommands, clearStatusReply, useTimedOut, untilText, dismissEphemeral, useBotPeer, plainDmsOk, plainChoiceOk, dmHostOfDm } from './store.js';
import { sendSticker } from './personal.js';
import { countdown, slowLabel, subscribeSlowmode, waitLeft } from './slowmode.js';
import { openStickerInfo, stickerMenuItems } from './stickerInfo.js';
import { stickerOfBody } from './stickerLink.js';
import { isMobileDevice, fullHandle } from './store.js';
import { openQuoteMaker } from './QuoteMaker.jsx';
import { useDmRequest, DmRequestBar, DmRequestNote } from './DmRequest.jsx';
import { useGifVideo, rememberGifVideo, KLIPY_GIF } from './gifVideo.js';
import { BUILTIN_ENTRIES, typingBuiltin } from './builtinCommands.js';
import { takeJump, fileKind, uploadMedia, isMineMsg, loadUploadLimits, getUploadLimits, chooseUploadDest, rememberedUploadDest, tempFileInfo, tempFileInfoNow, TEMP_LINK } from './store.js';
import { useStarboardFor, starredByMe, STAR } from './starboard.js';
import { CALL_LINE, callLineText } from './callText.js';
import { createScrollAnchor, scrollToMessage } from './scrollAnchor.js';
import { getState, useChat, keyOf, trimOpen, loadMessages, loadNewer, jumpToMessage, sendMessage, setTyping, editMessage, deleteMessage, dropFailed, retryQueued, toast, errorText, dmErrorText, go, openLink, ask, askStripTracking } from './store.js';
import { cleanText, hasTracking } from './cleanLinks.js';
import { isSpoiler, spoilerName, shownName, nameInLink } from './spoiler.js';
import { renderBody, timeOf, stampOf, dayOf } from './text.jsx';
import { embedLabel } from './inviteLink.js';
import { OcInviteCards } from './oc/OcInviteCard.jsx';
import { parseOcInvite } from './oc/text.js';
import { isOcOrigin } from './oc/index.js';
import { hasOwnCard } from './inviteLink.js';
import { fmtSize, KIND_OF } from './fileKinds.js';
import { Avatar, BlockedMark } from './Profile.jsx';
import { messageMenu, userMenu, openMenu } from './menus.js';
import { useScope, mentionsMe as isMention, useFace, wantNookaraFaces, useBlocked, blockedFace, hiddenMode, isBlockedName, pfpIn, BLOCKED_NAME, bridgedTyper } from './store.js';
import { NameDecor } from './roles.jsx';
import { useNameStyle, colorFrom, P, has } from './perms.js';
import { LookName } from './nameLook.jsx';
import { ServerTagChip } from './ServerTag.jsx';
import { useNameLook } from './useLook.js';
import { MentionPicker } from './Mentions.jsx';
import { suggestQuery, useSuggestItems, encodeRoleMentions } from './mentions.js';
import { serialize, fill, caretToEnd, caretText, replaceBeforeCaret, insertAt, resolveWord, markdownShortcut, styleMarkdown } from './richInput.js';
import { pictureAccept } from './accept.js';
import { CLIPBOARD_PATH, isNookara, nookaraId, mobileBridge, MEDIA_PASTE_EVENTS, faceId } from '../compat.js';
import { KLIPY_PAGE, GIFBOX_PAGE, gifPage, ocGif } from './linkPatterns.js';
import { useTempTick, useTempFile } from './tempFile.js';
import { hoverSubs, hovId, setHovered } from './hovered.js';
import { FileCard, ExpiredFile } from './FileCard.jsx';
import { SaveButton, SavableMedia } from './SaveMedia.jsx';
import { needsFlagConfirm, confirmFlaggedSend } from './flagActions.js';

const GROUP_MS = 7 * 60 * 1000;
const sameLink = (a, b) => { try { return new URL(a).href === new URL(b).href; } catch { return a === b; } };

const markdownMarker = e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  if (e.key.toLowerCase() === 'b') return '**';
  if (e.key.toLowerCase() === 'i') return '*';
  if (e.key.toLowerCase() === 'u') return '__';
  if (e.shiftKey && e.key.toLowerCase() === 's') return '~~';
  if (e.shiftKey && e.key.toLowerCase() === 'c') return '`';
  return null;
};

const KLIPY = /^https:\/\/([a-z0-9-]+\.)*klipy\.com\//i;
// a Klipy GIF as the .mp4 Klipy made of it (gifVideo.js); the .gif itself when there's none, or the video doesn't play
function GifMedia({ url, video, alt, onError, size }) {
  const asked = useGifVideo(video ? null : url);
  const mp4 = video || asked;
  const [bad, setBad] = useState(false);
  const style = size?.width && size?.height ? { aspectRatio: `${size.width} / ${size.height}` } : undefined;
  if (mp4 && !bad) return <video src={viaProxy(mp4)} autoPlay loop muted playsInline preload="auto" aria-label={alt || 'GIF'} onError={() => setBad(true)} style={style} />;
  if (mp4 === undefined && !video) return <span className="vc-gif-wait" style={style} />; // (asking which mp4: not loading the big .gif meanwhile)
  return <img src={viaProxy(url)} alt={alt || ''} loading="lazy" onError={onError} style={style} />;
}
const klipyPages = new Map(); // page url -> { url, width, height, title } | { url: null }
function KlipyPageGif({ url }) {
  const [g, setG] = useState(() => klipyPages.get(url));
  useEffect(() => {
    if (g !== undefined) return;
    const k = KLIPY_PAGE.exec(url);
    apiFetch(`/chat/klipy/${k[1].toLowerCase()}/${k[2]}`).then(d => { klipyPages.set(url, d); setG(d); }).catch(() => setG({ url: null }));
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g) return <span className="vc-att gif vc-att-loading" />;
  if (!g.url) return <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="vc-file">{url}</a>;
  const item = { url: g.url, type: 'gif', name: g.title, width: g.width, height: g.height, video: g.video || null };
  if (g.video) rememberGifVideo(g.url, g.video);
  return (
    <a href={g.url} target="_blank" rel="noopener noreferrer" data-media-url={g.url} data-media-name={g.title || ''} className="vc-att gif"
      onClick={e => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button || e.target.closest('.vc-star')) return; e.preventDefault(); viewMedia({ items: [item], index: 0 }); }}>
      <GifMedia url={g.url} video={g.video} alt={g.title} size={g} />
      <GifBadge />
      <StarButton gif={{ url: g.url, preview: g.url, title: g.title, width: g.width, height: g.height }} />
    </a>
  );
}
// a Tenor / Gifbox page link -> the GIF as a looping video. Gifbox's video address comes from the link itself; Tenor's page is read
// by Nookara (/chat/gif-page, cached a day). Both play through Nookara's stream proxy, so those sites never see anyone's IP address.
const gifPages = new Map(); // page url -> { video, gif, width, height, title } | { video: null }
function GifPageGif({ url }) {
  const box = GIFBOX_PAGE.exec(url);
  const [g, setG] = useState(() => (box ? { video: `https://rpc.gifbox.me/media/post/${box[1]}/mp4`, gif: null, poster: `https://rpc.gifbox.me/media/post/${box[1]}/poster`, title: '' } : gifPages.get(url)));
  useEffect(() => {
    if (g !== undefined) return;
    apiFetch(`/chat/gif-page?u=${encodeURIComponent(url)}`).then(d => { gifPages.set(url, d); setG(d); }).catch(() => setG({ video: null }));
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  const [dead, setDead] = useState(false);
  if (!g) return <span className="vc-att gif vc-att-loading" />;
  if (!g.video || dead) return <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="vc-file">{url}</a>;
  const open = e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (g.gif) viewMedia({ items: [{ url: g.gif, type: 'gif', name: g.title, width: g.width, height: g.height, video: g.video }], index: 0 });
    else window.open(url, '_blank', 'noopener,noreferrer');
  };
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="vc-att gif" onClick={open}>
      <video src={viaProxy(g.video)} autoPlay loop muted playsInline preload="auto" aria-label={g.title || 'GIF'} onError={() => setDead(true)}
        style={g.width ? { aspectRatio: `${g.width} / ${g.height}` } : undefined} />
      <GifBadge />
      <StarButton gif={{ url, preview: g.gif || g.poster || null, title: g.title, width: g.width, height: g.height }} />
    </a>
  );
}
// "Expires Nov 29, 2026" for the temporary files of one message (null until all answers are in, and when none is left)
function useExpiryLabel(urls, enabled) {
  useTempTick(urls, enabled);
  if (!urls.length || !enabled) return null;
  const infos = urls.map(tempFileInfoNow);
  if (infos.some(i => i === undefined)) return null;
  return expiryLabel(infos.map(i => expiryAt(i)), { now: Date.now(), locale: navigator.language });
}
// temps: more temporary-storage links that count for the expiry footer (encrypted DM files: they show from a local copy, opened or not)
function Attachments({ list: all, extra = [], m, temps = [] }) {
  // an Ember server deletes uploads after the time its settings keep them; the message keeps a note
  const gone = all.filter(a => a.expired), list = all.filter(a => !a.expired);
  // spoilered files stay covered until clicked (once per file)
  const [revealed, setRevealed] = useState(() => new Set());
  // temporary-storage pictures that didn't load: checked, and shown as expired when they are
  const [deadPics, setDeadPics] = useState(() => new Set());
  // a picture link in the text has replaced its link, so one that doesn't load (Discord's stop working, say) shows as the link again
  const picFailed = a => {
    const dead = () => setDeadPics(x => new Set(x).add(a.url));
    if (TEMP_LINK.test(a.url)) tempFileInfo(a.url).then(v => { if (v === 'gone') dead(); });
    else if (extra.includes(a.url)) dead();
  };
  const hidden = a => isSpoiler(a) && !revealed.has(a.url);
  const reveal = a => setRevealed(x => new Set(x).add(a.url));
  // picture links in the text count too (a Klipy link = a GIF; a DM's catbox link carries its name, so its spoiler mark too)
  const pics = [...list.filter(a => a.type === 'image' || a.type === 'gif'), ...extra.map(u => ({ url: u, name: nameInLink(u) || undefined, type: KLIPY.test(u) || ocGif(u) || gifPage(u) || /\.gif(\?|$)/i.test(u) ? 'gif' : 'image' }))];
  const others = list.filter(a => a.type !== 'image' && a.type !== 'gif');
  // the message's temporary-storage files: asked about once it scrolls into view (their date is fixed, so once is enough)
  const tempUrls = [...new Set([...[...pics, ...others].map(a => a.url), ...temps].filter(u => TEMP_LINK.test(u)))];
  const wrap = useRef(null);
  const [seen, setSeen] = useState(false);
  const hasTemp = tempUrls.length > 0;
  useEffect(() => {
    const el = wrap.current;
    if (!hasTemp || seen || !el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return undefined; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasTemp, seen]);
  const tempExpiry = useExpiryLabel(tempUrls, seen);
  // files on an Ember server that deletes uploads after a while (its upload settings): the server says when (expires_at)
  const srvAt = list.map(a => Number(a.expires_at)).filter(t => t > 0);
  const srvExpiry = srvAt.length ? expiryLabel(srvAt, { now: Date.now(), locale: navigator.language }) : null;
  const expiry = tempExpiry || srvExpiry;
  // a picture still uploading: grey, filling in with its colors from the left as it goes up
  const up = m?.uploading ? Math.min(100, Math.floor((m.uploading.sent / (m.uploading.total || 1)) * 100)) : null;
  if (!pics.length && !others.length && !gone.length && !hasTemp) return null; // (kept for temp links: the box is what notices it scrolled into view)
  const cover = a => hidden(a) && (
    <button type="button" className="vc-att-spoiler-cover" onClick={e => { e.preventDefault(); e.stopPropagation(); reveal(a); }}>Spoiler</button>
  );
  return (
    <div className="vc-atts-wrap" ref={wrap}>
      {gone.map(a => <div key={a.url} className="vc-filecard vc-att-expired"><FileIcon size={18} /><span><b>{a.name || 'File'}</b><small>This file expired and was deleted.</small></span></div>)}
      {pics.length > 0 && (
        <div className={`vc-atts n${Math.min(pics.length, 4)}`}>
          {pics.map((a, i) => (KLIPY_PAGE.test(a.url) ? <KlipyPageGif key={a.url} url={a.url} /> : gifPage(a.url) ? <GifPageGif key={a.url} url={a.url} /> : deadPics.has(a.url) ? (TEMP_LINK.test(a.url) ? <ExpiredFile key={a.url} name={a.name || nameInLink(a.url)} /> : <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer nofollow" className="vc-file">{a.url}</a>) :
            <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" data-media-url={a.url} data-media-name={shownName(a.name)} className={`vc-att${a.type === 'gif' ? ' gif' : ''}${hidden(a) ? ' spoiler' : ''}`}
              onClick={e => { if (hidden(a)) { e.preventDefault(); reveal(a); return; } if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; if (e.target.closest('.vc-star')) return; e.preventDefault(); viewMedia({ items: pics.filter(p => !hidden(p) || p === a), index: pics.filter(p => !hidden(p) || p === a).indexOf(a), author: m?.author, at: m?.created_at }); }}>
              {a.local && up != null ? (
                <span className="vc-up-pic" style={{ '--up': `${up}%` }}>
                  <img className="vc-up-grey" src={a.url} alt="" aria-hidden="true" />
                  <img className="vc-up-color" src={a.url} alt={shownName(a.name)} />
                  <span className="vc-up-chip">{up >= 100 ? 'Finishing...' : `${up}%`}</span>
                </span>
              ) : a.type === 'gif' && KLIPY_GIF.test(a.url) && !hidden(a) ? <GifMedia url={a.url} alt={shownName(a.name)} onError={() => picFailed(a)} size={a} />
                : <img src={viaProxy(a.url)} alt={hidden(a) ? 'Spoiler' : shownName(a.name)} loading="lazy" onError={() => picFailed(a)} />}
              {cover(a)}
              {a.type === 'gif' && !hidden(a) && <GifBadge />}
              {hidden(a) ? null : KLIPY.test(a.url) ? <StarButton gif={{ url: a.url, preview: a.url, title: a.name, width: a.width, height: a.height }} />
                : !a.local && <SaveButton url={a.url} name={shownName(a.name)} sure={!extra.includes(a.url)} />}
            </a>
          ))}
        </div>
      )}
      {others.map(a => {
        const inner = a.type === 'file' ? <FileCard a={a} live={seen} /> : TEMP_LINK.test(a.url) ? <TempMedia a={a} live={seen} /> : isVoiceAtt(a)
          ? <SavableMedia a={a} name={shownName(a.name)}><VoicePlayer src={a.url} name={a.name} /></SavableMedia>
          : a.type === 'video'
          ? <SavableMedia a={a} name={shownName(a.name)}><VideoPlayer className="vc-att-video" src={viaProxy(a.url)} /></SavableMedia>
          : a.type === 'audio'
            ? <SavableMedia a={a} name={shownName(a.name)}><AudioPlayer src={viaProxy(a.url)} name={shownName(a.name)} /></SavableMedia>
            : <a href={a.url} target="_blank" rel="noopener noreferrer" className="vc-file">{shownName(a.name) || a.url}</a>;
        return hidden(a) ? <div key={a.url} className="vc-att-spoiler-box">{inner}{cover(a)}</div> : <Fragment key={a.url}>{inner}</Fragment>;
      })}
      {expiry && !tempExpiry && <span className="vc-att-expiry" title="This server deletes uploads after a while"><Clock size={12} aria-hidden="true" /><span>{expiry}</span></span>}
      {tempExpiry && <a className="vc-att-expiry" href="https://nookara.cc/temp-files" target="_blank" rel="noopener noreferrer" title="Temporary file - how long these last and how to keep them"><Clock size={12} aria-hidden="true" /><span>{expiry}</span></a>}
    </div>
  );
}
// a video / sound in temporary storage: the player, or the placeholder once it expired
function TempMedia({ a, live }) {
  const temp = useTempFile(a.url, live);
  if (temp === 'gone') return <ExpiredFile name={a.name} />;
  if (isVoiceAtt(a)) return <SavableMedia a={a} name={shownName(a.name)}><VoicePlayer src={a.url} name={a.name} /></SavableMedia>;
  return a.type === 'video'
    ? <SavableMedia a={a} name={shownName(a.name)}><VideoPlayer className="vc-att-video" src={a.url} /></SavableMedia>
    : <SavableMedia a={a} name={shownName(a.name)}><AudioPlayer src={a.url} name={shownName(a.name)} /></SavableMedia>;
}
// a message whose files are still on their way up: how far along, and a way to stop it
function UploadBar({ m, view }) {
  const { sent, total } = m.uploading;
  const pct = Math.min(100, Math.floor((sent / total) * 100));
  const n = m.uploads.length;
  // only pictures: they show their own progress (Attachments), so this is just a line with the way to stop it
  if (m.uploads.every(u => /^image\//.test(u.file?.type || ''))) {
    return (
      <div className="vc-upload-mini">
        <span>{pct >= 100 ? 'Finishing upload...' : `Uploading ${n === 1 ? 'picture' : `${n} pictures`}`}</span>
        <button type="button" title="Cancel upload" onClick={() => dropFailed(view, m.nonce)}><X size={13} /> Cancel</button>
      </div>
    );
  }
  return (
    <div className="vc-upload-bar">
      <div className="vc-upload-bar-top">
        <span>{pct >= 100 ? 'Finishing upload...' : `Uploading ${n === 1 ? shownName(m.uploads[0].file.name) : `${n} files`}`}</span>
        <small>{fmtSize(Math.min(sent, total))} / {fmtSize(total)} - {pct}%</small>
        <button type="button" title="Cancel upload" onClick={() => dropFailed(view, m.nonce)}><X size={14} /></button>
      </div>
      <div className="vc-upload-track"><span style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

// the one-line quote in a reply preview: drawn by the same renderer as normal messages (custom + standard emojis, markdown,
// mentions), cut to one line by the CSS. A link that gets a card (a server invite, a payment) is named instead of shown raw.
const URL_IN_TEXT = /https?:\/\/[^\s<>"')\]]+[^\s<>"'.,;:!?)\]]/g;
function ReplyText({ body, ctx }) {
  const nodes = useMemo(() => {
    const st = stickerOfBody(body); // a personal sticker
    if (st) return renderBody(`*Sticker: ${st.name}*`, { ...ctx, bio: true, linkImages: false }).nodes;
    let t = inviteSummary(String(body || '')).replace(/<[^<>]*$/, ''); // (the server cuts long quotes: drop a half-cut <:emoji:id> / <@role>)
    t = t.replace(/```([\s\S]*?)```/g, (_, c) => `\`${c.trim().replace(/`/g, "'")}\``);
    t = t.replace(URL_IN_TEXT, u => { const l = isVoiceLink(u) ? 'Voice message' : embedLabel(u); return l ? `*${l}*` : u; });
    t = t.replace(/\s*\n\s*/g, ' ').trim().replace(/^(?:#{1,3}\s+|-#\s+|>>>?\s+|[-*]\s+|\d{1,3}[.)]\s+)/, '');
    return t ? renderBody(t, { ...ctx, bio: true, linkImages: false }).nodes : null;
  }, [body, ctx]);
  return (
    <span className="vc-reply-text" onClickCapture={e => { if (e.target.closest('a')) { e.preventDefault(); e.stopPropagation(); } }}>
      {nodes && nodes.length ? nodes : 'Attachment'}
    </span>
  );
}

// phones / tablets: no keyboard shortcuts, so editing gets Cancel and Save buttons and Enter makes a new line
const touchEdit = () => !!mobileBridge() || !!window.matchMedia?.('(pointer: coarse)').matches;
function EditMessageInput({ m, view, onSave, onCancel }) {
  const touch = touchEdit();
  const input = useRef(null);
  const composing = useRef(false);
  const [mq, setMq] = useState(null);
  const [sel, setSel] = useState(0);
  const items = useSuggestItems(view, mq);
  const sid = view.kind === 'channel' ? view.sid : null;

  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    fill(el, m.body, view); // tokens (people, channels, roles, emojis) come back as pills
    styleMarkdown(el, view);
    el.focus();
    caretToEnd(el);
    if (touch) { el.scrollIntoView?.({ block: 'nearest' }); setTimeout(() => { if (document.activeElement !== el) { el.focus(); caretToEnd(el); } el.scrollIntoView?.({ block: 'nearest' }); }, 120); }
  }, [m.id, m.body, sid]); // eslint-disable-line react-hooks/exhaustive-deps

  function update(e) {
    if (composing.current) return;
    const el = input.current;
    if (e?.nativeEvent.inputType === 'insertText' && e.nativeEvent.data === ':') {
      const caret = caretText(el);
      const match = caret && /(^|\s)(:[A-Za-z0-9_+-]{1,40}:)$/.exec(caret.before);
      const token = match && resolveWord(match[2], view);
      if (token) replaceBeforeCaret(el, match[2].length, token, sid, false);
    }
    if (e?.nativeEvent.inputType === 'insertText' && e.nativeEvent.data === ' ') {
      const caret = caretText(el);
      const match = caret && /(^|\s)(@[\w.-]{2,32}|#[a-z0-9_-]{1,40}|:[A-Za-z0-9_]{1,32}:)\s$/.exec(caret.before);
      const token = match && resolveWord(match[2], view);
      if (token) replaceBeforeCaret(el, match[2].length + 1, token, sid, true);
    }
    styleMarkdown(el, view);
    const caret = caretText(el);
    setMq(caret ? suggestQuery(caret.before, caret.before.length) : null);
    setSel(0);
  }
  function pick(it) {
    const el = input.current;
    if (!el || !mq) return;
    const token = it.token || (it.kind === 'role' ? `<@&${it.role.rid}>` : it.insert.trim());
    if (!replaceBeforeCaret(el, mq.q.length + 1, token, sid)) insertAt(el, null, token, sid);
    styleMarkdown(el, view);
    setMq(null);
    el.focus();
  }
  // (the Android app blurs any contenteditable="true" .vc-input it didn't focus itself, which kept the keyboard from ever
  // staying open here - "plaintext-only" isn't matched by that rule, and Chromium WebView supports it)
  return (
    <div className="vc-edit">
      {mq && <MentionPicker items={items} sel={sel} setSel={setSel} onPick={pick} sid={sid} />}
      <div ref={input} className="vc-input vc-edit-input" contentEditable={mobileBridge() ? 'plaintext-only' : true} suppressContentEditableWarning role="textbox" aria-label="Edit message" aria-multiline="true"
        spellCheck autoCorrect="on" autoCapitalize="sentences" onInput={update}
        onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; update(); }}
        onBlur={() => setTimeout(() => setMq(null), 150)}
        onPaste={e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }}
        onKeyDown={e => {
          if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) return;
          const marker = markdownMarker(e);
          if (marker) { e.preventDefault(); markdownShortcut(input.current, view, marker); styleMarkdown(input.current, view); return; }
          if (mq && items.length) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(x => (x + 1) % items.length); return; }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel(x => (x - 1 + items.length) % items.length); return; }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(items[sel] || items[0]); return; }
            if (e.key === 'Escape') { e.preventDefault(); setMq(null); return; }
          }
          if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey || touch) { document.execCommand('insertLineBreak'); setMq(null); } else onSave(serialize(input.current)); }
          if (e.key === 'Escape') onCancel();
        }} />
      {touch
        ? <div className="vc-edit-btns on"><button type="button" className="cancel" onMouseDown={e => e.preventDefault()} onClick={onCancel}>Cancel</button><button type="button" className="save" onMouseDown={e => e.preventDefault()} onClick={() => onSave(serialize(input.current))}>Save</button></div>
        : <div className="vc-edit-foot"><small>Escape to cancel, Enter to save, Shift+Enter for a new line. Ctrl/Cmd+B, I, U; Ctrl/Cmd+Shift+S (strike), C (code).</small></div>}
    </div>
  );
}

// Identity for grouping consecutive messages: a CloudLink/webhook/bridge sender must never merge with an Ember user who happens to share the name.
function authorKey(a) {
  if (!a) return '';
  return [a.bridge || (a.webhook ? 'hook' : 'user'), a.bridge_from || '', a.username || ''].join('');
}

// Nookara people on an instance server can sign what they send. A message from one that carries no signature can't be tied to
// their account: it gets the "Not signed" shield, but keeps their picture and colours (Ikelene 2026-11-13). Only a signature that
// doesn't match takes those away. (Local accounts, bots, webhooks, system lines and Nookara's own servers are exempt.)
const isUnsigned = m => !!m.inst && !isOc(m.inst) /* (nobody can sign on an originChats server) */ && isNookara(m.author?.kind) && !m.signature && !m.author.bot && !m.author.webhook && !m.system && (!m.pending || m.unsigned) && !m.ephemeral;
// 'unsigned' | 'bad' | null: should this message's author picture / colour be withheld?
function useDistrust(m) {
  const v = useChat(s => (m.signature ? s.sigs[sigId(m)] : null));
  return v === 'bad' ? 'bad' : isUnsigned(m) ? 'unsigned' : null;
}
// a signed message is checked here against the author's Nookara key (never taken from the instance's word). A good signature
// shows nothing (that's the normal case); a bad one and an unsigned Nookara message are marked.
// (inside a stack only a bad signature is marked: a stack never mixes signed and unsigned messages, so its head has the shield)
function SigBadge({ m, inStack }) {
  const v = useChat(s => (m.signature ? s.sigs[sigId(m)] : null));
  if (v === 'bad') return <span className="vc-sig bad" data-tip-title="Signature doesn't match" data-tip-kind="danger" data-tip={`This message says it's from ${m.author?.username || 'someone'}, but its signature doesn't check out. It may have been changed or faked.`}><TriangleAlert size={14} /></span>;
  if (v === 'ok' && signedOnHost(m)) return <span className="vc-sig moved" data-tip-title="Signed" data-tip={`Signed on ${signedOnHost(m)} before this server moved. The signature still checks out with ${m.author?.username || 'their'} Nookara key.`}><ShieldCheck size={13} /></span>;
  if (!inStack && isUnsigned(m)) return <span className="vc-sig unsigned" data-tip-title="Not signed" data-tip-kind="warn" data-tip={`This message came without a signature, so Nookara can't confirm it really came from ${m.author.username}.`}><Shield size={14} /></span>;
  return null;
}
// Message info (Manage messages only): the real author behind a message - most of all an alias, marked or not
function messageInfo(m) {
  const a = aliasOf(m), au = m.author || {};
  const kind = au.webhook ? (au.bridge ? `bridge (${au.bridge})` : 'webhook') : au.bot ? 'bot' : au.kind === 'local' ? 'local account' : isNookara(au.kind) ? 'Nookara account' : au.kind || 'account';
  const rows = [
    ['Sent by', `${au.username || 'Unknown'} (${kind})`],
    a && ['Shown as', `${a.name}${a.unmarked ? ' (unmarked alias: looks like a normal message)' : ' (alias, with the mask)'}`],
    a?.unmarked && ['Looks like', a.member ? `${a.member.username} (their name colour and profile card)` : 'nobody here (no member has that name)'],
    au.id && ['Author ID', au.id],
    ['Message ID', m.id],
    ['Sent', new Date(m.created_at).toLocaleString()],
    m.edited_at && ['Edited', new Date(m.edited_at).toLocaleString()],
  ].filter(Boolean);
  const text = (
    <span className="vc-msg-info">
      {a && <span className="vc-msg-info-lead">Sent by bot <b>{au.username}</b> via {a.unmarked ? 'an unmarked' : 'an'} alias. Only people who can manage messages see this.</span>}
      {rows.map(([k, v]) => <span key={k} className="vc-msg-info-row"><b>{k}</b><span>{v}</span></span>)}
    </span>
  );
  ask({ title: 'Message info', text, confirm: au.id ? 'Copy author ID' : 'OK', cancel: 'Close' })
    .then(ok => { if (ok && au.id) navigator.clipboard?.writeText(String(au.id)).then(() => toast('Author ID copied', true)).catch(() => {}); });
}
const subHover = f => { hoverSubs.add(f); return () => hoverSubs.delete(f); };
const useHovered = id => useSyncExternalStore(subHover, () => hovId === id);
// holding Shift turns the hover toolbar into quick Edit + Delete buttons (Delete then skips the "are you sure")
let shiftDown = false;
const shiftSubs = new Set();
const setShift = v => { if (v === shiftDown) return; shiftDown = v; shiftSubs.forEach(f => f()); };
if (typeof window !== 'undefined') {
  addEventListener('keydown', e => { if (e.key === 'Shift') setShift(true); }, true);
  addEventListener('keyup', e => { if (e.key === 'Shift') setShift(false); }, true);
  addEventListener('blur', () => setShift(false));
  document.addEventListener('visibilitychange', () => setShift(false));
}
const useShift = () => useSyncExternalStore(f => { shiftSubs.add(f); return () => shiftSubs.delete(f); }, () => shiftDown);
const ToolsHost = createContext(null);

// Swipe a message left on a touch screen to reply to it (phones: web and the apps). The Android app used to do this in its own
// script by clicking the Reply button inside the message, which the gliding toolbar moved out of the message, so it lives here
// now. Only horizontal drags count (vertical ones scroll, .vc-msg has touch-action: pan-y); swiping right is left alone for the
// drawers. Past 72px it snaps "ready" and a release replies.
const SWIPE_AT = 72;
function useSwipeReply(rootRef, onReply, enabled) {
  const g = useRef(null);
  const reset = () => { const el = rootRef.current; if (el) { el.style.removeProperty('transform'); el.classList.remove('vc-swiping', 'vc-swipe-ready'); } g.current = null; };
  if (!enabled) return {};
  const skip = t => !(t instanceof Element) || t.closest('a,button,input,textarea,[contenteditable],video,audio,.vc-att,.vc-reaction,.vc-filecard,.vc-mp,.vc-tools');
  return {
    onPointerDown: e => { if (e.pointerType !== 'touch' || !e.isPrimary || skip(e.target)) return; g.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null, ready: false }; },
    onPointerMove: e => {
      const s = g.current; const el = rootRef.current;
      if (!s || s.id !== e.pointerId || !el) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 12) s.axis = Math.abs(dx) > Math.abs(dy) * 1.35 && dx < 0 ? 'x' : 'y';
      if (s.axis !== 'x') return;
      el.classList.add('vc-swiping');
      el.style.transform = `translateX(${Math.max(-96, Math.min(0, dx * 0.8))}px)`;
      const ready = dx <= -SWIPE_AT;
      el.classList.toggle('vc-swipe-ready', ready);
      if (ready && !s.ready) { try { navigator.vibrate?.(10); } catch { /* no vibration */ } }
      s.ready = ready;
    },
    onPointerUp: e => { const s = g.current; if (!s || s.id !== e.pointerId) return; const go = s.axis === 'x' && e.clientX - s.x <= -SWIPE_AT; reset(); if (go) onReply(); },
    onPointerCancel: reset,
  };
}

function Message({ m, head, revealed, ctx, canMod, onReply, onUser: openUser, editing, setEditing, view, fresh }) {
  const toolsEl = useContext(ToolsHost);
  const hovered = useHovered(String(m.id));
  const shift = useShift() && hovered;
  const rootRef = useRef(null);
  const [tr, setTr] = useState(null); // a translation shown under the text: { loading } | { text, from, same, local }
  const linkPreviews = useChat(s => s.settings.link_previews !== false);
  const hook = !!m.author?.webhook;
  // on an instance: Nookara people get their Nookara profile, local accounts / bots a plain card (never a Nookara lookup by name)
  // an aliased bot message: the card is the real bot's, with a "Posting as alias" line. An unmarked alias (server setting) whose
  // name matched a member opens THAT member's card and takes their colour; one that matched nobody opens the bot's plain card.
  const alias = aliasOf(m);
  const unmarked = isUnmarked(alias);
  const aliasMember = useFace(useMemo(() => { const a = aliasMemberOf(alias); return a && m.inst ? { ...a, inst: m.inst } : a; }, [alias?.member, m.inst])); // eslint-disable-line react-hooks/exhaustive-deps
  const sysAuthor = !!m.author?.system; // a server's system bot: it is the server talking, there is no profile to open
  const onUser = (name, el) => (sysAuthor ? undefined : aliasMember
    ? openUser(aliasMember.username, el, 'right', m.inst ? { ...alias.member, inst: m.inst } : undefined)
    : openUser(name, el, 'right', m.inst ? (alias && !unmarked ? { ...m.author, alias_name: alias.name } : m.author) : undefined));
  const author = useFace(m.author); // a Nookara person on an instance: their live Nookara picture / colour / rank
  const shown = useName(m.author && m.inst ? { ...m.author, inst: m.inst } : m.author); // display name (displayNames.js), else the username
  // what it replies to; on an Ember server a reply whose message was deleted keeps reply_to with no reply: "Deleted message"
  const reply = m.reply || (m.inst && m.reply_to != null && String(m.reply_to) !== '0' ? { id: String(m.reply_to), deleted: true } : null);
  const replyAlias = replyAliasOf(m.reply);
  const replyAuthor = useFace(useMemo(() => (reply?.author && m.inst ? { ...reply.author, inst: m.inst } : reply?.author), [reply?.author, m.inst]));
  useEffect(() => { if (m.inst && faceId(m.author)) wantNookaraFaces([m.author]); }, [m.inst, faceId(m.author)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const a = aliasMemberOf(alias); if (m.inst && faceId(a)) wantNookaraFaces([a]); }, [m.inst, faceId(alias?.member)]); // eslint-disable-line react-hooks/exhaustive-deps
  // somebody I blocked, in a server: "Blocked User" with the default picture, and the whole message under a cover until clicked
  // (only for me; everyone else sees them as usual). The real name stays behind the clicks, so their menu can still unblock.
  const blockedAuthor = useBlocked(view.kind === 'channel' && !hook && !m.system ? m.author : null, m.inst);
  const replyBlocked = useBlocked(view.kind === 'channel' ? reply?.author : null, m.inst);
  const [unmasked, setUnmasked] = useState(false);
  const blockMode = useSyncExternalStore(subscribeLook, () => getLook().blocked); // Settings > Blocking: hide / button / show
  const masked = blockedAuthor && !unmasked && !revealed && blockMode !== 'show';
  const mine = !hook && isMineMsg(m);
  // what this message can do here (menu + hover toolbar): msg-actions.js
  const caps = messageCaps(view, m, { mine, canMod, canPost: ctx.canPost, canPin: ctx.canPin ?? canMod, canReact: ctx.canReact });
  const canReplyHere = caps.reply, canReact = caps.react;
  const reactId = reactionId(m);
  const starHere = useStarboardFor(view.sid, view.cid) && canReact && view.kind === 'channel';
  const starred = starHere && starredByMe(m, ctx.me);
  const forward = () => dispatchEvent(new CustomEvent('vc-dialog', { detail: { kind: 'forward', message: m, from: view } }));
  const togglePin = () => apiFetch(pinPath(view, m), { method: m.pinned ? 'DELETE' : 'PUT', inst: instOpt(m.channel) }).then(() => toast(m.pinned ? 'Unpinned.' : 'Pinned.', true)).catch(e => toast(errorText(e.message)));
  const sref = saveRef(view, m);
  const toggleSave = () => { const id = savedIdOf(sref); if (id) unsaveMessage(id); else saveMessage(view, m); };
  const toggleTranslate = () => {
    if (tr) { setTr(null); return; }
    setTr({ loading: true });
    translate(m.body, { encrypted: !!m.sealed || (view.kind === 'dm' && !m.notEncrypted) })
      .then(r => setTr(r ? (r.same ? { ...r, text: null } : r) : null))
      .catch(e => { setTr(null); toast(e.message === 'translate_unavailable' ? "Translation isn't available right now." : e.message === 'rate_limited' ? 'Too many translations - try again in a minute.' : "Couldn't translate that."); });
  };
  const { nodes, images, media, jumbo, links, invites, sticker: pSticker } = useMemo(() => renderBody(m.body, isLegacyMessage(m) ? { ...ctx, legacy: true } : ctx), [m.body, ctx]); // eslint-disable-line react-hooks/exhaustive-deps
  const ocInvites = links.some(parseOcInvite), plain = ocInvites ? links.filter(u => !parseOcInvite(u)) : links; // (invites to originChats servers have their own card, everywhere)
  // an originChats server makes the previews itself (suppress_embeds), except of what Ember has its own card for; one that makes none: Nookara does
  const onOc = isOcOrigin(m.inst), own = onOc && m.suppress_embeds, previews = own ? plain.filter(hasOwnCard) : plain;
  const embeds = onOc || ocInvites ? m.embeds?.filter(e => !(ocInvites && parseOcInvite(e.url)) && !(own && e.link && previews.some(u => sameLink(u, e.url))) && !(e.direct && (ctx?.linkImages === false || images.some(u => sameLink(u, e.direct))))) : m.embeds;
  const previewInst = view.kind === 'dm' || onOc ? undefined : instOpt(m.channel);
  const mentionsMe = isMention(m);
  const nameKey = useNameStyle(view.sid, aliasMember || author); // (an unmarked alias that matched a member: their colour + role icon)
  const nameLook = useNameLook(view.sid, alias ? aliasMember || null : author); // their font / gradient / hover animation (nameLook.jsx)
  const distrust = useDistrust(m);
  // pronouns come from the viewer's own profile lookup (friends-only profiles hide them), not the broadcast author object
  const pronouns = usePronouns(m.author?.username, !!head && !hook && !m.system && !m.author?.bot && !!m.author?.username && m.author.username !== 'System' && m.author?.kind !== 'local' && !blockedAuthor);
  async function saveEdit(value) {
    const t = view.sid ? encodeRoleMentions(value.trim(), view.sid) : value.trim();
    setEditing(null);
    if (t === m.body.trim()) return;
    try { await editMessage(m.id, t, m); } catch (e) { toast(errorText(e.message)); }
  }
  async function remove(e) {
    if (!e.shiftKey && !(await ask({ title: 'Delete this message?', text: 'Tip: hold Shift while clicking delete to skip this.', confirm: 'Delete', danger: true }))) return;
    try { await deleteMessage(view, m); } catch (er) { toast(errorText(er.message)); }
  }
  // DM calls leave a line: "[Voice call] started a call" / "call ended - 3 minutes" / "missed call",
  // sent by the caller and shared by both people - worded from the viewer's side (callText.js)
  const callLine = !m.system && CALL_LINE.test(m.body || '') && callLineText(m.body, { caller: m.author?.username, me: ctx.me, other: view.kind === 'dm' ? view.username : null });
  if (callLine) {
    return (
      <div className={`vc-msg vc-sys k-call${callLine.missed ? ' missed' : ''} vl-in`}>
        <span className="vc-sys-ico"><Phone size={14} /></span>
        <div className="vc-sys-body">{callLine.before}{callLine.name && <b>{callLine.name}</b>}{callLine.after}<span className="vc-time">{stampOf(m.created_at)}</span></div>
      </div>
    );
  }
  // a plugin's quiet line ("Steve joined the game")
  if (m.app?.style === 'event') {
    return (
      <div className={`vc-msg vc-sys dy-ev t-${m.app.tone || 'neutral'} vl-in`} data-id={m.id}>
        <span className="vc-sys-ico"><PluginIcon name={m.app.icon || 'info'} size={15} /></span>
        <div className="vc-sys-body">{m.author?.pfp && <img src={m.author.pfp} alt="" width={16} height={16} referrerPolicy="no-referrer" />}<b style={m.app.color ? { color: m.app.color } : undefined}>{m.author?.username}</b> {m.app.badges?.length > 0 && <span className="dy-badges name">{m.app.badges.map((b, i) => <PluginBadge key={i} b={b} />)} </span>}{nodes}<span className="vc-time">{stampOf(m.created_at)}</span><MessageParts m={m} /></div>
      </div>
    );
  }
  // Ember Link: joins / leaves / deaths / advancements from Minecraft are compact rows
  if (m.author?.bridge === 'minecraft' && /^mc_/.test(m.sys_kind || '')) return <GameEventLine m={m} />;
  if (m.ephemeral && !m.interaction_id) {
    return (
      <div className="vc-msg vc-sys vc-eph vl-in">
        <span className="vc-sys-ico"><Coins size={15} /></span>
        <div className="vc-sys-body">{m.body}<span className="vc-eph-tag">Only you can see this - <a href={siteHref("/me#chat")} target="_blank" rel="noopener noreferrer">turn these off</a></span></div>
      </div>
    );
  }
  if (m.system) {
    return (
      <div className={`vc-msg vc-sys vl-in${m.sys_kind ? ` k-${m.sys_kind}` : ''}`}>
        <span className="vc-sys-ico">{m.sys_kind === 'join' ? <ArrowRight size={15} /> : m.sys_kind === 'leave' ? <ArrowLeft size={15} /> : m.sys_kind === 'pin' ? <Pin size={14} /> : m.sys_kind === 'poll' ? <ChartBar size={15} /> : <CornerUpRight size={14} />}</span>
        <div className="vc-sys-body">{nodes}{m.sys_kind === 'pin' && <> <button type="button" className="vc-sys-link" onClick={() => dispatchEvent(new Event('vc-open-pins'))}>See all pinned messages</button></>}<span className="vc-time">{stampOf(m.created_at)}</span></div>
      </div>
    );
  }
  const openMsgMenu = e => {
    if (e.target.closest('textarea, input, [contenteditable]') || m.pending) return;
        if (!hook && !sysAuthor && e.target.closest('.vc-msg-av, .vc-msg-name')) { const el = e.target.closest('.vc-msg-av, .vc-msg-name'); userMenu(e, aliasMember?.username || name, { sid: view.sid, onProfile: () => onUser(name, el) }); return; }
        if (m.ephemeral) { openMenu(e, [{ label: 'Dismiss message', icon: X, onClick: () => dismissEphemeral(view, m) }]); return; }
        const reactionAnchor = rootRef.current.getBoundingClientRect();
        messageMenu(e, m, view, {
          me: ctx.me, canReply: canReplyHere, onReply: () => onReply(m), canEdit: caps.edit && !m.poll?.voters, onEndPoll: m.poll && !isOver(m.poll) && (mine || canMod) ? () => askEndPoll(m) : null, onEdit: () => setEditing(m.id), onForward: caps.forward ? forward : null, canCopyLink: caps.copyLink,
          canPin: caps.pin && !hook, onPin: togglePin,
          canDelete: caps.del, onDelete: () => remove({ shiftKey: false }),
          onReact: canReact ? () => openReactionPicker(reactId, reactionAnchor, instOpt(m.channel)) : null,
          onInfo: view.kind === 'channel' && canMod && !m.system ? () => messageInfo(m) : null, // staff only: who really sent it
          onQuote: !hook && (m.body || m.attachments?.length) ? () => openQuoteMaker({ text: m.body ? plainText(m.body, view.sid ? instOf(view.sid) : undefined, view.sid) : '[Attachment]', name: shown || name, picture: author?.pfp || null }) : null,
          onSave: sref ? toggleSave : null, saved: !!savedIdOf(sref), onTranslate: m.body ? toggleTranslate : null, translated: !!tr,
        });
  };
  const swipe = useSwipeReply(rootRef, () => onReply(m), canReplyHere && !editing && !m.pending && !m.failed && !m.system);
  if (blockedAuthor && blockMode === 'hide' && !revealed) return null;
  const name = m.author?.username || 'Unknown';
  return (
    <div className={`vc-msg${head ? ' head' : ''}${m.pending ? ' pending' : ''}${m.failed ? ' failed' : ''}${mentionsMe ? ' mention' : ''}${editing ? ' editing' : ''}${mine ? ' mine' : ''} ${hovered ? ' hov' : ''} ${fresh === 'live' ? (isMineMsg(m) ? 'vc-in-mine' : 'vc-in-live') : fresh === 'done' ? '' : 'vl-in'}`} data-id={m.id}
      ref={rootRef} onContextMenu={e => openMsgMenu(e)} {...swipe}>
      {m.statusReply && (
        <div className="vc-reply-to vc-status-reply">
          <span className="vc-reply-line" />
          <MessageSquareQuote size={13} />
          <b>{m.author?.username === ctx.me ? 'You replied to their status' : 'Replied to your status'}</b>
          <span className="vc-sr-quote">{m.statusReply}</span>
        </div>
      )}
      {reply && (
        <div className="vc-reply-to" onClick={e => { const row = document.querySelector(`.vc-msg[data-id="${reply.id}"]`); if (reply.deleted) return; if (row) scrollToMessage(row, { smooth: motionOK(e.currentTarget) }); else if (reply.id && String(reply.id) !== '0') jumpToMessage(view, reply.id); }}>
          <span className="vc-reply-line" />
          {replyAuthor ? <Avatar user={replyBlocked ? blockedFace(replyAuthor) : aliasFace(replyAlias, replyAuthor)} size={16} /> : null}
          {reply.deleted
            ? <span className="vc-reply-text vc-reply-earlier">Deleted message</span>
            : reply.earlier
            ? <span className="vc-reply-text vc-reply-earlier">Replying to an earlier message</span>
            : replyBlocked
            ? <><b className="vc-blocked-name">{BLOCKED_NAME}<BlockedMark size={11} /></b><span className="vc-reply-text vc-blocked-quote">Message from someone you blocked</span></>
            : <><b style={replyAuthor?.color ? { color: replyAuthor.color } : undefined}>{replyAlias ? replyAlias.name : <NameText u={replyAuthor} fallback="Nookara" />}</b>
              {replyAlias && <AliasMark alias={replyAlias} by={replyAuthor} size={12} />}
              <ReplyText body={reply.body} ctx={ctx} /></>}
        </div>
      )}
      <InteractionLine m={m} sid={view.sid} onUser={onUser} />
      {head ? (
        hook ? <span className="vc-msg-av hook">{m.author.pfp ? <img src={m.author.pfp} alt="" /> : m.author.bridge ? <span className="vc-av-l">{(m.author.username || '?')[0].toUpperCase()}</span> : <Webhook size={20} />}</span>
          : <button type="button" className={`vc-msg-av${sysAuthor ? ' sys' : ''}`} onClick={e => onUser(name, e.currentTarget)}><Avatar user={blockedAuthor ? blockedFace(author) : distrust === 'bad' ? { ...author, pfp: null } : aliasFace(alias, author, aliasMember)} size={40} /></button>
      ) : (
        <span className="vc-msg-gut">{timeOf(m.created_at)}</span>
      )}
      <div className="vc-msg-main">
        {head && (
          <div className="vc-msg-head">
            {hook ? <><span className="vc-msg-name hook" style={m.app?.color ? { color: m.app.color } : undefined}>{name}</span>{m.app ? <><span className="vc-app-tag" title={`Posted by the plugin ${m.app.plugin || m.app.name}`}>{m.app.name || 'PLUGIN'}</span>{m.app.badges?.length > 0 && <span className="dy-badges name">{m.app.badges.map((b, i) => <PluginBadge key={i} b={b} />)}</span>}</> : m.author.staff ? <><span className="vc-app-tag staff">STAFF</span>{m.staffBy && <small className="vc-staff-by">sent by {m.staffBy} (only staff see this)</small>}</> : m.author.bridge === 'cloudlink' ? <><span className="vc-app-tag cl" title="This message came in over the channel's CloudLink bridge.">CLOUDLINK</span>{m.author.bridge_from && <span className="vc-game-tag" title="The chat it came from before CloudLink">{m.author.bridge_from}</span>}</> : m.author.bridge ? <><span className="vc-plat-tag" title={m.author.bridge === 'minecraft' ? 'Sent from the linked Minecraft server.' : m.author.bridge === 'matrix' ? 'This message was sent from the linked Matrix room.' : `This message was sent from the linked ${PLATFORM_NAMES[m.author.bridge] || m.author.bridge} community.`}><PlatformIcon p={m.author.bridge} size={16} /></span>{m.author.bridge_from && <span className="vc-game-tag" title="The server it was sent from">{m.author.bridge_from}</span>}</> : <span className="vc-app-tag">APP</span>}</> : <>
            {blockedAuthor
              ? <><button type="button" className="vc-msg-name vc-blocked-name" onClick={e => onUser(name, e.currentTarget)}>{BLOCKED_NAME}</button><BlockedMark /></>
              : <><button type="button" className={`vc-msg-name${sysAuthor ? ' sys' : ''}`} style={colorFrom(nameKey) && distrust !== 'bad' ? { color: colorFrom(nameKey) } : undefined} onClick={e => onUser(name, e.currentTarget)} title={!alias && shown !== (ctx?.handleOf?.(name) || name) ? `@${tilde(ctx?.handleOf?.(name) || name)}` : undefined}>{nameLook && !sysAuthor && distrust !== 'bad' && (!alias || unmarked) ? <LookName user={nameLook} color={colorFrom(nameKey)} hostSel=".vc-msg">{alias ? alias.name : shown || name}</LookName> : alias ? alias.name : shown || name}</button>
                {alias && !unmarked ? <AliasMark alias={alias} by={author} /> : <NameDecor sid={view.sid} user={aliasMember || author} />}{!alias && !sysAuthor && distrust !== 'bad' && <ServerTagChip user={author} small />}</>}{m.author?.bot && !unmarked && <BotTag verified={!!m.author.verified} system={sysAuthor} />}<SigBadge m={m} />{m.via && <ViaBadge via={m.via} inst={m.inst} />}</>}
            {pronouns && <span className="vc-pronouns" title="Pronouns">{pronouns}</span>}
            <span className="vc-time" title={new Date(m.created_at).toLocaleString()}>{stampOf(m.created_at)}</span>
            {m.pinned && <span className="vc-pinned-mark" title="Pinned"><Pin size={12} /></span>}
          </div>
        )}
        {masked ? <button type="button" className="vc-blocked-cover" onClick={() => setUnmasked(true)}>1 blocked message - click to show</button> : <>
        {m.interaction?.thinking ? <Thinking m={m} /> : editing ? <EditMessageInput m={m} view={view} onSave={saveEdit} onCancel={() => setEditing(null)} /> : (
          (nodes.length > 0) && <div className={`vc-text${m.poll ? ' vc-poll-q' : jumbo ? ' jumbo' : ''}`}>{nodes}{!head && <SigBadge m={m} inStack />}{m.edited_at && <span className="vc-edited" title={stampOf(m.edited_at)}>(edited)</span>}</div>
        )}
        {tr && <Translation tr={tr} ctx={ctx} onHide={() => setTr(null)} />}
        {m.poll && <Poll m={m} ctx={ctx} />}
        {m.captcha && <MessageCaptcha m={m} />}
        <GameInvites invites={invites} />
        <Embeds list={embeds} ctx={ctx} />
        <ThemeLinks urls={links} mine={mine} by={name} />
        {ocInvites && <OcInviteCards urls={links} inst={previewInst} priv={view.kind === 'dm' || view.kind === 'group' || view.kind === 'notes'} look={linkPreviews && !view.dm && (!m.suppress_embeds || isOcOrigin(m.inst))} />}
        {m.sealed?.v === 2 ? <SealedPreview p={m.sealed.preview} /> : !view.dm && !m.pending && (own || (!m.embeds?.length && !m.suppress_embeds)) && ( /* (suppress_embeds: the author can't embed links there) */linkPreviews ? <LinkEmbeds urls={previews} inst={previewInst} priv={view.kind === 'dm' || view.kind === 'group' || view.kind === 'notes'} /> : <PreviewOnAsk urls={previews} inst={previewInst} priv={view.kind === 'dm' || view.kind === 'group' || view.kind === 'notes'} />)}
        <E2eeMessageNote m={m} view={view} />
        {(m.sticker || pSticker) && <StickerView s={m.sticker || pSticker} sid={m.sticker ? view.sid : null} />}
        <OpenedAttachments list={[...(m.attachments || []), ...media]} extra={images} m={m} Attachments={Attachments} />
        {m.uploading && <UploadBar m={m} view={view} />}
        <Reactions m={m} me={ctx.me} canReact={canReact} />
        <MessageComponents m={m} view={view} />
        <MessageParts m={m} />
        </>}
        {m.ephemeral && <EphemeralNote m={m} view={view} />}
        {m.failed && (
          <div className="vc-fail"><AlertCircle size={13} /> {view.kind === 'dm' ? dmErrorText(m.failed) : errorText(m.failed)}
            <button type="button" onClick={() => retryFailed(view, m)}>Try again</button>
            <button type="button" onClick={() => dropFailed(view, m.nonce)}>Remove</button>
          </div>
        )}
        {m.queued && !m.failed && <div className="vc-queued"><span className="vc-ring" aria-hidden="true" /> {m.inflight ? 'Sending...' : "Waiting to send - it goes as soon as you're back online"}</div>}
        <span className="vc-bb-time" title={new Date(m.created_at).toLocaleString()}>{stampOf(m.created_at)}{m.edited_at ? ' · edited' : ''}</span>
      </div>
      {hovered && toolsEl && (m.failed || (m.queued && !m.inflight)) && !m.uploads && createPortal(
        <div className="vc-tools vc-tools-quick" key={`${m.id}-out`}>
          <button type="button" title={m.failed ? 'Try sending it again' : 'Try sending it now'} onClick={() => retryFailed(view, m)}><RotateCw size={16} /><span>Retry</span></button>
          <button type="button" className="danger" title="Delete it (it was never sent)" onClick={() => dropFailed(view, m.nonce)}><Trash2 size={16} /><span>Delete</span></button>
        </div>, toolsEl)}
      {hovered && toolsEl && !m.pending && !m.failed && !editing && !m.ephemeral && createPortal(
        shift && (caps.edit || caps.del) ? (
          <div className="vc-tools vc-tools-quick" key={`${m.id}-quick`}>
            {caps.edit && <button type="button" title="Edit" onClick={() => setEditing(m.id)}><Pencil size={16} /><span>Edit</span></button>}
            {caps.del && <button type="button" className="danger" title="Delete now (no question while Shift is held)" onClick={() => remove({ shiftKey: true })}><Trash2 size={16} /><span>Delete</span></button>}
          </div>
        ) : <div className="vc-tools" key={m.id}>
          {canReact && <><QuickReactions id={reactId} inst={instOpt(m.channel)} selected={(m.reactions || []).filter(r => r.users?.includes(ctx.me)).map(r => r.emoji)} onDone={() => {}} limit={4} className="vc-tools-react" sid={view.kind === 'channel' ? view.sid : null} /><button type="button" title="Add reaction" onClick={e => openReactionPicker(reactId, e.currentTarget, instOpt(m.channel))}><SmilePlus size={17} /></button><span className="vc-tools-sep" aria-hidden="true" /></>}
          {starHere && <button type="button" title={starred ? 'Take your star back' : 'Star it (for the starboard)'} className={`vc-star-tool${starred ? ' on' : ''}`} onClick={() => setReaction(m.id, STAR, !starred, instOpt(m.channel))}><Star size={15} fill={starred ? 'currentColor' : 'none'} /></button>}
          {canReplyHere && <button type="button" title="Reply" onClick={() => onReply(m)}><Reply size={17} /></button>}
          {caps.edit && <button type="button" title="Edit" onClick={() => setEditing(m.id)}><Pencil size={16} /></button>}
          <button type="button" title="More (hold Shift for quick edit and delete)" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); openMsgMenu({ clientX: Math.max(8, r.right - 250), clientY: r.bottom + 6, target: e.currentTarget, preventDefault() {}, stopPropagation() {} }); }}><Ellipsis size={17} /></button>
        </div>, toolsEl)}
    </div>
  );
}

// A row only draws again when something it shows changed. MessageList re-renders on every presence ping, member list
// refresh and new message; without this every row (markdown, embeds, a dozen store reads each) ran again each time,
// which is what made long channels heavy on phones. The callbacks it gets are stable (MessageList keeps them in refs).
const sameRow = (a, b) => a.m === b.m && a.head === b.head && a.ctx === b.ctx && a.canMod === b.canMod && a.editing === b.editing && a.fresh === b.fresh && a.view === b.view && a.onReply === b.onReply && a.onUser === b.onUser && a.setEditing === b.setEditing;
const MessageRow = memo(Message, sameRow);

// who's in a server, minus their presence: the part of the member list a message row shows (mention names and colours).
// Cached per list, so a presence update (a new list with the same people) doesn't redraw the conversation
const memberSigs = new WeakMap();
function memberSig(list) {
  if (!list) return '';
  let sig = memberSigs.get(list);
  if (sig == null) {
    sig = list.map(x => `${x.username}${x.nick || ''}${x.display_name || ''}${x.color || ''}${x.roles ? JSON.stringify(x.roles) : ''}`).join('');
    memberSigs.set(list, sig);
  }
  return sig;
}

// a message that didn't go: from the outbox when it's there (it keeps its reply and files), else sent again as it was
function retryFailed(view, m) {
  if (retryQueued(m.nonce)) return;
  dropFailed(view, m.nonce);
  sendMessage(view, m.body, m.uploads ? { replyTo: m.replyTo, attachments: m.ready, uploads: m.uploads } : { replyTo: m.reply, attachments: m.attachments });
}

function Translation({ tr, ctx, onHide }) {
  const r = useMemo(() => (tr.text ? renderBody(tr.text, ctx) : null), [tr.text, ctx]);
  return (
    <div className="vc-translation">
      <div className="vc-translation-top"><Languages size={13} />
        <span>{tr.loading ? 'Translating...' : tr.same ? `Already in ${langName(tr.from)}` : `Translated${tr.from ? ` from ${langName(tr.from)}` : ''}${tr.local ? ' on this device' : ''}`}</span>
        {!tr.loading && <button type="button" onClick={onHide}>Hide</button>}
      </div>
      {r && <div className="vc-text">{r.nodes}</div>}
    </div>
  );
}

const motionOK = el => { try { return !el.closest('.vc.still') && !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// frozen: messages kept from the last visit (msgCache.js), shown greyed while the server connects - nothing loads or reacts
export function MessageList({ view, onUser, onReply, canPost, canMod, canPin, canReact = true, channels, title, frozen = null }) {
  const key = keyOf(view);
  const live = useChat(s => s.msgs[key]);
  const box = frozen ? { list: frozen, loaded: true, hasMore: true } : live;
  const me = useChat(s => (view.sid && isInst(view.sid) ? s.instances.find(i => i.origin === instOf(view.sid))?.user?.username : s.me?.username)); // who I am in this conversation (an instance has its own account for me)
  const hiding = useChat(s => `${s.blocks?.length || 0}.${s.ignores?.length || 0}.${s.hidden.map(e => e.key + e.mode).join()}`); // (redraw when the lists change)
  const blockMode = useSyncExternalStore(subscribeLook, () => getLook().blocked);
  const [revealed, setRevealed] = useState(() => new Set()); // blocked messages opened with a click
  const scroller = useRef(null);
  const anchor = useRef(null); // keeps the view still while things load (scrollAnchor.js)
  const [editing, setEditing] = useState(null);
  // the hover toolbar: one element that glides to the message under the mouse, fades out when the mouse leaves the list
  const [toolsEl, setToolsEl] = useState(null);
  const hideTimer = useRef(null);
  const onHoverMove = e => {
    if (e.pointerType !== 'mouse' || !toolsEl) return;
    if (toolsEl.contains(e.target)) { clearTimeout(hideTimer.current); hideTimer.current = null; return; }
    const el = e.target.closest?.('.vc-msg[data-id]');
    // off every message (the empty space above them, the channel intro, a date line...): let go like leaving the list
    if (!el || el.classList.contains('vc-sys') || el.classList.contains('editing')) { if (hovId != null && !hideTimer.current) onHoverLeave(); return; }
    clearTimeout(hideTimer.current); hideTimer.current = null;
    const top = el.offsetTop;
    const first = !toolsEl.classList.contains('on');
    if (first) toolsEl.style.transition = 'none';
    toolsEl.style.transform = `translateY(${top}px)`;
    if (first) { void toolsEl.offsetHeight; toolsEl.style.transition = ''; }
    toolsEl.classList.add('on');
    setHovered(el.dataset.id);
  };
  const onHoverLeave = () => {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => { toolsEl?.classList.remove('on'); hideTimer.current = setTimeout(() => { hideTimer.current = null; if (!toolsEl?.classList.contains('on')) setHovered(null); }, 180); }, 120);
  };
  useEffect(() => () => { clearTimeout(hideTimer.current); setHovered(null); }, [key]);
  // a message that is still sending stays out of sight until the server has it (then it appears and animates in once); failed ones and uploads with progress show
  const list = useMemo(() => (box?.list || []).filter(m => !m.pending || m.failed || m.uploading || m.uploads || m.waiting || m.queued), [box?.list]);
  const linkImages = useChat(s => s.settings.link_images);
  const roles = useChat(s => (view.sid ? s.detail[view.sid]?.roles : null));
  const blocks = useChat(s => s.blocks);
  const hiddenList = useChat(s => s.hidden);
  const membersSig = useChat(s => (view.sid ? memberSig(s.members[view.sid]) : ''));
  // the parent hands new callbacks on each of its renders: rows get stable ones that call the latest
  const latest = useRef({});
  latest.current = { onUser, onReply };
  const rowOnUser = useCallback((...a) => latest.current.onUser?.(...a), []);
  const rowOnReply = useCallback((...a) => latest.current.onReply?.(...a), []);
  const ctx = useMemo(() => ({
    me, canPost, canPin, canReact, channels, linkImages, roles, sid: view.sid || null, inst: view.sid ? instOf(view.sid) : NOOKARA,
    onUser: (u, el) => latest.current.onUser?.(u, el),
    onChannel: c => go({ kind: 'channel', sid: view.sid, cid: c.cid }),
    onLink: openLink,
    isBlocked: view.kind === 'channel' && (blocks?.length || hiddenList.length) ? n => isBlockedName(view.sid, n) : null, // @mentions of somebody I blocked
    // @mentions show the display name: the server's member (an Ember server's own name wins there), else Nookara's (displayNames.js)
    handleOf: view.kind === 'dm' || view.kind === 'group' || view.dm ? n => fullHandle(n, view.sid ? instOf(view.sid) : NOOKARA) : null, // in DMs: username@domain
    personOf: n => (view.sid ? getState().members[view.sid] : null)?.find(x => x.username.toLowerCase() === String(n).toLowerCase()) || (view.sid && isInst(view.sid) ? { username: n, kind: 'local', inst: true } : { username: n }),
  }), [me, canPost, canPin, canReact, channels, view.sid, view.kind, view.dm, linkImages, roles, blocks, membersSig, hiddenList]); // eslint-disable-line react-hooks/exhaustive-deps

  // opening a conversation always starts at the bottom; unread messages get a "New" line and a banner at the top
  // to jump up to them (it goes away by itself after 5 s if you leave it)
  const jump = useRef(null);
  const lastKey = useRef(null);
  const [newFrom, setNewFrom] = useState(null);
  const [unreadBar, setUnreadBar] = useState(null); // { id, count, at }
  useLayoutEffect(() => { jump.current = takeJump(key); setNewFrom(null); setUnreadBar(null); }, [key]);
  // (the countdown is the thin line along its bottom - a CSS animation that pauses while you hover it)
  useEffect(() => {
    if (!unreadBar?.out) return undefined;
    const t = setTimeout(() => setUnreadBar(null), 220);
    return () => clearTimeout(t);
  }, [unreadBar?.out]);
  function jumpToUnread() {
    const el = scroller.current;
    const row = el?.querySelector(`.vc-msg[data-id="${unreadBar?.id}"]`);
    setUnreadBar(null);
    if (!row) return;
    anchor.current?.toRow(row, { smooth: motionOK(el), at: 56 });
  }
  // each conversation starts at the bottom with its own anchor (before the list below is looked at)
  const content = useRef(null);
  useLayoutEffect(() => {
    lastKey.current = null;
    setEditing(null);
    const a = createScrollAnchor({ el: scroller.current, content: content.current, column: column.current });
    anchor.current = a;
    a.toBottom();
    // pictures, embeds and link previews finish loading after the message lands, and the composer grows and shrinks
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { a.hold(); colH.current = column.current?.offsetHeight || 0; });
    ro?.observe(content.current); ro?.observe(scroller.current);
    return () => { ro?.disconnect(); a.destroy(); };
  }, [key]);
  // the unread banner takes room above the list without changing its size
  // a window of older messages (after a jump): its end isn't the bottom, so nothing sticks to it. box.at: where the list that just came starts
  useLayoutEffect(() => {
    const a = anchor.current;
    a.follow(!box?.newer);
    if (!box?.at || Date.now() - box.at.t > 3000) return; // (an old one: the conversation was opened again since)
    const row = box.at.id && scroller.current.querySelector(`.vc-msg[data-id="${CSS.escape(String(box.at.id))}"]`);
    if (row) a.toRow(row); else if (box.at.end) a.toBottom();
  }, [box?.at, !!box?.newer]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { anchor.current?.hold(); }, [!!unreadBar]); // eslint-disable-line react-hooks/exhaustive-deps
  // keep the view at the bottom while you're at the bottom; keep your place when older ones load
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const last = list[list.length - 1];
    const lk = last ? (last.nonce || last.id) : null;
    // you just sent something: always go to the bottom
    if (last && lk !== lastKey.current && last.author?.username === me && (last.pending || Date.now() - last.created_at < 15000)) anchor.current.toBottom();
    lastKey.current = lk;
    if (jump.current && box?.loaded && list.length) {
      const j = jump.current;
      jump.current = null;
      const first = j.count ? list.filter(m => m.author?.username !== me).slice(-j.count)[0] : list.find(m => !m.pending && /^\d+$/.test(String(m.id)) && BigInt(m.id) > BigInt(j.after || 0) && m.author?.username !== me);
      if (first) {
        setNewFrom(first.id);
        const at = list.indexOf(first);
        const count = list.slice(at).filter(m => m.author?.username !== me).length;
        // only worth a banner when the first new one isn't already on screen at the bottom
        requestAnimationFrame(() => {
          const row = el.querySelector(`.vc-msg[data-id="${first.id}"]`);
          if (row && row.offsetTop < el.scrollHeight - el.clientHeight - 40) setUnreadBar({ id: first.id, count, at: Date.now() });
        });
      }
    }
    // The pinned view jumps straight to the new bottom; the column then starts that far below and glides back up (FLIP): the
    // rows already on screen rise by the new message's height and the new row comes up from under the list, i.e. out of the
    // composer. The column sits inside an overflow:clip box so its transform can't inflate scrollHeight (that made the
    // resize / scroll handlers fight the glide). A second message mid-glide carries on from where the first had got to.
    const col = column.current, colNow = col?.offsetHeight || 0, grew = colNow - colH.current;
    colH.current = colNow;
    const glide = liveNew.current && anchor.current.stuck && grew > 0 && colNow - grew > 0 && col.animate && motionOK(el);
    liveNew.current = false;
    anchor.current.hold();
    if (glide) {
      let from = Math.min(grew, el.clientHeight);
      if (slide.current) { try { from += new DOMMatrix(getComputedStyle(col).transform).m42; } catch { /* none */ } slide.current.cancel(); }
      const an = col.animate([{ transform: `translateY(${from}px)` }, { transform: 'translateY(0)' }], { duration: 340, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      slide.current = an;
      an.onfinish = an.oncancel = () => { if (slide.current === an) slide.current = null; };
    }
  }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const go2 = e => { if ((!e.detail || e.detail === key) && !getState().msgs[key]?.newer) anchor.current?.toBottom(); };
    addEventListener('vc-sent', go2);
    return () => removeEventListener('vc-sent', go2);
  }, [key]);
  useEffect(() => {
    // Up arrow in an empty composer edits your last message
    const onEditLast = () => {
      const last = [...list].reverse().find(m => m.author?.username === me && !m.pending && !m.system);
      if (last && (view.kind === 'channel' || (view.kind === 'dm' && last.imId) || (view.kind === 'notes' && last.noteId))) setEditing(last.id);
    };
    addEventListener('vc-edit-last', onEditLast);
    return () => removeEventListener('vc-edit-last', onEditLast);
  }, [list, me, view.kind]);
  function onScroll() {
    const el = scroller.current;
    anchor.current?.scrolled();
    // (older ones load well before the top is reached, once you're reading back)
    if (box?.newer && !box.loading && el.scrollHeight - el.scrollTop - el.clientHeight < 1200) loadNewer(view);
    else if (!frozen && el.scrollTop < (anchor.current?.stuck ? 120 : 1200) && box?.hasMore && !box.loading) loadMessages(view, { older: true });
    // back at the bottom after reading far back: the old pages go (they load again when you scroll up)
    else if (!frozen && anchor.current?.stuck && list.length > 300) { clearTimeout(trimT.current); trimT.current = setTimeout(() => { if (anchor.current?.stuck) trimOpen(view); }, 1500); }
  }
  const trimT = useRef(null);
  useEffect(() => () => clearTimeout(trimT.current), [key]);
  // the button in the corner: glide down, then stay at the bottom. Scrolling yourself stops it
  const goDown = () => (box?.newer ? loadMessages(view, { present: true }) : anchor.current?.toBottom({ smooth: motionOK(scroller.current) }));

  // messages that arrive while the conversation is open slide in (mine from the composer); everything loaded with it, or
  // older history scrolled in, just appears. A row is "fresh" for a moment so a re-render doesn't cut its animation short.
  const known = useRef({ key: null, at: new Map() });
  const liveNew = useRef(false); // a live message was just added: slide the rows above it up with it
  const column = useRef(null), slide = useRef(null), colH = useRef(0);
  if (known.current.key !== key || !box?.loaded) known.current = { key, at: new Map() };
  const seen = known.current.at;
  const firstPass = seen.size === 0;
  let newest = 0;
  for (const e of seen.values()) if (e.t > newest) newest = e.t;
  const nowMs = Date.now();
  const isFresh = m => {
    const id = m.nonce || m.id;
    let e = seen.get(id);
    // not seen before: appended after what I already had = live; the first load, or older pages scrolled in = not
    if (!e) { if (!firstPass && (m.created_at || 0) >= newest - 5000) liveNew.current = true; e = { live: !firstPass && (m.created_at || 0) >= newest - 5000, born: nowMs, t: m.created_at || 0 }; seen.set(id, e); }
    return !e.live ? 'init' : nowMs - e.born < 700 ? 'live' : 'done';
  };
  // blocked and ignored people in a server: ignored messages aren't there at all, blocked ones follow Settings > Blocking
  // ("button": one "N blocked messages" line for each run of them, opened with a click)
  const rows = [];
  let prev = null, run = null, broke = false;
  const endRun = () => {
    if (!run) return;
    const ids = run.ids;
    rows.push(<button type="button" className="vc-blocked-cover vc-blocked-run" key={`b${ids[0]}`} onClick={() => setRevealed(r => new Set([...r, ...ids]))}>{ids.length} blocked message{ids.length === 1 ? '' : 's'} - click to show</button>);
    run = null; broke = true; // (what follows starts with its own name and picture)
  };
  for (const m of list) {
    const id = String(m.nonce || m.id);
    const mode = view.kind === 'channel' && !m.system && hiding ? hiddenMode(m.author, m.inst) : null;
    if (mode === 'ignore' && !revealed.has(id)) continue;
    if (mode === 'block' && !revealed.has(id) && blockMode !== 'show') {
      if (blockMode !== 'hide') (run ||= { ids: [] }).ids.push(id);
      continue;
    }
    endRun();
    const day = new Date(m.created_at).toDateString();
    if (!prev || new Date(prev.created_at).toDateString() !== day) rows.push(<div className="vc-day" key={`d${day}`}><span>{dayOf(m.created_at)}</span></div>);
    const head = !prev || broke || m.system || prev.system || /^mc_/.test(prev.sys_kind || '') || prev.app?.style === 'event' || m.reply || (m.inst && m.reply_to) || m.interaction || m.statusReply || authorKey(prev.author) !== authorKey(m.author) || aliasKey(prev) !== aliasKey(m) || isUnsigned(prev) !== isUnsigned(m) || m.created_at - prev.created_at > GROUP_MS || new Date(prev.created_at).toDateString() !== day;
    if (newFrom && m.id === newFrom) rows.push(<div className="vc-new-line" key="new-line"><span>New</span></div>);
    rows.push(<MessageRow key={m.nonce || m.id} fresh={isFresh(m)} m={m} revealed={revealed.has(id)} head={head} ctx={ctx} canMod={canMod} onReply={rowOnReply} onUser={rowOnUser} editing={editing === m.id} setEditing={setEditing} view={view} />);
    prev = m; broke = false;
  }
  endRun();
  return (
    <div className="vc-scroll" ref={scroller} onScroll={onScroll} onLoadCapture={() => anchor.current?.hold()}>
      {unreadBar && (
        <div className={`vc-unread-bar${unreadBar.out ? ' out' : ''}`}>
          <button type="button" className="vc-unread-go" onClick={jumpToUnread}>
            <span>{unreadBar.count >= 50 ? '50+' : unreadBar.count} new message{unreadBar.count === 1 ? '' : 's'}</span>
            <b>Jump to unread <ChevronUp size={14} /></b>
          </button>
          <button type="button" className="vc-unread-x" title="Dismiss" onClick={() => setUnreadBar(null)}><X size={14} /></button>
          <i className="vc-unread-time" onAnimationEnd={() => setUnreadBar(b => (b ? { ...b, out: true } : b))} />
        </div>
      )}
      <div className="vc-msgs" ref={content} onPointerMove={onHoverMove} onPointerLeave={onHoverLeave}><div className="vc-msgs-col" ref={column}>
        <div className="vc-tools-float" ref={setToolsEl} />
        {box?.noHistory && <div className="vc-empty-note vc-nohistory"><Clock size={14} /> You can't read earlier messages in this channel. New ones show up here as they're sent.</div>}
        {box?.loaded && !box.hasMore && !box.noHistory && (
          <div className="vc-start vl-in">
            <div className="vc-start-ico">{title.icon}</div>
            <h2>{title.big}</h2>
            <p>{title.sub}</p>
          </div>
        )}
        {box?.loading && !box.newer && <div className="vc-loading"><i /><i /><i /></div>}
        {box?.error && <div className="vc-empty-note">Couldn't load these messages ({errorText(box.error)}).</div>}
        <ToolsHost.Provider value={toolsEl}>{rows}</ToolsHost.Provider>
        {box?.newer ? <div className="vc-loading"><i /><i /><i /></div> : <TypingBubbles view={view} />}
      </div></div>
      <JumpDown key={key} scroller={scroller} list={list} me={me} onGo={goDown} away={!!box?.newer} />
    </div>
  );
}

function useTypers(view) {
  const show = useChat(s => s.settings.show_typing);
  const t = useChat(s => (show ? s.typing[keyOf(view)] : null));
  const members = useChat(s => (view.kind === 'channel' ? s.members[view.sid] : null));
  const now = Date.now();
  const names = Object.entries(t || {}).filter(([, until]) => until > now).map(([n]) => n);
  // the picture comes from the server's member list first (bots are members there, not in `people`), then who posted here, then anyone I've seen
  const pfps = useChat(s => names.slice(0, 3).map(n => (view.kind === 'channel' ? pfpIn(view.sid, view.cid, n, s) : s.people[n]?.pfp) || '').join('\n')).split('\n');
  const pfpOf = n => pfps[names.indexOf(n)] || null;
  // in a server, somebody I blocked types as "Blocked User" with the default picture
  const blockedNames = useChat(s => (view.kind === 'channel' ? names.filter(n => isBlockedName(view.sid, n, s)).join('\n') : ''));
  const isB = n => !!blockedNames && blockedNames.split('\n').includes(n);
  // (someone typing over a bridge: their name there, with the platform's mark)
  const face = u => (isB(u) ? { username: BLOCKED_NAME, pfp: null } : bridgedTyper(u) ? { username: bridgedTyper(u).name, pfp: bridgedTyper(u).pfp } : { username: u, pfp: pfpOf(u) });
  return { names, members, isB, face };
}

// Bubbles (Settings > Design > Messages): who's typing shows in the conversation itself, like Canopy: their picture and a bubble of
// bouncing dots where their message will land. The line over the box is hidden then (bubbles.css). Ikelene 2026-12-11
function TypingBubbles({ view }) {
  const bubbles = useSyncExternalStore(subscribeLook, () => getLook().msgStyle === 'bubbles');
  const { names, face } = useTypers(view);
  if (!bubbles || !names.length) return null;
  const shown = names.slice(0, 3);
  return (
    <div className="vc-tb-list" aria-live="polite" aria-label={names.length === 1 ? `${names[0]} is typing` : `${names.length} people are typing`}>
      <div className="vc-tb" title={`${names.map(n => face(n).username).join(', ')} ${names.length === 1 ? 'is' : 'are'} typing`}>
        <span className={`vc-tb-avs n${shown.length}`}>{shown.map(n => <span className="vc-tb-av" key={n}><Avatar user={face(n)} size={shown.length > 1 ? 28 : 40} /></span>)}</span>
        <span className="vc-tb-bubble"><span className="vc-dots"><i /><i /><i /></span>{names.length > 3 && <small>+{names.length - 3}</small>}</span>
      </div>
    </div>
  );
}

export function Typing({ view }) {
  const { names, members, isB, face } = useTypers(view);
  const who = n => (isB(n) ? <b className="vc-blocked-name">{BLOCKED_NAME}<BlockedMark size={11} /></b> : bridgedTyper(n) ? <b className="vc-typing-bridged">{bridgedTyper(n).name}<PlatformIcon p={bridgedTyper(n).platform} size={12} /></b> : <b><NameText u={members?.find(x => x.username === n) || { username: n }} fallback={n} /></b>);
  return (
    <div className={`vc-typing${names.length ? ' on' : ''}`} aria-live="polite">
      {names.length > 0 && <span className="vc-ch-typing-avs">{names.slice(0, 3).map(u => <Avatar key={u} user={face(u)} size={18} />)}</span>}
      {names.length > 0 && <span className="vc-dots"><i /><i /><i /></span>}
      {names.length === 1 && <span>{who(names[0])} is typing...</span>}
      {names.length === 2 && <span>{who(names[0])} and {who(names[1])} are typing...</span>}
      {names.length > 2 && <span>Several people are typing...</span>}
    </div>
  );
}

// unsent drafts, per conversation: kept across channel switches and page reloads (this browser, this account)
const draftKey = () => `nookara_chat_drafts_${getState().me?.username || ''}`;
let draftMem = null;
function draftsAll() {
  if (!draftMem) { try { draftMem = JSON.parse(localStorage.getItem(draftKey()) || '{}') || {}; } catch { draftMem = {}; } }
  return draftMem;
}
let draftTimer = null;
function setDraft(key, v) {
  const all = draftsAll();
  if (v.trim()) all[key] = v.slice(0, 4000); else delete all[key];
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => { try { localStorage.setItem(draftKey(), JSON.stringify(all)); } catch { /* full / blocked */ } }, 300);
}
addEventListener('beforeunload', () => { if (draftMem) try { localStorage.setItem(draftKey(), JSON.stringify(draftMem)); } catch { /* fine */ } });

// a DM needs this device unlocked. Every DM and group chat says what kind of privacy it has.
export function Composer(props) {
  const dmReq = useDmRequest(props.view);
  if (dmReq?.incoming) return <DmRequestBar view={props.view} req={dmReq} />; // a message request: Accept / Decline instead of the box
  return <ComposerInner {...props} dmReq={dmReq} />;
}
function ComposerInner({ dmReq, ...props }) {
  const status = useChat(s => s.e2eeStatus);
  const skipped = useChat(s => s.e2eeSkipped);
  const { view } = props;
  const dm = view.kind === 'dm' && view.username !== 'System';
  const bot = useBotPeer(dm ? view.username : null); // (a bot DM is never encrypted: no unlock needed)
  // chose to chat unencrypted (never set up, or this device isn't unlocked): a Nookara DM, or a homeserver DM on a homeserver that takes it
  const hsPlain = useChat(s => { const host = view.dm ? dmHostOfDm(s.social.dms.find(x => x.id === view.dm)) : null; return !!host && (status === 'locked' ? plainChoiceOk(host) : plainDmsOk(host)); });
  const canSkip = (dm && !view.dm) || hsPlain;
  const plain = (status === 'none' || status === 'locked') && skipped && canSkip;
  if ((view.dm || (dm && !bot)) && status !== 'ready' && !plain) return <E2eeLockedPanel canSkip={canSkip} />; // (view.dm: a homeserver DM, sealed like Nookara's)
  return <><E2eeComposerNotes view={view} /><DmRequestNote req={dmReq} /><ComposerBox {...props} /></>;
}
// a sticker in a message (an Ember server's, or a personal one = a message that is just its link): bigger than an emoji,
// never stretched; a deleted one says so. Click: its info (StickerInfo.jsx: name, server / owner, Clone + Add to personal);
// right-click: the same two choices. sid = the message's server for a server sticker.
function StickerView({ s, sid }) {
  const [broken, setBroken] = useState(false);
  if (s.deleted || !s.url || broken) return <div className="vc-sticker gone">Sticker deleted</div>;
  return (
    <button type="button" className="vc-sticker-btn" title={s.name || undefined} onClick={e => openStickerInfo(s, sid, e.currentTarget)} onContextMenu={e => openMenu(e, stickerMenuItems(s, sid))}>
      <img className="vc-sticker" src={s.url} alt={s.name || 'sticker'} draggable={false} loading="lazy" onError={() => setBroken(true)} />
    </button>
  );
}

// sendOff: the server is still connecting (its kept channel list is showing): the box is there but can't be typed in or sent yet
// this channel's slowmode (seconds), whether it skips me, and what's left of my wait (ms, ticking)
function useSlowmode(view) {
  const c = useChat(s => (view.kind === 'channel' ? s.detail[view.sid]?.channels?.find(x => x.cid === view.cid) : null));
  const slow = c?.slowmode || 0, exempt = !!c?.slowmode_exempt;
  const [, tick] = useState(0);
  const wait = slow && !exempt ? waitLeft(view.cid) : 0;
  useEffect(() => subscribeSlowmode(() => tick(n => n + 1)), []);
  useEffect(() => { if (!wait) return undefined; const t = setTimeout(() => tick(n => n + 1), wait % 1000 || 1000); return () => clearTimeout(t); });
  return { slow, exempt, wait };
}
function ComposerBox({ view, placeholder, locked: lockedBy, lockedText, replyTo, setReplyTo, sendOff = false }) {
  const timedOut = useTimedOut(view.kind === 'channel' ? view.sid : null); // (on an instance: a timeout hides the box until it ends)
  const locked = lockedBy || !!timedOut;
  const { slow, exempt, wait } = useSlowmode(view);
  const [text, setText] = useState('');
  const [atts, setAtts] = useState([]);
  const [busy, setBusy] = useState(0);
  const ta = useRef(null); // the contenteditable box
  // typing a letter while nothing else has focus puts it in the message box (not shortcuts, not while a box, menu or dialog has the keys)
  useEffect(() => {
    const onKey = e => {
      const el = ta.current;
      if (!el || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      const t = e.target;
      if (t && t !== document.body && (t.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"], [role="dialog"], [role="menu"]'))) return;
      if (document.querySelector('.vc-modal-back, .vc-ctx, .vc-picker, .vc-react-pop, .vc-mv, .vc-pop, [role="dialog"], [aria-modal="true"]') || el.offsetParent === null || el.getAttribute('contenteditable') !== 'true') return;
      el.focus();
      const sel = getSelection(), r = document.createRange();
      r.selectNodeContents(el); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); // caret at the end; the key itself then lands in the box
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  const composing = useRef(false);
  const mobileTextInput = () => !!mobileBridge() || window.matchMedia('(pointer: coarse)').matches;
  const saved = useRef(null); // the caret, kept while a picker has focus
  const file = useRef(null);
  const key = keyOf(view);
  const uploadContext = useRef({ key, pending: 0 });
  if (uploadContext.current.key !== key) uploadContext.current = { key, pending: 0 };
  const srDraft = useChat(s => s.statusReplyDraft);
  const barRoles = useChat(s => (view.sid ? s.detail[view.sid]?.roles : null));
  const barCtx = useMemo(() => ({ roles: barRoles, linkImages: false }), [barRoles]); // (the quote in the "Replying to" bar)
  const srActive = !!srDraft && view.kind === 'dm' && String(view.username).toLowerCase() === srDraft.username.toLowerCase() ? srDraft : null;
  useEffect(() => { if (!srActive) clearStatusReply(); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (srActive) ta.current?.focus(); }, [srActive]);
  useEffect(() => { const f = () => ta.current?.focus(); addEventListener('vc-focus-composer', f); return () => removeEventListener('vc-focus-composer', f); }, []);
  const sid = view.kind === 'channel' ? view.sid : null;
  // (an Ember server's channel with full overwrites: worked out like the server does, channelPerms.js)
  const canAttach = useChat(s => (view.kind === 'channel' && isInst(view.sid) && Array.isArray(s.detail[view.sid]?.channels?.find(c => c.cid === view.cid)?.permission_overwrites) ? s.detail[view.sid].server.allow_uploads !== false && canIn(s, view.sid, view.cid, 'attach_files') : view.kind === 'channel' ? canAttachInChannel(s.detail[view.sid], view.cid, s.members[view.sid], isInst(view.sid) ? s.instances.find(i => i.origin === instOf(view.sid))?.user?.username : s.me?.username) : true));
  const [mq, setMq] = useState(null); // the @word being typed
  const [cmd, setCmd] = useState(null); // the slash command being filled in
  const [csel, setCsel] = useState(0);
  const cmdSubmit = useRef(null);
  const [cmdMissing, setCmdMissing] = useState(null); // a required command field that is still empty
  const cdata = useChat(s => (sid && isInst(sid) ? s.commands[sid] : null));
  useEffect(() => { if (sid && isInst(sid)) loadCommands(sid, view.cid); }, [sid, view.cid]); // eslint-disable-line react-hooks/exhaustive-deps
  const centries = useMemo(() => [...BUILTIN_ENTRIES, ...slashEntries(cdata)], [cdata]); // (Ember's own, like /shrug, first: builtinCommands.js)
  const slashQ = !cmd && text.startsWith('/') && !/\n|^\/\s/.test(text) && !typingBuiltin(text) ? text.slice(1) : null;
  // the slash popup: "Frequently Used" (nothing typed yet) then one section per bot; the rail on its left jumps to a section
  const citems = useMemo(() => {
    if (slashQ == null) return [];
    const found = matchEntries(centries, slashQ);
    const freq = slashQ === '' ? frequentEntries(sid, centries).map(en => ({ ...en, freq: true })) : [];
    return [...freq, ...found];
  }, [slashQ, centries, sid]);
  const cbots = useMemo(() => [...new Map(citems.filter(it => !it.freq).map(it => [it.bot.id, it.bot])).values()], [citems]);
  const cbotOn = citems[csel] ? (citems[csel].freq ? 'freq' : citems[csel].bot.id) : null;
  const cpicker = slashQ != null && citems.length > 0;
  const pickBot = id => { const i = citems.findIndex(it => (id === 'freq' ? it.freq : !it.freq && it.bot.id === id)); if (i >= 0) setCsel(i); };
  const stepBot = d => { const ids = [...(citems[0]?.freq ? ['freq'] : []), ...cbots.map(b => b.id)]; pickBot(ids[(ids.indexOf(cbotOn) + d + ids.length) % ids.length]); };
  function startCommand(entry) {
    noteCommandUse(sid, entry?.key);
    if (entry?.builtin) { // /shrug: it's typed, then sent like any message (the text is changed as it goes, store.js sendMessage)
      const t = `/${entry.label} `;
      if (ta.current) {
        ta.current.textContent = t;
        ta.current.focus();
        const r = document.createRange(); r.selectNodeContents(ta.current); r.collapse(false);
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      }
      setText(t); setDraft(key, t); setCsel(0); setMq(null);
      return;
    }
    if (ta.current) ta.current.textContent = '';
    setText(''); setDraft(key, ''); setCmd(entry); setCsel(0); setMq(null);
  }
  const voice = useVoiceRecorder();
  const voiceHold = useRef(null); // { id, x, dx } while a finger holds the record button
  const voiceTouch = useRef(false);
  const [voiceHolding, setVoiceHolding] = useState(false);
  const [voiceDrag, setVoiceDrag] = useState(0);
  const canUploadMedia = useScope('MEDIA_UPLOAD');
  // a recording belongs to the conversation it started in, and stops counting if posting here stops being allowed
  useEffect(() => () => { voiceHold.current = null; setVoiceDrag(0); voice.discard(); voice.clearError(); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (locked && voice.active) voice.discard(); }, [locked]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!voice.active) return undefined;
    setPicker(false); setEmoji(false);
    const esc = e => { if (e.key === 'Escape') { e.preventDefault(); voiceHold.current = null; setVoiceDrag(0); voiceDelete(); } };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [voice.active]); // eslint-disable-line react-hooks/exhaustive-deps
  const [dropping, setDropping] = useState(false); // a file is being dragged over the window
  const saveFile = useRef(null);
  const camera = useRef(null); // the + menu's "Take a photo" (phones): the camera app straight away, the photo lands in the tray
  const destOnce = useRef(null); // the + menu's "Upload to ... storage": where the next picked files go
  const canPoll = usePolls(view.kind === 'channel' ? view.sid : null) && !view.dm, [polling, setPolling] = useState(null); // the poll being made: { question }
  const [picker, setPicker] = useState(false); // false | 'saved' | 'clips' (the tab it opens on)
  const [emoji, setEmoji] = useState(false);
  // phones: the pickers take the keyboard's place under the chat box (pickerDock.js)
  const docked = useDocked();
  useEffect(() => { watchKeyboard(); }, []);
  useEffect(() => { if (docked && (emoji || picker)) closeKeyboard(); }, [docked, emoji, picker]);
  useBackCloses(docked && !!(emoji || picker), () => { setEmoji(false); setPicker(false); });
  // an emoji picked from the docked picker goes in without bringing the keyboard back; the picker stays open for more
  function insertDocked(t) {
    const el = ta.current;
    if (!el) return;
    withoutKeyboard(el, () => {
      insertText(t);
      const s = getSelection();
      if (s.rangeCount && el.contains(s.anchorNode)) saved.current = s.getRangeAt(0).cloneRange();
    });
  }
  useEffect(() => {
    const keep = () => {
      const sel = getSelection();
      if (sel.rangeCount && ta.current?.contains(sel.anchorNode)) saved.current = sel.getRangeAt(0).cloneRange();
    };
    document.addEventListener('selectionchange', keep);
    return () => document.removeEventListener('selectionchange', keep);
  }, []);
  function sync() {
    const el = ta.current;
    if (!el) return '';
    let v = serialize(el);
    if (!v.trim() && !el.querySelector('[data-token]')) { if (el.childNodes.length) el.textContent = ''; v = ''; }
    setText(v);
    setDraft(key, v);
    return v;
  }
  // put an emoji where the cursor was
  function insertText(t) {
    const el = ta.current;
    if (!el) return;
    el.focus();
    insertAt(el, saved.current, t, sid);
    styleMarkdown(el, view);
    sync();
  }
  const [msel, setMsel] = useState(0);
  const mitems = useSuggestItems(view, mq);
  function pickMention(it) {
    const el = ta.current;
    if (!el || !mq) return;
    const token = it.token || (it.kind === 'role' ? `<@&${it.role.rid}>` : it.insert.trim());
    composing.current = false; // the pick replaces the word the keyboard was composing (and ends that composition)
    if (!replaceBeforeCaret(el, mq.q.length + 1, token, sid)) insertAt(el, saved.current, token, sid);
    styleMarkdown(el, view);
    setMq(null);
    sync();
    el.focus();
  }
  useEffect(() => { // each conversation keeps its own draft
    const el = ta.current;
    const saved = draftsAll()[key] || '';
    if (el) { fill(el, saved, view); styleMarkdown(el, view); }
    setText(saved);
    setCmd(null);
    setAtts(x => { x.forEach(a => a.preview && URL.revokeObjectURL(a.preview)); return []; }); setBusy(0);
    setTimeout(() => { if (ta.current && !mobileTextInput()) { ta.current.focus(); caretToEnd(ta.current); } }, 30);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (replyTo) ta.current?.focus(); }, [replyTo]);
  // what typed :names:, @people and #channels turn into needs to be loaded even if no picker was opened
  useEffect(() => { loadEmojiData()?.catch?.(() => {}); if (!getState().emojis) loadEmojis(); }, []);
  useEffect(() => { if (sid && !getState().members[sid]) loadMembers(sid); }, [sid]);
  function onInput(e) {
    const el = ta.current;
    if (composing.current || e.nativeEvent.isComposing) {
      const value = serialize(el);
      setText(value); setDraft(key, value);
      // phone keyboards compose every word, so "@ik" / ":sm" is typed mid-composition: keep the suggestions following it
      // (they used to close here, so the list vanished as soon as you typed to search - Ikelene 2026-11-22)
      const c = caretText(el);
      setMq(c ? suggestQuery(c.before, c.before.length) : null);
      if (value.trim()) setTyping(view, true);
      return;
    }
    // a finished emoji (":name:") turns into the emoji as soon as the closing colon goes in
    if (e.nativeEvent.inputType === 'insertText' && e.nativeEvent.data === ':') {
      const c = caretText(el);
      const m = c && /(^|\s)(:[A-Za-z0-9_+-]{1,40}:)$/.exec(c.before);
      const token = m && resolveWord(m[2], view);
      if (token) replaceBeforeCaret(el, m[2].length, token, sid, false);
    }
    // a finished word ("@someone ", "#channel ", ":name: ") turns into its pill
    if (e.nativeEvent.inputType === 'insertText' && e.nativeEvent.data === ' ') {
      const c = caretText(el);
      const m = c && /(^|\s)(@[\w.-]{2,32}|#[a-z0-9_-]{1,40}|:[A-Za-z0-9_]{1,32}:)\s$/.exec(c.before);
      const token = m && resolveWord(m[2], view);
      if (token) replaceBeforeCaret(el, m[2].length + 1, token, sid, true);
    }
    if (!mobileTextInput()) styleMarkdown(el, view);
    const v = sync();
    if (e.nativeEvent.inputType === 'insertText' && e.nativeEvent.data === ' ' && /^\/\S+( \S+){0,2} $/.test(v)) {
      const hit = centries.find(en => en.label.toLowerCase() === v.slice(1).trim().toLowerCase());
      if (hit) { startCommand(hit); return; }
    }
    const c = caretText(el);
    setMq(c ? suggestQuery(c.before, c.before.length) : null); setMsel(0);
    if (v.trim()) setTyping(view, true);
  }
  function submit(askedAlready, flagOk = false) {
    if (sendOff) return;
    let t = (ta.current ? serialize(ta.current) : text).trim();
    if ((!t && !atts.length) || busy) return;
    // slowmode: what I typed stays in the box until the wait is over
    const held = slow && !exempt ? waitLeft(view.cid) : 0;
    if (held) { toast(`Slowmode is on - you can send again in ${countdown(held)}.`); return; }
    // a DM with a flagged account (PROTOCOL §4c.8): the first message asks "are you sure?"
    if (!flagOk && needsFlagConfirm(view)) { confirmFlaggedSend(view).then(ok => ok && submit(askedAlready, true)); return; }
    // tracking junk in a link: ask once (first time), then clean silently when the setting is on
    const strip = getState().settings.strip_tracking;
    if (strip == null && !askedAlready && hasTracking(t)) { askStripTracking().then(() => submit(true, flagOk)); return; }
    if (strip === true) t = cleanText(t);
    // an Ember server can lower the longest message (Server settings > Message rules)
    const maxLen = (view.kind === 'channel' && isInst(view.sid) && getState().detail[view.sid]?.server.max_message_length) || 4000;
    if (t.length > maxLen) { toast(maxLen < 4000 ? `Messages here can be up to ${maxLen.toLocaleString()} characters (this one is ${t.length.toLocaleString()}).` : errorText('message_too_long')); return; }
    // files picked here upload now, after the message is sent: the composer is free again straight away
    const queued = atts.filter(a => a.local);
    sendMessage(view, sid ? encodeRoleMentions(t, sid) : t, { replyTo, attachments: atts.filter(a => !a.local), uploads: queued.map(a => ({ file: a.file, spoiler: a.spoiler, dest: a.dest, expires: a.dest === 'temp' && a.expires !== 'default' ? a.expires : undefined })) });
    queued.forEach(a => a.preview && URL.revokeObjectURL(a.preview));
    setMq(null);
    if (ta.current) ta.current.textContent = '';
    setText(''); setDraft(key, ''); setAtts([]); setReplyTo?.(null);
    // phones: sending with the docked emoji / media picker open closes it and the keyboard comes back (Ikelene 2026-11-23)
    if (docked) { setEmoji(false); setPicker(false); }
    ta.current?.focus({ preventScroll: true });
  }
  // DMs, group chats and Nookara-hosted channels send files to Nookara (account or temporary storage); instance communities keep their own
  const onNookara = !(view.kind === 'channel' && isInst(view.sid)) || isOc(view.sid); // (an originChats server takes links to files on Nookara)
  // the biggest file this conversation takes (MB): an instance community says so itself; on Nookara it depends on where it goes
  function uploadCap(dest) {
    if (!onNookara) return getState().detail[view.sid]?.server.my_upload_max_mb || getState().detail[view.sid]?.server.upload_max_mb || 25; // (my_: with my roles)
    return dest === 'account' ? getUploadLimits().saved_mb : getUploadLimits().server_mb;
  }
  // dropped / pasted / picked files wait in the tray (checked against the size limit now) and only upload when the message is
  // sent - see sendMessage's uploads. On Nookara each file goes where you picked: the remembered choice (chat setting
  // dm_upload_dest), the "Where should this go?" picker the first time, or destOnce from the + menu (just these files).
  async function addFiles(fileList, destOnce) {
    const context = uploadContext.current;
    if (locked || (view.kind === 'channel' && !canAttach) || view.username === 'System') return;
    const files = [...fileList]; // (copied now: a file input is emptied straight after this is called)
    if (!files.length) return;
    let dest = null;
    if (onNookara) {
      dest = destOnce || await chooseUploadDest(files);
      if (!dest || uploadContext.current !== context) return; // picker closed, or the conversation changed meanwhile
    }
    const cap = uploadCap(dest);
    const fits = [];
    for (const f of files) {
      if (f.size > cap * 1024 * 1024) toast(`${f.name} is too big (${fmtSize(f.size)}) - ${dest === 'account' ? 'files kept on your account' : dest === 'temp' ? 'temporary files' : 'files here'} go up to ${cap} MB.`);
      else if (!f.size) toast(`${f.name} is empty.`);
      else fits.push(f);
    }
    if (fits.length > Math.max(0, 4 - atts.length - context.pending)) toast('A message can carry up to 4 files.');
    if (!fits.length) return;
    // (counted again inside the update: two drops in a row can come before a re-render)
    setAtts(x => [...x, ...fits.slice(0, Math.max(0, 4 - x.length - context.pending)).map((f, i) => ({ local: true, id: `q${Date.now()}_${i}_${f.name}`, file: f, name: f.name, size: f.size, kind: fileKind(f), spoiler: false, dest, expires: 'default', preview: /^(image|video)\//.test(f.type) ? URL.createObjectURL(f) : null }))]);
    // a drop never focuses the box by itself: put the caret there so typing + Enter just work
    const el = ta.current;
    if (el && document.activeElement !== el && !mobileTextInput()) { el.focus({ preventScroll: true }); caretToEnd(el); }
  }
  function toggleSpoiler(a) {
    setAtts(x => x.map(y => (y !== a ? y : y.local ? { ...y, spoiler: !y.spoiler } : { ...y, name: spoilerName(y.name, !isSpoiler(y)) })));
  }
  function removeAtt(a) {
    if (a.preview) URL.revokeObjectURL(a.preview);
    setAtts(x => x.filter(y => y !== a));
    if (attPop?.id === a.id) setAttPop(null);
  }
  // the storage badge on a waiting file (TempAttPopover): a Nookara Pro member's picked expiry, or the other storage
  const [attPop, setAttPop] = useState(null); // { id, rect } of the file whose popover is open
  const patchAtt = (id, p) => setAtts(x => x.map(y => (y.id === id ? { ...y, ...p } : y)));
  const popAtt = attPop && atts.find(a => a.id === attPop.id);
  // Android keyboard images and native Paste use the same attachment path as
  // file selection. The listener is refreshed with current permissions/draft.
  useEffect(() => {
    const el = ta.current, context = uploadContext.current;
    if (!el) return;
    const receive = async e => {
      e.preventDefault();
      if (locked || (view.kind === 'channel' && !canAttach) || view.username === 'System') return;
      try {
        const url = new URL(e.detail.url);
        if (url.origin !== location.origin || !url.pathname.startsWith(CLIPBOARD_PATH)) return;
        const response = await fetch(url, { cache: 'no-store', credentials: 'omit' });
        if (!response.ok) throw Error('Could not paste that media. Try copying it again.');
        const blob = await response.blob();
        if (el !== ta.current || !el.isConnected || uploadContext.current !== context) return;
        await addFiles([new File([blob], e.detail.name || 'clipboard-media', { type: blob.type })]);
      } catch (error) { if (uploadContext.current === context) toast(error.message); }
    };
    MEDIA_PASTE_EVENTS.forEach(n => el.addEventListener(n, receive));
    return () => MEDIA_PASTE_EVENTS.forEach(n => el.removeEventListener(n, receive));
  });
  // "Make a quote" -> Add to message: the picture joins this composer's attachments (the first composer that can take it)
  useEffect(() => {
    const take = e => {
      if (e.defaultPrevented || !ta.current?.isConnected) return;
      if (locked || (view.kind === 'channel' && !canAttach) || view.username === 'System') return;
      e.preventDefault();
      addFiles(e.detail.files).then(() => ta.current?.focus());
    };
    addEventListener('vc-attach-files', take);
    return () => removeEventListener('vc-attach-files', take);
  });
  // "Upload to my Nookara account": the file goes to Saved Media (your Nookara storage) AND is attached to this message, the same
  // attachment a Saved Media pick gives
  async function addSavedFiles(files) {
    const context = uploadContext.current;
    if (locked || (view.kind === 'channel' && !canAttach) || view.username === 'System') return;
    const list = [...files].slice(0, Math.max(0, 4 - atts.length - context.pending));
    if (!list.length) return;
    const cap = getUploadLimits().saved_mb;
    const big = list.find(f => f.size > cap * 1024 * 1024);
    if (big) { toast(`${big.name} is too big - files kept on your account go up to ${cap} MB.`); return; }
    context.pending += list.length;
    setBusy(n => n + list.length);
    for (const f of list) {
      if (uploadContext.current !== context) return;
      try { const a = await uploadMedia(f); if (uploadContext.current === context) setAtts(x => [...x, a]); }
      catch (e) { if (uploadContext.current === context) toast(errorText(e.message)); }
      context.pending--;
      if (uploadContext.current === context) setBusy(n => n - 1);
    }
  }
  // The whole window takes dropped files. Counted dragenter/dragleave + a "no dragover for a moment" timer so the overlay can never
  // get stuck, preventDefault on window so a miss never opens the file in the tab. The Saved Media picker (and the emoji upload
  // list) mark themselves [data-drop-own]: a drop on them goes there instead and this overlay stays out of the way.
  const dz = useRef(null);
  dz.current = { ok: !locked && (view.kind !== 'channel' || canAttach) && view.username !== 'System', add: addFiles };
  useEffect(() => {
    loadUploadLimits();
    let depth = 0, idle = null;
    const hasFiles = e => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
    const own = e => !!e.target.closest?.('[data-drop-own]');
    const blocked = () => !dz.current.ok || !!document.querySelector('.vc-modal-back, .vc-mv-back');
    const stop = () => { depth = 0; clearTimeout(idle); setDropping(false); };
    const show = e => { if (own(e) || blocked()) { setDropping(false); return; } setDropping(true); clearTimeout(idle); idle = setTimeout(stop, 700); };
    const enter = e => { if (!hasFiles(e)) return; e.preventDefault(); depth++; show(e); };
    const over = e => { if (!hasFiles(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; show(e); };
    const leave = e => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth || (e.relatedTarget == null && (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= innerWidth || e.clientY >= innerHeight))) stop();
    };
    const drop = e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      const mine = !own(e) && !blocked();
      stop();
      if (mine) dz.current.add(e.dataTransfer.files);
    };
    const opts = true;
    addEventListener('dragenter', enter, opts); addEventListener('dragover', over, opts); addEventListener('dragleave', leave, opts);
    addEventListener('drop', drop, opts); addEventListener('dragend', stop, opts); addEventListener('blur', stop);
    return () => {
      clearTimeout(idle);
      removeEventListener('dragenter', enter, opts); removeEventListener('dragover', over, opts); removeEventListener('dragleave', leave, opts);
      removeEventListener('drop', drop, opts); removeEventListener('dragend', stop, opts); removeEventListener('blur', stop);
    };
  }, []);
  // the + button: a file for this conversation, or one kept on my Nookara account (Saved Media)
  function uploadMenu(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const lim = getUploadLimits();
    loadMyClips(); // (cached for the session) so the Glint choice below knows straight away
    const pickOnce = dest => { destOnce.current = dest; file.current?.click(); };
    const pollItem = canPoll && { label: 'Make a poll', hint: 'Ask something and let people vote', icon: ChartBar, onClick: () => setPolling({ question: (ta.current ? serialize(ta.current) : text).trim() }) };
    if (!canAttach && view.kind === 'channel') { openMenu({ clientX: r.left, clientY: r.top - 8, preventDefault() {}, stopPropagation() {} }, [pollItem], { above: true }); return; }
    openMenu({ clientX: r.left, clientY: r.top - 8, preventDefault() {}, stopPropagation() {} }, [
      ...(isMobileDevice() ? [{ label: 'Take a photo', hint: 'Opens your camera and attaches the picture', icon: Camera, onClick: () => camera.current?.click() }] : []),
      ...(onNookara ? [ // DMs / group chats: pick where these files go (just this once - the remembered choice stays)
        { label: 'Upload a file', hint: `Temporary, deleted after a set time - up to ${lim.server_mb} MB. Right-click it later to keep it`, icon: Upload, onClick: () => pickOnce('temp') },
      ] : [
        { label: 'Upload to server', hint: `Sent here - up to ${uploadCap()} MB`, icon: Upload, onClick: () => file.current?.click() },
      ]),
      { label: 'Attach a Glint clip', hint: 'One of your game clips', icon: GlintMark,
        onClick: () => { setEmoji(false); setPicker('clips'); } }, // (no clips yet: the Game Clips tab shows how to get Glint)
      pollItem,
    ], { above: true });
  }
  // Voice messages. An empty box turns the send button into the record button. The input decides how it works, not the screen size:
  // a finger holds (let go sends, slide left deletes), a mouse or keyboard clicks once to start and again to send.
  const canVoice = !sendOff && !wait && !cmd && !text.trim() && !atts.length && !busy && !locked && view.kind !== 'modmail' && view.username !== 'System' && (view.kind !== 'channel' || canAttach) && (!onNookara || canUploadMedia);
  async function sendVoice() {
    const v = view, reply = replyTo, recorded = await voice.finish();
    if (!recorded) return;
    const dest = onNookara ? rememberedUploadDest() || 'temp' : undefined; // no picker for a voice message: the usual place, else temporary storage
    const cap = uploadCap(dest);
    if (recorded.size > cap * 1024 * 1024) { toast(`That voice message is too big (${fmtSize(recorded.size)}) - files here go up to ${cap} MB.`); return; }
    if (!hasMessageSound('send')) playSound('voice_send', 0.5); // (a message sound pack plays its own send sound)
    sendMessage(v, '', { replyTo: reply, uploads: [{ file: recorded, spoiler: false, dest }] });
    setReplyTo?.(null);
  }
  function voiceDelete() { playSound('voice_delete', 0.5); voice.discard(); }
  function voicePress(e) {
    voiceTouch.current = false;
    if (e.pointerType === 'mouse' || !canVoice || voice.active) return;
    voiceTouch.current = true;
    voiceHold.current = { id: e.pointerId, x: e.clientX, dx: 0 };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the release still lands on the button */ }
    setVoiceHolding(true); setVoiceDrag(0); setPicker(false); setEmoji(false);
    voice.start();
  }
  function voiceMove(e) {
    const h = voiceHold.current;
    if (!h || h.id !== e.pointerId) return;
    h.dx = e.clientX - h.x;
    setVoiceDrag(Math.min(0, h.dx));
  }
  function voiceRelease(e) {
    const h = voiceHold.current;
    if (!h || h.id !== e.pointerId) return;
    voiceHold.current = null;
    setVoiceDrag(0);
    setTimeout(() => { voiceTouch.current = false; }, 500); // (a browser may not add its click after a long press)
    const what = voice.phase === 'recording' || voice.phase === 'full' ? holdOutcome({ recordedMs: voice.elapsed(), dx: h.dx }) : 'too_short';
    if (what === 'send') { sendVoice(); return; }
    if (what === 'discard') voiceDelete(); else voice.discard();
    if (what === 'too_short') toast('Hold the button while you talk.');
  }
  // the system took the press away (a call, a permission prompt, the screen going off): never counts as "send"
  function voiceCancel(e) {
    const h = voiceHold.current;
    if (!h || h.id !== e.pointerId) return;
    voiceHold.current = null;
    setVoiceDrag(0);
    voice.discard();
  }
  if (timedOut) return <div className="vc-composer locked timed-out" role="status"><Clock size={15} /> <span><b>You're timed out</b> until {untilText(timedOut)}. You can read messages, but can't send any, react or join voice until then.</span></div>;
  if (locked) {
    return <div className="vc-composer locked"><Lock size={15} /> {lockedText || "This channel is locked - only the server's admins can post here."}</div>;
  }
  // the pickers: pop-ups by the buttons on desktop, under the chat box on phones (docked: the keyboard's place)
  // (the two share one tab strip, Fluxer-style: GIFs / Media / Game Clips / Stickers / Emojis; a tab of the other one swaps them)
  const emojiEl = emoji && !voice.active ? <EmojiPicker key={String(emoji)} tab={emoji === 'stickers' ? 'stickers' : undefined} onGifs={() => { setEmoji(false); setPicker('gifs'); }} onMedia={() => { setEmoji(false); setPicker('saved'); }} onClips={() => { setEmoji(false); setPicker('clips'); }}
    docked={docked} onClose={() => setEmoji(false)} onPick={t => { if (docked) insertDocked(t); else { insertText(t); setEmoji(false); } }}
    stickerSid={view.kind === 'channel' && isInst(view.sid) ? view.sid : undefined} onSticker={tid => { sendSticker(view.cid, tid, replyTo); setReplyTo?.(null); }}
    onPersonalSticker={s => { sendMessage(view, s.send, { replyTo }); setReplyTo?.(null); }} /> : null;
  const mediaEl = picker ? <MediaPicker key={picker} docked={docked} tab={picker === 'clips' || picker === 'saved' ? picker : undefined}
    onEmojis={() => { setPicker(false); setEmoji('emoji'); }} onStickers={() => { setPicker(false); setEmoji('stickers'); }} onClose={() => setPicker(false)} onPick={a => { setPicker(false); sendMessage(view, '', { replyTo, attachments: [a] }); setReplyTo?.(null); }}
    onSendLink={url => { setPicker(false); sendMessage(view, url, { replyTo }); setReplyTo?.(null); }} /> : null;
  return (
    <div className="vc-composer-wrap">
      {slow > 0 && (
        <div className={`vc-slow${wait ? ' waiting' : ''}`} role="status" aria-live="off" title={exempt ? "You can manage this channel or its messages, so slowmode doesn't slow you down." : `One message every ${slowLabel(slow)}.`}>
          <Clock size={12} aria-hidden="true" />
          <span>{wait ? `Slowmode: wait ${countdown(wait)}` : `Slowmode: ${slowLabel(slow)}${exempt ? " (doesn't apply to you)" : ''}`}</span>
        </div>
      )}
      {dropping && createPortal(
        <div className="vc-dropzone" aria-hidden="true">
          <div className="vc-dropzone-card">
            <Upload size={44} />
            <b>Drop to upload</b>
            <span>Up to {uploadCap()} MB per file{view.kind === 'channel' && isInst(view.sid) ? '' : ', 4 files at a time'}</span>
          </div>
        </div>
        , document.body)}
      {replyTo && (
        <div className="vc-replybar">
          <span className="vc-replybar-main">Replying to <b>{aliasOf(replyTo)?.name || <NameText u={replyTo.author && replyTo.inst ? { ...replyTo.author, inst: replyTo.inst } : replyTo.author} fallback="Nookara" />}</b>{replyTo.body ? <ReplyText body={replyTo.body} ctx={barCtx} /> : null}</span>
          <button type="button" onClick={() => setReplyTo(null)} title="Cancel reply"><X size={14} /></button>
        </div>
      )}
      {srActive && (
        <div className="vc-replybar vc-sr-bar">
          <span>Replying to <b>{srActive.username}</b>'s status: <i>{srActive.text}</i></span>
          <button type="button" onClick={clearStatusReply} title="Cancel status reply"><X size={14} /></button>
        </div>
      )}
      {(atts.length > 0 || busy > 0) && (
        <div className="vc-pending-atts">
          {atts.map(a => {
            const type = a.local ? a.kind : a.type, src = a.local ? a.preview : a.url;
            const spoiler = a.local ? a.spoiler : isSpoiler(a);
            const name = shownName(a.name) || 'File';
            // pictures and videos show as a big thumbnail; sounds and other files as a card with their name and size
            const thumb = (type === 'image' || type === 'gif' || type === 'video') && src;
            const ext = (/\.([a-z0-9]{1,8})$/i.exec(name)?.[1] || '').toUpperCase();
            const picked = a.local && a.dest === 'temp' && a.expires && a.expires !== 'default' && a.expiresDays ? shortDays(a.expiresDays) : null;
            return (
              <span key={a.local ? a.id : a.url} className={`vc-patt${thumb ? ' thumb' : ' card'}${spoiler ? ' spoiler' : ''}`} title={`${name}${a.size ? ` (${fmtSize(a.size)})` : ''}`}>
                {thumb ? (
                  <>
                    {type === 'video' ? <video src={src} muted preload="metadata" playsInline /> : <img src={src} alt="" />}
                    {type === 'video' && <span className="vc-patt-kind"><Film size={11} />Video</span>}
                  </>
                ) : (
                  <>
                    <span className="vc-patt-ico">{type === 'audio' ? <Music size={22} /> : type === 'video' ? <Film size={22} /> : <FileIcon size={22} />}{ext && <b>{ext.slice(0, 4)}</b>}</span>
                    <span className="vc-patt-meta"><span className="vc-patt-name">{name}</span><small>{[type === 'audio' ? 'Sound' : type === 'video' ? 'Video' : KIND_OF(ext.toLowerCase()), fmtSize(a.size)].filter(Boolean).join(' - ')}</small></span>
                  </>
                )}
                {spoiler && <span className="vc-patt-spoiler-tag">Spoiler</span>}
                {a.local && a.dest && (
                  <button type="button" className={`vc-patt-dest${picked ? ' picked' : ''}${attPop?.id === a.id ? ' open' : ''}`} aria-haspopup="dialog" aria-expanded={attPop?.id === a.id}
                    title={a.dest === 'account' ? 'Goes to your Nookara account storage - click for options' : `Goes to Nookara's temporary storage${picked ? ` (deleted after ${daysText(a.expiresDays)}, fixed)` : ''} - click for options`}
                    onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setAttPop(p => (p?.id === a.id ? null : { id: a.id, rect: r })); }}>
                    {a.dest === 'account' ? <HardDrive size={12} /> : <Clock size={12} />}{picked && <span>{picked}</span>}
                  </button>
                )}
                <button type="button" className="vc-patt-spoiler" title={spoiler ? 'Remove spoiler' : 'Mark as spoiler'} aria-pressed={spoiler} onClick={() => toggleSpoiler(a)}>{spoiler ? <Eye size={12} /> : <EyeOff size={12} />}</button>
                <button type="button" className="vc-patt-x" title="Remove" onClick={() => removeAtt(a)}><X size={12} /></button>
              </span>
            );
          })}
          {Array.from({ length: busy }, (_, i) => <span key={`b${i}`} className="vc-patt thumb busy"><ImageIcon size={22} /></span>)}
        </div>
      )}
      {popAtt && (
        <TempAttPopover att={popAtt} rect={attPop.rect} onClose={() => setAttPop(null)}
          onExpires={(v, days) => patchAtt(popAtt.id, { expires: v, expiresDays: days })}
          onDest={null} />
      )}
      {voice.error && (
        <div className="vc-replybar vc-voice-error" role="alert">
          <span><AlertCircle size={13} aria-hidden="true" /> {voice.error}</span>
          <button type="button" onClick={voice.clearError} title="Dismiss"><X size={14} /></button>
        </div>
      )}
      <div className={`vc-composer${cmd ? ' has-cmd' : ''}${replyTo || srActive ? ' replying' : ''}${voice.active ? ' recording' : ''}${sendOff ? ' connecting' : ''}`} aria-disabled={sendOff || undefined}>
        {(view.kind !== 'channel' || canAttach || (canPoll && !sendOff && !locked)) && view.username !== 'System' && !voice.active && !cmd && (
          <button type="button" className="vc-ico-btn" title={canPoll ? 'Upload a file or make a poll' : 'Upload a file'} onClick={uploadMenu}><Plus size={18} /></button>
        )}
        {mq && <MentionPicker items={mitems} sel={msel} setSel={setMsel} onPick={pickMention} sid={view.sid} />}
        {slashQ === '' && cdata && !centries.length && <div className="vc-mentions vc-cmd-picker vc-cmd-empty">No bot commands in this server yet. Bots can add slash commands, and they will show up here.</div>}
        {cpicker && <CommandPicker items={citems} sel={csel} setSel={setCsel} onPick={startCommand} bots={cbots} bot={cbotOn} onBot={pickBot} />}
        {cmd && <CommandBar key={cmd.key} view={view} entry={cmd} submitRef={cmdSubmit} onReady={setCmdMissing} onCancel={() => { setCmd(null); setTimeout(() => ta.current?.focus(), 0); }} onSent={() => { setCmd(null); setReplyTo?.(null); setTimeout(() => ta.current?.focus(), 0); }} />}
        <input ref={file} type="file" multiple hidden onChange={e => { const once = destOnce.current; destOnce.current = null; addFiles(e.target.files, once); e.target.value = ''; }} />
        {/* capture: phones open the camera instead of a picker (a camera photo reads fine, unlike Android's Photo Picker - see accept.js) */}
        <input ref={camera} type="file" hidden accept="image/*" capture="environment" onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
        <input ref={saveFile} type="file" multiple hidden accept={pictureAccept('image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/quicktime,audio/*')} onChange={e => { addSavedFiles(e.target.files); e.target.value = ''; }} />
        <div
          ref={ta} className="vc-input" style={cmd || voice.active ? { display: 'none' } : undefined} contentEditable={!sendOff} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-disabled={sendOff || undefined}
          data-placeholder={placeholder} spellCheck autoCorrect="on" autoCapitalize="sentences" inputMode="text"
          onInput={onInput}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={e => { composing.current = false; onInput(e); }}
          onBlur={() => setTimeout(() => setMq(null), 150)}
          onPaste={e => {
            e.preventDefault();
            const files = [...(e.clipboardData.files || [])];
            if (!files.length) for (const item of e.clipboardData.items || []) {
              if (item.kind === 'file') { const file = item.getAsFile(); if (file) files.push(file); }
            }
            if (files.length) { addFiles(files); return; }
            const t = e.clipboardData.getData('text/plain');
            if (!t) return;
            const strip = getState().settings.strip_tracking;
            if (strip === true) { document.execCommand('insertText', false, cleanText(t)); return; }
            if (strip == null && hasTracking(t)) { askStripTracking().then(yes => insertText(yes ? cleanText(t) : t)); return; } // first time: ask, then paste it
            document.execCommand('insertText', false, t);
          }}
          onDrop={e => { if (e.dataTransfer.files.length) return; e.preventDefault(); }}
          onKeyDown={e => {
            if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) return;
            const marker = markdownMarker(e);
            if (marker) { e.preventDefault(); markdownShortcut(ta.current, view, marker); styleMarkdown(ta.current, view); sync(); return; }
            if (cpicker && cbots.length > 1 && e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); stepBot(e.key === 'ArrowDown' ? 1 : -1); return; }
            if (citems.length) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setCsel(x => (x + 1) % citems.length); return; }
              if (e.key === 'ArrowUp') { e.preventDefault(); setCsel(x => (x - 1 + citems.length) % citems.length); return; }
              if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); startCommand(citems[csel] || citems[0]); return; }
            }
            if (mq && mitems.length) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setMsel(x => (x + 1) % mitems.length); return; }
              if (e.key === 'ArrowUp') { e.preventDefault(); setMsel(x => (x - 1 + mitems.length) % mitems.length); return; }
              if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(mitems[msel] || mitems[0]); return; }
              if (e.key === 'Escape') { e.preventDefault(); setMq(null); return; }
            }
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              // a phone's keyboard: Enter is a new line, like editing (the send button sends). Ikelene 2026-12-09
              if (e.shiftKey || touchEdit()) { document.execCommand('insertLineBreak'); sync(); } else submit();
            }
            if (e.key === 'ArrowUp' && !text) { e.preventDefault(); dispatchEvent(new Event('vc-edit-last')); }
            if (e.key === 'Escape' && replyTo) setReplyTo(null);
          }}
        />
        {voice.active && <VoiceBar voice={voice} mode={voiceHolding ? 'hold' : 'click'} dragX={voiceDrag} onDiscard={voiceDelete} />}
        {!voice.active && <button type="button" className={`vc-ico-btn vc-gif-btn${picker ? ' on' : ''}`} title="Media (GIFs, Saved Media, Game Clips)" onClick={() => { setPicker(p => (p ? false : 'gifs')); setEmoji(false); }}><GifIcon /></button>}
        {!voice.active && <button type="button" className={`vc-ico-btn vc-emoji-btn${emoji ? ' on' : ''}`} title="Emoji" onClick={() => { setEmoji(x => !x); setPicker(false); }}><Smile size={19} /></button>}
        {!docked && emojiEl}
        <button type="button" className={`vc-ico-btn send${canVoice || voice.active ? ' voice' : ''}${cmd && cmdMissing ? ' blocked' : ''}`} title={sendOff ? 'Connecting - you can send once the server is connected' : voice.active ? 'Send voice message' : canVoice ? 'Record a voice message' : cmd && cmdMissing ? `Fill in ${cmdMissing} first` : 'Send'} aria-label={voice.active ? 'Send voice message' : canVoice ? 'Record a voice message' : 'Send'} disabled={(sendOff && !voice.active) || (!voice.active && !canVoice && !cmd && !text.trim() && !atts.length)}
          onPointerDown={e => { e.preventDefault(); voicePress(e); }} onPointerMove={voiceMove} onPointerUp={voiceRelease} onPointerCancel={voiceCancel} onContextMenu={e => { if (canVoice || voice.active) e.preventDefault(); }} onMouseDown={e => e.preventDefault()}
          onClick={() => {
            if (voiceTouch.current) { voiceTouch.current = false; return; } // (the click a browser adds after a touch: the press already did it)
            if (voice.active) sendVoice(); else if (canVoice) { setVoiceHolding(false); voice.start(); } else if (cmd) cmdSubmit.current?.(); else submit();
          }}>{voice.active && !voiceHolding ? <SendHorizontal size={18} /> : canVoice || voice.active ? <AudioLines size={18} /> : <SendHorizontal size={18} />}</button>
        {!docked && mediaEl}
        {polling && <NewPoll view={view} question={polling.question} replyTo={replyTo} onClose={() => setPolling(null)} onSent={() => { if (polling.question) { if (ta.current) ta.current.textContent = ''; setText(''); setDraft(key, ''); } setReplyTo?.(null); }} />}
      </div>
      <Typing view={view} />
      {docked && (emojiEl || mediaEl) && <div className="vc-picker-dock" style={{ height: dockHeight() }}>{emojiEl || mediaEl}</div>}
    </div>
  );
}
