// Servers in the Inbox: one heading per server, with the messages that notified you under it. A message notifies when it
// mentions you (or answers you), or when its channel is set to "All messages". Muted ones, channels set to "Nothing" and
// plain unread messages stay out. No React here (test/inbox-servers.test.js).
import { bare } from './ids.js';

const idOf = v => Number(bare(v)) || 0;
// -> [{ sid, name, icon, pings, all: [{ cid, n }], read: { cid: last read id }, names: { cid: channel name }, sig }]
//   notify(cid, sid) -> { muted, level } (store.js effectiveNotify). pings = mentions waiting, all = the "All messages" channels
//   with n new messages, pingChans = the channels the mentions are in. sig changes when the messages have to be asked for again.
export function notifyingServers({ servers = [], detail = {}, unread = {}, unreadN = {}, mentions = {}, srvMentions = {} }, notify) {
  const out = [];
  for (const s of servers) {
    const { sid } = s;
    if (notify(null, sid).muted) continue;
    const chans = detail[sid]?.channels || null, read = {}, names = {}, all = [], pingChans = [];
    let pings = 0;
    if (chans) {
      for (const c of chans) {
        const how = notify(c.cid, sid), live = unreadN[c.cid]?.n || 0;
        names[c.cid] = c.name;
        if (c.last_read_id != null) read[c.cid] = c.last_read_id;
        if (how.muted || how.level === 'none') continue;
        const p = (c.mentions || 0) + (mentions[c.cid] || 0);
        pings += p;
        if (p) pingChans.push(c.cid);
        if (how.level === 'all' && (c.unread || unread[`c:${c.cid}`] || live)) all.push({ cid: c.cid, n: Math.max(1, (c.unread ? c.unread_count || 0 : 0) + live) });
      }
    } else { // (channels not loaded: the server's own counts)
      pings = (s.mentions || 0) + (srvMentions[sid] || 0);
      const cids = new Set([...(s.unread_channels || []), ...Object.keys(unreadN).filter(cid => unreadN[cid]?.sid === sid)]);
      for (const cid of cids) { const how = notify(cid, sid); if (!how.muted && how.level === 'all') all.push({ cid, n: Math.max(1, unreadN[cid]?.n || 0) }); }
    }
    if (pings || all.length) out.push({ sid, name: s.name, icon: s.icon, pings, all, pingChans, read, names, sig: `${pings}|${all.map(a => `${a.cid}:${a.n}`).join(',')}` });
  }
  return out;
}

// the messages to show under a server: mentions first (a busy "All messages" channel can't hide them), then newest first. pinged = messages that mention me (newest first), byChannel = cid -> its
// newest messages. skip(m): mine, or from someone I blocked
export function serverMessages(srv, { pinged = [], byChannel = {} }, notify, skip = () => false) {
  const got = new Map();
  const isNew = m => !m.system && !skip(m) && (srv.read[m.channel] == null || idOf(m.id) > idOf(srv.read[m.channel]));
  const loud = m => { const how = notify(m.channel, srv.sid); return !how.muted && how.level !== 'none'; };
  const once = new Set(); // (the same ping can come from the search, live, and a look through its channel)
  for (const m of pinged.filter(x => isNew(x) && loud(x) && !once.has(String(x.id)) && once.add(String(x.id))).sort((a, b) => idOf(b.id) - idOf(a.id)).slice(0, srv.pings)) got.set(String(m.id), { ...m, ping: true });
  for (const { cid, n } of srv.all) {
    for (const m of (byChannel[cid] || []).filter(isNew).sort((a, b) => idOf(b.id) - idOf(a.id)).slice(0, n)) if (!got.has(String(m.id))) got.set(String(m.id), m);
  }
  return [...got.values()].sort((a, b) => !!b.ping - !!a.ping || idOf(b.id) - idOf(a.id));
}
