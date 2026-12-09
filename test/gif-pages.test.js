import test from 'node:test';
import assert from 'node:assert/strict';
import { TENOR_PAGE, GIFBOX_PAGE, gifPage } from '../src/chat/linkPatterns.js';

test('Tenor and Gifbox page links are GIF pages', () => {
  assert.equal(TENOR_PAGE.exec('https://tenor.com/view/hello-gif-27142380')[1], '27142380');
  assert.equal(TENOR_PAGE.exec('https://tenor.com/en-GB/view/cat-cute-gif-123456?x=1')[1], '123456');
  assert.equal(GIFBOX_PAGE.exec('https://gifbox.me/view/smGy30kWfDtNbJyWRnq8a-runaway-cat')[1], 'smGy30kWfDtNbJyWRnq8a');
  assert.equal(GIFBOX_PAGE.exec('https://gifbox.me/view/smGy30kWfDtNbJyWRnq8a')[1], 'smGy30kWfDtNbJyWRnq8a');
});
test('other links are not', () => {
  for (const u of ['https://tenor.com/view/x', 'https://tenor.com.evil.com/view/a-gif-123456', 'http://tenor.com/view/a-gif-123456', 'https://gifbox.me/view/short', 'https://gifbox.me/explore', null]) assert.equal(gifPage(u), false);
});
