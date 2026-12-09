import './home.css';

// ── the screenshot: a card that leans toward the mouse, softly (eased every frame, back to flat when the mouse leaves) ──
const shot = document.getElementById('shot');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover) and (pointer: fine)').matches;
if (shot && !calm) {
  const MAX_X = 7, MAX_Y = 9; // degrees
  let want = { x: 0, y: 0, gx: 50, gy: 30, glow: 0 }, now = { ...want }, raf = 0;
  const step = () => {
    let moving = false;
    for (const k of Object.keys(now)) {
      const d = want[k] - now[k];
      now[k] += d * 0.09;
      if (Math.abs(d) > 0.01) moving = true;
    }
    shot.style.setProperty('--rx', `${now.x.toFixed(3)}deg`);
    shot.style.setProperty('--ry', `${now.y.toFixed(3)}deg`);
    shot.style.setProperty('--gx', `${now.gx.toFixed(2)}%`);
    shot.style.setProperty('--gy', `${now.gy.toFixed(2)}%`);
    shot.style.setProperty('--glow', now.glow.toFixed(3));
    raf = moving ? requestAnimationFrame(step) : 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
  // the whole hero leads it (not just the picture), so it moves as soon as the mouse is near
  const area = shot.closest('.eh-hero') || shot;
  area.addEventListener('pointermove', e => {
    const r = shot.getBoundingClientRect();
    const px = Math.min(1, Math.max(-1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
    const py = Math.min(1, Math.max(-1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
    want = { x: -py * MAX_X, y: px * MAX_Y, gx: 50 + px * 40, gy: 50 + py * 40, glow: 1 };
    kick();
  });
  area.addEventListener('pointerleave', () => { want = { x: 0, y: 0, gx: 50, gy: 30, glow: 0 }; kick(); });
}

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
  // the servers, biggest first, each saying which homeserver it lives on
  const all = [...flat].sort((a, b) => (Number(b.c.member_count) || 0) - (Number(a.c.member_count) || 0)).slice(0, 9);
  document.getElementById('net-servers').innerHTML = all.map(({ c, hs }) => {
    const banner = https(c.banner_url), icon = https(c.icon_url);
    const tags = (Array.isArray(c.tags) ? c.tags : []).slice(0, 3);
    return `<a class="eh-srv" href="${esc(joinHref(c))}">
      <span class="eh-srv-banner">${banner ? `<img src="${esc(banner)}" alt="" loading="lazy">` : ''}</span>
      <span class="eh-srv-ico">${icon ? `<img src="${esc(icon)}" alt="" loading="lazy">` : letters(c.name)}</span>
      <span class="eh-srv-body">
        <b>${esc(c.name)}</b>
        ${c.description ? `<span class="eh-srv-desc">${esc(c.description)}</span>` : ''}
        ${tags.length ? `<span class="eh-srv-tags">${tags.map(t => `<i>${esc(t)}</i>`).join('')}</span>` : ''}
        <span class="eh-srv-meta"><span>${ICON.users}${num(c.member_count)}</span><span class="eh-srv-on">on ${esc(hs.domain)}</span></span>
      </span>
    </a>`;
  }).join('');
  net.hidden = false;
}
discovery();
