// Custom profile fields and played games (src/chat/profileFields.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { editText, fieldLabel, keyFrom, playedText, playHistory, shownFields, valueFrom } from '../src/chat/profileFields.js';

test('a key reads like a label, and a typed name becomes a key', () => {
  assert.deepEqual(['cc.example.favourite_colour', 'score', 'a-b'].map(fieldLabel), ['Favourite colour', 'Score', 'A b']);
  assert.deepEqual(['Favourite Colour', 'cc.example.x', ' Élan vital! ', '1st place', '???'].map(keyFrom), ['favourite_colour', 'cc.example.x', 'elan_vital', 'st_place', '']);
});

test('only simple values are shown, as text', () => {
  assert.deepEqual(shownFields({ pet: ' fox ', level: 5, on: true, off: false, save: { a: 1 }, list: [1], none: null, empty: ' ', 'Bad Key': 'x' }).map(f => [f.label, f.text]),
    [['Pet', 'fox'], ['Level', '5'], ['On', 'Yes'], ['Off', 'No']]);
  assert.deepEqual([shownFields(null), shownFields('x'), shownFields([1])], [[], [], []]);
  assert.equal(shownFields({ long: 'x'.repeat(999) })[0].text.length, 303);
});

test('editing keeps the kind of value', () => {
  assert.deepEqual([valueFrom('7', 5), valueFrom('7', 'seven'), valueFrom('false', true), valueFrom('abc', 5), valueFrom('7', undefined)], [7, '7', false, 'abc', '7']);
  assert.deepEqual([editText('a'), editText(5), editText(true)], ['a', '5', 'true']);
});

test('one list of games: the launcher\'s and the rest, the same game once', () => {
  const list = playHistory({ games: [{ id: 'c-1', name: 'Celeste', seconds: 60, icon: '' }, { id: 'c-2', name: 'Unplayed', seconds: 0 }], other_games: [{ id: 'f1', name: 'CELESTE', seconds: 120, icon: 'https://x/i' }, { id: 'f2', name: 'Hades', seconds: 7200 }] });
  assert.deepEqual(list.map(g => [g.name, g.seconds, g.icon]), [['Hades', 7200, undefined], ['Celeste', 180, 'https://x/i']]);
  assert.deepEqual([playHistory(null), playedText(7260), playedText(5)], [[], '2 hr 1 min', '1 min']);
});
