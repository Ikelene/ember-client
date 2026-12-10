// an instance bot's custom status line (PROTOCOL §14 "Bot custom status"): its member row's `custom_status`, only while it's online
export const botCustomOf = m => (m?.kind === 'bot' && m.presence === 'online' && typeof m.custom_status === 'string' && m.custom_status.trim() ? m.custom_status : null);
// a chat_presence notice for a bot carries its custom status every time: none in it = cleared
export const withBotNotice = (x, m) => (x.kind === 'bot' ? { ...x, custom_status: m.custom_status || undefined } : x);
