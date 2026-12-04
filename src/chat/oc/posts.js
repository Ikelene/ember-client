// A forum's posts: which ones show under it in the channel list, and their order in the forum itself. No imports (the node tests read it).
export const SIDE_MAX = 5;
export const activeAt = c => c.post?.active_at || Math.floor(Number(c.last_message_id || 0) / 1000) || c.post?.created_at || 0; // (message numbers are microseconds there, map.js MessageIds)
const newest = (a, b) => activeAt(b) - activeAt(a);

// in the channel list: the one that's open, ones that mention me, and unread ones I'm part of. The rest only mark the forum itself.
export function sidePosts(posts, { open, unread, pings }) {
  const some = posts.filter(c => c.cid !== open && (pings(c) > 0 || (c.post?.joined && unread(c))));
  const rank = c => (pings(c) > 0 ? 0 : 1);
  const here = posts.find(c => c.cid === open);
  const keep = new Set([...(here ? [here] : []), ...some.sort((a, b) => rank(a) - rank(b) || newest(a, b))].slice(0, SIDE_MAX));
  return posts.filter(c => keep.has(c)).sort((a, b) => (a.post?.created_at || 0) - (b.post?.created_at || 0)); // (oldest post first: reading one doesn't move the others)
}

// in the forum: pinned ones first, then by what was asked for
export function listPosts(posts, { q = '', tag = null, sort = 'active' } = {}) {
  const t = q.trim().toLowerCase();
  return posts.filter(c => (!t || c.name.toLowerCase().includes(t) || String(c.post?.by?.display_name || '').toLowerCase().includes(t)) && (!tag || c.post?.tags?.some(x => x.id === tag)))
    .sort((a, b) => !!b.post?.pinned - !!a.post?.pinned || (sort === 'new' ? (b.post?.created_at || 0) - (a.post?.created_at || 0) : newest(a, b)));
}
