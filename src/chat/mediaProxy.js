// Pictures from Klipy, Spotify and mc-heads.net, and originChats emojis, load through Nookara, so those companies never see someone's IP address.
// Only for what's shown on screen: a message keeps the original link, because signatures cover it (signing-payload.js).
import { NOOKARA_ORIGIN } from './hosts.js';
import { OUT_VID, OUT_AUD } from './uploadLinks.js';

// Klipy / Tenor / Gifbox GIF videos (Gifbox's end in /mp4, not .mp4): streamed the same
const GIF_VID = /^https:\/\/(?:static\.klipy\.com\/[\w/.-]{1,400}\.mp4|rpc\.gifbox\.me\/media\/post\/[\w-]{1,40}\/(?:mp4|webm)|media\d?\.tenor\.com\/(?:m\/)?[\w-]{1,40}\/[\w.-]{1,200}\.(?:mp4|webm))$/i;
const PROXIED = /^https:\/\/(?:[a-z0-9-]+\.)*(?:klipy\.com|tenor\.com|gifbox\.me|mc-heads\.net|scdn\.co|spotifycdn\.com)(?:\/|$)/i;
// an originChats emoji: any server's /emojis/<id> (not ours, those are Nookara's already)
const OC_EMOJI = /^https:\/\/(?!(?:[a-z0-9-]+\.)*nookara\.cc\/)(?:[a-z0-9-]+\.)+[a-z]{2,}\/emojis\/[A-Za-z0-9_-]{1,64}$/i;
export const viaProxy = url => (GIF_VID.test(String(url || '')) ? `${NOOKARA_ORIGIN}/media-proxy/stream?u=${encodeURIComponent(url)}` // (before the picture hosts: Tenor's videos are on tenor.com too)
  : PROXIED.test(String(url || '')) || OC_EMOJI.test(String(url || '')) ? `${NOOKARA_ORIGIN}/media-proxy?u=${encodeURIComponent(url)}`
  : OUT_VID.test(String(url || '')) || OUT_AUD.test(String(url || '')) ? `${NOOKARA_ORIGIN}/media-proxy/stream?u=${encodeURIComponent(url)}` // a video / sound from any other site, streamed
  : url);
