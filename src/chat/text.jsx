// Message text: a little markdown (**bold**, *italic*, __underline__, ~~strike~~, `code`,
// ```blocks```, ||spoilers||), links, @mentions, #channels, and picture links shown as pictures.
import { pathToRoute } from './routePaths.js';
import { tilde } from './social.js';
import { useEffect, useMemo, useState } from 'react';
import { Hash, MessageSquare, ChevronRight, Copy, Check, ChevronDown, ChevronUp } from 'lucide-react';
import { apiFetch } from '../api.js';
import { NOOKARA, instOf } from './ids.js';
import { ServerIcon } from './ServerIcon.jsx';
import { userById, channelById, parseEmberLink, ocEmojiName } from './tokens.js';
import { OC_EMOJI, emberEmoji, ocEmojiPicture } from './oc/emojiLinks.js';
import { viaProxy } from './mediaProxy.js';
import { stickerOfBody } from './stickerLink.js';
import { ocGif, gifPage, LEGACY_MENTION } from './linkPatterns.js';
import { onEmberHost } from './hosts.js';
import { joinAndOpen, openOcPlace } from './instances.js';
import { parseOcInvite } from './oc/text.js';
import { ask, customEmoji, loadEmojis, useChat, hashFor, fullHandle, emberHomes } from './store.js';
import { NameText } from './displayNames.js';
import { Twemoji } from './emoji.jsx';
import { UNI_EMOJI, nameOfChar } from './emojiNames.js';
import { emojiDataSync } from './emojiData.js';
import { extractInvites } from './gameInvite.js';
import { isHiddenInviteLine } from './inviteLink.js';
import { highlight } from './codeColors.js';
import { VID, AUD, VUP, OUT_VID, OUT_AUD, NOOKARA_FILE, TEMP_FILE, inLinks } from './uploadLinks.js'; // account uploads also live on cdn.nookara.cc (/uploads/ only)
import { TEMP_HOST } from '../compat.js';
import { themeRef } from './themeShare.js';
import { Palette as ThemeIcon } from 'lucide-react';

const IMG = /^https:\/\/\S+\.(png|jpe?g|gif|webp)(\?\S*)?(#\S*)?$/i;
// Files sent in DMs live on Nookara: temporary storage (/t/<id>/<name>, or cdn.nookara.cc/temp/<id>/<name>, the name is in the path) or account storage
// (/uploads/..., #n=<name> on the end = the real name). Pictures show as pictures, videos / sounds play, the rest is a file card.
const TMP = TEMP_FILE;
const isVel = u => TMP.test(u) || VUP.test(u);
const velItem = full => {
  const [u, frag] = full.split('#');
  let name = u.split('/').pop();
  try { name = decodeURIComponent(/^n=(.+)$/.exec(frag || '')?.[1] || name).slice(0, 150); } catch { /* as it is */ }
  const type = /\.(mp4|webm|mov)$/i.test(u) ? 'video' : /\.(mp3|ogg|wav|m4a|aac|flac|weba|opus)$/i.test(u) ? 'audio' : 'file';
  return { url: u, type, name, ...(TMP.test(u) ? { host: TEMP_HOST } : {}) };
};
// an old catbox link (where Ember's DM uploads went before Nookara's own storage): pictures / videos / sounds play in Nookara's
// viewer, anything else is a file card (#n=<name> on the end = the file's real name - catbox only knows its id)
const CB = /^https:\/\/(files|litter)\.catbox\.moe\/[\w-]+\.[a-z0-9]{1,8}(#n=[^\s#]*)?$/i;
const cbItem = full => {
  const [u, frag] = full.split('#');
  let name = u.split('/').pop();
  try { const n = /^n=(.+)$/.exec(frag || '')?.[1]; if (n) name = decodeURIComponent(n).slice(0, 150); } catch { /* the id then */ }
  return VID.test(u) ? { url: u, type: 'video', name } : AUD.test(u) ? { url: u, type: 'audio', name }
    : { url: u, type: 'file', name, host: /litter\./i.test(u) ? 'litterbox' : 'catbox' };
};
// a video / sound file on another site (it plays through Nookara's media proxy, see mediaProxy.js)
const outItem = u => {
  let name = u.split(/[?#]/)[0].split('/').pop();
  try { name = decodeURIComponent(name); } catch { /* as it is */ }
  return { url: u, type: OUT_VID.test(u) ? 'video' : 'audio', name: name.slice(0, 150) };
};
const noFrag = u =>(CB.test(u) ? u.split('#')[0] : u);
// a stored file's name can hold ( ) ' , which cut URL_RE's match short: "Download (2).mp4" came out as a second file called "Download (2".
// The whole word instead, without what's really sentence punctuation (a closing bracket counts only when nothing in the link opened it).
function wholeLink(text, at) {
  let w = /^\S+/.exec(text.slice(at))?.[0] || '';
  for (;;) {
    const last = w[w.length - 1];
    if ('.,;:!?"'.includes(last)) { w = w.slice(0, -1); continue; }
    if (last === ')' && w.split(')').length > w.split('(').length) { w = w.slice(0, -1); continue; }
    if (last === ']' && w.split(']').length > w.split('[').length) { w = w.slice(0, -1); continue; }
    return w;
  }
}
// a message that's only emoji (up to 27) shows them big
const EMOJI_ONE = /<emoji:(?:[a-z0-9-]+\.)+[a-z]{2,}\/[A-Za-z0-9_-]{1,64}>|<a?:[A-Za-z0-9_]{1,32}:e[0-9a-f]{10}>|\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*/gu;
const JUMBO = /^\s*(?:(?:<emoji:(?:[a-z0-9-]+\.)+[a-z]{2,}\/[A-Za-z0-9_-]{1,64}>|<a?:[A-Za-z0-9_]{1,32}:e[0-9a-f]{10}>|\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*)\s*)+$/u;
const URL_RE = /https?:\/\/[^\s<>"')\]]+[^\s<>"'.,;:!?)\]]/g;

function Spoiler({ children }) {
  const [shown, setShown] = useState(false);
  return <span className={`vc-spoiler${shown ? ' shown' : ''}`} onClick={() => setShown(true)} role="button" tabIndex={0}>{children}</span>;
}

// inline: code first (nothing inside code is formatted), then the rest
function inline(text, ctx, k = 'i') {
  const out = [];
  const parts = String(text).split(/(`[^`\n]+`)/g);
  parts.forEach((p, i) => {
    if (/^`[^`\n]+`$/.test(p)) out.push(<code key={`${k}c${i}`} className="vc-code">{p.slice(1, -1)}</code>);
    else out.push(...format(p, ctx, `${k}f${i}`));
  });
  return out;
}
// <t:unix:style> timestamps (Discord style): t 3:05 PM, T 3:05:09 PM, d 10/8/2026, D October 8, 2026,
// f (default) October 8, 2026 3:05 PM, F Thursday, October 8, 2026 3:05 PM, R "in 5 minutes" / "2 hours ago"
function stampText(sec, style) {
  const d = new Date(sec * 1000);
  if (Number.isNaN(d.getTime())) return null;
  const o = { t: { timeStyle: 'short' }, T: { timeStyle: 'medium' }, d: { dateStyle: 'short' }, D: { dateStyle: 'long' }, f: { dateStyle: 'long', timeStyle: 'short' }, F: { dateStyle: 'full', timeStyle: 'short' } };
  if (style === 'R') {
    const diff = (d.getTime() - Date.now()) / 1000;
    const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
    const [u, n] = units.find(([, n]) => Math.abs(diff) >= n) || ['second', 1];
    return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(Math.round(diff / n), u);
  }
  return new Intl.DateTimeFormat(undefined, o[style] || o.f).format(d);
}
// click an emoji: who it is and where it's from (EmojiInfoHost in Chat.jsx shows it)
function emojiInfo(e, what) {
  e.stopPropagation();
  dispatchEvent(new CustomEvent('vc-emoji-info', { detail: { ...what, rect: e.currentTarget.getBoundingClientRect() } }));
}
// a custom emoji in a message; follows the emoji list so it fixes itself once the instance's pictures have loaded
let emojiRetryAt = 0;
// an id no emoji list has (a server's old ids from before it moved, someone else's server's emoji in a DM): the message's own
// Ember server first, then Nookara, then every other Ember homeserver this device is connected to
const pictureAt = (origin, eid, animated) => `${origin}/uploads/emojis/${eid}.${animated ? 'gif' : 'png'}`;
function CustomEmojiImg({ eid, animated, name, inst }) {
  const known = useChat(s => s.emojiUrls[eid]);
  const [tries, setTries] = useState(0);
  const [at, setAt] = useState(0); // which place on the list is being tried
  const places = useMemo(() => {
    if (known) return [known];
    const own = inst && inst !== NOOKARA ? [inst] : [];
    const rest = emberHomes().filter(o => o !== inst);
    // (a homeserver's /emojis/<eid> answers with the picture whatever its file type: an emoji uploaded as a .jpg isn't at <eid>.png)
    const at = o => [pictureAt(o, eid, animated), `${o}/emojis/${eid}`];
    return [...own.flatMap(at), customEmoji(eid, animated), ...rest.flatMap(at)];
  }, [known, inst, eid, animated]);
  const src = places[Math.min(at, places.length - 1)];
  // a picture that fails: the next place, then asks for the list again and tries a few more times
  const retry = () => {
    if (at < places.length - 1) { setAt(at + 1); return; }
    if (tries >= 3) { setTries(4); return; }
    if (!known && Date.now() - emojiRetryAt > 3000) { emojiRetryAt = Date.now(); loadEmojis(); }
    setTimeout(() => setTries(t => t + 1), 1500 * (tries + 1));
  };
  if (tries > 3) return <span className="vc-cemoji-gone" title="This emoji was deleted">:{name}:</span>;
  return <img className="vc-cemoji" src={tries ? `${src}${src.includes('?') ? '&' : '?'}r=${tries}` : src} onError={retry} alt={`:${name}:`} title={`:${name}:`} draggable={false}
    data-eid={eid} data-name={name} data-animated={animated ? '1' : '0'} onClick={e => emojiInfo(e, { eid, name, animated: !!animated, inst, src: e.currentTarget.currentSrc || src })} />;
}
function OcEmoji({ host, id, inst }) {
  const [gone, setGone] = useState(false), ours = emberEmoji(host, id, customEmoji), name = ocEmojiName(host, id);
  if (ours?.eid) return <CustomEmojiImg eid={ours.eid} name={name} inst={inst} />;
  if (gone) return <span className="vc-cemoji-gone" title={`This emoji isn't on ${host} any more`}>:{name}:</span>;
  return <img className="vc-cemoji" src={viaProxy(ocEmojiPicture(host, id))} onError={() => setGone(true)} alt={`:${name}:`} title={`:${name}: from ${host}`} draggable={false}
    onClick={e => emojiInfo(e, { name, animated: false, oc: host, src: e.currentTarget.currentSrc })} />;
}
const ctxInst = ctx => ctx?.inst || (ctx?.sid ? instOf(ctx.sid) : NOOKARA);
const hashOfChannel = (sid, cid) => hashFor({ kind: 'channel', sid, cid }).slice(1); // (by address for a server on a homeserver)
// <@id> -> @Name (the server's member first, then anyone Ember has seen with that id)
function UserMention({ id, ctx }) {
  const inst = ctxInst(ctx);
  useChat(s => (ctx?.sid ? s.members[ctx.sid] : s.people)); // a member list arriving fills the name in
  const u = userById(id, inst, ctx?.sid);
  if (!u) return <span className="vc-mention unknown" title="Someone Ember doesn't know">@unknown-user</span>;
  const me = ctx?.me && String(u.username).toLowerCase() === String(ctx.me).toLowerCase();
  const blocked = !me && !!ctx?.isBlocked?.(u.username);
  return (
    <button type="button" className={`vc-mention${me ? ' me' : ''}${blocked ? ' blocked' : ''}`} onClick={e => ctx?.onUser?.(u.username, e.currentTarget)} title={blocked ? undefined : `@${tilde(ctx?.handleOf?.(u.username) || fullHandle(u.username, inst))}`}>
      @{blocked ? 'Blocked User' : <NameText u={ctx?.personOf?.(u.username) || u} fallback={u.username} />}
    </button>
  );
}
// what a server + channel are called, for a link pill: what I already know, else asked once (Nookara or that Ember server)
const linkInfos = new Map();
function askLinkInfo(link) {
  const key = `${link.sid}/${link.cid}`;
  if (!linkInfos.has(key)) {
    const b = x => String(x).split('|').pop();
    const p = apiFetch(`/chat/link-info/${b(link.sid)}/${b(link.cid)}`, link.inst === NOOKARA ? {} : { inst: link.inst })
      .then(d => ({ server: d.server || null, channel: d.channel || null }))
      .catch(() => null);
    linkInfos.set(key, p);
  }
  return linkInfos.get(key);
}
// a pasted link to a channel / message in Ember: [server icon] Server > #channel > (message), like Discord's
function EmberLinkPill({ href, link, ctx }) {
  const known = useChat(s => {
    const d = s.detail[link.sid];
    const srv = d?.server || s.servers.find(x => x.sid === link.sid);
    const ch = d?.channels?.find(c => c.cid === link.cid);
    return srv ? JSON.stringify([srv.name, srv.icon || '', ch?.name || '']) : null;
  });
  const [asked, setAsked] = useState(null);
  useEffect(() => {
    if (known || link.oc) return undefined; // (an originChats link says its channel itself, and there's nobody to ask)
    let live = true;
    askLinkInfo(link).then(r => { if (live) setAsked(r || false); });
    return () => { live = false; };
  }, [known, link.sid, link.cid]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sName, sIcon, cName] = known ? JSON.parse(known) : [asked?.server?.name, asked?.server?.icon, asked?.channel?.name];
  const channel = cName || (link.oc ? (link.oc.thread ? 'post' : link.oc.channel) : sName || asked === false ? 'unknown' : '...');
  const same = !!ctx?.sid && link.sid === ctx.sid;
  let host = '';
  try { host = link.inst === NOOKARA ? '' : new URL(link.inst).host; } catch { /* none */ }
  const server = sName || host || (asked === false ? 'Unknown server' : '');
  const open = e => { e.preventDefault(); if (link.oc) openOcPlace(link); else ctx?.onLink?.(link.hash); };
  return (
    <a href={href} className="vc-linkpill" onClick={open} title={href} rel="noopener noreferrer nofollow">
      {(!same || !link.cid) && <><span className="vc-linkpill-ico"><ServerIcon src={sIcon} name={server || '?'} /></span><span className="vc-linkpill-srv">{server || '...'}</span>{link.cid && <ChevronRight size={12} className="vc-linkpill-sep" />}</>}
      {link.cid && <><Hash size={13} className="vc-linkpill-hash" /><span>{channel}</span></>}
      {link.mid && <><ChevronRight size={12} className="vc-linkpill-sep" /><MessageSquare size={13} className="vc-linkpill-msg" aria-label="message" /></>}
    </a>
  );
}
const RULES = [
  [/<t:(-?\d{1,13})(?::([tTdDfFR]))?>/, (m, ctx, k) => {
    const txt = stampText(Number(m[1]), m[2] || 'f');
    return txt ? <time key={k} className="vc-stamp" dateTime={new Date(Number(m[1]) * 1000).toISOString()} title={new Date(Number(m[1]) * 1000).toLocaleString()}>{txt}</time> : m[0];
  }],
  [/<(a?):([A-Za-z0-9_]{1,32}):(e[0-9a-f]{10})>/, (m, ctx, k) => (
    <CustomEmojiImg key={k} eid={m[3]} animated={m[1]} name={m[2]} inst={ctxInst(ctx)} />
  )],
  // an originChats emoji: <emoji:chats.mistium.com/65>
  [OC_EMOJI, (m, ctx, k) => <OcEmoji key={k} host={m[1].toLowerCase()} id={m[2]} inst={ctxInst(ctx)} />],
  // standard emojis show as Twemoji (Discord's look); click one for its name
  [UNI_EMOJI, (m, ctx, k) => {
    const name = nameOfChar(m[0], emojiDataSync());
    return <Twemoji key={k} char={m[0]} title={name ? `:${name}:` : undefined} onClick={e => emojiInfo(e, { char: m[0] })} />;
  }],
  [/<@&(r[0-9a-f]{10})>/, (m, ctx, k) => {
    const r = ctx?.roles?.find(x => x.rid === m[1]);
    return <span key={k} className="vc-mention role" style={r?.color ? { '--rc': r.color } : undefined}>@{r ? r.name : 'deleted-role'}</span>;
  }],
  [/(?:^|(?<=\s))@(everyone|here)\b/, (m, ctx, k) => <span key={k} className="vc-mention all">@{m[1]}</span>],
  // <@id>: a person (Nookara ids are numbers, an Ember server's are v:/l:/b: principals)
  [/<@!?((?:[vlb]:)?\d{1,20}(?:@[a-z0-9.-]{1,253})?|[A-Za-z0-9][A-Za-z0-9._:-]{0,63}@[a-z0-9.-]{1,253})>/, (m, ctx, k) => <UserMention key={k} id={m[1]} ctx={ctx} />],
  // <#cid>: a channel (any server of mine on the same backend; otherwise "#unknown", like Discord)
  [/<#(c[0-9a-f]{10})>/, (m, ctx, k) => {
    const found = channelById(m[1], ctxInst(ctx));
    if (!found) return <span key={k} className="vc-mention ch unknown" title="A channel you can't see">#unknown</span>;
    const same = !ctx?.sid || found.sid === ctx.sid;
    return <button type="button" key={k} className="vc-mention ch" title={same ? undefined : found.server?.name} onClick={() => (same && ctx?.onChannel ? ctx.onChannel(found.channel) : ctx?.onLink?.(`#${hashOfChannel(found.sid, found.channel.cid)}`))}>#{found.channel.name}</button>;
  }],
  [/\|\|([\s\S]+?)\|\|/, (m, ctx, k) => <Spoiler key={k}>{format(m[1], ctx, k)}</Spoiler>],
  [/\*\*([\s\S]+?)\*\*/, (m, ctx, k) => <b key={k}>{format(m[1], ctx, k)}</b>],
  [/__([\s\S]+?)__/, (m, ctx, k) => <u key={k}>{format(m[1], ctx, k)}</u>],
  [/~~([\s\S]+?)~~/, (m, ctx, k) => <s key={k}>{format(m[1], ctx, k)}</s>],
  [/(?:^|(?<=\s))\*([^*\n]+?)\*(?=\s|$|[.,!?])/, (m, ctx, k) => <i key={k}>{format(m[1], ctx, k)}</i>],
  [/(?:^|(?<=\s))_([^_\n]+?)_(?=\s|$|[.,!?])/, (m, ctx, k) => <i key={k}>{format(m[1], ctx, k)}</i>],
  // [text](link): the text can hide where it goes, so it asks first (plain links just open)
  [/\[([^\]\n]{1,200})\]\((https?:\/\/[^\s<>()]+)\)/, (m, ctx, k) => (
    <a key={k} href={m[2]} className="vc-masked" target="_blank" rel="noopener noreferrer nofollow" title={m[2]} onClick={e => { e.preventDefault(); if (!inAppLink(m[2], ctx, e.currentTarget)) maskedLink(m[2]); }}>{format(m[1], ctx, k)}</a>
  )],
  // <link>: without its brackets when it's a pill (originChats writes them like that)
  [/<(https?:\/\/[^\s<>]+)>/, (m, ctx, k) => { const link = ctx?.bio ? null : parseEmberLink(m[1]); return link ? <EmberLinkPill key={k} href={m[1]} link={link} ctx={ctx} /> : <span key={k}>&lt;{format(m[1], ctx, k)}&gt;</span>; }],
  [URL_RE, (m, ctx, k) => themeRef(m[0]) ? <a key={k} href={m[0]} className="vc-theme-link" title="A shared Ember theme" onClick={e => { e.preventDefault(); dispatchEvent(new CustomEvent('vc-theme-open', { detail: { code: themeRef(m[0]), by: '' } })); }}><ThemeIcon size={13} />Ember theme</a> : (ctx?.bio ? null : parseEmberLink(m[0])) ? <EmberLinkPill key={k} href={m[0]} link={parseEmberLink(m[0])} ctx={ctx} /> : <a key={k} href={m[0]} target="_blank" rel="noopener noreferrer nofollow" onClick={e => { if (inAppLink(m[0], ctx, e.currentTarget)) e.preventDefault(); }}>{m[0]}</a>],
  // plain @name / #name: only in messages from before tokens (and bios); anywhere else it's just text. The lines that say who joined
  // have @name@home for somebody from another homeserver: one mention, shown as @name~home
  [LEGACY_MENTION, (m, ctx, k) => {
    if (!ctx?.legacy) return m[0];
    const me = ctx?.me && m[1].toLowerCase() === ctx.me.toLowerCase();
    const blocked = !me && !!ctx?.isBlocked?.(m[1]); // somebody I blocked, in a server: no name
    return <button type="button" key={k} className={`vc-mention${me ? ' me' : ''}${blocked ? ' blocked' : ''}`} onClick={e => ctx?.onUser?.(m[1], e.currentTarget)} title={blocked ? undefined : `@${tilde(ctx?.handleOf?.(m[1]) || m[1])}`}>@{blocked ? 'Blocked User' : m[1].includes('@') ? m[1].replace('@', '~') : <NameText u={ctx?.personOf?.(m[1]) || { username: m[1], kind: 'local', inst: true }} fallback={m[1]} />}</button>;
  }],
  [/(?:^|(?<=[\s(]))#([a-z0-9_-]{1,40})/, (m, ctx, k) => {
    if (!ctx?.legacy) return m[0];
    const c = ctx?.channels?.find(x => x.name === m[1]);
    return c ? <button type="button" key={k} className="vc-mention ch" onClick={() => ctx.onChannel?.(c)}>#{c.name}</button> : m[0];
  }],
];
function format(text, ctx, k) {
  if (!text) return [];
  let best = null;
  for (const [re, make] of RULES) {
    const r = new RegExp(re.source, re.flags.replace('g', ''));
    const m = r.exec(text);
    if (m && (!best || m.index < best.m.index)) best = { m, make };
  }
  if (!best) return [text];
  const { m, make } = best;
  return [text.slice(0, m.index), make(m, ctx, `${k}-${m.index}`), ...format(text.slice(m.index + m[0].length), ctx, `${k}+`)].filter(x => x !== '');
}

// the whole body: ``` blocks, quotes (> ...), then lines; returns { nodes, images }
// a ``` block: a copy button, and a long one shows its first lines fading out, with (+N lines) to open the rest
const CODE_MAX = 12, CODE_SHOWN = 8;
function CodeBlock({ lang, text, toks }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const lines = text.split('\n').length;
  const long = lines > CODE_MAX;
  const shut = long && !open;
  const copy = e => {
    e.stopPropagation();
    navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {});
  };
  return (
    <pre className={`vc-pre${shut ? ' shut' : ''}`} style={shut ? { '--code-lines': CODE_SHOWN } : undefined}>
      <span className="vc-pre-top">
        {lang && <span className="vc-pre-lang">{lang}</span>}
        <button type="button" className={`vc-pre-copy${copied ? ' on' : ''}`} onClick={copy} title={copied ? 'Copied' : 'Copy code'} aria-label={copied ? 'Copied' : 'Copy code'}>{copied ? <Check size={14} /> : <Copy size={14} />}</button>
      </span>
      <code>{toks.map((x, ti) => (x.c ? <span key={ti} className={`hl-${x.c}`}>{x.t}</span> : x.t))}</code>
      {long && (
        <button type="button" className="vc-pre-more" onClick={e => { e.stopPropagation(); setOpen(o => !o); }}>
          {open ? <><ChevronUp size={14} />Show less</> : <><ChevronDown size={14} />(+{lines - CODE_SHOWN} lines)</>}
        </button>
      )}
    </pre>
  );
}
export function renderBody(body, ctx) {
  // a personal sticker (stickerLink.js): the message is just its picture link
  const sticker = ctx?.bio ? null : stickerOfBody(body);
  if (sticker) return { nodes: [], images: [], media: [], invites: [], links: [], jumbo: false, sticker };
  const nodes = [];
  const images = [];
  const media = [];
  // Hyperfocus game invites are cut out of the text (shown as an embed by the caller, see GameInvite.jsx)
  const invites = [];
  const blocks = String(body || '').split(/```/).map((b, bi) => {
    if (bi % 2 === 1 || ctx?.bio) return b;
    const r = extractInvites(b);
    invites.push(...r.invites);
    return r.text;
  });
  blocks.forEach((b, bi) => {
    if (bi % 2 === 1) {
      const lang = (/^([a-z0-9+#-]{1,20})\n/i.exec(b) || [])[1];
      const code = lang ? b.slice(lang.length + 1) : b.replace(/^\n/, '');
      const toks = highlight(code.replace(/\n$/, ''), lang);
      nodes.push(<CodeBlock key={`b${bi}`} lang={lang} text={code.replace(/\n$/, '')} toks={toks} />);
      return;
    }
    // block markdown: # / ## / ### headers, -# small text, - / * / 1. lists (indent to nest), > quote, >>> quote-the-rest
    const lines = b.split('\n');
    let lastInline = false; // a <br> only goes between two plain lines
    let list = null;        // { ordered, items: [{ depth, nodes, n }] } while lines are list items
    const flushList = () => {
      if (!list) return;
      const k = `L${bi}_${nodes.length}`;
      // nested lists from the indent depth
      const build = (items, depth, key) => {
        const out = [];
        let i = 0;
        while (i < items.length) {
          const it = items[i];
          const kids = [];
          let j = i + 1;
          while (j < items.length && items[j].depth > depth) kids.push(items[j++]);
          out.push(<li key={`${key}-${i}`}>{it.nodes}{kids.length > 0 && build(kids, depth + 1, `${key}-${i}`)}</li>);
          i = j;
        }
        const Tag = items[0]?.ordered ? 'ol' : 'ul';
        return <Tag key={key} className="vc-list" start={items[0]?.ordered ? items[0].n : undefined}>{out}</Tag>;
      };
      nodes.push(build(list.items, list.items[0].depth, k));
      list = null;
      lastInline = false;
    };
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      const t = line.trim();
      const key = `${bi}_${li}`;
      if (!ctx?.bio && isHiddenInviteLine(t)) continue; // an Ember invite link on its own line: the invite card (LinkEmbeds) replaces it
      if (IMG.test(t) && ctx?.linkImages !== false) { images.push(noFrag(t)); continue; } // a picture on its own line shows as the picture
      if (/^https:\/\/(?:www\.)?klipy\.com\/(gifs|stickers|clips)\/[\w-]{1,160}\/?(?:\?\S*)?$/i.test(t) && ctx?.linkImages !== false) { images.push(t); continue; } // a Klipy GIF page link shows as the GIF
      if (ocGif(t) && ctx?.linkImages !== false) { images.push(ocGif(t)); continue; } // an originChats GIF the same
      if (gifPage(t) && ctx?.linkImages !== false) { images.push(t); continue; } // a Tenor / Gifbox GIF page link the same
      if (!ctx?.bio && CB.test(t) && !IMG.test(t)) { media.push(cbItem(t)); continue; } // catbox videos / sounds / files (the link hides)
      if (!ctx?.bio && isVel(t) && !IMG.test(t)) { media.push(velItem(t)); continue; } // Nookara-stored videos / sounds / files, the same
      if (!ctx?.bio && VID.test(t)) { media.push({ url: t, type: 'video' }); continue; } // so do videos / audio files uploaded to Nookara
      if (!ctx?.bio && AUD.test(t)) { media.push({ url: t, type: 'audio', name: decodeURIComponent(t.split('/').pop()) }); continue; }
      if (!ctx?.bio && (OUT_VID.test(t) || OUT_AUD.test(t))) { media.push(outItem(t)); continue; } // a video / sound linked from another site plays too
      const item = /^(\s*)([-*]|(\d{1,3})[.)])\s+(.+)$/.exec(line);
      if (item) {
        const depth = Math.floor(item[1].replace(/\t/g, '  ').length / 2);
        const it = { depth, ordered: !!item[3], n: Number(item[3]) || 1, nodes: inline(item[4], ctx, `li${key}`) };
        if (list && (depth > 0 || list.items[0].ordered === it.ordered)) list.items.push(it);
        else { flushList(); list = { items: [it] }; }
        continue;
      }
      flushList();
      if (/^>>> /.test(line)) { // everything from here to the end of this part is quoted
        const rest = [line.replace(/^>>> /, ''), ...lines.slice(li + 1)];
        nodes.push(<blockquote key={`qq${key}`} className="vc-quote">{rest.flatMap((x, i) => [i ? <br key={`qb${key}_${i}`} /> : null, ...inline(x, ctx, `qq${key}_${i}`)]).filter(Boolean)}</blockquote>);
        lastInline = false;
        break;
      }
      const h = /^(#{1,3})\s+(.+)$/.exec(line);
      if (h) { const H = `h${h[1].length}`; nodes.push(<H key={`h${key}`} className={`vc-h vc-h${h[1].length}`}>{inline(h[2], ctx, `h${key}`)}</H>); lastInline = false; continue; }
      const sub = /^-#\s+(.+)$/.exec(line);
      if (sub) { nodes.push(<small key={`s${key}`} className="vc-subtext">{inline(sub[1], ctx, `s${key}`)}</small>); lastInline = false; continue; }
      if (/^> /.test(line)) { // quote lines one under another are one quote (one bar), not a bar each. Ikelene 2026-12-09
        const run = [line];
        while (li + 1 < lines.length && /^>( |$)/.test(lines[li + 1]) && !/^>>> /.test(lines[li + 1])) run.push(lines[++li]);
        nodes.push(<blockquote key={`q${key}`} className="vc-quote">{run.flatMap((x, i) => [i ? <br key={`qb${key}_${i}`} /> : null, ...inline(x.replace(/^> ?/, ''), ctx, `q${key}_${i}`)]).filter(Boolean)}</blockquote>);
        lastInline = false; continue;
      }
      if (lastInline) nodes.push(<br key={`br${key}`} />);
      else if (!t && li > 0 && li < lines.length - 1) { nodes.push(<br key={`br${key}`} />); continue; } // a blank line after a block = a gap
      nodes.push(...inline(line, ctx, `l${key}`));
      lastInline = true;
    }
    flushList();
  });
  // trim leading <br>s left by picture lines
  while (nodes.length && nodes[0]?.type === 'br') nodes.shift();
  // links that get a preview (made by the server): not in code, not pictures / uploads / GIFs, not <wrapped>
  const links = [];
  blocks.forEach((b, bi) => {
    if (bi % 2 === 1) return;
    const text = b.replace(/`[^`\n]+`/g, ' ');
    for (const m of text.matchAll(URL_RE)) {
      let u = m[0];
      if (text[m.index - 1] === '<' && text[m.index + u.length] === '>') continue;
      if (isVel(u)) { const w = wholeLink(text, m.index); if (isVel(w)) u = w; }
      // a picture already taken whole from its own line (its name can hold ) ' which cut the match short here): not again
      if (inLinks(images, u)) continue;
      // catbox links in the middle of a sentence keep their text, and still get shown underneath
      if (CB.test(u)) { const it = cbItem(u); if (!images.includes(it.url) && !media.some(x => x.url === it.url)) { if (IMG.test(u)) images.push(it.url); else media.push(it); } continue; }
      // so do Nookara-stored DM files (never unfurled: Nookara fetching its own temporary file would count as someone opening it)
      if (isVel(u)) { const it = velItem(u); if (!images.includes(u) && !images.includes(it.url) && !media.some(x => x.url === it.url)) { if (IMG.test(u)) images.push(u); else media.push(it); } continue; }
      if (ocGif(u) && ctx?.linkImages !== false) { if (!images.includes(ocGif(u))) images.push(ocGif(u)); continue; } // (one in a sentence shows underneath, like there)
      if (gifPage(u) && ctx?.linkImages !== false) { if (!images.includes(u)) images.push(u); continue; }
      // (a video / sound from another site in the middle of a sentence keeps its text, and plays underneath)
      if (!ctx?.bio && (OUT_VID.test(u) || OUT_AUD.test(u))) { if (!media.some(x => x.url === u)) media.push(outItem(u)); continue; }
      if (IMG.test(u) || VID.test(u) || AUD.test(u) ||/^https:\/\/([a-z0-9-]+\.)*klipy\.com\//i.test(u) || NOOKARA_FILE.test(u)) continue;
      if (!ctx?.bio && parseEmberLink(u)) continue; // a channel / message in Ember: the pill in the text is enough
      if (!links.includes(u)) links.push(u);
    }
  });
  return { nodes, images, media, invites: invites.slice(0, 3), links: links.slice(0, 3), jumbo: JUMBO.test(String(body || '')) && (String(body).match(EMOJI_ONE) || []).length <= 27 };
}

const pad = n => String(n).padStart(2, '0');
export function timeOf(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
export function stampOf(ts) {
  const d = new Date(ts);
  const now = new Date();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return `Today at ${timeOf(ts)}`;
  if (d.toDateString() === y.toDateString()) return `Yesterday at ${timeOf(ts)}`;
  return `${d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })} ${timeOf(ts)}`;
}
export function dayOf(ts) {
  return new Date(ts).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}
export function elapsed(since) {
  const s = Math.max(0, Math.floor((Date.now() - since) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

// links to Ember / profiles open right here instead of a new page
export function inAppLink(href, ctx, el) {
  let u;
  if (themeRef(href)) { dispatchEvent(new CustomEvent('vc-theme-open', { detail: { code: themeRef(href), by: '' } })); return true; } // a shared theme (ThemeShare.jsx)
  try { u = new URL(href, location.href); } catch { return false; }
  const oc = parseEmberLink(href);
  if (oc?.oc) { openOcPlace(oc); return true; }
  const inv = parseOcInvite(href); // (an invite to an originChats server)
  if (inv) { joinAndOpen(inv.origin, inv.invite, undefined, { oc: true }); return true; }
  if (u.host !== location.host) return false;
  if (u.pathname === '/chat' || u.pathname === '/chat/' || (onEmberHost() && u.pathname === '/' && u.hash.startsWith('#/'))) { ctx?.onLink?.(u.hash || '#/home'); return true; }
  if (onEmberHost() && pathToRoute(u.pathname) !== null) { ctx?.onLink?.(u.hash || pathToRoute(u.pathname) || '#/home'); return true; } // ember.nookara.cc/app/...: the clean address
  const prof = /^\/u\/([^/]+)\/?$/.exec(u.pathname);
  if (prof && ctx?.onUser) { ctx.onUser(decodeURIComponent(prof[1]), el); return true; }
  return false;
}

// clicking a [text](link): show where it really goes before leaving
async function maskedLink(href) {
  let host = href;
  try { host = new URL(href).host; } catch { /* keep the whole thing */ }
  if (await ask({ title: 'Leaving Ember', text: "This link's text doesn't show where it goes. It really goes to:", link: { host, href }, confirm: 'Open link' })) window.open(href, '_blank', 'noopener,noreferrer');
}
