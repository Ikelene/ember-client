// A channel a plugin draws (PROTOCOL 18): a page of its own, or a chat with the plugin's strip over it. Which one it is can change while it's open.
import { useCallback, useMemo, useState } from 'react';
import { ArrowLeft, Eye, Puzzle, Settings, Unplug } from 'lucide-react';
import { apiFetch } from '../../api.js';
import { instOpt } from '../ids.js';
import { P, has } from '../perms.js';
import { errorText, toast, useChat } from '../store.js';
import { fills, relative } from './core.js';
import { Parts, Rich, pluginError } from './Parts.jsx';
import { closePersonal, loadDynamic, olderLines } from './state.js';

// does it show a page instead of messages? (d: useDynamic; until that is here, what the channel list says)
export const showsPage = (channel, d) => d?.personal?.view?.mode === 'ui' || (d?.view?.mode || channel?.config?.mode) !== 'chat';
const act = (cid, body) => apiFetch(`/chat/dynamic/channels/${cid}/action`, { method: 'POST', body: JSON.stringify(body) });

export function PluginFace({ icon, size = 20 }) {
  const [bad, setBad] = useState(null);
  return icon && icon !== bad ? <img className="dy-face" src={icon} alt="" width={size} height={size} onError={() => setBad(icon)} /> : <span className="dy-face" style={{ width: size, height: size }}><Puzzle size={Math.round(size * 0.7)} /></span>;
}

// who draws this channel, if it's here, and its settings (for who manages the server)
function Bar({ channel, sid, d }) {
  const manager = useChat(s => has(s.detail[sid]?.server.perms, P.MANAGE_SERVER));
  const [busy, setBusy] = useState(false);
  async function settings() {
    setBusy(true);
    try { const r = await act(channel.cid, { id: '$settings', values: {} }); if (r?.toast?.text) toast(r.toast.text, r.ok !== false); } catch (e) { toast(pluginError(e)); }
    setBusy(false);
  }
  if (!d.plugin) return null;
  return (
    <div className="dy-bar">
      <PluginFace icon={d.plugin.icon} />
      <b title={`Drawn by the plugin ${d.plugin.name}${d.plugin.app?.name ? ` (${d.plugin.app.name})` : ''}`}>{d.plugin.name}</b>
      <span className={`dy-on${d.online ? ' on' : ''}`} title={d.online ? 'The plugin is connected' : d.last_seen ? `Last here ${relative(d.last_seen, Date.now())}` : undefined}><i />{d.online ? 'Connected' : 'Offline'}</span>
      <span className="grow" />
      {d.view?.access === 'managers' && <span className="dy-only" title="Only people who can manage the server see this channel"><Eye size={13} /> Managers only</span>}
      {manager && d.view?.settings && <button type="button" className="vc-ico-btn" title="Plugin settings" aria-label="Plugin settings" disabled={busy || !d.online} onClick={settings}><Settings size={17} /></button>}
    </div>
  );
}

export function DynamicPage({ channel, sid, d }) {
  const cid = channel.cid, send = useCallback(b => act(cid, b), [cid]), older = useCallback(id => olderLines(cid, id), [cid]);
  if (!d?.ready) return <div className="dy-page"><div className="vc-loading"><i /><i /><i /></div></div>;
  if (!d.view) return <div className="dy-page"><div className="dy-none"><Unplug size={30} /><p>{errorText(d.error || 'something_went_wrong')}</p><button type="button" className="btn btn-surface" onClick={() => loadDynamic(cid)}>Try again</button></div></div>;
  const mine = d.personal?.view?.mode === 'ui' ? d.personal.view : null, view = mine || d.view, full = fills(view.body);
  return (
    <div className={`dy-page${full ? ' full' : ''}`}>
      {mine ? (
        <div className="dy-bar mine">
          <button type="button" className="btn btn-surface btn-sm" onClick={() => closePersonal(cid)}><ArrowLeft size={13} /> Back</button>
          <b>{view.title ? <Rich v={view.title} /> : d.plugin?.name}</b><span className="grow" /><span className="dy-only"><Eye size={13} /> Only you see this</span>
        </div>
      ) : <Bar channel={channel} sid={sid} d={d} />}
      <div className="dy-scroll">
        <div className="dy-in">
          {!mine && view.title && <h1 className="dy-title"><Rich v={view.title} /></h1>}
          <Parts key={mine ? 'mine' : 'all'} nodes={view.body || []} act={send} scope={cid} logs={d.logs} older={older} offline={!d.online} />
        </div>
      </div>
    </div>
  );
}

// over the messages of a plugin's chat
export function DynamicStrip({ channel, sid, d }) {
  const cid = channel.cid, send = useCallback(b => act(cid, b), [cid]), older = useCallback(id => olderLines(cid, id), [cid]);
  if (!d?.view) return null;
  return (
    <>
      <Bar channel={channel} sid={sid} d={d} />
      {d.view.notice && <div className={`dy-strip-note t-${d.view.notice.tone}`}><Rich v={d.view.notice.text} /></div>}
      {d.view.header?.length > 0 && <div className="dy-strip"><Parts nodes={d.view.header} act={send} scope={cid} logs={d.logs} older={older} offline={!d.online} gap="small" /></div>}
    </>
  );
}
export const DynamicOffline = ({ d }) => (d?.plugin && !d.online ? <div className="dy-offline"><Unplug size={15} /><span>{d.plugin.name} is offline, so it won't see what you write now.{d.last_seen ? ` Last here ${relative(d.last_seen, Date.now())}.` : ''}</span></div> : null);

// the parts under a plugin's message
export function MessageParts({ m }) {
  const inst = instOpt(m.channel), id = m.id, ui = m.app?.ui;
  const send = useCallback(b => apiFetch(`/chat/dynamic/messages/${id}/action`, { inst, method: 'POST', body: JSON.stringify(b) }), [id, inst]);
  const nodes = useMemo(() => ui || [], [ui]);
  return nodes.length ? <div className="dy-msg"><Parts nodes={nodes} act={send} scope={`m${id}`} gap="small" /></div> : null;
}
