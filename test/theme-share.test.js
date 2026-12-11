import test from 'node:test';
import assert from 'node:assert/strict';
import { packTheme, encodeTheme, decodeTheme, themeRef, themeLink, safeCss, wallOk, cleanTheme, colorsFromPixels } from '../src/chat/themeShare.js';

test('a theme survives its link', async () => {
  const look = { theme: 'nord', accent: '#ff3366', radius: 'large', wall: 'https://cdn.nookara.cc/uploads/a.webp', wallBlur: 12, wallFade: 55, wallPick: true, wallColors: { app: '#101418', raised: '#1e2226', accent: '#88c0d0', text: '#ececf1' }, css: '.a { color: red }', textSize: 20 };
  const link = themeLink(await encodeTheme(packTheme(look, 'Frosty')));
  const code = themeRef(link);
  assert.ok(code);
  const t = await decodeTheme(code);
  assert.equal(t.name, 'Frosty');
  assert.equal(t.theme, 'nord');
  assert.equal(t.accent, '#ff3366');
  assert.equal(t.wall, look.wall);
  assert.equal(t.wallBlur, 12);
  assert.deepEqual(t.wallColors, look.wallColors);
  assert.equal(t.css, '.a { color: red }');
  assert.equal(t.textSize, undefined); // (not part of a theme)
});

test('someone else\'s theme can only load Nookara pictures and no outside CSS', async () => {
  const t = cleanTheme({ wall: 'https://evil.example/x.png', css: '@import url(https://evil.example/a.css); .x{background:url(https://evil.example/p?a)}' });
  assert.equal(t.wall, undefined);
  assert.ok(!/(?<![-\w])url\s*\(/i.test(t.css) && !/@import\s+url/i.test(t.css));
  assert.ok(wallOk('https://nookara.cc/uploads/x.png'));
  assert.ok(!wallOk('http://nookara.cc/x.png'));
  assert.ok(wallOk('https://example.com/x.png', { own: true }));
  assert.ok(!/(?<![-\w])url\s*\(/i.test(safeCss('a{b:URL ( x )}')));
});

test('theme links: only Ember addresses with ?theme=', () => {
  assert.equal(themeRef('https://ember.nookara.cc/app?theme=zabcdefghij'), 'zabcdefghij');
  assert.equal(themeRef('https://nookara.cc/chat?theme=zabcdefghij'), 'zabcdefghij');
  assert.equal(themeRef('https://evil.com/app?theme=zabcdefghij'), null);
  assert.equal(themeRef('https://ember.nookara.cc/app/x?theme=zabcdefghij'), null);
  assert.equal(themeRef('https://ember.nookara.cc/app?theme=bad!'), null);
});

test('broken links decode to null', async () => {
  assert.equal(await decodeTheme('zzzzzzzzzz'), null);
  assert.equal(await decodeTheme(''), null);
});

test('colours from a picture', () => {
  const px = new Uint8Array(4 * 100);
  for (let i = 0; i < 100; i++) px.set(i < 60 ? [30, 40, 120, 255] : [230, 60, 90, 255], i * 4);
  const c = colorsFromPixels(px);
  assert.match(c.app, /^#[0-9a-f]{6}$/);
  assert.match(c.accent, /^#[0-9a-f]{6}$/);
});
