// Ember's custom emojis on originChats servers. There an emoji is <emoji:server/id> and every client loads https://server/emojis/id,
// so one of ours is written with the homeserver that has its picture: <emoji:nookara.cc/4886718345>. Their app only shows ids that are
// numbers: it is e0123456789 without the e, read as hex. (Older messages have blobcat-e0123456789.) No imports (the node tests read it).
const ID = /^(?:([A-Za-z0-9_]{1,32})-)?(e[0-9a-f]{10})$/;
const numberOf = eid => String(parseInt(eid.slice(1), 16));
const eidOfNumber = n => (/^\d{1,13}$/.test(n) && Number(n) <= 0xffffffffff ? `e${Number(n).toString(16).padStart(10, '0')}` : null);
const hostOf = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.host.toLowerCase() : null; } catch { return null; } };
const NOOKARA = /^(?:www\.|cdn\.|ember\.)?nookara\.cc$/; // (its pictures are on the CDN too, its /emojis/ only answers on nookara.cc)
const home = host => (host && NOOKARA.test(host) ? 'nookara.cc' : host);

// <emoji:host/id> as it stands in a message, outside originChats servers too (there textIn already made it one of Ember's). Public names
// only: the picture loads through Nookara (mediaProxy.js), which takes nothing else
export const OC_EMOJI = /<emoji:((?:[a-z0-9-]+\.)+[a-z]{2,})\/([A-Za-z0-9_-]{1,64})>/i;
export const ocEmojiPicture = (host, id) => `https://${host.toLowerCase()}/emojis/${id}`;
// how an originChats server's emoji is written in text: everyone can load it from that, not only who is on that server too
export const ocEmojiToken = e => { const m = /^https:\/\/([^/]+)\/emojis\/([A-Za-z0-9_-]+)$/.exec(e?.url || ''), t = m && `<emoji:${m[1]}/${m[2]}>`; return t && OC_EMOJI.test(t) ? t : null; };

// where an emoji Ember knows is on originChats -> { host, id } | null
// url: its picture; answers(host): does that homeserver answer /emojis/<number>? (features.emoji_numbers)
export function linkOf(eid, url, answers) {
  const theirs = /^https?:\/\/([^/]+)\/emojis\/([A-Za-z0-9_-]+)$/.exec(url || ''); // another originChats server's own emoji
  if (theirs) return { host: theirs[1].toLowerCase(), id: theirs[2] };
  const host = home(hostOf(url));
  if (!host || !/^e[0-9a-f]{10}$/.test(eid) || !(host === 'nookara.cc' || answers(host))) return null;
  return { host, id: numberOf(eid) };
}
// the id to write for one that was seen in a message: the older spelling as a number too
export const asNumber = id => { const m = ID.exec(id); return m ? numberOf(m[2]) : id; };

// <emoji:host/id> that is one of ours -> { name, eid | null }: eid only when the picture Ember has for it is from that same host,
// so nobody can put another picture on an emoji I know. null = it isn't written like ours
export function emberEmoji(host, id, urlOf) {
  const n = eidOfNumber(id); // (an originChats server's own emojis are numbers as well: ours when I have it, from there)
  if (n) return home(hostOf(urlOf(n))) === host ? { name: null, eid: n } : null;
  const m = ID.exec(id);
  if (!m) return null;
  return { name: m[1] || null, eid: home(hostOf(urlOf(m[2]))) === host ? m[2] : null };
}

// Sending an emoji to a place that isn't its server (a DM, another server): <:name:eid> alone leaves everyone who isn't on that
// server with a broken picture ("This emoji was deleted", Ikelene 2026-12-08), so it goes as <emoji:host/name-eid> instead, which
// every Ember (and originChats) loads from that server's /emojis/. Only for emojis whose picture is on an Ember server that answers
// /emojis/ (answers(host)); Nookara's own (servers + personal) stay as they are, every Ember finds those already.
// dest: the host the message goes to ('nookara.cc' for Nookara's DMs / servers); urlOf(eid): the picture Ember knows for it
export function portableEmojis(text, dest, urlOf, answers) {
  const to = home(String(dest || '').toLowerCase());
  return String(text ?? '').replace(/<(a?):([A-Za-z0-9_]{1,32}):(e[0-9a-f]{10})>/g, (all, a, name, eid) => {
    const host = home(hostOf(urlOf(eid) || ''));
    if (!host || host === 'nookara.cc' || host === to || !answers(host)) return all;
    return `<emoji:${host}/${name}-${eid}>`;
  });
}
