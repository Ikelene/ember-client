// The What's new popup's Markdown blocks (changelogBlocks.js) and the badge hover card's data (badgeTip.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { changelogBlocks } from '../src/chat/changelogBlocks.js';
import { badgeTipData, badgeNextText } from '../src/chat/badgeTip.js';

test('headings, picture rows and text', () => {
  const md = 'Every badge got a new look.\r\n\r\n### Account age\r\nIt grows.\r\n\r\n![New leaf](https://nookara.cc/a1.svg) ![Sprout](https://nookara.cc/a2.svg)\r\n![Tree](https://nookara.cc/a6.svg)\r\n\r\nThe end, **bold**.';
  assert.deepEqual(changelogBlocks(md), [
    { kind: 'text', text: 'Every badge got a new look.' },
    { kind: 'heading', text: 'Account age' },
    { kind: 'text', text: 'It grows.' },
    { kind: 'images', images: [{ alt: 'New leaf', src: 'https://nookara.cc/a1.svg' }, { alt: 'Sprout', src: 'https://nookara.cc/a2.svg' }, { alt: 'Tree', src: 'https://nookara.cc/a6.svg' }] },
    { kind: 'text', text: 'The end, **bold**.' },
  ]);
});

test('only https pictures on their own line become pictures', () => {
  assert.deepEqual(changelogBlocks('![x](http://evil/x.png)'), [{ kind: 'text', text: '![x](http://evil/x.png)' }]);
  assert.deepEqual(changelogBlocks('see ![x](https://a/x.png) here'), [{ kind: 'text', text: 'see ![x](https://a/x.png) here' }]);
  assert.deepEqual(changelogBlocks(''), []);
});

test('badge card data: evolving badges carry their level and progress', () => {
  assert.deepEqual(JSON.parse(badgeTipData({ name: 'Owner', icon_url: '/o.svg' })), { name: 'Owner', icon: '/o.svg', description: '' });
  const p = { current: 10, next: 12, unit: 'months', next_name: 'Tree' };
  assert.deepEqual(JSON.parse(badgeTipData({ name: 'Sapling', icon_url: '/s.svg', description: 'd', level: 5, max_level: 9, progress: p })),
    { name: 'Sapling', icon: '/s.svg', description: 'd', level: 5, max: 9, progress: p });
});

test('what the next level line says', () => {
  assert.equal(badgeNextText(null), 'Highest level');
  assert.equal(badgeNextText({ current: 10, next: 12, unit: 'months', next_name: 'Tree' }), 'Tree at 1 year · 10 months now');
  assert.equal(badgeNextText({ current: 1, next: 3, unit: 'months', next_name: 'Crystal' }), 'Crystal at 3 months · 1 month now');
  assert.equal(badgeNextText({ current: null, next: 36, unit: 'months', next_name: 'Blossom' }), 'Blossom at 3 years');
  assert.equal(badgeNextText({ current: null, next: 600, unit: 'credits', next_name: 'Hoarder' }), 'Hoarder at 600 credits');
  assert.equal(badgeNextText({ current: 1200, next: null, unit: 'share', next_name: 'Mogul' }), 'Mogul: hold over half of all credits');
});
