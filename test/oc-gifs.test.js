// originChats' GIF library in Ember's GIF picker (src/chat/ocGifs.js): what is asked of it, what comes back, and the mixed search
import test from 'node:test';
import assert from 'node:assert/strict';
import { ocGifs, ocGifsOrNone, ocGifTile, mixGifs, OC_GIFS } from '../src/chat/ocGifs.js';
import { ocGif } from '../src/chat/linkPatterns.js';

const RAW = { id: 'usdToyPoZvYc8zm7oGaG', title: 'yuri kissing', width: 398, height: 628, format: 'webp', url: '/api/gif/usdToyPoZvYc8zm7oGaG', likes: 1 };
const fake = (body, status = 200) => { const asked = []; const f = async (url, opts) => { asked.push({ url, opts }); return { ok: status === 200, status, json: async () => body }; }; f.asked = asked; return f; };

test('a GIF of theirs is a tile that sends its link, which Ember and every originChats server show as the GIF', () => {
  const t = ocGifTile(RAW);
  assert.deepEqual(t, { id: 'oc:usdToyPoZvYc8zm7oGaG', url: `${OC_GIFS}/api/gif/usdToyPoZvYc8zm7oGaG`, preview: `${OC_GIFS}/api/gif/usdToyPoZvYc8zm7oGaG`, title: 'yuri kissing', width: 398, height: 628, oc: true, link: `${OC_GIFS}/api/gif/usdToyPoZvYc8zm7oGaG` });
  assert.equal(ocGif(t.link), t.link);
  for (const bad of [null, 'x', {}, { id: '../x' }, { id: 'a b' }, { id: 'x'.repeat(81) }]) assert.equal(ocGifTile(bad), null, JSON.stringify(bad));
  assert.equal(ocGifTile({ id: 'abc', width: -5, height: 1e9 }).width, undefined);
  assert.equal(ocGifTile({ id: 'abc' }).title, 'GIF');
});

test('the newest ones and a search: what is asked, and what comes back', async () => {
  const f = fake({ ok: true, total: 692, gifs: [RAW, { id: 'bad id' }] });
  const d = await ocGifs({ limit: 30, fetchImpl: f });
  assert.equal(f.asked[0].url, `${OC_GIFS}/api/gifs?sort=newest&limit=30`);
  assert.deepEqual(d.gifs.map(g => g.id), ['oc:usdToyPoZvYc8zm7oGaG']); assert.equal(d.total, 692);
  await ocGifs({ q: '  cat  ', limit: 24, offset: 30, fetchImpl: f });
  assert.equal(f.asked[1].url, `${OC_GIFS}/api/gifs?q=cat&sort=newest&limit=24&offset=30`);
  await assert.rejects(ocGifs({ fetchImpl: fake({}, 502) }), /oc_gifs_failed/);
  assert.deepEqual(await ocGifsOrNone({ fetchImpl: fake({}, 502) }), { gifs: [], total: 0 }); // (Klipy's still show)
  assert.deepEqual(await ocGifsOrNone({ fetchImpl: async () => { throw new Error('offline'); } }), { gifs: [], total: 0 });
  assert.deepEqual((await ocGifs({ fetchImpl: fake({ ok: false, error: 'x' }) })).gifs, []);
});

test('a search shows their matches first, then Klipy\'s, none twice', () => {
  const oc = [ocGifTile({ id: 'a' }), ocGifTile({ id: 'b' })], klipy = [{ id: 'k1' }, { id: 'oc:a' }, { id: 'k2' }];
  assert.deepEqual(mixGifs(oc, klipy).map(g => g.id), ['oc:a', 'oc:b', 'k1', 'k2']);
  assert.deepEqual(mixGifs([], klipy).map(g => g.id), ['k1', 'oc:a', 'k2']);
  assert.deepEqual(mixGifs(null, undefined), []);
});
test('an originChats tile saves as its link (what Nookara Saved Media accepts and Favourites sends back as a link)', () => {
  const t = ocGifTile({ id: 'abc_DEF-123', title: 'cat' });
  const nookara = /^https:\/\/gifs\.originchats\.com\/api\/gif\/[\w-]{1,80}$/; // gif-library.js OC_GIF
  assert.ok(nookara.test(t.url) && nookara.test(t.preview));
  assert.equal(ocGif(t.url), t.url);
});
