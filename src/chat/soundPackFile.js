// Custom sounds: the events you can give your own sound, the limits on a sound file, and the sound pack file
// (one JSON with the audio in base64) that people share by hand. No browser APIs in here (tested in test/sound-packs.test.js);
// the IndexedDB side is chat/customSounds.js.

// every sound Ember plays that you can replace. group = the card it sits in on Settings > Sounds.
// long: may be longer (it loops while a call rings)
export const SOUND_EVENTS = [
  { id: 'dm', group: 'notify', label: 'Direct messages', sub: 'A new DM or group chat message.' },
  { id: 'mention', group: 'notify', label: 'Mentions', sub: 'Someone @mentions or replies to you in a server.' },
  { id: 'notify', group: 'notify', label: 'Notifications', sub: 'Something new in the bell.' },
  { id: 'send', group: 'message', label: 'Sending', sub: 'You send a message.' },
  { id: 'receive', group: 'message', label: 'Receiving', sub: 'A message comes in where you are looking (or would ping you). Replaces the DM and mention sounds while it is set.' },
  { id: 'bot', group: 'message', label: 'Bots', sub: 'A bot posts. Without one, bots use the receiving sound.' },
  { id: 'ringtone', group: 'calls', label: 'Ringtone', sub: 'Someone is calling you. Loops while it rings.', long: true },
  { id: 'join', group: 'calls', label: 'Join voice', sub: 'You or someone else joins voice.' },
  { id: 'leave', group: 'calls', label: 'Leave voice', sub: 'You or someone else leaves voice.' },
  { id: 'mute', group: 'calls', label: 'Mute', sub: 'You mute your mic.' },
  { id: 'unmute', group: 'calls', label: 'Unmute', sub: 'You unmute your mic.' },
  { id: 'deafen', group: 'calls', label: 'Deafen', sub: 'You deafen.' },
  { id: 'undeafen', group: 'calls', label: 'Undeafen', sub: 'You undeafen.' },
  { id: 'voice_start', group: 'voice', label: 'Voice message start', sub: 'You start recording a voice message.' },
  { id: 'voice_send', group: 'voice', label: 'Voice message sent', sub: 'You send a voice message.' },
  { id: 'voice_delete', group: 'voice', label: 'Voice message deleted', sub: 'You throw a recording away.' },
];
export const EVENT_IDS = SOUND_EVENTS.map(e => e.id);
export const isSoundEvent = id => EVENT_IDS.includes(id);

export const MAX_BYTES = 2 * 1024 * 1024; // per sound
export const MAX_SECONDS = 5; // a few seconds...
export const LONG_SECONDS = 30; // ...except the ringtone
export const MAX_PACKS = 30;
export const MAX_NAME = 40;
// the whole pack file: every event at the size cap, in base64, plus room for the JSON around it
export const MAX_FILE_BYTES = Math.ceil(EVENT_IDS.length * MAX_BYTES * 4 / 3) + 64 * 1024;
export const PACK_FORMAT = 'ember-sound-pack';
export const PACK_VERSION = 1;

export const maxSeconds = id => (SOUND_EVENTS.find(e => e.id === id)?.long ? LONG_SECONDS : MAX_SECONDS);

// mp3 / ogg / wav / m4a / webm, by file extension or by the type the browser gives it
const BY_EXT = { mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', webm: 'audio/webm' };
const BY_TYPE = { 'audio/mpeg': 'audio/mpeg', 'audio/mp3': 'audio/mpeg', 'audio/ogg': 'audio/ogg', 'audio/opus': 'audio/ogg', 'audio/wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/x-wav': 'audio/wav', 'audio/vnd.wave': 'audio/wav', 'audio/mp4': 'audio/mp4', 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/aac': 'audio/mp4', 'audio/webm': 'audio/webm' };
export const ACCEPT = '.mp3,.ogg,.oga,.opus,.wav,.m4a,.webm,audio/mpeg,audio/ogg,audio/wav,audio/mp4,audio/webm';
export function soundType(name = '', type = '') {
  const t = String(type || '').toLowerCase().split(';')[0].trim();
  if (BY_TYPE[t]) return BY_TYPE[t];
  const ext = /\.([a-z0-9]+)$/i.exec(String(name || ''))?.[1]?.toLowerCase();
  return (ext && BY_EXT[ext]) || null;
}

const mb = n => `${(n / 1024 / 1024).toFixed(n % (1024 * 1024) ? 1 : 0)} MB`;
// null = fine, else what is wrong (as a sentence for the page). duration is left out when it isn't known yet.
export function checkSound({ size, name, type, duration } = {}, event) {
  if (!isSoundEvent(event)) return 'That is not a sound Ember plays.';
  if (!soundType(name, type)) return 'Pick an MP3, OGG, WAV, M4A or WebM file.';
  if (!(size > 0)) return 'That file is empty.';
  if (size > MAX_BYTES) return `That file is too big (${mb(size)}). Sounds can be up to ${mb(MAX_BYTES)}.`;
  if (duration !== undefined) {
    if (!Number.isFinite(duration) || duration <= 0) return "Ember couldn't play that file.";
    const max = maxSeconds(event);
    if (duration > max + 0.25) return `That sound is ${Math.round(duration * 10) / 10} seconds long. This one can be up to ${max} seconds.`;
  }
  return null;
}

// a pack name: trimmed, one line, MAX_NAME characters; '' when there is nothing left
export const cleanPackName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();
// the file name it is saved as ("My Pack" -> "My Pack.emberpack.json")
export const packFileName = name => `${(cleanPackName(name) || 'Sound pack').replace(/[\\/:*?"<>|]+/g, '-')}.emberpack.json`;

// base64 <-> bytes (btoa / atob exist in browsers and in Node 16+)
export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const B64 = /^[A-Za-z0-9+/]*={0,2}$/;
export function fromBase64(str) {
  const s = String(str || '').replace(/\s+/g, '');
  if (!s || s.length % 4 || !B64.test(s)) throw new Error('bad_base64');
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// { name, sounds: { [event]: { type, name, bytes: Uint8Array } } } -> the text of a .emberpack.json
export function packToFile({ name, sounds }) {
  const out = {};
  for (const id of EVENT_IDS) {
    const s = sounds?.[id];
    if (!s?.bytes?.length) continue;
    out[id] = { type: soundType(s.name, s.type) || 'audio/mpeg', name: String(s.name || id).slice(0, 120), data: toBase64(s.bytes) };
  }
  return JSON.stringify({ format: PACK_FORMAT, version: PACK_VERSION, name: cleanPackName(name) || 'Sound pack', sounds: out });
}

// the text of a pack file -> { name, sounds: { [event]: { type, name, bytes } }, skipped: [event ids it left out] }.
// Throws an Error whose message is a sentence for the page. Sounds for events this Ember doesn't know are skipped
// (a newer Ember may have more); a sound that is too big or not audio fails the whole file.
export function parsePackFile(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('That file is empty.');
  if (text.length > MAX_FILE_BYTES) throw new Error('That file is too big to be a sound pack.');
  let j;
  try { j = JSON.parse(text); } catch { throw new Error("That isn't an Ember sound pack."); }
  if (!j || typeof j !== 'object' || j.format !== PACK_FORMAT) throw new Error("That isn't an Ember sound pack.");
  if (!Number.isInteger(j.version) || j.version < 1) throw new Error("That isn't an Ember sound pack.");
  if (j.version > PACK_VERSION) throw new Error('That pack was made by a newer Ember. Update Ember to use it.');
  if (!j.sounds || typeof j.sounds !== 'object' || Array.isArray(j.sounds)) throw new Error('That pack has no sounds in it.');
  const name = cleanPackName(j.name) || 'Imported pack';
  const sounds = {}, skipped = [];
  for (const [id, s] of Object.entries(j.sounds)) {
    if (!isSoundEvent(id)) { skipped.push(id); continue; }
    const label = SOUND_EVENTS.find(e => e.id === id).label;
    if (!s || typeof s !== 'object' || typeof s.data !== 'string') throw new Error(`The ${label} sound in that pack is broken.`);
    const type = soundType(s.name, s.type);
    if (!type) throw new Error(`The ${label} sound in that pack isn't an MP3, OGG, WAV, M4A or WebM file.`);
    // (cheap check before decoding: base64 is 4 characters per 3 bytes)
    if (s.data.length > Math.ceil(MAX_BYTES * 4 / 3) + 4) throw new Error(`The ${label} sound in that pack is too big. Sounds can be up to ${mb(MAX_BYTES)}.`);
    let bytes;
    try { bytes = fromBase64(s.data); } catch { throw new Error(`The ${label} sound in that pack is broken.`); }
    const bad = checkSound({ size: bytes.length, type, name: s.name }, id);
    if (bad) throw new Error(`${label}: ${bad}`);
    sounds[id] = { type, name: String(s.name || id).slice(0, 120), bytes };
  }
  if (!Object.keys(sounds).length) throw new Error('That pack has no sounds in it.');
  return { name, sounds, skipped };
}
