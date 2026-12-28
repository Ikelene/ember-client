// Who is in voice on each server, for the server rail (its voice mark and hover card). voiceStates is kept by channel, so
// voiceSrv remembers which server each voice channel belongs to - also for servers whose channels were never opened.
// Pure, no imports (the node tests load it).

// the server list's `voice` ({ cid: users }, newer servers) -> the store patch; a channel the list no longer names is dropped
export function voiceFromList(state, servers) {
  const voiceStates = { ...state.voiceStates }, voiceSrv = { ...state.voiceSrv };
  for (const s of servers || []) {
    if (!s?.voice) continue;
    for (const [cid, sid] of Object.entries(voiceSrv)) if (sid === s.sid && !(cid in s.voice)) { delete voiceSrv[cid]; delete voiceStates[cid]; }
    for (const [cid, users] of Object.entries(s.voice)) { voiceSrv[cid] = s.sid; voiceStates[cid] = users; }
  }
  return { voiceStates, voiceSrv };
}
export const voiceOwners = (voiceSrv, sid, cids) => ({ ...voiceSrv, ...Object.fromEntries(cids.map(cid => [cid, sid])) });
// everyone in one of this server's voice channels
export function serverVoiceUsers(voiceStates, voiceSrv, sid) {
  if (!sid) return [];
  return Object.keys(voiceSrv || {}).filter(cid => voiceSrv[cid] === sid).flatMap(cid => voiceStates?.[cid] || []);
}
