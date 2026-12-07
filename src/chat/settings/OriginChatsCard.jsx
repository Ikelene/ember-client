// Federation > originChats (PROTOCOL §21): people of originChats join the servers here from their own app, with their Rotur account.
// Saved on its own, at once: it isn't part of what the unsaved bar on that page saves. An older homeserver doesn't have it.
// Without an address for each server it shows how to make one (OcSetupGuide.jsx); Check asks the homeserver to try it like their app would.
import { useEffect, useState } from 'react';
import { CircleCheck, TriangleAlert, ChevronDown, ChevronUp } from 'lucide-react';
import { toast } from '../store.js';
import { hsCall } from '../homeApi.js';
import { adminErrorText } from '../homeAdmin.js';
import { SCard, SRow, Switch } from './ui.jsx';
import { OcSetupGuide, checkText, suggestedHost } from './OcSetupGuide.jsx';

const PATH = '/api/v1/instance/settings';
const CHECK = '/api/v1/instance/originchats/check';

export function OriginChatsCard({ hs }) {
  const [v, setV] = useState(null);
  const [host, setHost] = useState('');
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState(null); // what Check said; null = not asked, 'busy' while asking, 'old' = a homeserver without it
  const [guide, setGuide] = useState(false); // the steps, opened by hand once an address is set
  const got = d => { setV(d?.originchats || null); setHost(d?.originchats?.host || ''); };
  useEffect(() => { let off = false; hsCall(hs.origin, PATH).then(d => { if (!off) got(d); }, () => {}); return () => { off = true; }; }, [hs.origin]);
  if (!v) return null;
  async function save(originchats) {
    setBusy(true);
    try { got(await hsCall(hs.origin, PATH, { method: 'PATCH', body: { originchats } })); setCheck(null); } catch (e) { toast(adminErrorText(e)); }
    setBusy(false);
  }
  async function runCheck() {
    setCheck('busy');
    try { setCheck(await hsCall(hs.origin, CHECK, { method: 'POST', body: {} })); } catch (e) { if (e?.status === 404) setCheck('old'); else { setCheck(null); toast(adminErrorText(e)); } }
  }
  const typed = host.trim().toLowerCase();
  const said = check && typeof check === 'object' ? checkText(check) : null;
  const showGuide = !v.host || guide || (said && !said.ok && check.code !== 'no_server' && check.code !== 'off');
  return (
    <SCard title="originChats" sub={`People can join the servers on ${hs.domain} from the originChats app, with their Rotur account. They show up here as people from rotur.dev.`}>
      <SRow title="Let the originChats app in" sub="Every server gets its own originChats address, shown in its invite window. A server that keeps rotur.dev out in its Joining settings doesn't.">
        <Switch on={v.enabled} label="Let the originChats app in" onChange={on => !busy && save({ enabled: on })} />
      </SRow>
      {v.enabled && (
        <form className="vc-field hsx-block" onSubmit={e => { e.preventDefault(); save({ host: typed }); }}><span>Address of each server</span>
          <div className="hsx-copy">
            <input className="form-input" maxLength={200} spellCheck={false} autoCapitalize="none" placeholder={suggestedHost(hs.origin)} disabled={v.host_env} value={host} onChange={e => setHost(e.target.value)} />
            {!v.host_env && <button type="submit" className="btn btn-surface btn-sm" disabled={busy || typed === v.host}>Save</button>}
            <button type="button" className="btn btn-surface btn-sm" disabled={check === 'busy' || busy || typed !== v.host} onClick={runCheck} title="The homeserver opens one server's address the way the originChats app would">{check === 'busy' ? 'Checking...' : 'Check'}</button>
          </div>
          <small className="vc-hint">{v.host_env ? 'Set by EMBER_ORIGINCHATS_HOST on this homeserver.' : `A name of its own for every server, like ${suggestedHost(hs.origin)}, where {slug} becomes the server's id. Those names have to lead to this homeserver.`}</small>
        </form>
      )}
      {check === 'old' && <div className="ocg-result"><TriangleAlert size={15} /><span>This homeserver is too old to check. Update it, or open a server's address with /info on the end to see if it answers.</span></div>}
      {said && <div className={`ocg-result${said.ok ? ' ok' : ''}`} role="status">{said.ok ? <CircleCheck size={15} /> : <TriangleAlert size={15} />}<span>{said.text}</span></div>}
      {v.host && !showGuide && <button type="button" className="ocg-toggle" onClick={() => setGuide(true)}><ChevronDown size={14} /> How to set it up</button>}
      {v.host && guide && <button type="button" className="ocg-toggle" onClick={() => setGuide(false)}><ChevronUp size={14} /> Hide the steps</button>}
      {showGuide && <OcSetupGuide hs={hs} enabled={v.enabled} hostEnv={v.host_env} onUse={h => { setHost(h); save({ host: h }); }} />}
    </SCard>
  );
}
