// Custom profile fields (ember-server PROTOCOL 4c.9): keys and values any client can save on a profile. Here: what is worth
// showing to people and how a key reads, and turning what someone typed into a value. Nothing from the browser (tests).
export const FIELD_KEY = /^[a-z][a-z0-9_.-]{0,254}$/;
const MAX_SHOWN = 12, MAX_TEXT = 300;

// "cc.example.favourite_colour" -> "Favourite colour"
export function fieldLabel(key) {
  const last = String(key).split('.').filter(Boolean).pop() || String(key);
  const words = last.replace(/[_-]+/g, ' ').trim() || String(key);
  return words[0].toUpperCase() + words.slice(1);
}
// what someone typed as a name -> a key: "Favourite colour" -> "favourite_colour" ('' when nothing is left)
export function keyFrom(typed) {
  const t = String(typed || '').trim();
  if (FIELD_KEY.test(t)) return t;
  return t.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_.-]/g, '').replace(/^[^a-z]+/, '').slice(0, 255);
}
export const simple = v => (typeof v === 'string' && !!v.trim()) || (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean';
export const valueText = v => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : typeof v === 'string' ? (v.trim().length > MAX_TEXT ? `${v.trim().slice(0, MAX_TEXT)}...` : v.trim()) : String(v));
// the fields a profile shows: text, numbers and yes / no. Lists and objects are some app's own data
export function shownFields(fields) {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return [];
  return Object.entries(fields).filter(([k, v]) => FIELD_KEY.test(k) && simple(v)).slice(0, MAX_SHOWN).map(([key, v]) => ({ key, label: fieldLabel(key), text: valueText(v) }));
}
// editing: a value as text, and text back as the same kind of value (was: what it is now, undefined for a new field)
export const editText = v => (typeof v === 'string' ? v : JSON.stringify(v));
export function valueFrom(text, was) {
  if (was === undefined || typeof was === 'string') return text;
  try { return JSON.parse(text); } catch { return text; }
}
export const FIELD_ERRORS = {
  invalid_field_key: 'Names need at least one letter.', too_many_fields: 'You can have up to 100 fields. Remove one first.', profile_too_large: 'That is too much text for your profile fields (32 KB in all).',
  rate_limited: 'Too many changes at once. Try again in a minute.', local_accounts_only: "Your account's homeserver keeps your fields.", not_found: 'Your homeserver needs an update before it can keep profile fields.',
};

// ── games played outside Hyperfocus ──
export function playedText(seconds) {
  const m = Math.floor((Number(seconds) || 0) / 60), h = Math.floor(m / 60);
  return h ? `${h} hr ${m % 60} min` : `${Math.max(1, m)} min`;
}
// GET /hyperfocus/profile -> one list: the launcher's games and the ones played elsewhere, the same game in both once
export function playHistory(d) {
  const list = (d?.games || []).filter(g => g.seconds > 0).map(g => ({ ...g }));
  for (const o of d?.other_games || []) {
    const same = list.find(g => String(g.name).toLowerCase() === String(o.name).toLowerCase());
    if (same) { same.seconds += o.seconds; same.icon = same.icon || o.icon; } else list.push({ ...o });
  }
  return list.sort((a, b) => b.seconds - a.seconds);
}
