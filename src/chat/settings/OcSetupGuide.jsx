// Federation > originChats on a homeserver that has no address for its servers yet: how to give them one (PROTOCOL §21, "Self-hosting").
// Their app knows one server for each address, so every server needs a name of its own: one wildcard DNS record, a certificate for
// each name, and a proxy that sends them all to the homeserver. Two ways: Cloudflare's proxy in front, or any other DNS with the
// Caddy in ember-server's docker-compose.yml. The pictures are drawings of the screens, not screenshots.
import { useState } from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { toast } from '../store.js';
import './oc-setup.css';

const GUIDE = 'https://docs.nookara.cc/host/originchats/';
const UPDATE = 'https://docs.nookara.cc/host/updating/';
const DOCS = 'https://docs.nookara.cc/guides/originchats/#on-a-homeserver-of-your-own';

// chat.example.org -> example.org (a name with only two parts, or an address, stays an example)
export function baseDomainOf(origin) {
  let h = '';
  try { h = new URL(origin).hostname.toLowerCase(); } catch { /* not an address */ }
  if (!h || h === 'localhost' || /^[\d.]+$/.test(h) || h.includes(':') || !h.includes('.')) return 'example.org';
  const parts = h.split('.');
  return parts.length > 2 ? parts.slice(1).join('.') : h;
}
export const suggestedHost = origin => `oc-{slug}.${baseDomainOf(origin)}`;

function CopyBlock({ text }) {
  const copy = () => navigator.clipboard?.writeText(text).then(() => toast('Copied'), () => toast("Couldn't copy that"));
  return (
    <div className="ocg-code">
      <pre>{text}</pre>
      <button type="button" className="btn btn-surface btn-sm" onClick={copy}><Copy size={13} /> Copy</button>
    </div>
  );
}

// ---------- the drawings ----------
// a field: label above, a box, its text; `hot` outlines it in the accent colour with a number
function Field({ x, y, w, label, value, hot, mono, n, caret }) {
  return (
    <g>
      <text x={x} y={y - 8} className="ocg-f-label">{label}</text>
      <rect x={x} y={y} width={w} height={30} className={hot ? 'ocg-f-box hot' : 'ocg-f-box'} />
      <text x={x + 10} y={y + 20} className={`ocg-f-val${mono ? ' mono' : ''}${hot ? ' hot' : ''}`}>{value}</text>
      {caret && <path d={`M${x + w - 18} ${y + 12} l5 6 l5 -6`} className="ocg-f-line" />}
      {n && <Badge x={x + w - 2} y={y - 2} n={n} />}
    </g>
  );
}
const Badge = ({ x, y, n }) => (
  <g><rect x={x - 9} y={y - 9} width={18} height={18} className="ocg-f-badge" /><text x={x} y={y + 4} textAnchor="middle" className="ocg-f-badge-t">{n}</text></g>
);
// a page of a dashboard: its title bar with where you are
function Frame({ h, path, children }) {
  return (
    <svg viewBox={`0 0 600 ${h}`} className="ocg-fig" role="img" aria-label={path}>
      <rect x="0.5" y="0.5" width="599" height={h - 1} className="ocg-f-panel" />
      <rect x="0.5" y="0.5" width="599" height="34" className="ocg-f-bar" />
      <rect x="14" y="13" width="9" height="9" className="ocg-f-dot" /><rect x="28" y="13" width="9" height="9" className="ocg-f-dot" /><rect x="42" y="13" width="9" height="9" className="ocg-f-dot" />
      <text x="66" y="22" className="ocg-f-path">{path}</text>
      {children}
    </svg>
  );
}
// Cloudflare's little cloud, lit when the record is proxied
const Cloud = ({ x, y, on }) => (
  <path className={on ? 'ocg-f-cloud on' : 'ocg-f-cloud'} transform={`translate(${x} ${y})`}
    d="M6 16 h20 a5 5 0 0 0 0 -10 a7 7 0 0 0 -13 -2 a5 5 0 0 0 -7 6 a3 3 0 0 0 0 6 z" />
);

// DNS > Records > Add record: A, *, the IP, proxied
export function CloudflareDnsFigure({ base, record = 'A' }) {
  return (
    <Frame h={170} path={`${base}  ›  DNS  ›  Records  ›  Add record`}>
      <Field x={20} y={74} w={84} label="Type" value={record} caret n={1} hot />
      <Field x={116} y={74} w={110} label="Name (required)" value="*" mono hot n={2} />
      <Field x={238} y={74} w={170} label={record === 'A' ? 'IPv4 address (required)' : 'Target (required)'} value={record === 'A' ? "your server's IP" : '<id>.cfargotunnel.com'} mono hot n={3} />
      <text x={420} y={66} className="ocg-f-label">Proxy status</text>
      <rect x={420} y={80} width={34} height={18} className="ocg-f-toggle on" /><rect x={438} y={82} width={14} height={14} className="ocg-f-knob" />
      <Cloud x={460} y={76} on />
      <text x={494} y={94} className="ocg-f-val hot">Proxied</text>
      <Badge x={548} y={72} n={4} />
      <text x={20} y={140} className="ocg-f-note">{`Makes every name like oc-s0123456789.${base} lead to your homeserver.`}</text>
      <rect x={498} y={124} width={82} height={28} className="ocg-f-btn" /><text x={539} y={143} textAnchor="middle" className="ocg-f-btn-t">Save</text>
    </Frame>
  );
}

// SSL/TLS > Overview: Full
export function CloudflareSslFigure({ base }) {
  const modes = [['Off (not secure)', 'No encryption'], ['Flexible', 'Only between people and Cloudflare'], ['Full', 'Encrypted to your server, any certificate'], ['Full (strict)', 'Needs a certificate a public authority made']];
  return (
    <Frame h={214} path={`${base}  ›  SSL/TLS  ›  Overview  ›  Configure`}>
      <text x={20} y={60} className="ocg-f-label">Encryption mode</text>
      {modes.map(([name, sub], i) => {
        const y = 74 + i * 34, on = name === 'Full';
        return (
          <g key={name}>
            {on && <rect x={14} y={y - 4} width={572} height={32} className="ocg-f-hl" />}
            <circle cx={30} cy={y + 12} r={7} className={on ? 'ocg-f-radio on' : 'ocg-f-radio'} />
            {on && <circle cx={30} cy={y + 12} r={3.5} className="ocg-f-radio-dot" />}
            <text x={46} y={y + 16} className={on ? 'ocg-f-val hot' : 'ocg-f-val'}>{name}</text>
            <text x={170} y={y + 16} className="ocg-f-note">{sub}</text>
          </g>
        );
      })}
    </Frame>
  );
}

// any other DNS: one wildcard row
export function OtherDnsFigure({ base }) {
  return (
    <Frame h={140} path={`your DNS provider  ›  ${base}  ›  Records`}>
      <Field x={20} y={74} w={84} label="Type" value="A" hot />
      <Field x={116} y={74} w={150} label="Name / Host" value="*" mono hot />
      <Field x={278} y={74} w={200} label="Value / Points to" value="your server's IP" mono hot />
      <Field x={490} y={74} w={90} label="TTL" value="Auto" />
      <text x={20} y={126} className="ocg-f-note">Add an AAAA record for * too if your server has an IPv6 address.</text>
    </Frame>
  );
}

// ---------- the steps ----------
const compose = ({ origin, base, host, internal }) => {
  let domain = 'chat.example.org';
  try { domain = new URL(origin).hostname; } catch { /* keep the example */ }
  return `# .env, next to docker-compose.yml:
EMBER_PUBLIC_URL=https://${domain}
EMBER_TRUST_PROXY=1
EMBER_ORIGINCHATS_HOST=${host || `oc-{slug}.${base}`}
EMBER_DOMAIN=${domain}${internal ? '\nEMBER_CADDY_ISSUER=internal' : ''}

# then, in that folder:
docker compose pull
docker compose --profile caddy up -d`;
};

function Step({ n, title, children }) {
  return (
    <li className="ocg-step">
      <span className="ocg-n">{n}</span>
      <div className="ocg-step-body"><b>{title}</b>{children}</div>
    </li>
  );
}

export function OcSetupGuide({ hs, enabled, hostEnv, onUse }) {
  const [way, setWay] = useState('cloudflare');
  const [tunnel, setTunnel] = useState(false);
  const base = baseDomainOf(hs.origin), host = suggestedHost(hs.origin);
  const cf = way === 'cloudflare';
  let n = 0;
  return (
    <div className="ocg">
      <p className="ocg-lead">
        The originChats app knows one server for each address, so every server here needs a name of its own, like <code>oc-s0123456789.{base}</code>.
        That takes one wildcard DNS record and something that answers for all of those names. About ten minutes. <a href={GUIDE} target="_blank" rel="noreferrer">The full guide <ExternalLink size={11} /></a>
      </p>
      <div className="vc-in-seg ocg-ways" role="tablist" aria-label="Where your DNS is">
        <button type="button" role="tab" aria-selected={cf} className={cf ? 'on' : ''} onClick={() => setWay('cloudflare')}>My domain is on Cloudflare</button>
        <button type="button" role="tab" aria-selected={!cf} className={!cf ? 'on' : ''} onClick={() => setWay('other')}>Any other DNS</button>
      </div>
      <ol className="ocg-steps">
        {!enabled && <Step n={++n} title="Turn on “Let the originChats app in” above">The address field shows up once it's on.</Step>}
        {cf ? (
          <>
            <Step n={++n} title="Add a wildcard DNS record">
              <p>In Cloudflare, open <b>{base}</b>, then <b>DNS › Records › Add record</b>.</p>
              <label className="ocg-check"><input type="checkbox" checked={tunnel} onChange={e => setTunnel(e.target.checked)} /> My homeserver is on a Cloudflare Tunnel</label>
              <CloudflareDnsFigure base={base} record={tunnel ? 'CNAME' : 'A'} />
              <ul className="ocg-marks">
                <li><span>1</span><div>Type <code>{tunnel ? 'CNAME' : 'A'}</code>{!tunnel && <> (and <code>AAAA</code> as well if your server has IPv6)</>}</div></li>
                <li><span>2</span><div>Name <code>*</code>. That's every name under {base} that has no record of its own, so your other records keep working.</div></li>
                <li><span>3</span><div>{tunnel ? <>Target: your tunnel's address, <code>&lt;tunnel id&gt;.cfargotunnel.com</code> (the same one your homeserver's own record points to).</> : <>Your server's public IP, the same one your homeserver's own record has.</>}</div></li>
                <li><span>4</span><div>Proxy status <b>Proxied</b> (orange cloud). Then Cloudflare's free certificate covers every one of those names.</div></li>
              </ul>
            </Step>
            {tunnel ? (
              <Step n={++n} title="Send those names through the tunnel">
                <p>In <b>Zero Trust › Networks › Tunnels</b>, edit your tunnel and add a <b>public hostname</b>: subdomain <code>*</code>, domain <code>{base}</code>, service <code>http://localhost:4100</code> (or wherever Ember listens, like <code>http://ember:4100</code>). With a config file, the same thing is an ingress rule above the last one:</p>
                <CopyBlock text={`  - hostname: "*.${base}"\n    service: http://localhost:4100`} />
                <p className="vc-hint">The tunnel handles the certificates, so you don't need Caddy or the SSL/TLS step.</p>
              </Step>
            ) : (
              <>
                <Step n={++n} title="Set SSL/TLS to Full">
                  <p>In <b>SSL/TLS › Overview</b>, set the encryption mode to <b>Full</b>. Cloudflare shows people its own certificate and still talks to your server encrypted. <b>Full (strict)</b> works too if your server has a real certificate for those names.</p>
                  <CloudflareSslFigure base={base} />
                </Step>
                <Step n={++n} title="Let your server answer for those names">
                  <p>ember-server's <code>docker-compose.yml</code> comes with an optional Caddy that does it. Put these in your <code>.env</code>, then start it:</p>
                  <CopyBlock text={compose({ origin: hs.origin, base, host, internal: true })} />
                  <p className="vc-hint">An older setup with the settings written in <code>docker-compose.yml</code>? Move them to <code>.env</code> first, see <a href={UPDATE} target="_blank" rel="noreferrer">updating <ExternalLink size={11} /></a>. Already have nginx, Apache or Traefik? Send every <code>oc-*.{base}</code> name to Ember with its own <code>Host</code> header and WebSockets on. <a href={DOCS} target="_blank" rel="noreferrer">Examples <ExternalLink size={11} /></a></p>
                </Step>
              </>
            )}
          </>
        ) : (
          <>
            <Step n={++n} title="Add a wildcard DNS record">
              <p>Wherever your domain's DNS is, add one record for <code>*</code>:</p>
              <OtherDnsFigure base={base} />
            </Step>
            <Step n={++n} title="Let your server answer for those names">
              <p>ember-server's <code>docker-compose.yml</code> comes with an optional Caddy. It gets a free certificate for each server's name the first time it's opened, and only for names Ember says are its servers. Ports 80 and 443 have to reach it. Put these in your <code>.env</code>:</p>
              <CopyBlock text={compose({ origin: hs.origin, base, host, internal: false })} />
              <p className="vc-hint">Have your own proxy? It needs a wildcard certificate for <code>*.{base}</code>, and sends those names to Ember with their own <code>Host</code> header and WebSockets on. <a href={DOCS} target="_blank" rel="noreferrer">Examples <ExternalLink size={11} /></a></p>
            </Step>
          </>
        )}
        <Step n={++n} title={hostEnv ? 'Restart the homeserver' : 'Save the address here, then Check'}>
          {hostEnv
            ? <p><code>EMBER_ORIGINCHATS_HOST</code> sets the address on this homeserver. After the restart, press <b>Check</b> above.</p>
            : <p>The address is <code>{host}</code>. <code>{'{slug}'}</code> becomes each server's id. {enabled && <button type="button" className="btn btn-surface btn-sm ocg-use" onClick={() => onUse(host)}>Use this</button>}</p>}
          {cf && <p className="vc-hint">Keep it one level under {base} (<code>oc-{'{slug}'}.{base}</code>, not <code>{'{slug}'}.oc.{base}</code>): Cloudflare's free certificate only covers one level.</p>}
        </Step>
      </ol>
    </div>
  );
}

// what Check found, in words
export function checkText(r) {
  if (!r) return null;
  const a = r.address ? <code>{r.address}</code> : 'the address';
  switch (r.code) {
    case 'ok': return { ok: true, text: <>Working. The originChats app can reach {r.server ? <b>{r.server}</b> : 'your servers'} at {a}.</> };
    case 'off': return { text: 'Turn on “Let the originChats app in” first.' };
    case 'no_server': return { text: "No server here lets people from rotur.dev in right now, so there's nothing to check. A server's Joining settings decide that." };
    case 'no_host': return { text: <>No address yet, so servers use {a}. The originChats app can't use invite links or emojis with that. Follow the steps below.</> };
    case 'dns': return { text: <>{a} doesn't lead anywhere yet ({r.detail || 'no DNS record'}). Add the wildcard <code>*</code> record. New records can take a few minutes.</> };
    case 'tls': return { text: <>{a} answers, but without a certificate that works ({r.detail}). On Cloudflare: the record has to be Proxied. Otherwise: is Caddy running, and do ports 80 and 443 reach it?</> };
    case 'connect': return { text: <>Nothing answered at {a} ({r.detail}). Check that ports 80 and 443 reach your server. Some routers can't reach their own address from inside: open <a href={`https://${r.address}/info`} target="_blank" rel="noreferrer">{r.address}/info</a> on your phone. If it shows the server's name, it works.</> };
    case 'cloudflare': return { text: <>Cloudflare can't reach or trust your server (error {r.status}). Set SSL/TLS to Full and check that Caddy, or your tunnel, is running.</> };
    case 'proxy': return { text: <>Something answered at {a}{r.status ? ` (HTTP ${r.status})` : ''}, but it wasn't this homeserver. Your proxy has to send those names to Ember with their own <code>Host</code> header.</> };
    default: return { text: `The check didn't work (${r.code || 'unknown'}).` };
  }
}
