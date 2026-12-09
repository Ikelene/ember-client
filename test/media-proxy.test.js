import test from 'node:test';
import assert from 'node:assert/strict';
import { viaProxy } from '../src/chat/mediaProxy.js';

test('pictures from these hosts load through Nookara', () => {
  for (const u of ['https://static.klipy.com/a.gif', 'https://mc-heads.net/avatar/x/32', 'https://i.scdn.co/image/abc', 'https://image-cdn-ak.spotifycdn.com/image/abc', 'https://chats.mistium.com/emojis/65']) {
    assert.equal(viaProxy(u), `https://nookara.cc/media-proxy?u=${encodeURIComponent(u)}`);
  }
});
test('everything else is left alone', () => {
  for (const u of ['https://cdn.nookara.cc/a.png', 'https://klipy.com.evil.com/a.gif', 'http://static.klipy.com/a.gif', 'https://nookara.cc/media-proxy?u=x', 'https://nookara.cc/emojis/a-e0123456789', 'https://chats.mistium.com/emojis/65?x=1', 'https://localhost/emojis/1']) assert.equal(viaProxy(u), u);
  assert.equal(viaProxy(null), null);
  assert.equal(viaProxy(undefined), undefined);
});
test('videos / sounds linked from any other site stream through Nookara', () => {
  for (const u of ['https://chat.velocityyy.dev/uploads/2026/12/f0ebedc92852750d68809466.webm', 'https://example.com/a/b.mp4?x=1', 'https://cdn.example.org/song.mp3', 'https://x.example.co/clip.MOV']) {
    assert.equal(viaProxy(u), `https://nookara.cc/media-proxy/stream?u=${encodeURIComponent(u)}`);
  }
  for (const u of ['http://example.com/a.mp4', 'https://example.com:8443/a.mp4', 'https://me@example.com/a.mp4', 'https://cdn.nookara.cc/uploads/videos/a.mp4', 'https://example.com/a.mp4.html', 'https://example.com/a.png']) assert.equal(viaProxy(u), u);
});
test('Tenor and Gifbox GIF videos stream through Nookara, Tenor .gifs load through it', () => {
  for (const u of ['https://media.tenor.com/ADqDtcfn7OsAAAPo/thats-a-bit-much.mp4', 'https://rpc.gifbox.me/media/post/smGy30kWfDtNbJyWRnq8a/mp4']) {
    assert.equal(viaProxy(u), `https://nookara.cc/media-proxy/stream?u=${encodeURIComponent(u)}`);
  }
  const gif = 'https://media1.tenor.com/m/ADqDtcfn7OsAAAAC/thats-a-bit-much.gif';
  assert.equal(viaProxy(gif), `https://nookara.cc/media-proxy?u=${encodeURIComponent(gif)}`);
});
