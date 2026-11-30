// Bridged members (ember-server PROTOCOL §16.8): who is in a linked Discord / Fluxer guild or the linked Matrix rooms,
// shown in the member list under their own section per platform, with a small "bridged profile" card. No React here.

export const PLATFORM_LABEL = { discord: 'Discord', fluxer: 'Fluxer', matrix: 'Matrix' };
const RANK = { online: 0, idle: 1, dnd: 2, offline: 3 };
const rank = p => (p.status == null ? 4 : RANK[p.status] ?? 4);
const VERB = { playing: 'Playing', listening: 'Listening to', watching: 'Watching', competing: 'Competing in', streaming: 'Streaming' };

// the answer of GET /servers/:sid/bridged-members, its channel ids namespaced like the rest of an instance's ids
export function cleanBridges(d, ns = x => x) {
  return (Array.isArray(d?.bridges) ? d.bridges : []).filter(b => b && PLATFORM_LABEL[b.platform]).map(b => ({
    platform: b.platform, name: b.platform_name || PLATFORM_LABEL[b.platform], guild: b.guild_name || '', channels: (b.channels || []).map(ns),
    presence: b.presence !== false, big: !!b.big, count: Number(b.count) || 0, unavailable: b.unavailable || null,
    members: (b.members || []).filter(p => p && p.id),
  }));
}

// chat_bridged_presence: people who changed or joined, and people who left (a big guild: who went offline too)
export function applyFrame(bridges, f) {
  if (!Array.isArray(bridges)) return bridges;
  return bridges.map(b => {
    if (b.platform !== f.platform) return b;
    const gone = new Set(f.gone || []);
    const fresh = new Map((f.members || []).map(p => [p.id, p]));
    const kept = b.members.filter(p => !gone.has(p.id) && !fresh.has(p.id));
    return { ...b, members: [...kept, ...fresh.values()] };
  });
}

// the sections to show: those with people, and in a channel only the platforms that channel is linked to
export function sectionsFor(bridges, cid) {
  return (bridges || []).filter(b => b.members.length && (!cid || !b.channels.length || b.channels.includes(cid))).map(b => ({ ...b, members: sortPeople(b.members) }));
}
export function sortPeople(list) {
  return [...list].sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' }));
}
// a bridge's people as groups: who is on, who is offline, and (a platform that doesn't say, or status hidden) everyone else
export function splitBridge(b) {
  const title = b.guild || PLATFORM_LABEL[b.platform] || b.platform;
  if (!b.presence) return [{ key: `${b.platform}:all`, label: title, members: b.members }];
  const on = b.members.filter(p => p.status && p.status !== 'offline');
  const off = b.members.filter(p => p.status === 'offline');
  const unknown = b.members.filter(p => !p.status);
  return [
    { key: `${b.platform}:on`, label: `${title} · Online`, members: on },
    { key: `${b.platform}:unknown`, label: title, members: unknown },
    { key: `${b.platform}:off`, label: `${title} · Offline`, members: off, offline: true },
  ].filter(g => g.members.length);
}
export const onlineCount = b => b.members.filter(p => p.status && p.status !== 'offline').length;

// under their name: custom status first, else "Playing Minecraft"
export function bridgedSubtitle(p) {
  if (!p) return '';
  if (p.custom_status) return p.custom_status;
  if (p.activity?.name) return `${VERB[p.activity.type] || 'Playing'} ${p.activity.name}`;
  return '';
}
// an avatar for them (their own key in the avatar's presence lookups: never someone's on Ember with the same name)
export const bridgedFace = p => ({ username: `${p.name || '?'}⁣${p.id}`, pfp: p.avatar || null });
// the status dot (null: the platform doesn't say, so none)
export const dotOf = p => (p?.status && RANK[p.status] != null ? p.status : undefined);
// "@zed" on Discord / Fluxer, the full Matrix id
export const handleOf = p => (!p?.username ? '' : p.platform === 'matrix' ? p.username : `@${p.username}`);
