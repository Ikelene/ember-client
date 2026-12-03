import test from 'node:test';
import assert from 'node:assert/strict';
import { copiable, mediaMime, copyName, readMedia } from '../src/chat/mediaCopy.js';

const ORIGINS = ['https://chat.nookara.cc'];
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const str = (...parts) => new Uint8Array(parts.flatMap(p => (typeof p === 'string' ? [...p].map(c => c.charCodeAt(0)) : p)));

test('copiable: opened DM files, Nookara files, Klipy, uploads of my servers; other sites are not promised', () => {
  for (const u of ['blob:https://ember.nookara.cc/1', 'https://cdn.nookara.cc/uploads/images/a.png', 'https://static.klipy.com/a.gif', 'https://chat.nookara.cc/uploads/a/b.png']) assert.ok(copiable(u, new Map(ORIGINS.map(o => [o, 1])).keys()), u);
  for (const u of ['https://other.example/uploads/a.png', 'https://chat.nookara.cc/api/v1/x', 'https://chat.nookara.cc.evil.example/uploads/a.png', 'https://i.example/a.png', '', null]) assert.ok(!copiable(u, ORIGINS), String(u));
});

test('mediaMime goes by the bytes, the declared type only picks video or sound', () => {
  assert.equal(mediaMime(PNG, 'application/octet-stream'), 'image/png');
  assert.equal(mediaMime(str('RIFF', [0, 0, 0, 0], 'WEBP')), 'image/webp');
  assert.equal(mediaMime(str([0, 0, 0, 0x20], 'ftypisom'), 'video/mp4'), 'video/mp4');
  assert.equal(mediaMime(str([0, 0, 0, 0x20], 'ftypM4A ')), 'audio/mp4');
  assert.equal(mediaMime(str([0, 0, 0, 0x20], 'ftypavif'), 'image/avif'), null);
  assert.equal(mediaMime(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), 'audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(mediaMime(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), 'video/webm'), 'video/webm');
  assert.equal(mediaMime(new Uint8Array([0xff, 0xfb, 0x90, 0])), 'audio/mpeg');
  assert.equal(mediaMime(new Uint8Array([0xff, 0xf1, 0x50, 0])), 'audio/aac');
  assert.equal(mediaMime(str('<html><body>'), 'image/png'), null);
});

test('copyName', () => {
  assert.equal(copyName('blob:https://x/1', 'cat.png'), 'cat.png');
  assert.equal(copyName('blob:https://x/1'), 'saved');
  assert.equal(copyName('https://x.example/uploads/my%20cat.png?a=1'), 'my cat.png');
});

test('readMedia: a file with its real type, or why not', async () => {
  const get = (body, init) => async () => new Response(body, init);
  const f = await readMedia('https://chat.nookara.cc/uploads/a.png', 'a.png', 1000, get(PNG, { headers: { 'content-type': 'application/octet-stream' } }));
  assert.equal(f.type, 'image/png'); assert.equal(f.name, 'a.png'); assert.equal(f.size, PNG.length);
  await assert.rejects(readMedia('https://x.example/a.png', '', 1000, async () => { throw new TypeError('cors'); }), /cant_fetch/);
  await assert.rejects(readMedia('https://x.example/a.png', '', 1000, get('no', { status: 404 })), /cant_fetch/);
  await assert.rejects(readMedia('https://x.example/a.png', '', 5, get(PNG)), /file_too_large/);
  await assert.rejects(readMedia('https://x.example/a.png', '', 1000, get('<html></html>')), /cant_save_that/);
});
