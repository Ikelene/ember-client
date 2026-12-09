// Server tags, the parts with no React (ServerTag.jsx uses them; test/server-tag.test.js tests them)
import { NOOKARA } from './ids.js';
import { isNookara, nookaraId } from '../compat.js';

export const TAG_RE = /^[A-Z0-9]{1,6}$/;
// what a typed tag becomes: capitals, no spaces. -> { tag, ok }
export function typedTag(raw) {
  const tag = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return { tag, ok: !tag || (TAG_RE.test(tag) && /[A-Z]/.test(tag)) };
}
export const okTag = t => !!t && typeof t === 'object' && typeof t.tag === 'string' && TAG_RE.test(t.tag) && typeof t.id === 'string';

// whose tag goes on a name: the person object itself when it carries server_tag (Nookara authors / members, /chat/identities),
// else their live Nookara face (people on Ember servers), else their public profile (DMs). Non-Nookara accounts never have one.
export function tagSource(user, s) {
  if (!user || user.webhook || user.bridge || user.bot) return null;
  if (user.server_tag !== undefined) return okTag(user.server_tag) ? user.server_tag : null;
  if (user.inst && user.inst !== NOOKARA) {
    if (!isNookara(user.kind)) return null;
    const f = s.nookaraFaces?.[String(nookaraId(user))];
    return okTag(f?.server_tag) ? f.server_tag : null;
  }
  const p = user.username ? s.people?.[user.username] : null;
  return okTag(p?.server_tag) ? p.server_tag : null;
}
// the invite code in an invite link Nookara gives (…#/i/<origin>/invite/<code>)
export const inviteCodeOf = url => { const m = /\/invite\/([A-Za-z0-9_-]{1,64})\/?$/.exec(String(url || '')); return m ? m[1] : null; };
