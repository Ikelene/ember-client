// a server's system bot (ember-server PROTOCOL §14.4, system: true) is listed before every other bot
export const systemFirst = (a, b) => (b?.system ? 1 : 0) - (a?.system ? 1 : 0);
// bots (or { bot } wrappers) in picker order: system bot, then by name
export const sortBots = list => [...list].sort((a, b) => systemFirst(a, b) || String(a.username).localeCompare(String(b.username)));
