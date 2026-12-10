// "Frequently Used" in the slash popup: how often each command was picked, per server, kept on this device only
const KEY = 'vc-cmd-uses';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export function noteCommandUse(sid, key) {
  if (!sid || !key) return;
  try {
    const all = read();
    const here = all[sid] || (all[sid] = {});
    here[key] = { n: (here[key]?.n || 0) + 1, t: Date.now() };
    // keep it small: the 40 most used per server
    const keep = Object.entries(here).sort((a, b) => b[1].n - a[1].n || b[1].t - a[1].t).slice(0, 40);
    all[sid] = Object.fromEntries(keep);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* storage full or off: nothing to remember */ }
}

// the entries used most here (that still exist), most used first, then most recent
export function frequentEntries(sid, entries, n = 5, uses = read()) {
  const here = (sid && uses[sid]) || {};
  return entries.filter(e => here[e.key]).sort((a, b) => here[b.key].n - here[a.key].n || here[b.key].t - here[a.key].t).slice(0, n);
}
