import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/chat/accountFlags.js';
import { cleanDm, emptySocial } from '../src/chat/social.js';

const flag = { type: 'scam', label: 'Potential scammer', reason: 'Gift cards', set_at: 5, source: 'home', domain: 'b.example' };
const dm = cleanDm({ id: 'd1@a.example', host: 'a.example', members: [{ id: 'l:1@a.example' }, { id: 'l:3@b.example', flag }] }, { me: 'l:1@a.example', domain: 'a.example' });

test('flags: labels and who said it, never the admin', () => {
  assert.equal(F.flagTitle(flag), 'Potential scammer');
  assert.equal(F.flagTitle({ type: 'custom', label: '  ' }), 'Flagged');
  assert.equal(F.cleanFlag(null), null);
  assert.equal(F.flagSourceText(flag), 'Flagged by the moderators of b.example');
  assert.deepEqual(F.FLAG_TYPES.map(t => t.id), ['spam', 'scam', 'impersonation', 'custom']);
});

test('flags: the flagged people of a DM and a dismiss key that changes with the flag', () => {
  assert.deepEqual(F.flaggedOthers(dm).map(o => o.id), ['l:3@b.example']);
  const k = F.dismissKey(dm.id, F.flaggedOthers(dm));
  assert.equal(k, 'ember.flagWarn.d1@a.example|l:3@b.example:scam:5');
  const changed = { ...dm, others: [{ ...dm.others[0], flag: { ...flag, type: 'spam', set_at: 9 } }] };
  assert.notEqual(F.dismissKey(dm.id, F.flaggedOthers(changed)), k);
  assert.deepEqual(F.flaggedOthers({ others: [{ id: 'x' }] }), []);
});

test('flags: account_flag_update changes the lists, and nothing when nobody matches', () => {
  const s = { ...emptySocial(), friends: [{ id: 'l:3@b.example' }], incoming: [{ id: 'l:9@b.example' }], dms: [dm] };
  const off = F.applyFlagUpdate(s, 'L:3@b.example', null);
  assert.equal(off.dms[0].others[0].flag, undefined);
  assert.equal(off.dms[0].members[1].flag, undefined);
  assert.equal(off.incoming, s.incoming); // (untouched lists stay the same object)
  const on = F.applyFlagUpdate(off, 'l:3@b.example', { type: 'spam', label: 'Spam' });
  assert.equal(on.friends[0].flag.type, 'spam');
  assert.equal(on.dms[0].others[0].flag.label, 'Spam');
  assert.equal(F.applyFlagUpdate(s, 'l:77@z.example', flag), s);
});

test('flags: member rows matched by account or by id + the instance domain', () => {
  const rows = [{ id: 'l:3', username: 'bea' }, { id: 'l:4@c.example', username: 'cy' }, { id: 'x', account: 'l:9@a.example' }];
  const a = F.applyFlagToMembers(rows, 'l:3@b.example', flag, 'b.example');
  assert.equal(a[0].flag.type, 'scam');
  assert.equal(a[1], rows[1]);
  assert.equal(F.applyFlagToMembers(rows, 'l:4@c.example', flag, 'b.example')[1].flag.type, 'scam');
  assert.equal(F.applyFlagToMembers(rows, 'l:9@a.example', flag, 'b.example')[2].flag.type, 'scam');
  assert.equal(F.applyFlagToMembers(rows, 'l:3@other.example', flag, 'b.example'), rows);
  assert.equal(F.applyFlagToMembers(a, 'l:3@b.example', null, 'b.example')[0].flag, undefined);
});
