// What Ember says about originChats servers: why one turned me away, and what doesn't work on them. No imports (the node tests read it).
const REFUSALS = {
  oc_banned: "You're banned from this server.",
  oc_not_whitelisted: 'Only people on its list can join this server. Write them a short message to ask.',
  oc_password_required: 'This server wants a password.',
  oc_password_incorrect: "That isn't the server's password.",
  oc_application_required: 'This server wants to know who you are first. Write them a short message.',
  oc_application_pending: 'You asked to join. Someone there has to say yes first, so try again later.',
  oc_invite_required: 'This server only lets people in with an invite.',
  oc_invite_invalid: "That invite doesn't work any more.",
  oc_forbidden: "This server doesn't let you in.",
  oc_session_expired: 'Your sign-in there ran out. Try again.',
  oc_kicked: 'You were kicked from this server.',
  oc_deleted: 'Your account on this server was removed.',
  oc_left: 'You left this server.',
  oc_refused: "The server didn't accept your Nookara account.",
  oc_bad_key: 'The server sent a sign-in key for a different address, so Ember did not sign you in. Its owner has to check the address in its settings.',
  oc_emoji: "That emoji can't be shown on originChats servers: the homeserver it's on needs an update first.",
  oc_unsupported: "That doesn't work on originChats servers.",
};
// "oc:<sentence>" is what the server itself said
export const ocText = code => (String(code).startsWith('oc:') ? String(code).slice(3) : REFUSALS[code] || REFUSALS.oc_refused);

// what the server asks for at the door -> the field the join dialog shows
export const ocAsks = code => ({ oc_password_required: 'password', oc_password_incorrect: 'password', oc_application_required: 'application', oc_not_whitelisted: 'application', oc_invite_required: 'invite', oc_invite_invalid: 'invite' })[code] || null;

export const OC_WORKS = 'Reading and sending messages, replies, edits, reactions, pins, emoji, stickers, mentions, search, forums and their posts, and statuses.';
export const OC_LIMITS = [
  ['Files', 'What you send is stored on Nookara, not on their server: in your account storage or in temporary storage, like in DMs. Pick one when you send a file, or set it for good in Settings.'],
  ['Notifications', "Nothing is pushed to you while Ember is closed. Mute settings stay on this device."],
  ['Direct messages', "You can't message people there privately yet."],
  ['Voice', "Voice channels don't show. Their calls can't be joined from Ember."],
  ['Signed messages and encryption', "Messages can't be signed or verified there."],
  ['Server tools', "Settings, roles, paid roles, polls, slash commands, nicknames, and renaming, locking or deleting forum posts don't work from Ember."],
  ['Search', 'Searching the whole server looks through the 20 channels used last.'],
];

// https://originchats.com/invite/<server>[/<code>] -> { origin, invite } | null
export function parseOcInvite(input) {
  let u; try { u = new URL(String(input || '').trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !/^(www\.)?originchats\.com$/i.test(u.hostname)) return null;
  const [kind, server, code] = u.pathname.split('/').filter(Boolean);
  if (kind !== 'invite' || !server) return null;
  let host; try { host = decodeURIComponent(server).replace(/^(wss?|https?):\/\//i, '').replace(/\/+$/, ''); } catch { return null; }
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return null;
  return { origin: `https://${host.toLowerCase()}`, invite: code ? decodeURIComponent(code) : null };
}
export const ocInviteLink = origin => `https://originchats.com/invite/${String(origin).replace(/^https?:\/\//, '')}`;
// what to give people for a server that originChats' app reaches at this address (a link only knows a bare host; an address with a
// path is typed into their app's window for adding a server). code: an invite code, for a server that isn't open
export const ocShare = (address, code = null) => (address.includes('/') ? address : ocInviteLink(address) + (code ? `/${encodeURIComponent(code)}` : ''));
// servers originChats runs itself: their owners don't see who visits
export const ocHosted = host => /(^|\.)originchats\.com$/i.test(String(host));
// What an invite's card shows -> { name, icon, banner, online, members } or null. From the server's own /info:
export function inviteFromInfo(d, origin) {
  if (!d?.server?.name) return null;
  // (pictures only from the server itself or originChats: one anywhere else would tell that place who saw the invite)
  const pic = v => { try { const u = new URL(String(v), origin); return v && u.protocol === 'https:' && !/["\\]/.test(u.href) && (u.origin === origin || ocHosted(u.hostname) || /(^|\.)rotur\.dev$/.test(u.hostname)) ? u.href : null; } catch { return null; } };
  const num = v => (Number.isFinite(v) && v >= 0 ? v : null);
  return { name: String(d.server.name).slice(0, 100), icon: pic(d.server.icon), banner: pic(d.server.banner), online: num(d.stats?.online_users ?? d.stats?.connected_users), members: num(d.stats?.total_users) };
}
// or from the preview of originChats' invite page ("orbit | originChats", "3 online · 7 members · 1 channels")
export function inviteFromPage(e) {
  const name = /^(.+?)\s*\|\s*originChats$/i.exec(String(e?.title || ''))?.[1];
  if (!name) return null;
  const n = word => { const m = new RegExp(`(\\d[\\d,]*)\\s+${word}`, 'i').exec(String(e.description || '')); return m ? Number(m[1].replace(/,/g, '')) : null; };
  return { name: name.slice(0, 100), icon: null, banner: null, online: n('online'), members: n('members?') };
}
