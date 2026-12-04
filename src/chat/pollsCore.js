// Polls, the parts that only think (polls.js has the rest)
// an update without my own answers (everyone gets the same one) keeps the ones I have
export const mergePoll = (next, had) => (next ? { ...next, mine: next.mine ?? had?.mine ?? [] } : next);
// whole percents of the people who voted; with one answer each they add up to 100 (the biggest remainders get what rounding lost)
export function percents(poll) {
  const n = poll.voters || 0;
  if (!n) return poll.answers.map(() => 0);
  const exact = poll.answers.map(a => (a.votes / n) * 100), out = exact.map(Math.floor);
  if (poll.multiple) return exact.map(Math.round);
  let left = 100 - out.reduce((x, y) => x + y, 0);
  for (const i of exact.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0]).map(x => x[1])) if (left-- > 0) out[i]++;
  return out;
}
export const isOver = (poll, now = Date.now()) => !!poll.closed_at || (!!poll.ends_at && poll.ends_at <= now);
// "2 hours left"
export function leftText(poll, now = Date.now()) {
  if (isOver(poll, now)) return 'Ended';
  if (!poll.ends_at) return '';
  const m = Math.ceil((poll.ends_at - now) / 60000), say = (n, w) => `${n} ${w}${n === 1 ? '' : 's'} left`;
  return m <= 1 ? 'Less than a minute left' : m < 60 ? say(m, 'minute') : m < 48 * 60 ? say(Math.round(m / 60), 'hour') : say(Math.round(m / 1440), 'day');
}
// what picking an answer makes of mine: one answer moves, the same one again takes it back
export const pick = (poll, id) => { const mine = poll.mine || [], had = mine.includes(id); return poll.multiple ? (had ? mine.filter(x => x !== id) : [...mine, id].sort((a, b) => a - b)) : had ? [] : [id]; };
