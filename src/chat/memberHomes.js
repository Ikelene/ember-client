// Member lists: when two people show the same name, say where each comes from, so "Sophie" and "Sophie" can be told apart.
// Pure (the node tests load it).
import { isNookara } from '../compat.js';
const at = v => { const s = String(v || ''), i = s.lastIndexOf('@'); return i > 0 ? s.slice(i + 1).toLowerCase() : ''; };

// the homeserver a member's account lives on. own: the domain of the homeserver this server is on
export function homeOfMember(m, own = '') {
  if (!m) return '';
  if (m.kind === 'remote') return String(m.domain || '').toLowerCase() || at(m.id) || at(m.username);
  if (isNookara(m.kind)) return 'nookara.cc';
  return String(own || '').toLowerCase();
}

// members + their shown names -> Map(username -> label) for the ones whose name is taken by someone else too. The label is
// their homeserver; when that doesn't tell them apart either (same name, same homeserver), their @username.
export function nameClashes(members, nameOf, own = '') {
  const out = new Map(), by = new Map();
  for (const m of members || []) {
    const k = String(nameOf(m) || '').trim().toLocaleLowerCase();
    if (!k) continue;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(m);
  }
  for (const list of by.values()) {
    if (list.length < 2) continue;
    const homes = list.map(m => homeOfMember(m, own));
    for (let i = 0; i < list.length; i++) {
      const m = list[i], h = homes[i];
      const alone = h && homes.filter(x => x === h).length === 1;
      out.set(m.username, alone ? h : `@${m.username}`);
    }
  }
  return out;
}
