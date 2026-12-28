import './home.css';

// ── Discovery, live: the homeservers as one network, and the servers on them ──
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const https = v => (/^https:\/\//i.test(String(v || '')) ? String(v) : '');
const num = n => (Number(n) >= 1000 ? `${(Number(n) / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(Number(n) || 0));
const ICON = {
  users: '<svg class="eh-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  check: '<svg class="eh-i" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
  plus: '<svg class="eh-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
};
// an old #/ invite link -> the app's own path (the homepage would send it on anyway)
const joinHref = c => {
  const m = /#\/i\/([^/]+)\/invite\/([A-Za-z0-9_-]{1,64})$/.exec(String(c.invite_url || ''));
  if (m) { try { const h = new URL(decodeURIComponent(m[1])).host; return `/app/${h}/invite/${m[2]}`; } catch { /* below */ } }
  return https(c.invite_url) || '/app';
};
function letters(name) { return esc(String(name || '?').trim().slice(0, 1).toUpperCase()); }

async function discovery() {
  const net = document.getElementById('net');
  if (!net) return;
  let groups;
  try {
    const r = await fetch('/bonfire/directory?group=homeserver&q=&page=1', { headers: { Accept: 'application/json' } });
    if (!r.ok) return;
    const d = await r.json();
    groups = (Array.isArray(d) ? d : d?.groups || []).filter(g => g?.homeserver && Array.isArray(g.communities) && g.communities.length);
  } catch { return; }
  if (!groups.length) return;
  // the network: every listed server, from every homeserver, linked as one (neighbours from different homeservers when it can)
  const flat = groups.flatMap(g => g.communities.map(c => ({ c, hs: g.homeserver })));
  const byHs = groups.map(g => flat.filter(x => x.hs === g.homeserver).sort((a, b) => (Number(b.c.member_count) || 0) - (Number(a.c.member_count) || 0)));
  const woven = [];
  for (let i = 0; byHs.some(l => l[i]); i++) for (const l of byHs) if (l[i]) woven.push(l[i]);
  const node = ({ c, hs }, i) => {
    const icon = https(c.icon_url);
    return `<a class="eh-hub" style="--d:${i * 0.6}s" href="${esc(joinHref(c))}">
      <span class="eh-hub-ico">${icon ? `<img src="${esc(icon)}" alt="" loading="lazy">` : letters(c.name)}</span>
      <span class="eh-hub-txt"><b>${esc(c.name)}</b><em>${esc(hs.domain)}</em><small>${num(c.member_count)} members</small></span>
    </a>`;
  };
  const wire = i => `<div class="eh-wire" aria-hidden="true" style="--d:${i * 0.7}s"><i></i><i></i><i></i></div>`;
  const yours = `<a class="eh-hub eh-hub-yours" href="https://docs.nookara.cc/host/quickstart/"><span class="eh-hub-ico">${ICON.plus}</span>
    <span class="eh-hub-txt"><b>Your server</b><em>any homeserver</em><small>Make one, join the network</small></span></a>`;
  // it drifts sideways forever (two copies, the second one hidden from screen readers); a phone stacks the first copy
  const run = woven.map((x, i) => node(x, i) + wire(i)).join('') + yours + wire(woven.length);
  document.getElementById('net-hubs').innerHTML = `<div class="eh-net-track"><div class="eh-net-run">${run}</div><div class="eh-net-run" aria-hidden="true" inert>${run}</div></div>`;
  net.hidden = false;
}
discovery();
