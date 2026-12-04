// Links to places on originChats servers, as their app writes them (often inside < >). No imports: the node tests and map.js read it.
//   https://originchats.com/app/<server>[/<channel>[/<thread>]]
//   https://originchats.com/message/<server>/<channel>[/<thread>]/<message>
const HOST = /^[a-z\d][a-z\d.-]*(:\d{1,5})?$/i;
const ID = /^[a-z\d_-]{1,80}$/i;
const dec = s => { try { return decodeURIComponent(s); } catch { return null; } };

// -> { origin, host, channel, thread, message } (null for what it doesn't name) or null
export function parseOcLink(href) {
  let u; try { u = new URL(String(href || '').trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !/^(www\.)?originchats(\.mistium)?\.com$/i.test(u.host)) return null;
  const [kind, server, ...rest] = u.pathname.split('/').filter(Boolean).map(dec);
  if (!server || !server.includes('.') || !HOST.test(server) || rest.some(x => !x)) return null; // (/app/shop and the like have no dot: pages of theirs)
  let at; try { at = new URL(`https://${server}`); } catch { return null; }
  const place = { origin: at.origin, host: at.host, channel: rest[0] || null, thread: null, message: null };
  const ids = rest.slice(1);
  if (!ids.every(x => ID.test(x))) return null;
  if (kind === 'app' && ids.length < 2) return { ...place, thread: ids[0] || null };
  if (kind === 'message' && (ids.length === 1 || ids.length === 2)) return { ...place, thread: ids.length === 2 ? ids[0] : null, message: ids.at(-1) };
  return null;
}
export const ocPlaceLink = ({ host, channel, thread, message }) => `https://originchats.com/${[message ? 'message' : 'app', host, channel, thread, message].filter(Boolean).map((x, i) => (i === 1 ? x : encodeURIComponent(x))).join('/')}`;
// one in a message's text, with or without the < > (not where a [masked](link) goes)
export const OC_LINK = /(?<!\]\()(?:<(https?:\/\/(?:www\.)?originchats(?:\.mistium)?\.com\/app\/[^\s<>"')\]]+)>|https?:\/\/(?:www\.)?originchats(?:\.mistium)?\.com\/app\/[^\s<>"')\]]*[^\s<>"'.,;:!?)\]])/gi;

// the icon their app picks by a channel's name, from the ones Ember has
const BY_NAME = {
  sparkles: ['meme', 'laugh', 'random', 'offtopic', 'event'], 'scroll-text': ['rule', 'guideline', 'policy', 'conduct', 'changelog', 'update', 'commit', 'release', 'patch', 'roadmap', 'plan', 'milestone'],
  'help-circle': ['faq', 'help', 'question', 'ask', 'support', 'ticket'], megaphone: ['announcement', 'announce', 'news', 'showcase', 'selfpromo'], bell: ['alert', 'warning', 'notice', 'status', 'incident', 'outage'],
  code: ['dev', 'development', 'engineer', 'code', 'program'], terminal: ['api', 'log', 'terminal', 'console', 'bot', 'command'], bug: ['bug', 'issue', 'error', 'fix'], star: ['welcome', 'vip', 'premium', 'owner'],
  lightbulb: ['feature', 'idea', 'suggest', 'suggestion', 'brainstorm'], rocket: ['deploy', 'launch', 'ship'], video: ['media', 'video', 'clip', 'stream'], image: ['image', 'photo', 'screenshot', 'gallery'],
  music: ['music', 'audio', 'sound', 'song'], 'gamepad-2': ['game', 'play', 'gambling', 'gamble'], shield: ['staff', 'mod', 'moderation', 'admin', 'team', 'role'], smile: ['introduction', 'intro', 'newmember', 'greet'],
};
const stem = name => String(name).toLowerCase().replace(/-chat$/, '').replace(/[-_]/g, '').trim().replace(/s$/, '').replace(/ing$/, '').replace(/tion$/, '').replace(/ment$/, '').replace(/\d+$/, '').trim();
const ICONS = new Map(Object.entries(BY_NAME).flatMap(([icon, words]) => words.map(w => [stem(w), icon])));
export const iconOfName = name => ICONS.get(stem(name)) || null;
