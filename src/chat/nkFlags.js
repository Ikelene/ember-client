// Warning flags (PROTOCOL §4c.8) on people in Nookara's own DMs. Those DMs come from Nookara, not from a homeserver, so they
// carry no flag: the homeserver that speaks for Nookara accounts (the instance whose domain is Nookara's, chat.nookara.cc)
// is asked for the person's profile, which has the flag as that homeserver shows it to me.
// state.nkFlags: lower-case Nookara username -> { id: "v:N@domain", flag | null, at }
import { useEffect } from 'react';
import { getState, patchState, useChat, lookup, nookaraDomain } from './store.js';
import { hsCall } from './homeApi.js';
import { cleanFlag } from './accountFlags.js';

const FRESH = 5 * 60 * 1000;
const asking = new Map(); // username -> promise
const key = u => String(u || '').toLowerCase();
// the instance that answers for Nookara accounts, when I'm connected to it
const nkInstance = () => { const d = nookaraDomain(); return getState().instances.find(i => i.homeserver?.domain === d && i.status !== 'asleep')?.origin || null; };
const put = (u, entry) => patchState({ nkFlags: { ...(getState().nkFlags || {}), [key(u)]: entry } });

export function loadNookaraFlag(username, { fresh = false } = {}) {
  const k = key(username);
  if (!k || k === 'system') return Promise.resolve(null);
  const have = getState().nkFlags?.[k];
  if (have && !fresh && Date.now() - have.at < FRESH) return Promise.resolve(have.flag);
  if (asking.has(k)) return asking.get(k);
  const origin = nkInstance();
  if (!origin) return Promise.resolve(null);
  const p = (async () => {
    const d = await lookup(username);
    if (d?.id == null) return null;
    const id = `v:${d.id}@${nookaraDomain()}`;
    const r = await hsCall(origin, `/api/v2/social/profile/${encodeURIComponent(id)}`);
    const flag = cleanFlag(r?.profile?.flag);
    put(k, { id, flag, at: Date.now() });
    return flag;
  })().catch(() => null).finally(() => asking.delete(k));
  asking.set(k, p);
  return p;
}
// account_flag_update from that instance about a Nookara account I've looked at: kept current
export function nookaraFlagEvent(account, flag) {
  const all = getState().nkFlags || {};
  const hit = Object.entries(all).find(([, e]) => String(e.id).toLowerCase() === String(account).toLowerCase());
  if (hit) put(hit[0], { ...hit[1], flag: cleanFlag(flag), at: Date.now() });
}
// the flag on a Nookara person (null while unknown or none); asks once it's needed
export function useNookaraFlag(username) {
  const origin = useChat(() => nkInstance());
  useEffect(() => { if (username && origin) loadNookaraFlag(username); }, [username, origin]);
  return useChat(s => (username ? s.nkFlags?.[key(username)]?.flag || null : null));
}
export const nookaraFlagNow = username => getState().nkFlags?.[key(username)]?.flag || null;
