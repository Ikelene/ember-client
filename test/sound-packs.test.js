import test from 'node:test';
import assert from 'node:assert/strict';
import { SOUND_EVENTS, EVENT_IDS, MAX_BYTES, MAX_SECONDS, LONG_SECONDS, MAX_FILE_BYTES, PACK_FORMAT, soundType, checkSound, maxSeconds, cleanPackName, packFileName, toBase64, fromBase64, packToFile, parsePackFile } from '../src/chat/soundPackFile.js';

const bytes = n => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = (i * 31 + 7) & 255; return b; };
const file = (sounds, extra = {}) => JSON.stringify({ format: PACK_FORMAT, version: 1, name: 'Pack', sounds, ...extra });

test('events: send, receive and bot are separate, ids are unique, only the ringtone may be long', () => {
  for (const id of ['dm', 'mention', 'notify', 'send', 'receive', 'bot', 'join', 'leave', 'mute', 'unmute', 'deafen', 'undeafen', 'ringtone', 'voice_start', 'voice_send', 'voice_delete']) assert.ok(EVENT_IDS.includes(id), id);
  assert.equal(new Set(EVENT_IDS).size, EVENT_IDS.length);
  assert.deepEqual(SOUND_EVENTS.filter(e => e.long).map(e => e.id), ['ringtone']);
  assert.equal(maxSeconds('ringtone'), LONG_SECONDS);
  assert.equal(maxSeconds('bot'), MAX_SECONDS);
});

test('file types: mp3, ogg, wav, m4a and webm by type or extension, nothing else', () => {
  assert.equal(soundType('a.mp3', ''), 'audio/mpeg');
  assert.equal(soundType('a.MP3', ''), 'audio/mpeg');
  assert.equal(soundType('x', 'audio/x-wav'), 'audio/wav');
  assert.equal(soundType('x', 'audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(soundType('a.m4a', 'application/octet-stream'), 'audio/mp4');
  assert.equal(soundType('a.ogg', ''), 'audio/ogg');
  for (const [n, t] of [['a.flac', ''], ['a.mid', 'audio/midi'], ['a.exe', 'application/x-msdownload'], ['a.mp4', 'video/mp4'], ['', ''], ['a.svg', 'image/svg+xml']]) assert.equal(soundType(n, t), null, n);
});

test('size and length limits', () => {
  assert.equal(checkSound({ size: 1000, name: 'a.mp3' }, 'send'), null);
  assert.equal(checkSound({ size: MAX_BYTES, name: 'a.mp3' }, 'send'), null);
  assert.match(checkSound({ size: MAX_BYTES + 1, name: 'a.mp3' }, 'send'), /too big/);
  assert.match(checkSound({ size: 0, name: 'a.mp3' }, 'send'), /empty/);
  assert.match(checkSound({ size: 10, name: 'a.txt' }, 'send'), /MP3/);
  assert.match(checkSound({ size: 10, name: 'a.mp3' }, 'nope'), /not a sound/);
  assert.equal(checkSound({ size: 10, name: 'a.mp3', duration: MAX_SECONDS }, 'bot'), null);
  assert.equal(checkSound({ size: 10, name: 'a.mp3', duration: MAX_SECONDS + 0.2 }, 'bot'), null); // (a little slack for encoder padding)
  assert.match(checkSound({ size: 10, name: 'a.mp3', duration: MAX_SECONDS + 1 }, 'bot'), /up to 5 seconds/);
  assert.equal(checkSound({ size: 10, name: 'a.mp3', duration: 20 }, 'ringtone'), null);
  assert.match(checkSound({ size: 10, name: 'a.mp3', duration: LONG_SECONDS + 1 }, 'ringtone'), /up to 30 seconds/);
  for (const d of [NaN, Infinity, 0, -1]) assert.match(checkSound({ size: 10, name: 'a.mp3', duration: d }, 'send'), /couldn't play/);
});

test('pack names', () => {
  assert.equal(cleanPackName('  My   pack \n'), 'My pack');
  assert.equal(cleanPackName('x'.repeat(60)).length, 40);
  assert.equal(cleanPackName('   '), '');
  assert.equal(cleanPackName(null), '');
  assert.equal(packFileName('a/b:c'), 'a-b-c.emberpack.json');
  assert.equal(packFileName(''), 'Sound pack.emberpack.json');
});

test('base64 round trip, odd sizes and bad input', () => {
  for (const n of [1, 2, 3, 4, 100, 70000]) assert.deepEqual(fromBase64(toBase64(bytes(n))), bytes(n));
  for (const bad of ['', 'abc', 'ab!d', '====', 'a===']) assert.throws(() => fromBase64(bad), bad);
});

test('export then import gives the same pack back', () => {
  const sounds = { send: { type: 'audio/mpeg', name: 'send.mp3', bytes: bytes(1234) }, bot: { type: 'audio/ogg', name: 'beep.ogg', bytes: bytes(5) }, ringtone: { type: 'audio/wav', name: 'ring.wav', bytes: bytes(MAX_BYTES) } };
  const text = packToFile({ name: '  Cool  sounds ', sounds });
  const j = JSON.parse(text);
  assert.equal(j.format, PACK_FORMAT);
  assert.equal(j.version, 1);
  assert.equal(j.name, 'Cool sounds');
  assert.deepEqual(Object.keys(j.sounds).sort(), ['bot', 'ringtone', 'send']);
  const back = parsePackFile(text);
  assert.equal(back.name, 'Cool sounds');
  assert.deepEqual(back.skipped, []);
  for (const id of Object.keys(sounds)) {
    assert.equal(back.sounds[id].type, sounds[id].type);
    assert.equal(back.sounds[id].name, sounds[id].name);
    assert.deepEqual(back.sounds[id].bytes, sounds[id].bytes);
  }
  // events with nothing in them are not written
  assert.deepEqual(Object.keys(JSON.parse(packToFile({ name: 'x', sounds: { send: { name: 'a.mp3', bytes: new Uint8Array(0) }, nope: { name: 'a.mp3', bytes: bytes(3) } } })).sounds), []);
});

test('import refuses what is not a pack', () => {
  const ok = { send: { type: 'audio/mpeg', name: 'a.mp3', data: toBase64(bytes(10)) } };
  assert.throws(() => parsePackFile(''), /empty/);
  assert.throws(() => parsePackFile('not json'), /isn't an Ember sound pack/);
  assert.throws(() => parsePackFile('[]'), /isn't an Ember sound pack/);
  assert.throws(() => parsePackFile(JSON.stringify({ format: 'other', version: 1, sounds: ok })), /isn't an Ember sound pack/);
  assert.throws(() => parsePackFile(file(ok, { version: 0 })), /isn't an Ember sound pack/);
  assert.throws(() => parsePackFile(file(ok, { version: '1' })), /isn't an Ember sound pack/);
  assert.throws(() => parsePackFile(file(ok, { version: 2 })), /newer Ember/);
  assert.throws(() => parsePackFile(file({})), /no sounds/);
  assert.throws(() => parsePackFile(file([])), /no sounds/);
  assert.throws(() => parsePackFile(file({ send: { type: 'audio/mpeg', name: 'a.mp3', data: '%%%%' } })), /Sending sound in that pack is broken/);
  assert.throws(() => parsePackFile(file({ send: { type: 'audio/mpeg', name: 'a.mp3' } })), /broken/);
  assert.throws(() => parsePackFile(file({ send: 'x' })), /broken/);
  assert.throws(() => parsePackFile(file({ bot: { type: 'text/html', name: 'a.html', data: toBase64(bytes(10)) } })), /isn't an MP3/);
  assert.throws(() => parsePackFile(file({ bot: { type: 'audio/mpeg', name: 'a.mp3', data: '' } })), /broken/);
  assert.throws(() => parsePackFile('x'.repeat(MAX_FILE_BYTES + 1)), /too big to be a sound pack/);
});

test('import size limits: one byte over the cap fails the whole pack', () => {
  const at = file({ send: { type: 'audio/mpeg', name: 'a.mp3', data: toBase64(bytes(MAX_BYTES)) } });
  assert.equal(parsePackFile(at).sounds.send.bytes.length, MAX_BYTES);
  const over = file({ send: { type: 'audio/mpeg', name: 'a.mp3', data: toBase64(bytes(MAX_BYTES + 1)) }, bot: { type: 'audio/mpeg', name: 'b.mp3', data: toBase64(bytes(10)) } });
  assert.throws(() => parsePackFile(over), /too big/);
  // (base64 far past the cap is refused before it is decoded)
  assert.throws(() => parsePackFile(file({ send: { type: 'audio/mpeg', name: 'a.mp3', data: 'A'.repeat(MAX_BYTES * 2) } })), /too big/);
  // a full pack at the cap still fits in one file
  const all = {};
  for (const id of EVENT_IDS) all[id] = { type: 'audio/mpeg', name: `${id}.mp3`, bytes: bytes(MAX_BYTES) };
  const big = packToFile({ name: 'Full', sounds: all });
  assert.ok(big.length <= MAX_FILE_BYTES);
  assert.equal(Object.keys(parsePackFile(big).sounds).length, EVENT_IDS.length);
});

test('import skips sounds a newer Ember added and cleans the name', () => {
  const r = parsePackFile(file({ send: { type: 'audio/mpeg', name: 'a.mp3', data: toBase64(bytes(10)) }, future_thing: { data: 'x' } }, { name: '  \u0007Hi\nthere  ' }));
  assert.deepEqual(Object.keys(r.sounds), ['send']);
  assert.deepEqual(r.skipped, ['future_thing']);
  assert.equal(r.name, 'Hi there');
  assert.equal(parsePackFile(file({ send: { name: 'a.mp3', data: toBase64(bytes(3)) } }, { name: '' })).name, 'Imported pack');
  assert.throws(() => parsePackFile(file({ future_thing: { data: 'x' } })), /no sounds/);
});
