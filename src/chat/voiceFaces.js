// The picture of someone in a voice channel or call. Voice states only carry a name, and on an Ember server `people` (Nookara's
// public faces, by name) knows nothing about bots and accounts made on that server: their picture is on the server's member.
// So the member wins there; `people` is what's left when the member list isn't here yet. faceOf: store.js (server profile, live face)
export function voicePfp(s, sid, name, faceOf) {
  const m = sid ? s.members?.[sid]?.find(x => x.username === name) : null;
  if (m?.inst) return faceOf(m, s)?.pfp || null;
  return s.people?.[name]?.pfp || (s.me?.username === name ? s.me.pfp : null) || m?.pfp || null;
}
