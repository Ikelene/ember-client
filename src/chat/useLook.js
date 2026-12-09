// Whose name look (font / gradient / hover animation: nameLook.jsx) goes on a name. The person object itself when it carries one
// (authors and members on Nookara's own servers, /chat/identities), else their live Nookara face (people on Ember servers),
// else their public profile from a lookup (DMs). Accounts that aren't Nookara accounts never get one.
import { useMemo } from 'react';
import { useChat } from './store.js';
import { NOOKARA } from './ids.js';
import { isNookara, nookaraId } from '../compat.js';

export const LOOK_KEYS = ['name_font', 'name_effect', 'color_gradient'];
const has = x => !!x && LOOK_KEYS.some(k => x[k]);
export function lookSource(user, s) {
  if (!user || user.webhook || user.bridge) return null;
  if (has(user)) return user;
  if (user.inst && user.inst !== NOOKARA) {
    if (!isNookara(user.kind)) return null;
    const f = s.nookaraFaces?.[String(nookaraId(user))];
    return has(f) ? f : null;
  }
  const p = user.username ? s.people?.[user.username] : null;
  return has(p) ? p : null;
}
export const useLookSource = user => useChat(s => lookSource(user, s));
// the same, on a server: a server that turned off members' own accent colours (allow_accent) gets no gradient either
export function useNameLook(sid, user) {
  const src = useChat(s => lookSource(user, s));
  const allow = useChat(s => !sid || s.detail?.[sid]?.server?.allow_accent !== false);
  return useMemo(() => (src && !allow && src.color_gradient ? { ...src, color_gradient: null } : src), [src, allow]);
}
