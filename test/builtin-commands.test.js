import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBuiltins, typingBuiltin, SHRUG, BUILTIN_ENTRIES } from '../src/chat/builtinCommands.js';

test('/shrug adds the shrug, like Discord', () => {
  assert.equal(SHRUG, '¯\\_(ツ)_/¯');
  assert.equal(SHRUG.length, 9); // (the backslash is in it: ¯ \ _ ( ツ ) _ / ¯)
  assert.equal(applyBuiltins('/shrug'), SHRUG);
  assert.equal(applyBuiltins('/shrug   '), SHRUG);
  assert.equal(applyBuiltins('/shrug oh well'), `oh well ${SHRUG}`);
  assert.equal(applyBuiltins('/SHRUG ok'), `ok ${SHRUG}`);
  assert.equal(applyBuiltins('/shrug line one\nline two'), `line one\nline two ${SHRUG}`);
});
test('anything else is left alone', () => {
  assert.equal(applyBuiltins('/shrugs'), '/shrugs');
  assert.equal(applyBuiltins('hi /shrug'), 'hi /shrug');
  assert.equal(applyBuiltins('/ping'), '/ping');
  assert.equal(applyBuiltins(''), '');
});
test('the picker steps aside once a built-in is typed', () => {
  assert.equal(typingBuiltin('/shrug'), false);
  assert.equal(typingBuiltin('/shrug '), true);
  assert.equal(typingBuiltin('/shrug hi'), true);
  assert.equal(BUILTIN_ENTRIES[0].label, 'shrug');
});
