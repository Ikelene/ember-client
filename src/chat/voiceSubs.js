// Keeps what we hear in a call in step with who is in it. One subscribe at a time (two at once would both renegotiate the
// single receive connection), and one that didn't get everything is tried again: Cloudflare refuses a track nothing was sent on
// yet, which is normal for somebody who joined a moment ago. Without that, people already in the call never heard a newcomer.
//   sigOf(people)  what there is to hear, as a string          apply(people) -> true when some tracks were refused
//   onError(e)     anything else that went wrong               REFUSED: every track was refused
export const REFUSED = 'realtime_track_rejected';
export const retryDelay = n => [500, 1000, 1000, 2000, 3000][n] ?? 5000;
export function subscriptions({ sigOf, apply, onError, setTimer = (f, ms) => setTimeout(f, ms), clearTimer = t => clearTimeout(t) }) {
  let gen = 0, serial = Promise.resolve(), people = [], sig = '', rev = 0, done = 0, tries = 0, timer = null;
  const stopTimer = () => { if (timer) clearTimer(timer); timer = null; };
  async function run(g) {
    if (g !== gen || done === rev) return;
    const mine = rev;
    let again = false;
    try { again = await apply(people); } catch (e) {
      if (g !== gen) return;
      if (e?.message !== REFUSED) { onError(e); return; }
      again = true;
    }
    if (g !== gen) return;
    if (!again) { done = mine; tries = 0; return; }
    stopTimer();
    timer = setTimer(() => { timer = null; if (g === gen) enqueue(); }, retryDelay(tries++));
  }
  const enqueue = () => { const g = gen; return (serial = serial.then(() => run(g))); };
  return {
    // rev, not the signature, says what is done: somebody who leaves and comes back while a subscribe is running has the same
    // signature as before, but is a new connection
    queue(list) {
      people = list || [];
      const next = sigOf(people);
      if (next !== sig) { sig = next; rev++; tries = 0; stopTimer(); }
      return enqueue();
    },
    recheck() { rev++; },
    reset() { gen++; stopTimer(); serial = Promise.resolve(); people = []; sig = ''; rev = done = tries = 0; },
  };
}
