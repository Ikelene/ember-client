import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileLink, parseFileLink } from '../src/chat/e2ee/nke1.js';
import { isVoiceLink, voiceSummary } from '../src/chat/voice-note.js';

const link = fileLink('https://cdn.example/temp/abc/file.bin', { key: 'k_-1', iv: 'i2', name: 'voice-message-1798429290141-2773.m4a', mime: 'audio/mp4' });

test('an encrypted voice message is named as one in previews', () => {
  assert.equal(isVoiceLink(link), true);
  assert.equal(voiceSummary(link), 'Voice message');
});

test('a link whose dots were un-escaped on the way still opens', () => {
  for (const l of [link, decodeURI(link)]) {
    const f = parseFileLink(l);
    assert.deepEqual([f.name, f.mime], ['voice-message-1798429290141-2773.m4a', 'audio/mp4']);
    assert.equal(isVoiceLink(l), true);
  }
});
