// Custom sounds + your own sound packs (Settings > Sounds). Everything stays on this computer: the audio is kept in
// IndexedDB (too big for localStorage), the per-sound volumes in localStorage, and nothing is ever sent to a server.
//   "My sounds"  the files you picked one by one (record id 'mine'); they win over everything else
//   a pack        a named set you made from your sounds or imported (record id = a random id)
// Which pack is on is chat/messageSounds.js's `pack` setting ('u:<id>' for one of these); it tells us with setUserPack().
// What plays for an event: My sounds > the pack that is on > Ember's own sound.
import { SOUND_EVENTS, EVENT_IDS, MAX_PACKS, checkSound, cleanPackName, packToFile, parsePackFile, packFileName, maxSeconds } from './soundPackFile.js';

const DB = 'ember-sounds', STORE = 'packs', MINE = 'mine';
const VOL_KEY = 'bf_sound_volumes';
const hasIdb = () => typeof indexedDB !== 'undefined';

let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), st = t.objectStore(STORE);
    let out;
    Promise.resolve(fn(st, v => { out = v; })).catch(rej);
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('aborted'));
  });
}
const getRec = id => tx('readonly', (st, done) => { const r = st.get(id); r.onsuccess = () => done(r.result || null); });
const allRecs = () => tx('readonly', (st, done) => { const r = st.getAll(); r.onsuccess = () => done(r.result || []); });
const putRec = rec => tx('readwrite', st => { st.put(rec); });
const delRec = id => tx('readwrite', st => { st.delete(id); });

// what the page and the players read synchronously
let packs = []; // [{ id, name, created, events: [ids] }] (not 'mine')
let mine = {}; // event -> { url, name, type, size }
let active = {}; // event -> { url, name, type, size } of the pack that is on
let activeId = null, ready = false;
const listeners = new Set();
const emit = () => listeners.forEach(f => f());
export const subscribeCustomSounds = f => { listeners.add(f); return () => listeners.delete(f); };

const toUrls = (sounds, old) => {
  for (const s of Object.values(old || {})) try { URL.revokeObjectURL(s.url); } catch { /* gone */ }
  const out = {};
  for (const [id, s] of Object.entries(sounds || {})) if (EVENT_IDS.includes(id) && s?.blob) out[id] = { url: URL.createObjectURL(s.blob), name: s.name, type: s.type, size: s.size ?? s.blob.size };
  return out;
};
const meta = r => ({ id: r.id, name: r.name, created: r.created || 0, events: EVENT_IDS.filter(id => r.sounds?.[id]?.blob) });

async function loadAll() {
  if (!hasIdb()) { ready = true; emit(); return; }
  try {
    const recs = await allRecs();
    packs = recs.filter(r => r.id !== MINE).map(meta).sort((a, b) => a.created - b.created);
    mine = toUrls(recs.find(r => r.id === MINE)?.sounds, mine);
    const on = activeId && recs.find(r => r.id === activeId);
    active = toUrls(on?.sounds, active);
  } catch { /* private mode / blocked: Ember's own sounds */ }
  ready = true;
  emit();
}
let loading = null;
const reload = () => (loading = loadAll());
export const customSoundsReady = () => loading || reload();

// chat/messageSounds.js: the pack that is on changed (null = Ember's own or a built-in pack)
export function setUserPack(id) {
  if ((id || null) === activeId && (loading || !hasIdb())) return;
  activeId = id || null;
  reload();
}

// ---- what plays ----
export const customUrl = ev => mine[ev]?.url || active[ev]?.url || null;
// where the sound for an event comes from right now: 'mine' | 'pack' | null (Ember's own)
export const customSource = ev => (mine[ev] ? 'mine' : active[ev] ? 'pack' : null);
export const myFile = ev => mine[ev] || null;
export const userPacks = () => packs;
export const activeUserPack = () => activeId;
export const soundsLoaded = () => ready;
export const hasMySounds = () => Object.keys(mine).length > 0;

// per-event volume (0..1), on this device. undefined = the volume Ember uses for that sound
let vols = null;
function volsNow() {
  if (vols) return vols;
  vols = {};
  try { const v = JSON.parse(localStorage.getItem(VOL_KEY) || '{}'); for (const id of EVENT_IDS) if (typeof v[id] === 'number' && v[id] >= 0 && v[id] <= 1) vols[id] = v[id]; } catch { /* defaults */ }
  return vols;
}
export const soundVolume = ev => volsNow()[ev];
export function setSoundVolume(ev, v) {
  vols = { ...volsNow() };
  if (v == null) delete vols[ev]; else vols[ev] = Math.min(1, Math.max(0, Number(v) || 0));
  try { localStorage.setItem(VOL_KEY, JSON.stringify(vols)); } catch { /* private mode */ }
  emit();
}

// play an event: your sound if there is one, else `fallback` (Ember's own file). Returns the <audio> (or null).
export function playEvent(ev, fallback, baseVolume = 0.6, { loop = false } = {}) {
  const u = customUrl(ev) || fallback;
  if (!u) return null;
  try {
    const a = new Audio(u);
    a.volume = Math.min(1, Math.max(0, soundVolume(ev) ?? baseVolume));
    a.loop = loop;
    a.play().catch(() => {}); // autoplay blocked until the page has been clicked: stay quiet
    return a;
  } catch { return null; }
}

// ---- checking a file ----
// how long a sound is, in seconds (NaN = not audio the browser can play)
async function durationOf(blob) {
  const Off = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
  if (Off) {
    try { return (await new Off(1, 1, 8000).decodeAudioData(await blob.arrayBuffer())).duration; } catch { /* try the <audio> way */ }
  }
  return new Promise(res => {
    const a = new Audio(), u = URL.createObjectURL(blob);
    let done = false;
    const fin = d => { if (done) return; done = true; URL.revokeObjectURL(u); res(d); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => fin(a.duration);
    a.onerror = () => fin(NaN);
    setTimeout(() => fin(NaN), 8000);
    a.src = u;
  });
}
async function checked(ev, blob, name, type) {
  const quick = checkSound({ size: blob.size, name, type }, ev);
  if (quick) throw new Error(quick);
  const bad = checkSound({ size: blob.size, name, type, duration: await durationOf(blob) }, ev);
  if (bad) throw new Error(bad);
}
const needIdb = () => { if (!hasIdb()) throw new Error("This browser can't keep sounds (private browsing?)."); };

// ---- My sounds ----
export async function setMySound(ev, file) {
  needIdb();
  await checked(ev, file, file.name, file.type);
  const rec = (await getRec(MINE)) || { id: MINE, name: 'My sounds', sounds: {} };
  rec.sounds = { ...rec.sounds, [ev]: { blob: file, name: file.name, type: file.type, size: file.size } };
  await putRec(rec);
  await reload();
}
export async function resetMySound(ev) {
  needIdb();
  const rec = await getRec(MINE);
  if (!rec?.sounds?.[ev]) return;
  const sounds = { ...rec.sounds }; delete sounds[ev];
  await (Object.keys(sounds).length ? putRec({ ...rec, sounds }) : delRec(MINE));
  await reload();
}
export async function clearMySounds() { needIdb(); await delRec(MINE); await reload(); }

// ---- packs ----
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
function nameFree(name, except) {
  const taken = new Set(packs.filter(p => p.id !== except).map(p => p.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) { const n = `${name.slice(0, 36)} ${i}`; if (!taken.has(n.toLowerCase())) return n; }
}
function roomForOne() { if (packs.length >= MAX_PACKS) throw new Error(`You can keep up to ${MAX_PACKS} packs. Delete one first.`); }

// a new pack from what plays now (the pack that is on + My sounds on top). My sounds are then emptied
// (they live on in the pack). Returns the new pack's id; the caller switches to it.
export async function savePackFromMine(name) {
  needIdb();
  const n = cleanPackName(name);
  if (!n) throw new Error('Give the pack a name.');
  roomForOne();
  const base = activeId ? (await getRec(activeId))?.sounds || {} : {};
  const own = (await getRec(MINE))?.sounds || {};
  const sounds = { ...base, ...own };
  if (!Object.keys(sounds).length) throw new Error('Pick at least one sound of your own first.');
  const id = newId();
  await putRec({ id, name: nameFree(n), created: Date.now(), sounds });
  await delRec(MINE);
  await reload();
  return id;
}
export async function renamePack(id, name) {
  needIdb();
  const n = cleanPackName(name);
  if (!n) throw new Error('Give the pack a name.');
  const rec = await getRec(id);
  if (!rec) throw new Error('That pack is gone.');
  await putRec({ ...rec, name: nameFree(n, id) });
  await reload();
}
export async function deletePack(id) { needIdb(); await delRec(id); await reload(); }

// the pack as a .emberpack.json file (a Blob + its file name)
export async function exportPack(id) {
  needIdb();
  const rec = await getRec(id);
  if (!rec) throw new Error('That pack is gone.');
  const sounds = {};
  for (const [ev, s] of Object.entries(rec.sounds || {})) if (s?.blob) sounds[ev] = { type: s.type || s.blob.type, name: s.name, bytes: new Uint8Array(await s.blob.arrayBuffer()) };
  return { blob: new Blob([packToFile({ name: rec.name, sounds })], { type: 'application/json' }), fileName: packFileName(rec.name) };
}
// a .emberpack.json someone gave you -> a new pack (not switched on). Returns { id, name, skipped }.
export async function importPack(file) {
  needIdb();
  roomForOne();
  const { name, sounds, skipped } = parsePackFile(await file.text());
  const out = {};
  for (const [ev, s] of Object.entries(sounds)) {
    const blob = new Blob([s.bytes], { type: s.type });
    const d = await durationOf(blob);
    const bad = checkSound({ size: blob.size, name: s.name, type: s.type, duration: d }, ev);
    if (bad) throw new Error(`${SOUND_EVENTS.find(e => e.id === ev).label}: ${bad}`);
    out[ev] = { blob, name: s.name, type: s.type, size: blob.size };
  }
  const id = newId(), n = nameFree(name);
  await putRec({ id, name: n, created: Date.now(), sounds: out });
  await reload();
  return { id, name: n, skipped };
}
export { maxSeconds };

if (typeof window !== 'undefined' && hasIdb()) reload();
