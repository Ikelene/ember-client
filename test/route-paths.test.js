import test from 'node:test';
import assert from 'node:assert/strict';
import { routeToPath, pathToRoute, channelFromRoute, channelNameFor } from '../src/chat/routePaths.js';

const HS = '#/i/https%3A%2F%2Fchat.nookara.cc';
test('Ember routes become clean paths', () => {
  assert.equal(routeToPath('#/home'), '/app/home');
  assert.equal(routeToPath(''), '/app/home');
  assert.equal(routeToPath(HS), '/app/chat.nookara.cc');
  assert.equal(routeToPath(`${HS}/s/s9bff74b337/c278eedb5ac`), '/app/chat.nookara.cc/s9bff74b337/c278eedb5ac');
  assert.equal(routeToPath(`${HS}/s/s9bff74b337/c278eedb5ac/123`), '/app/chat.nookara.cc/s9bff74b337/c278eedb5ac/123');
  assert.equal(routeToPath(`${HS}/s/s9bff74b337/c278eedb5ac`, (o, s, c) => (o === 'https://chat.nookara.cc' && c === 'c278eedb5ac' ? 'general' : null)), '/app/chat.nookara.cc/s9bff74b337/general');
  assert.equal(routeToPath(`${HS}/invite/abc`), '/app/chat.nookara.cc/invite/abc');
  assert.equal(routeToPath('#/dm/Iris'), '/app/dm/Iris');
  assert.equal(routeToPath('#/g/r1'), '/app/g/r1');
  assert.equal(routeToPath('#/notes'), '/app/notes');
});
test('what has no clean form stays a #/ route', () => {
  assert.equal(routeToPath('#/auth/callback?code=x'), '/app#/auth/callback?code=x');
  assert.equal(routeToPath('#/invite?u=https%3A%2F%2Fx'), '/app#/invite?u=https%3A%2F%2Fx');
  assert.equal(routeToPath('#/i/http%3A%2F%2Flocalhost%3A5050/s/a/b'), '/app#/i/http%3A%2F%2Flocalhost%3A5050/s/a/b');
  assert.equal(routeToPath('#/signin'), '/app#/signin');
});
test('clean paths read back as the same routes', () => {
  for (const h of ['#/home', HS, `${HS}/s/s9bff74b337/c278eedb5ac`, `${HS}/s/s9bff74b337/c278eedb5ac/123`, `${HS}/s/s9bff74b337`, `${HS}/invite/abc`, '#/dm/Iris', '#/g/r1', '#/notes', '#/modmail/x', '#/gift/ABCDEFGHIJKLMNOP'])
    assert.equal(pathToRoute(routeToPath(h)), h, h);
  assert.equal(pathToRoute('/app'), '');
  assert.equal(pathToRoute('/app/'), '');
  assert.equal(pathToRoute('/chat'), null);
  assert.equal(pathToRoute('/apple'), null);
  assert.equal(pathToRoute('/app/CHAT.nookara.cc/s1/general'), `${HS}/s/s1/general`);
});
test('channels by name', () => {
  const chans = [{ cid: 'o|c278eedb5ac', name: 'general' }, { cid: 'o|c111111111a', name: 'memes' }, { cid: 'o|c222222222b', name: 'memes' }];
  const cid = x => `o|${x}`;
  assert.equal(channelFromRoute('c278eedb5ac', chans, cid), 'o|c278eedb5ac');
  assert.equal(channelFromRoute('General', chans, cid), 'o|c278eedb5ac');
  assert.equal(channelFromRoute('memes', chans, cid), null);
  assert.equal(channelFromRoute('nope', chans, cid), null);
  assert.equal(channelNameFor(chans, 'o|c278eedb5ac'), 'general');
  assert.equal(channelNameFor(chans, 'o|c111111111a'), null);
  assert.equal(channelNameFor([{ cid: 'o|x', name: 'c123456789a' }], 'o|x'), null);
});
