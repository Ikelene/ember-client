// Ember's own slash commands (no bot behind them), like Discord's: they change the message before it goes.
// /shrug [message] -> "message ¯\_(ツ)_/¯"
export const SHRUG = '¯\\_(ツ)_/¯';
const BUILTINS = [
  { name: 'shrug', description: `Adds ${SHRUG} to your message`, apply: rest => (rest ? `${rest} ${SHRUG}` : SHRUG) },
];
const EMBER = { id: 'ember-builtin', username: 'Ember', builtin: true, online: true, system: true };
// rows for the slash picker (Commands.jsx); picking one puts "/name " in the box
export const BUILTIN_ENTRIES = BUILTINS.map(b => ({ key: `builtin/${b.name}`, builtin: true, cmd: { name: b.name }, bot: EMBER, path: [], label: b.name, description: b.description, options: [{ name: 'message', required: false }] }));
// "/shrug hi" being typed: past the name, so the picker steps aside and Enter sends
export const typingBuiltin = text => {
  const m = /^\/([a-z]+)\s/i.exec(String(text || ''));
  return !!m && BUILTINS.some(b => b.name === m[1].toLowerCase());
};
// the text that is sent
export function applyBuiltins(text) {
  const m = /^\/([a-z]+)(?:[ \t]+([\s\S]*))?$/i.exec(String(text ?? ''));
  const b = m && BUILTINS.find(x => x.name === m[1].toLowerCase());
  return b ? b.apply((m[2] || '').trim()) : text;
}
