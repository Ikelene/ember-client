// Rotur accounts on Ember homeservers: the session they get, one account on several homeservers, and which sign-in each one uses
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../src/chat/homeserver.js';
import { sourceFor, openSession } from '../src/chat/homeAuth.js';
import { isRotur, roturMethod, sameRotur } from '../src/chat/rotur.js';
import { presetMethod, presetOf, methodToSend, methodIssues } from '../src/chat/homeAdmin.js';

const ID = 'b7b1c3a0-1111-4222-8333-444455556666@rotur.dev';
const mist = { id: ID, username: 'mist', domain: 'rotur.dev', handle: 'mist@rotur.dev', display_name: 'Mist', avatar_url: 'https://avatars.rotur.dev/x', remote: true };
const hs = d => ({ domain: d, origin: `https://${d}`, name: d, icon_url: null, authorize_url: `https://${d}/login`, token_url: `https://${d}/api/v2/auth/token`, methods: [{ id: 'password', kind: 'password' }, { id: 'rotur', kind: 'rotur' }] });
const A = hs('a.example'), B = hs('b.example');
const info = on => ({ protocol_version: 2, login: { methods: on ? [{ id: 'rotur', kind: 'rotur', name: 'rotur' }] : [] }, federation: { accepts_remote: 'all', remote_url: 'https://b.example/api/v2/auth/remote' } });

let answer, asked;
const box = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
beforeEach(() => {
  const st = box(), se = box(); asked = [];
  answer = () => ({ access_token: `t${asked.length}`, refresh_token: `r${asked.length}`, expires_in: 900, account: mist });
  H.configure({ storage: () => st, session: () => se, dev: false, fetch: async (url, o) => { asked.push([url, JSON.parse(o.body)]); const d = answer(url); return new Response(JSON.stringify(d), { status: d.error ? 400 : 200 }); } });
});
const signIn = at => H.exchange(at, { code: 'c', verifier: 'v', redirect_uri: 'https://ember.example/auth/callback.html' });

test('the login page: straight to the rotur method', () => {
  const u = new URL(H.authorizeUrl(A, { redirect_uri: 'https://ember.example/x', state: 's', challenge: 'c', method: roturMethod(A) }));
  assert.equal(u.pathname, '/login/start/rotur');
  assert.equal(u.searchParams.get('state'), 's');
  assert.equal(new URL(H.authorizeUrl(A, { redirect_uri: 'https://ember.example/x', state: 's', challenge: 'c' })).pathname, '/login');
  assert.equal(roturMethod({ methods: [] }), null);
});
test('a homeserver may only name an account elsewhere when it is a rotur one it says is remote', async () => {
  const s = await signIn(A);
  assert.ok(isRotur(s.account));
  assert.deepEqual([s.domain, s.account.handle, s.account.id], ['a.example', 'mist@rotur.dev', ID]);
  for (const bad of [{ ...mist, remote: undefined }, { ...mist, domain: 'nookara.cc' }, { ...mist, id: 'l:1' }, { ...mist, id: 'x@nookara.cc' }]) {
    answer = () => ({ access_token: 't', account: bad });
    await assert.rejects(signIn(B), e => ['domain_mismatch', 'failed'].includes(e.code));
  }
});
test('one rotur account on two homeservers: the first stays the one the app runs as', async () => {
  await signIn(A);
  assert.equal(sourceFor(B.origin, info(true), false), 'remote');
  assert.equal(sourceFor(B.origin, info(false), false), 'legacy'); // it takes other homeservers' accounts, but not rotur's
  assert.equal(sourceFor(A.origin, info(true), false), 'home');
  await assert.rejects(openSession(B.origin, info(true)), e => e.code === 'rotur_sign_in' && e.status === 403);
  const s = await signIn(B);
  assert.equal(H.currentOrigin(), A.origin);
  assert.ok(sameRotur(H.currentAccount(), s.account));
  const r = await openSession(B.origin, info(true));
  assert.deepEqual([r.source, r.session, r.account.id], ['remote', s.access_token, ID]);
  assert.ok((await openSession(B.origin, info(true), { renew: true })).session !== s.access_token);
  assert.equal(asked.at(-1)[0], B.token_url);
  // its sign-in there is over: that homeserver asks again, the app stays signed in
  answer = () => ({ error: 'invalid_grant' });
  await assert.rejects(openSession(B.origin, info(true), { renew: true }), e => e.code === 'rotur_sign_in');
  assert.equal(H.currentOrigin(), A.origin);
  assert.equal(H.getSession(B.origin), null);
});
test('signing out of it signs it out on every homeserver; only its main sign-in ending leaves the others', async () => {
  await signIn(A); await signIn(B);
  H.signOut(A.origin, 'ended');
  assert.equal(H.currentOrigin(), B.origin);
  await signIn(A);
  H.signOut(B.origin);
  assert.deepEqual(H.allSessions(), []);
  assert.equal(H.currentOrigin(), null);
});
test('another account signing in is still the one the app runs as', async () => {
  await signIn(A);
  answer = () => ({ access_token: 't', account: { id: 'l:1', username: 'alice', domain: 'b.example' } });
  await signIn(B);
  assert.equal(H.currentOrigin(), B.origin);
  assert.equal(H.roturSession(A.origin), null);
});
test('the admin form: rotur has nothing to fill in, and there is one at most', () => {
  const m = presetMethod('rotur', []);
  assert.deepEqual(methodToSend(m), { id: 'rotur', kind: 'rotur', name: 'rotur', enabled: true });
  assert.deepEqual(methodIssues(m), {});
  assert.equal(presetOf(m), 'rotur');
  assert.equal(presetMethod('rotur', [m]), null);
  assert.ok(presetMethod('password', [m]));
});
