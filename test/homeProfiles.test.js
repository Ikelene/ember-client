import test from 'node:test';
import assert from 'node:assert/strict';
import { homeProfileOf, isRoturPerson, profileSource, readProfile } from '../src/chat/homeProfiles.js';
import { personOf } from '../src/chat/oc/map.js';

const ID = '7ebdf483-5b9f-4b70-9edc-a1f2827391f9';
test('where a profile is asked', () => {
  const mist = personOf({ id: ID, username: 'Mist', home_server: 'https://rotur.dev', profile: `https://evil.example/${ID}` }, 'chats.example');
  assert.equal(isRoturPerson(mist), true); assert.equal(mist.pfp, `https://avatars.rotur.dev/${ID}`);
  assert.equal(profileSource(mist).url, `https://api.rotur.dev/v3/users/${ID}`); // never the address a server names for a Rotur account
  assert.equal(profileSource({ kind: 'remote', id: `${ID}@rotur.dev`, username: 'mist@rotur.dev', domain: 'rotur.dev' }).rotur, true);
  const other = personOf({ id: '5~else.example', username: 'fox~else.example', profile: 'https://else.example/u/5' }, 'chats.example');
  assert.deepEqual(profileSource(other), { url: 'https://else.example/u/5', rotur: false });
  assert.equal(profileSource(personOf({ id: 'USR:local_bob', username: 'bob', profile: 'https://x.example/' }, 'chats.example')), null);
  assert.equal(profileSource({ kind: 'velora', id: 'v:1' }), null);
  assert.equal(profileSource({ kind: 'remote', id: 'a@b.example', username: 'a@b.example', profile_url: 'javascript:alert(1)' }), null);
});
test('what an answer may hold', async () => {
  const p = readProfile({ username: 'Mist', display_name: 'Sophie', pfp: 'https://avatars.rotur.dev/x', banner: 'http://plain.example/b.png', bio: ' hi ', created: 1712792411, theme: { accent: '#d0c4ed' }, rank: 'owner' }, true);
  assert.deepEqual(p, { account_name: 'Mist', display_name: 'Sophie', pfp_url: 'https://avatars.rotur.dev/x', banner_url: null, bio: 'hi', pronouns: '', color: '#d0c4ed', created_at: 1712792411000, rotur: true, page: 'https://rotur.dev/@Mist' });
  assert.equal(readProfile({ error: 'User not found' }, true), null); assert.equal(readProfile([], true), null);
  let n = 0; const who = { kind: 'remote', id: `${ID}@rotur.dev`, username: 'mist@rotur.dev' };
  const get = async () => { n++; if (n === 1) throw new Error('offline'); return { ok: true, json: async () => ({ username: 'Mist' }) }; };
  assert.equal(await homeProfileOf(who, get), null); // a failure is not kept
  assert.equal((await homeProfileOf(who, get)).account_name, 'Mist'); await homeProfileOf(who, get); assert.equal(n, 2);
});
