// Homeserver admins setting and clearing warning flags on accounts (ember-server PROTOCOL §4c.8), and the menu items for it.
import { ShieldAlert, ShieldOff } from 'lucide-react';
import { getState, ask, toast, accountFlagEvent } from './store.js';
import { hsCall } from './homeApi.js';
import { FLAG_TYPES, MAX_LABEL, MAX_REASON, flagTitle, flaggedOthers, dismissKey, WARNING_TEXT } from './accountFlags.js';
import { accountName } from './social.js';
import { instOf } from './ids.js';
import { nookaraFlagEvent, nookaraFlagNow } from './nkFlags.js';

const instByOrigin = origin => getState().instances.find(i => i.origin === origin);
// the full stable id of a person as a server or DM lists them (l:5 or v:12 on an instance -> l:5@its.domain), or null for
// accounts no homeserver answers for (bots, people on Nookara's own servers)
export function accountIdOf(who) {
  if (!who || who.bot) return null;
  if (who.account) return String(who.account);
  if (who.id == null) return null;
  const id = String(who.id);
  if (id.includes('@')) return id;
  if (!who.inst) return null;
  let host = ''; try { host = new URL(who.inst).host; } catch { /* odd */ }
  const domain = instByOrigin(who.inst)?.homeserver?.domain || host;
  return domain ? `${id}@${domain}` : null;
}
// where I may flag this person: the homeserver they were listed by when I'm one of its admins, else my own homeserver when I'm
// one of its admins. -> origin | null
export function flagOriginFor(who) {
  const st = getState();
  if (who?.inst && instByOrigin(who.inst)?.isAdmin) return who.inst;
  const home = st.home?.origin;
  return home && instByOrigin(home)?.isAdmin ? home : null;
}
const ERRORS = {
  cannot_flag_yourself: "You can't flag your own account.", cannot_flag_admin: "Admins of this homeserver can't be flagged.", user_not_found: "Couldn't find that account.",
  label_required: 'Type a label for the flag.', invalid_flag_type: 'Pick a kind of flag.', not_flagged: "That account isn't flagged any more.", not_allowed: 'Only the homeserver admins can do that.',
};
const errText = e => ERRORS[e?.error || e?.message] || "That didn't work - try again in a bit.";
const domainOf = origin => instByOrigin(origin)?.homeserver?.domain || (() => { try { return new URL(origin).host; } catch { return origin; } })();

// ask for the kind of flag, a reason and (for "Something else") a label; then set it. -> true when it was set
export async function editAccountFlag(who, name) {
  const origin = flagOriginFor(who), account = accountIdOf(who);
  if (!origin || !account) return false;
  const current = who.flag?.own ? who.flag : null;
  const a = await ask({
    title: current ? `Change the flag on ${name}` : `Flag ${name}`,
    text: `Everyone on ${domainOf(origin)} who looks at this account or talks to it in a DM gets a warning. They see the kind of flag and the reason, not who set it.`,
    choices: FLAG_TYPES.map(t => ({ id: t.id, label: t.label, hint: t.hint })),
    input: { placeholder: 'Reason people will see (optional)', value: current?.reason || '', optional: true, max: MAX_REASON, multiline: true },
    confirm: current ? 'Save flag' : 'Flag account', danger: true,
  });
  if (!a || !a.choice) return false;
  let label;
  if (a.choice === 'custom') {
    label = await ask({ title: 'Label for the flag', text: 'A few words people see on the badge and the warning, like "Fake giveaways".', input: { placeholder: 'Label', value: current?.type === 'custom' ? current.label : '', max: MAX_LABEL }, confirm: 'Flag account', danger: true });
    if (typeof label !== 'string' || !label.trim()) return false;
  }
  try {
    const d = await hsCall(origin, `/api/v2/homeserver/flags/${encodeURIComponent(account)}`, { method: 'PUT', body: { type: a.choice, ...(label ? { label: label.trim() } : {}), reason: String(a.text || '').trim() } });
    toast(`${name} is flagged as ${flagTitle(d.flag)}.`, true);
    accountFlagEvent(origin, { account, flag: d.flag ? { ...d.flag, source: 'homeserver', domain: domainOf(origin), own: true } : null }); // (the gateway says it too)
    nookaraFlagEvent(account, d.flag ? { ...d.flag, source: 'home', domain: domainOf(origin), own: true } : null);
    return true;
  } catch (e) { toast(errText(e)); return false; }
}
export async function removeAccountFlag(who, name) {
  const origin = flagOriginFor(who), account = accountIdOf(who);
  if (!origin || !account) return false;
  if (!(await ask({ title: `Remove the flag on ${name}?`, text: 'People will stop seeing the warning about this account.', confirm: 'Remove flag' }))) return false;
  try {
    await hsCall(origin, `/api/v2/homeserver/flags/${encodeURIComponent(account)}`, { method: 'DELETE' });
    toast(`The flag on ${name} is removed.`, true);
    accountFlagEvent(origin, { account, flag: null }); nookaraFlagEvent(account, null);
    return true;
  } catch (e) { toast(errText(e)); return false; }
}
// a server member row as the flag helpers want it: which instance listed them (the rows themselves don't say)
export const memberWho = (sid, m) => (m && !m.inst ? { ...m, inst: instOf(sid) } : m);
// context-menu items for a person (admins only): Flag account... / Change flag... + Remove flag
export function flagMenuItems(who, name) {
  if (!who || !accountIdOf(who) || !flagOriginFor(who)) return [];
  const st = getState();
  if (st.me && (who.username === st.me.username || accountIdOf(who) === st.home?.id)) return [];
  const own = !!who.flag?.own;
  return [
    { label: own ? 'Change warning flag...' : 'Flag account...', icon: ShieldAlert, danger: !own, onClick: () => editAccountFlag(who, name) },
    own && { label: 'Remove warning flag', icon: ShieldOff, onClick: () => removeAccountFlag(who, name) },
  ];
}

// before the first message I send in a DM with a flagged account (since it was flagged): are you sure? -> true to send.
// view: a homeserver DM ({ dm }) or one of Nookara's own ({ kind: 'dm', username }, its flag from nkFlags.js)
function flaggedIn(view) {
  if (view?.dm) { const dm = getState().social.dms.find(x => x.id === view.dm); return { id: view.dm, flagged: dm ? flaggedOthers(dm) : [] }; }
  if (view?.kind === 'dm' && view.username) { const f = nookaraFlagNow(view.username); return { id: `nk:${String(view.username).toLowerCase()}`, flagged: f ? [{ id: view.username, display_name: view.username, flag: f }] : [] }; }
  return { id: '', flagged: [] };
}
const sentKey = (id, flagged) => dismissKey(id, flagged).replace('ember.flagWarn.', 'ember.flagSend.');
export function needsFlagConfirm(view) {
  const { id, flagged } = flaggedIn(view);
  if (!flagged.length) return false;
  try { return localStorage.getItem(sentKey(id, flagged)) !== '1'; } catch { return true; }
}
export async function confirmFlaggedSend(view) {
  const st = getState(), { id, flagged } = flaggedIn(view);
  if (!flagged.length) return true;
  const domain = st.home?.domain || st.nkHome?.domain || '';
  const one = flagged.length === 1 ? flagged[0] : null;
  const ok = await ask({
    title: one ? `${accountName(one, domain)} is flagged: ${flagTitle(one.flag)}` : 'There are flagged accounts in this group',
    text: `${WARNING_TEXT} Never send money, gift cards, passwords or codes.${one?.flag?.reason ? `

Reason: ${one.flag.reason}` : ''}`,
    confirm: 'Send anyway', cancel: "Don't send", danger: true,
  });
  if (ok) { try { localStorage.setItem(sentKey(id, flagged), '1'); } catch { /* asked again next time */ } }
  return !!ok;
}
