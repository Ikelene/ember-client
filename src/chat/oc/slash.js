// An originChats server's slash commands in Ember's / menu (its slash_list, slash_add, slash_remove and slash_call): what the
// server lists becomes the shape an Ember server's GET /servers/:sid/commands has, and what Ember's / menu sends back becomes a
// slash_call. Commands there are one level only (no subcommands) and typed str, int, float, bool, enum (str + choices) or user.
// A call from Ember is never signed: Ember people are Nookara accounts over there, and a server only asks Rotur accounts to sign.

const STR = 3, INT = 4, BOOL = 5, USER = 6, FLOAT = 10;
const TYPE = { str: STR, enum: STR, int: INT, float: FLOAT, bool: BOOL, user: USER };
const s = v => (typeof v === 'string' ? v : '');
const SEP = '\u0000';

// a command's id in Ember: who registered it and its name (two bots may each have a /help)
export const commandId = c => `oc:${encodeURIComponent(s(c.registeredBy))}${SEP}${encodeURIComponent(s(c.name))}`;
const ownerOf = c => s(c.registeredBy) || 'originChats';

// the list as the server keeps it: one per owner + name, a later one replacing an earlier one
export function dedupe(list) {
  const by = new Map();
  for (const c of Array.isArray(list) ? list : []) if (c && s(c.name)) by.set(`${ownerOf(c)}${SEP}${c.name}`, c);
  return [...by.values()];
}
// slash_remove: names (any owner's) or { name, registeredBy } (that owner's)
export function removeFrom(list, gone) {
  const names = new Set(), exact = new Set();
  for (const g of Array.isArray(gone) ? gone : [gone]) {
    if (typeof g === 'string') names.add(g);
    else if (g && s(g.name)) { const by = s(g.registeredBy || g.registered_by || g.username); if (by) exact.add(`${by}${SEP}${g.name}`); else names.add(g.name); }
  }
  return list.filter(c => !names.has(c.name) && !exact.has(`${ownerOf(c)}${SEP}${c.name}`));
}

// may someone with these roles use it (the server lists only what they may, but the roles can change after)
const allowed = (c, roles) => {
  const white = Array.isArray(c.whitelistRoles) ? c.whitelistRoles : [], black = Array.isArray(c.blacklistRoles) ? c.blacklistRoles : [];
  return !black.some(r => roles.includes(r)) && (!white.length || white.some(r => roles.includes(r)));
};
const optionIn = o => ({
  type: TYPE[o.type] || STR, name: s(o.name), description: s(o.description) || s(o.name), required: o.required !== false,
  ...(Array.isArray(o.choices) && o.choices.length ? { choices: o.choices.map(String).map(v => ({ name: v, value: v })) } : {}),
});

// -> { bots, commands } the way an Ember server answers. botOf(username) -> Ember's view of that account, or null
export function commandsView(list, { roles = ['user'], botOf = () => null } = {}) {
  const bots = new Map(), commands = [];
  for (const c of dedupe(list)) {
    if (!allowed(c, roles)) continue;
    const owner = ownerOf(c);
    if (!bots.has(owner)) {
      const u = botOf(owner);
      bots.set(owner, { online: true, ...(u || { id: `oc-bot:${owner}`, username: owner, display_name: owner, pfp: null, builtin: owner === 'originChats' }), bot: true });
    }
    commands.push({ id: commandId(c), bot: bots.get(owner).id, type: 1, name: s(c.name), description: s(c.description), options: (Array.isArray(c.options) ? c.options : []).filter(o => s(o?.name)).map(optionIn), guild: true, ephemeral: !!c.ephemeral });
  }
  return { bots: [...bots.values()], commands };
}

// Ember's / menu values -> slash_call's args. A person comes as their Ember id: nameOf(id) is their username there
export function callFor(list, id, values, { nameOf = v => v } = {}) {
  const c = dedupe(list).find(x => commandId(x) === id);
  if (!c) return null;
  const args = {};
  for (const o of Array.isArray(c.options) ? c.options : []) {
    const v = values?.[o.name];
    if (v === undefined || v === null || v === '') continue;
    if (o.type === 'int') args[o.name] = Math.trunc(Number(v));
    else if (o.type === 'float') args[o.name] = Number(v);
    else if (o.type === 'bool') args[o.name] = v === true || v === 'true';
    else if (o.type === 'user') args[o.name] = nameOf(String(v)) || String(v);
    else args[o.name] = String(v);
  }
  return { command: s(c.name), ...(s(c.registeredBy) ? { username: c.registeredBy } : {}), args };
}

// who ran what, on a bot's answer: interaction { command, username, user_id } -> Ember's { name, user }
export function interactionIn(i, person) {
  if (!i || typeof i !== 'object' || !s(i.command)) return undefined;
  const user = person(s(i.user_id) || null, s(i.username) || null);
  return user ? { type: 2, name: i.command, user } : undefined;
}
