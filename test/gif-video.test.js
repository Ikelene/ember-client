import test from 'node:test';
import assert from 'node:assert/strict';
import { viaProxy } from '../src/chat/mediaProxy.js';
import { KLIPY_GIF, asMp4Name } from '../src/chat/gifVideo.js';

const K = 'https://static.klipy.com/ii/abc/84/09/';
test('a Klipy GIF video streams through Nookara, its GIF stays on the picture proxy', () => {
  assert.match(viaProxy(`${K}V.mp4`), /\/media-proxy\/stream\?u=/);
  assert.match(viaProxy(`${K}G.gif`), /\/media-proxy\?u=/);
});
test('which links get an mp4 looked up, and the downloaded name', () => {
  assert.equal(KLIPY_GIF.test(`${K}G.gif`), true);
  assert.equal(KLIPY_GIF.test(`${K}S.webp`), true);
  assert.equal(KLIPY_GIF.test('https://example.com/a.gif'), false);
  assert.equal(asMp4Name('cat dance.gif'), 'cat dance.mp4');
  assert.equal(asMp4Name('Cat Dance'), 'Cat Dance.mp4');
  assert.equal(asMp4Name(''), 'gif.mp4');
});
