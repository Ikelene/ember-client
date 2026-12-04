// Server settings > Plugins: the plugins linked to a server and what was done with them, and which one a dynamic channel uses.
import { useEffect, useState } from 'react';
import { ScrollText, Terminal, Unlink } from 'lucide-react';
import { apiFetch } from '../../api.js';
import { Avatar } from '../Profile.jsx';
import { P, has } from '../perms.js';
import { PlanGate } from '../PlanGate.jsx';
import { usePlan } from '../plans.js';
import { ask, errorText, refreshServer, toast, useChat } from '../store.js';
import { stampOf } from '../text.jsx';
import { relative } from './core.js';
import { PluginFace } from './DynamicChannel.jsx';
import './dynamic.css';

const useEvents = (sid, fn) => useEffect(() => {
  const h = ({ detail: m }) => { if (m.server === sid && ['plugin_linked', 'plugin_unlinked', 'dynamic_status'].includes(m.type)) fn(m); };
  addEventListener('vc-dynamic', h);
  return () => removeEventListener('vc-dynamic', h);
}, [sid]); // eslint-disable-line react-hooks/exhaustive-deps
const when = p => (p.online ? 'Connected' : p.last_seen ? `Last here ${relative(p.last_seen, Date.now())}` : 'Offline');
const What = ({ a }) => (a.kind === 'link' ? <>linked <b>{a.instance_name}</b></> : a.kind === 'unlink' ? <>unlinked <b>{a.instance_name}</b></> : <><code>{a.command}</code>{a.instance_name && <small>{a.instance_name}</small>}</>);
const STATUS = { ok: 'done', sent: 'sent', error: 'failed', timeout: 'no answer', local: 'in its console' };

export function PluginsPage({ sid }) {
  const [list, setList] = useState(null), [audit, setAudit] = useState(null), [more, setMore] = useState(false);
  const plan = usePlan('game');
  const load = () => (plan.gate ? setList([]) : apiFetch(`/chat/plugins/servers/${sid}`).then(d => setList(d.plugins)).catch(e => { if (!plan.catchPlan(e)) toast(errorText(e.message)); setList([]); }));
  const loadAudit = before => (plan.gate ? setAudit([]) : apiFetch(`/chat/plugins/servers/${sid}/audit${before ? `?before=${before}` : ''}`).then(d => { setAudit(a => (before ? [...(a || []), ...d.entries] : d.entries)); setMore(d.has_more); }).catch(() => setAudit(a => a || [])));
  useEffect(() => { load(); loadAudit(); }, [sid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEvents(sid, () => { load(); loadAudit(); });
  async function unlink(x) {
    const n = x.channels.length;
    if (!(await ask({ title: `Unlink ${x.name}?`, text: n ? `${n === 1 ? 'The channel' : 'The channels'} it draws (${x.channels.map(c => `#${c.name}`).join(', ')}) will be empty, and only people who can manage the server see ${n === 1 ? 'it' : 'them'} until another plugin is picked.` : 'It can be linked again later.', confirm: 'Unlink', danger: true }))) return;
    try { await apiFetch(`/chat/plugins/servers/${sid}/${x.iid}`, { method: 'DELETE' }); toast(`${x.name} is unlinked.`, true); load(); loadAudit(); refreshServer(sid); } catch (e) { toast(errorText(e.message)); }
  }
  return (
    <PlanGate block={plan.gate} title="Plugins">
      <div className="vc-settings dy-plugins">
        <p className="vc-dialog-sub">Plugins draw dynamic channels: a Minecraft server's chat, a status page, a form. To add one, make a channel of the type Dynamic and follow the steps in it.</p>
        {list === null && <div className="vc-loading"><i /><i /><i /></div>}
        {list && !list.length && <p className="vc-empty-note">No plugins are linked to this server yet.</p>}
        {list?.map(x => (
          <div key={x.iid} className="dy-plugin">
            <PluginFace icon={x.icon} size={44} />
            <div>
              <b>{x.name}</b>
              <small>{[x.app?.name, x.version].filter(Boolean).join(' ')}{x.about ? ` · ${x.about}` : ''}</small>
              <small><span className={`dy-on${x.online ? ' on' : ''}`}><i />{when(x)}</span> · code {x.pairing_tag}</small>
              <small>{x.linked_by ? `Linked by ${x.linked_by}` : 'Linked'}{x.linked_at ? ` on ${new Date(x.linked_at).toLocaleDateString()}` : ''} · {x.channels.length ? `draws ${x.channels.map(c => `#${c.name}`).join(', ')}` : 'no channel uses it'}</small>
            </div>
            <button type="button" className="btn btn-danger" onClick={() => unlink(x)}><Unlink size={14} /> Unlink</button>
          </div>
        ))}
        <h3 className="dy-sec"><ScrollText size={15} /> What was done with them</h3>
        {audit === null && <div className="vc-loading"><i /><i /><i /></div>}
        {audit && !audit.length && <p className="vc-empty-note">Nothing yet. Links, unlinks and what managers do on a plugin's pages show up here.</p>}
        {audit?.length > 0 && (
          <div className="dy-audit">
            {audit.map(a => (
              <div key={a.id}>
                <time title={new Date(a.created_at).toLocaleString()}>{stampOf(a.created_at)}</time>
                <span className="who">{a.user ? <><Avatar user={a.user} size={16} />{a.user.username}</> : <><Terminal size={13} />Console</>}</span>
                <span className="what"><What a={a} /></span>
                <span className={`st ${a.status}`}>{STATUS[a.status] || a.status}</span>
                {a.output_preview && <span className="out">{a.output_preview}</span>}
              </div>
            ))}
            {more && <button type="button" className="btn btn-surface" onClick={() => loadAudit(audit.at(-1).id)}>Show older</button>}
          </div>
        )}
      </div>
    </PlanGate>
  );
}

// Channel settings of a dynamic channel: which plugin draws it
export function DynamicSettings({ config, setConfig, sid, channel }) {
  const manager = useChat(s => has(s.detail[sid]?.server.perms, P.MANAGE_SERVER)), saved = channel?.cid && channel.type === 'dynamic';
  const [list, setList] = useState(null);
  useEffect(() => { if (saved) apiFetch(`/chat/plugins/servers/${sid}`).then(d => setList(d.plugins)).catch(() => setList([])); }, [sid, saved]);
  if (!saved) return <p className="vc-dialog-sub">A plugin decides what this channel looks like. Once it's made, open it to connect one.</p>;
  const now = config.plugin || '';
  return (
    <label className="vc-field"><span>Plugin</span>
      <select className="form-input" value={now} disabled={!manager || !list} onChange={e => setConfig({ ...config, plugin: e.target.value || null })}>
        <option value="">None</option>
        {now && !list?.some(x => x.iid === now) && <option value={now}>{channel.config?.plugin_name || 'This plugin'}</option>}
        {list?.map(x => <option key={x.iid} value={x.iid}>{x.name}{x.online ? '' : ' (offline)'}</option>)}
      </select>
      <small className="vc-field-hint">{manager ? 'With none, the channel shows the steps to connect a new one, to people who can manage the server only.' : 'Only people who can manage the server change this.'}</small>
    </label>
  );
}
