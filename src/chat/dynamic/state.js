// What the dynamic channels I have open look like (PROTOCOL 18.10). Kept here and not in store.js: a busy log would redraw everything.
// Live changes come as window 'vc-dynamic' events from store.js.
import { useEffect, useReducer } from 'react';
import { apiFetch } from '../../api.js';
import { instOf } from '../ids.js';
import { addLines } from './core.js';

const open = new Map(); // cid -> { view, rev, personal, plugin, online, last_seen, logs, ready, error, subs, loading, again, newer }
const entry = cid => { let e = open.get(cid); if (!e) open.set(cid, e = { logs: {}, subs: new Set() }); return e; };
const tell = e => e.subs.forEach(f => f());

export async function loadDynamic(cid) {
  const e = entry(cid);
  if (e.loading) { e.again = true; return; }
  e.loading = true; e.newer = null; e.again = false;
  try {
    const d = await apiFetch(`/chat/dynamic/channels/${cid}`);
    const logs = Object.fromEntries(Object.entries(d.logs || {}).map(([id, l]) => [id, { ...l, lines: addLines(l.lines, (e.newer?.logs?.[id] || [])) }]));
    Object.assign(e, { view: d.view, rev: d.rev, personal: d.personal, plugin: d.plugin, online: d.online, last_seen: d.last_seen, logs, ready: true, error: null });
    // (drawn again while this was on its way)
    if (e.newer?.view && e.newer.view.rev > e.rev) Object.assign(e, e.newer.view);
    if (e.newer?.personal !== undefined) e.personal = e.newer.personal;
  } catch (x) { e.error = x.error || x.message; e.ready = true; }
  e.loading = false;
  tell(e);
  if (e.again) loadDynamic(cid);
}

// { view, personal, plugin, online, ... } of an open dynamic channel (null cid: none)
export function useDynamic(cid) {
  const [, redraw] = useReducer(x => x + 1, 0);
  useEffect(() => {
    if (!cid) return undefined;
    const e = entry(cid);
    e.subs.add(redraw);
    loadDynamic(cid);
    return () => { e.subs.delete(redraw); if (!e.subs.size) open.delete(cid); };
  }, [cid]);
  return (cid && open.get(cid)) || null;
}

export const closePersonal = cid => { const e = open.get(cid); if (e) { e.personal = null; tell(e); } return apiFetch(`/chat/dynamic/channels/${cid}/personal`, { method: 'DELETE' }).catch(() => {}); };
export async function olderLines(cid, id) {
  const e = open.get(cid), l = e?.logs[id];
  if (!l?.lines.length) return;
  const d = await apiFetch(`/chat/dynamic/channels/${cid}/logs/${encodeURIComponent(id)}?before=${l.lines[0].seq}`);
  e.logs = { ...e.logs, [id]: { lines: [...d.lines, ...e.logs[id].lines], has_more: d.has_more } };
  tell(e);
}

addEventListener('vc-dynamic', ({ detail: m }) => {
  if (m.type === 'caught_up') { for (const cid of open.keys()) if (instOf(cid) === m.inst) loadDynamic(cid); return; } // (connected again: anything may have changed)
  const e = open.get(m.channel);
  if (!e) return;
  if (m.type === 'dynamic_refresh') { loadDynamic(m.channel); return; }
  if (m.type === 'dynamic_status') { e.online = m.online; e.last_seen = m.last_seen; }
  if (m.type === 'dynamic_view') {
    if (e.loading) e.newer = { ...e.newer, ...(m.personal ? { personal: m.view ? { view: m.view, rev: m.rev } : null } : { view: { view: m.view, rev: m.rev } }) };
    if (m.personal) e.personal = m.view ? { view: m.view, rev: m.rev } : null;
    else if (!e.rev || m.rev > e.rev) { e.view = m.view; e.rev = m.rev; }
  }
  if (m.type === 'dynamic_log') {
    if (e.loading) e.newer = { ...e.newer, logs: { ...e.newer?.logs, [m.id]: addLines(e.newer?.logs?.[m.id], m.lines, m.clear) } };
    const l = e.logs[m.id];
    e.logs = { ...e.logs, [m.id]: { has_more: m.clear ? false : !!l?.has_more, lines: addLines(l?.lines, m.lines, m.clear) } };
  }
  tell(e);
});
