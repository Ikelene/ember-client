// Copying a picture / video / sound out of a message into Saved Media. Pure, no imports but the link patterns (the node tests load it).
// Nookara copies its own files itself (POST /chat/media/save). Everything else is read here and uploaded to the account: a file on an
// Ember server lives on that server, and an encrypted DM's file only exists opened on this device (a blob: address).
import { SAVEABLE } from './uploadLinks.js';

const KLIPY = /^https:\/\/([a-z0-9-]+\.)*klipy\.com\//i;
export const isKlipy = url => KLIPY.test(String(url || ''));
export const isOpened = url => /^blob:/i.test(String(url || '')); // an encrypted file, opened on this device

// can it be copied for sure? origins: the Ember servers I'm on (they let the client read their /uploads/). Another site may refuse.
export function copiable(url, origins = []) {
  const u = String(url || '');
  if (isOpened(u) || isKlipy(u) || SAVEABLE.test(u)) return true;
  try { const x = new URL(u); return x.pathname.startsWith('/uploads/') && [...origins].includes(x.origin); } catch { return false; }
}

// what the bytes are (a server's Content-Type can be missing or wrong, and Nookara files a mislabelled one under plain files).
// declared: what it says it is, which settles video or sound for the containers that hold either. -> a type Nookara keeps as media, or null
export function mediaMime(head, declared = '') {
  const b = head instanceof Uint8Array ? head : new Uint8Array(head);
  const s = (from, to) => String.fromCharCode(...b.subarray(from, to));
  const said = String(declared).split(';')[0].trim().toLowerCase(), sound = said.startsWith('audio/');
  if (s(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (/^GIF8[79]a$/.test(s(0, 6))) return 'image/gif';
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') return 'image/webp';
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WAVE') return 'audio/wav';
  if (s(4, 8) === 'ftyp') {
    const brand = s(8, 12);
    if (/^(avif|avis|heic|heix|mif1|msf1)$/.test(brand)) return null;
    return brand === 'qt  ' ? 'video/quicktime' : sound || /^M4[AB] $/.test(brand) ? 'audio/mp4' : 'video/mp4';
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return sound ? 'audio/webm' : 'video/webm';
  if (s(0, 4) === 'OggS') return 'audio/ogg';
  if (s(0, 4) === 'fLaC') return 'audio/flac';
  if (s(0, 3) === 'ID3') return 'audio/mpeg';
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'audio/aac';
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return 'audio/mpeg';
  return null;
}

export const copyName = (url, name) => {
  if (name) return name;
  if (isOpened(url)) return 'saved';
  try { return decodeURIComponent(new URL(url).pathname.split('/').pop()) || 'saved'; } catch { return 'saved'; }
};

// url -> a File to upload. Rejects cant_fetch (the site won't let it be read), cant_save_that (not media), file_too_large
export async function readMedia(url, name, maxBytes, get = fetch) {
  const r = await get(url, isOpened(url) ? undefined : { mode: 'cors', credentials: 'omit' }).catch(() => null);
  if (!r?.ok) throw new Error('cant_fetch');
  if (Number(r.headers.get('content-length')) > maxBytes) { r.body?.cancel?.().catch(() => {}); throw new Error('file_too_large'); }
  const blob = await r.blob().catch(() => { throw new Error('cant_fetch'); });
  if (blob.size > maxBytes) throw new Error('file_too_large');
  const type = mediaMime(new Uint8Array(await blob.slice(0, 16).arrayBuffer()), blob.type || r.headers.get('content-type') || '');
  if (!type) throw new Error('cant_save_that');
  return new File([blob], copyName(url, name), { type });
}
