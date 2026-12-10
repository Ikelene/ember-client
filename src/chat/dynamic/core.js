// Dynamic UI (PROTOCOL 18): what the parts of a plugin's page need that isn't drawing: the values of its inputs, checking them, log lines
// and times. No imports (the node tests read it).
const INPUTS = new Set(['input', 'number', 'slider', 'toggle', 'select', 'radio', 'checkboxes', 'duration', 'datetime']);
export const isMulti = n => n.type === 'checkboxes' || (n.type === 'select' && n.multiple === true);
export const isInput = n => INPUTS.has(n.type);
export function inputsOf(nodes, { forms = true } = {}, out = []) {
  for (const n of nodes || []) { if (isInput(n)) out.push(n); else if (n.children && (forms || n.type !== 'form')) inputsOf(n.children, { forms }, out); }
  return out;
}
export const startValue = n => (n.type === 'toggle' ? n.value === true : isMulti(n) ? n.value || [] : n.type === 'slider' ? n.value ?? n.min ?? 0 : n.value ?? '');
export const valueOf = (n, typed) => (Object.hasOwn(typed, n.id) ? typed[n.id] : startValue(n));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// the page was drawn again: what I typed stays, except where the input is gone, is another kind now, or the plugin gave it a new value
export function keepTyped(before, after, typed) {
  const old = new Map(inputsOf(before).map(n => [n.id, n])), out = {};
  for (const n of inputsOf(after)) {
    const o = old.get(n.id);
    if (o && Object.hasOwn(typed, n.id) && o.type === n.type && same(startValue(o), startValue(n))) out[n.id] = typed[n.id];
  }
  return out;
}

// the form a button is in (null: none), and what goes along with it: the inputs of that form, or the ones in no form
export function formOf(nodes, id, form = null) {
  for (const n of nodes || []) {
    if (n.id === id && !isInput(n)) return { form };
    const hit = n.children && formOf(n.children, id, n.type === 'form' ? n : form);
    if (hit) return hit;
  }
  return null;
}
export const inputsFor = (nodes, id) => { const f = formOf(nodes, id); return !f ? [] : inputsOf(f.form ? f.form.children : nodes, { forms: !!f.form }); };
// Enter in a one-line input: the first button after it that would send it
export function enterButton(nodes, inputId) {
  const form = (function inForm(list, f) { for (const n of list || []) { if (n.id === inputId && isInput(n)) return { f }; const hit = n.children && inForm(n.children, n.type === 'form' ? n : f); if (hit) return hit; } return null; })(nodes, null)?.f;
  if (!form) return null;
  return (function first(list) { for (const n of list || []) { if (n.type === 'button' && n.id && n.submit !== false && !n.disabled) return n; const hit = n.children && first(n.children); if (hit) return hit; } return null; })(form.children);
}

// seconds as the biggest whole unit ("2 hours")
export const UNIT_SECONDS = { minutes: 60, hours: 3600, days: 86400, weeks: 604800 };
export function bestUnit(seconds, units) {
  const list = (units?.length ? units : ['hours', 'days', 'weeks']).filter(u => UNIT_SECONDS[u]).sort((a, b) => UNIT_SECONDS[b] - UNIT_SECONDS[a]);
  return list.find(u => seconds > 0 && seconds % UNIT_SECONDS[u] === 0) || list.at(-1) || 'hours';
}
export const lengthText = s => { const u = Object.entries(UNIT_SECONDS).reverse().find(([, k]) => s >= k && s % k === 0) || ['seconds', 1]; return `${s / u[1]} ${u[0]}`; };
// date <-> what a native <input type="date|time|datetime-local"> wants, in the viewer's time zone. datetime "time" mode is seconds since midnight
const two2 = n => String(n).padStart(2, '0');
export function toInput(mode, v) {
  if (v === '' || v === undefined || v === null || !Number.isFinite(Number(v))) return '';
  if (mode === 'time') { const s = Math.min(86399, Math.max(0, Math.round(Number(v)))); return `${two2(Math.floor(s / 3600))}:${two2(Math.floor(s / 60) % 60)}`; }
  const d = new Date(Number(v));
  if (Number.isNaN(d.getTime())) return '';
  const day = `${d.getFullYear()}-${two2(d.getMonth() + 1)}-${two2(d.getDate())}`;
  return mode === 'date' ? day : `${day}T${two2(d.getHours())}:${two2(d.getMinutes())}`;
}
export function fromInput(mode, text) {
  if (!text) return '';
  if (mode === 'time') { const [h, m] = text.split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 3600 + m * 60 : ''; }
  const at = new Date(mode === 'date' ? `${text}T00:00` : text).getTime();
  return Number.isFinite(at) ? at : '';
}
const empty = v => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
// what's wrong with a value (null: nothing). The homeserver checks the same things again
export function problem(n, v) {
  if (n.disabled || n.type === 'toggle') return null;
  if (isMulti(n)) {
    const least = Math.max(n.min || 0, n.required ? 1 : 0), got = (v || []).length;
    return got < least ? (least === 1 ? 'Pick at least one.' : `Pick at least ${least}.`) : n.max && got > n.max ? `Pick at most ${n.max}.` : null;
  }
  if (empty(v) || (n.type === 'input' && n.required && !String(v).trim())) return n.required ? (n.type === 'select' || n.type === 'radio' ? 'Pick one.' : 'This is needed.') : null;
  if (n.type === 'duration' || n.type === 'datetime') {
    const x = Number(v), time = n.type === 'datetime' && n.mode === 'time';
    if (!Number.isFinite(x)) return n.type === 'duration' ? 'This needs to be a length of time.' : 'This needs to be a date or time.';
    if (time && (x < 0 || x > 86399)) return 'This needs to be a time of day.';
    if (n.min !== undefined && x < n.min) return n.type === 'duration' ? `At least ${lengthText(n.min)}.` : 'That is too early.';
    if (n.max !== undefined && x > n.max) return n.type === 'duration' ? `At most ${lengthText(n.max)}.` : 'That is too late.';
    return null;
  }
  if (n.type === 'number' || n.type === 'slider') {
    const x = Number(v);
    return !Number.isFinite(x) ? 'This needs to be a number.' : n.min !== undefined && x < n.min ? `At least ${n.min}.` : n.max !== undefined && x > n.max ? `At most ${n.max}.` : null;
  }
  if (n.type === 'input' && n.min_length && String(v).length < n.min_length) return `At least ${n.min_length} characters.`;
  return null;
}

// new lines of a log: one whose seq is there already takes its place
export const MAX_LINES = 3000;
export function addLines(have, lines, clear) {
  const out = clear ? [] : [...(have || [])];
  for (const l of lines || []) {
    let i = out.length - 1;
    while (i >= 0 && out[i].seq > l.seq) i--;
    if (i >= 0 && out[i].seq === l.seq) out[i] = l; else out.splice(i + 1, 0, l);
  }
  return out.length > MAX_LINES ? out.slice(-MAX_LINES) : out;
}

const two = n => String(n).padStart(2, '0');
export function span(ms) { // "3d 4h 12m", "4m 05s"
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m` : m ? `${m}m ${two(s % 60)}s` : `${s}s`;
}
// a `size: large` countdown / duration as clock tiles: [{ v: '04', u: 'hours' }, ...], days only when there are any, always seconds
export function clockParts(n, now) {
  if (n.style !== 'countdown' && n.style !== 'duration') return null;
  const ms = n.style === 'countdown' ? n.at - now : now - n.at;
  if (n.style === 'countdown' && ms <= 0) return null;
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400);
  return [...(d ? [{ v: String(d), u: d === 1 ? 'day' : 'days' }] : []), { v: two(Math.floor(s / 3600) % 24), u: 'hours' }, { v: two(Math.floor(s / 60) % 60), u: 'min' }, { v: two(s % 60), u: 'sec' }];
}
export function relative(at, now) {
  const past = now >= at, s = Math.abs(now - at) / 1000;
  if (s < 45) return past ? 'just now' : 'in a moment';
  const [n, unit] = s < 3600 ? [Math.max(1, Math.round(s / 60)), 'minute'] : s < 86400 ? [Math.round(s / 3600), 'hour'] : [Math.round(s / 86400), 'day'], t = `${n} ${unit}${n === 1 ? '' : 's'}`;
  return past ? `${t} ago` : `in ${t}`;
}
export function timeText(n, now) {
  if (n.style === 'duration') return span(now - n.at);
  if (n.style === 'countdown') return now >= n.at ? 'over' : span(n.at - now);
  if (n.style === 'date') return new Date(n.at).toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' });
  if (n.style === 'time') return new Date(n.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return relative(n.at, now);
}

// a page that is one big log (a console) fills the window instead of scrolling as a whole
export const fills = nodes => (nodes || []).some(n => n.type === 'log' && n.tall);
