// Polls (ember-server PROTOCOL §6.9): the parts without any UI. The message's text is the question, m.poll the answers.
import { apiFetch } from '../api.js';
import { instOpt, instOf, isInst } from './ids.js';
import { useChat } from './store.js';

export * from './pollsCore.js';

export const POLL_MAX = { answers: 10, answer: 80, question: 300 };
export const DURATIONS = [[60, '1 hour'], [240, '4 hours'], [480, '8 hours'], [1440, '1 day'], [4320, '3 days'], [10080, '1 week'], [20160, '2 weeks'], [0, 'Until I end it']];
export const usePolls = sid => useChat(s => !!sid && isInst(sid) && !!s.instances?.find(i => i.origin === instOf(sid))?.features?.polls);

const at = (m, rest) => [`/chat/messages/${m.id}/poll/${rest}`, instOpt(m.channel)];
export const sendVote = (m, answers) => { const [p, inst] = at(m, 'vote'); return apiFetch(p, { inst, method: 'PUT', body: JSON.stringify({ answers }) }); };
export const endPoll = m => { const [p, inst] = at(m, 'end'); return apiFetch(p, { inst, method: 'POST', body: '{}' }); };
export const loadVoters = m => { const [p, inst] = at(m, 'voters'); return apiFetch(p, { inst }); };
