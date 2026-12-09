// A voice channel's row in the channel list: how long it has had people in it (since the first of them joined, by the server's clock)
// and the "3" / "3/10" count. Pure, no imports (the node tests load it).
// the earliest `since` (server ms) of the people in it; null when the server doesn't send it (older servers)
export function voiceSince(users) {
  let at = null;
  for (const u of users || []) { const s = Number(u?.since); if (s > 0 && (at === null || s < at)) at = s; }
  return at;
}
// 0:07, 12:30, 1:05:09
export function fmtVoiceTime(ms) {
  const t = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const two = n => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}
// a channel's user limit (0 / missing = none)
export const voiceLimit = c => { const n = Math.trunc(Number(c?.config?.user_limit ?? c?.user_limit) || 0); return n > 0 ? n : 0; };
