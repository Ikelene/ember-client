// Warning flags on accounts (ember-server PROTOCOL §4c.8): homeserver admins mark an account as a likely spammer, scammer or
// impersonator (or a label of their own). The server puts `flag` on profiles, DM members, friend lists and member lists, and
// says `account_flag_update` when one changes. Pure helpers (no imports), so the node tests can load them.

export const FLAG_TYPES = [
  { id: 'spam', label: 'Spam', hint: 'Sends unwanted messages or links.' },
  { id: 'scam', label: 'Potential scammer', hint: 'Tries to get money, gift cards, passwords or personal details.' },
  { id: 'impersonation', label: 'Impersonating someone', hint: 'Pretends to be staff or someone else.' },
  { id: 'custom', label: 'Something else', hint: 'Type your own label.' },
];
export const MAX_LABEL = 40, MAX_REASON = 300;

const str = v => String(v ?? '');
const sameId = (a, b) => !!a && !!b && str(a).toLowerCase() === str(b).toLowerCase();
// a flag as the server sent it, or null
export function cleanFlag(f) {
  if (!f || typeof f !== 'object' || !f.type) return null;
  return { ...f, label: str(f.label).trim() || 'Flagged', reason: str(f.reason).trim() };
}
export const flagTitle = f => (f ? cleanFlag(f).label : '');
// "Flagged by b.example" (people never see which admin)
export const flagSourceText = f => (f?.domain ? `Flagged by the moderators of ${f.domain}` : 'Flagged by moderators');
export const WARNING_TEXT = "This account may be a spammer or scammer. Verify everything they tell you, or don't talk to them at all.";

// the people of a DM (cleanDm's `others`) who have a flag
export const flaggedOthers = dm => (dm?.others || []).filter(o => cleanFlag(o?.flag));
// a banner dismissed for this DM stays dismissed until a flag in it changes (a new or different flag shows it again)
export const dismissKey = (dmId, flagged) => `ember.flagWarn.${dmId}|${flagged.map(o => `${o.id}:${o.flag.type}:${o.flag.set_at || ''}`).sort().join(',')}`;

// an account_flag_update frame applied to anything that lists people: returns the same list when nothing changed
function patchPeople(list, account, flag) {
  if (!Array.isArray(list)) return list;
  let changed = false;
  const out = list.map(p => {
    if (!p || !(sameId(p.id, account) || sameId(p.account, account))) return p;
    changed = true;
    if (flag) return { ...p, flag };
    const { flag: _, ...rest } = p;
    return rest;
  });
  return changed ? out : list;
}
// the social state (friends, requests, DMs) with an account's flag changed (flag null = removed)
export function applyFlagUpdate(s, account, flag) {
  if (!s || !account) return s;
  const f = cleanFlag(flag);
  const next = { ...s };
  let changed = false;
  for (const k of ['friends', 'incoming', 'outgoing', 'blocked']) { const v = patchPeople(s[k], account, f); if (v !== s[k]) { next[k] = v; changed = true; } }
  if (Array.isArray(s.dms)) {
    let any = false;
    const dms = s.dms.map(dm => {
      const members = patchPeople(dm.members, account, f), others = patchPeople(dm.others, account, f);
      if (members === dm.members && others === dm.others) return dm;
      any = true;
      return { ...dm, members, others };
    });
    if (any) { next.dms = dms; changed = true; }
  }
  return changed ? next : s;
}
// member rows (a server's member list) with the flag changed; rows name the account by `account` (DM servers) or by
// their id on their instance (`l:5`) plus the instance's domain
export function applyFlagToMembers(rows, account, flag, domain) {
  if (!Array.isArray(rows)) return rows;
  const f = cleanFlag(flag);
  let changed = false;
  const out = rows.map(m => {
    const id = m?.account || (str(m?.id).includes('@') ? m.id : domain ? `${m?.id}@${domain}` : null);
    if (!sameId(id, account)) return m;
    changed = true;
    if (f) return { ...m, flag: f };
    const { flag: _, ...rest } = m;
    return rest;
  });
  return changed ? out : rows;
}
