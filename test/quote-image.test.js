// quoteText.js: the markdown parsing and line layout of "Make a quote" (the drawing itself needs a browser)
import test from 'node:test';
import assert from 'node:assert/strict';

import { blocks, inline, tidy, layout, accentOf } from '../src/chat/quoteText.js';

test('inline markdown becomes styled runs', () => {
  assert.deepEqual(inline('hi **bold** and *it* `c*o*de` ||sh||'), [
    ['hi ', []], ['bold', ['b']], [' and ', []], ['it', ['i']], [' ', []], ['c*o*de', ['code']], [' ', []], ['sh', ['spoiler']],
  ]);
  assert.deepEqual(inline('***both*** ~~gone~~ __under__'), [['both', ['b', 'i']], [' ', []], ['gone', ['s']], [' ', []], ['under', ['u']]]);
  assert.deepEqual(inline('\\*not italic\\*'), [['*not italic*', []]]);
  assert.deepEqual(inline('see [the docs](https://docs.nookara.cc)'), [['see ', []], ['the docs', ['link']]]);
  assert.deepEqual(inline('snake_case_name stays'), [['snake_case_name stays', []]]);
});

test('lines: headings, quotes, lists, small text, code blocks, gaps', () => {
  const b = blocks('# Title\n> said\n- one\n2. two\n-# tiny\n\n\n```js\nlet x = 1\n```\nend');
  assert.deepEqual(b.map(x => x.kind), ['h1', 'quote', 'li', 'li', 'small', 'gap', 'code', 'p']);
  assert.equal(b[3].num, '2');
  assert.deepEqual(b[6].runs, [['let x = 1', ['mono']]]);
  assert.deepEqual(blocks('   ').map(x => x.kind), ['p']);
  assert.deepEqual(blocks('```one line```')[0].runs, [['one line', ['mono']]]);
});

test('chat tokens read as words', () => {
  assert.equal(tidy('<:wave:e1234567890> <@&r1> <#c1> <@u1> <https://x.dev>'), ':wave: @role #channel @someone https://x.dev');
  assert.equal(tidy('<t:0:R>'), 'Jan 1, 1970');
});

test('layout wraps to the width and cuts words that cannot fit', () => {
  const measure = (t) => t.length * 10; // every letter 10 wide
  const { lines } = layout(blocks('aaaa bbbb cccc'), 20, 95, measure);
  assert.deepEqual(lines.map(l => l.pieces.map(p => p.text).join('')), ['aaaa bbbb', 'cccc']);
  const long = layout(blocks('x'.repeat(25)), 20, 100, measure).lines;
  assert.deepEqual(long.map(l => l.pieces.length), [10, 10, 5]);
});

test('the accent colour: lively from the picture, Mahi pink for grey ones', () => {
  assert.deepEqual(accentOf(new Uint8ClampedArray([128, 128, 128, 255, 130, 130, 130, 255])), [255, 126, 182]);
  const [r, g, b] = accentOf(new Uint8ClampedArray([20, 20, 200, 255, 90, 90, 90, 255]));
  assert.ok(b > 200 && r < 160 && g < 160);
});

test('code blocks wrap at spaces (and keep them), not in the middle of words', () => {
  const measure = (t) => t.length * 10;
  const { lines } = layout(blocks('```\nmake sure to grab it\n```'), 20, 100, measure);
  const text = lines.map(l => l.pieces.map(p => p.text).join(''));
  assert.ok(text.length > 1);
  assert.deepEqual(text.join(' ').split(/\s+/), ['make', 'sure', 'to', 'grab', 'it']); // every word whole
});
