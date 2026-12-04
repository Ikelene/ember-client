// Federation > originChats (PROTOCOL §21): people of originChats join the servers here from their own app, with their Rotur account.
// Saved on its own, at once: it isn't part of what the unsaved bar on that page saves. An older homeserver doesn't have it.
import { useEffect, useState } from 'react';
import { toast } from '../store.js';
import { hsCall } from '../homeApi.js';
import { adminErrorText } from '../homeAdmin.js';
import { SCard, SRow, Switch } from './ui.jsx';

const PATH = '/api/v1/instance/settings';

export function OriginChatsCard({ hs }) {
  const [v, setV] = useState(null);
  const [host, setHost] = useState('');
  const [busy, setBusy] = useState(false);
  const got = d => { setV(d?.originchats || null); setHost(d?.originchats?.host || ''); };
  useEffect(() => { let off = false; hsCall(hs.origin, PATH).then(d => { if (!off) got(d); }, () => {}); return () => { off = true; }; }, [hs.origin]);
  if (!v) return null;
  async function save(originchats) {
    setBusy(true);
    try { got(await hsCall(hs.origin, PATH, { method: 'PATCH', body: { originchats } })); } catch (e) { toast(adminErrorText(e)); }
    setBusy(false);
  }
  const typed = host.trim().toLowerCase();
  return (
    <SCard title="originChats" sub={`People can join the servers on ${hs.domain} from the originChats app, with their Rotur account. They show up here as people from rotur.dev.`}>
      <SRow title="Let the originChats app in" sub="Every server gets its own originChats address, shown in its invite window. A server that keeps rotur.dev out in its Joining settings doesn't.">
        <Switch on={v.enabled} label="Let the originChats app in" onChange={on => !busy && save({ enabled: on })} />
      </SRow>
      {v.enabled && (
        <form className="vc-field hsx-block" onSubmit={e => { e.preventDefault(); save({ host: typed }); }}><span>Address of each server</span>
          <div className="hsx-copy">
            <input className="form-input" maxLength={200} spellCheck={false} autoCapitalize="none" placeholder={`${new URL(hs.origin).host}/oc/{slug}`} disabled={v.host_env} value={host} onChange={e => setHost(e.target.value)} />
            {!v.host_env && <button type="submit" className="btn btn-surface btn-sm" disabled={busy || typed === v.host}>Save</button>}
          </div>
          <small className="vc-hint">{v.host_env ? 'Set by EMBER_ORIGINCHATS_HOST on this homeserver.' : "Optional. A name of its own for every server, like oc-{slug}.example.org, where {slug} becomes the server's short name. Those names have to lead to this homeserver."}</small>
        </form>
      )}
    </SCard>
  );
}
