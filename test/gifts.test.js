import test from 'node:test';
import assert from 'node:assert/strict';
import { giftRef, inviteRef, isHiddenInviteLine, embedLabel, hasOwnCard } from '../src/chat/inviteLink.js';
import { shortLinkHash } from '../src/chat/shortLinks.js';
import { giftLength, giftError, giftStatusLine } from '../src/chat/giftText.js';

const C = 'AbCdEfGhJkMnPqRs';

test('gift links are recognised on the Nookara hosts only', () => {
  for (const u of [`https://nookara.cc/gift/${C}`, `https://ember.nookara.cc/gift/${C}`, `https://ember.nookara.cc/gift/${C}/`, `https://ember.nookara.cc/#/gift/${C}`, `https://nookara.cc/chat#/gift/${C}`, `https://velora.ikelene.net/gift/${C}`]) {
    assert.deepEqual(giftRef(u), { code: C, sure: true }, u);
  }
  for (const u of [`https://evil.cc/gift/${C}`, `https://nookara.cc.evil.cc/gift/${C}`, `http://nookara.cc/gift/${C}`, `https://nookara.cc:8443/gift/${C}`, 'https://nookara.cc/gift/short',
    `https://nookara.cc/gift/${C}x`, `https://nookara.cc/gift/${C}?x=1`, `https://nookara.cc/u/gift/${C}`, `https://user@nookara.cc/gift/${C}`, 'not a link', `https://nookara.cc/gift/${C.slice(0, 15)}-`]) {
    assert.equal(giftRef(u), null, u);
  }
});

test('a gift link is not an invite, hides behind its card and has a label', () => {
  assert.equal(inviteRef(`https://ember.nookara.cc/gift/${C}`), null);
  assert.equal(isHiddenInviteLine(`  https://nookara.cc/gift/${C} `), true);
  assert.equal(isHiddenInviteLine(`look https://nookara.cc/gift/${C}`), false);
  assert.equal(embedLabel(`https://nookara.cc/gift/${C}`), 'Nookara Pro Gift');
  assert.equal(hasOwnCard(`https://nookara.cc/gift/${C}`), true);
});

test('Ember short gift links become the gift route', () => {
  assert.equal(shortLinkHash(`/gift/${C}`), `#/gift/${C}`);
  assert.equal(shortLinkHash(`/gift/${C}/`), `#/gift/${C}`);
  for (const p of ['/gift/', '/gift/short', `/gift/${C}/x`, `/gift/${C}x`]) assert.equal(shortLinkHash(p), null, p);
  assert.equal(shortLinkHash('/invite/Tzz31TG4'), '#/invite/Tzz31TG4'); // (invites unchanged)
});

test('gift lengths read like the server says them', () => {
  assert.equal(giftLength(1), '1 week');
  assert.equal(giftLength(2), '2 weeks');
  assert.equal(giftLength(52), '1 year');
  assert.equal(giftLength(156), '3 years');
  assert.equal(giftLength(53), '53 weeks');
});

test('gift errors and status lines', () => {
  assert.match(giftError('already_redeemed'), /already claimed/);
  assert.match(giftError('lasting_pro'), /never runs out/);
  assert.match(giftError('weird_code'), /didn't work/);
  const day = d => d;
  assert.equal(giftStatusLine({ status: 'active' }, 1, day), 'Not claimed yet');
  assert.equal(giftStatusLine({ status: 'redeemed', redeemed_by: { id: 2, username: 'kiyo' }, redeemed_at: 'D' }, 1, day), 'Claimed by @kiyo on D');
  assert.equal(giftStatusLine({ status: 'redeemed', redeemed_by: { id: 1, username: 'me' }, redeemed_at: 'D' }, '1', day), 'You claimed it on D');
  assert.equal(giftStatusLine({ status: 'refunded' }, 1, day), 'Refunded');
  assert.equal(giftStatusLine({ status: 'revoked' }, 1, day), 'Revoked by Nookara staff');
});
