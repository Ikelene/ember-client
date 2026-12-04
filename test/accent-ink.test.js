import test from 'node:test';
import assert from 'node:assert/strict';
import { inkFor } from '../src/accentInk.js';

test('pale accents get dark ink, the rest keep white', () => {
  assert.equal(inkFor('#ffffff'), '#16141c');
  assert.equal(inkFor(' #b6f36a '), '#16141c');
  assert.equal(inkFor('#9d8ad1'), '#ffffff');
  assert.equal(inkFor('#e0263c'), '#ffffff');
  assert.equal(inkFor(''), '#ffffff');
});
