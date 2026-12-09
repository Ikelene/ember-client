// Server settings > System bot (ember-server PROTOCOL §14.4): one bot per server that only registers and runs that server's own
// slash commands and posts as the server. It is no member, can't be pinged and has no profile.
import { useEffect, useRef, useState } from 'react';
import { Server, KeyRound, Copy, Check, RefreshCw, Trash2, Plus, BookOpen } from 'lucide-react';
import { apiFetch } from '../api.js';
import { confirmBox } from '../components/confirm.js';
import { useChat, errorText } from './store.js';
import { PERM_LIST, P, has, myPerms } from './perms.js';
import { Toggle } from './roles.jsx';
import './Bots.css';

// the permissions that mean something for a bot with no member row, no roles and no voice
const HIDDEN = new Set(['ADMIN', 'CHANGE_NICKNAME', 'MANAGE_NICKNAMES', 'CUSTOMIZE_PROFILE', 'UNMARKED_ALIASES', 'MANAGE_USERS', 'CONNECT', 'SPEAK', 'VIDEO', 'STREAM', 'USE_SOUNDBOARD']);

export function SystemBotPage({ sid, origin }) {
  const [bot, setBot] = useState(undefined); // undefined = loading, null = none
  const [token, setToken] = useState(null); // shown once
  const [copied, setCopied] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const name = useChat(s => s.detail[sid]?.server?.name) || 'this server';
  const owner = useChat(s => s.detail[sid]?.server?.role === 'owner');
  const mine = myPerms(sid);
  const alive = useRef(true);
  const load = () => apiFetch(`/chat/servers/${sid}/system-bot`).then(d => { if (alive.current) setBot(d.system_bot); }).catch(e => { if (alive.current) setErr(errorText(e.message)); });
  useEffect(() => { alive.current = true; load(); const t = setInterval(load, 8000); return () => { alive.current = false; clearInterval(t); }; }, [sid]); // eslint-disable-line react-hooks/exhaustive-deps
  const copy = (t, k) => navigator.clipboard?.writeText(t).then(() => { setCopied(k); setTimeout(() => setCopied(''), 1400); });
  const gateway = `${origin.replace(/^http/, 'ws')}/bot/gateway`;

  async function create() {
    setErr(''); setBusy(true);
    try { const d = await apiFetch(`/chat/servers/${sid}/system-bot`, { method: 'POST', body: '{}' }); setBot(d.system_bot); setToken(d.token); }
    catch (e) { setErr(errorText(e.message)); }
    setBusy(false);
  }
  async function reset() {
    if (!(await confirmBox(`Make a new token for the system bot of ${name}? The old one stops working and its gateway connections close.`, { confirm: 'New token' }))) return;
    await create();
  }
  async function del() {
    if (!(await confirmBox(`Delete the system bot of ${name}? Its commands go away and its token stops working. Its old messages stay.`, { confirm: 'Delete system bot', danger: true }))) return;
    setErr('');
    try { await apiFetch(`/chat/servers/${sid}/system-bot`, { method: 'DELETE' }); setBot(null); setToken(null); }
    catch (e) { setErr(errorText(e.message)); }
  }
  async function toggle(key, on) {
    const bits = Number(bot.permissions) || 0;
    const next = on ? (bits | P[key]) : (bits & ~P[key]);
    setBot({ ...bot, permissions: String(next) });
    try { const d = await apiFetch(`/chat/servers/${sid}/system-bot`, { method: 'PATCH', body: JSON.stringify({ permissions: String(next) }) }); setBot(d.system_bot); }
    catch (e) { setErr(errorText(e.message)); load(); }
  }

  return (
    <div className="bm-wrap">
      <p className="bm-intro">Server-only commands that post as this server. No member, can&apos;t be pinged.</p>
      {err && <div className="inline-msg error">{err}</div>}
      {bot === undefined && !err && <div>Loading...</div>}
      {token && (
        <div className="bm-token">
          <KeyRound size={16} />
          <div className="grow">
            <b>The system bot&apos;s token - copy it now, it won&apos;t be shown again.</b><code>{token}</code>
            <small className="vc-hint">Connect it like any bot: <code>Authorization: Bot &lt;token&gt;</code>, gateway at <code>{gateway}</code>. It only gets this server&apos;s commands and interactions, no messages.</small>
          </div>
          <button type="button" className="btn btn-surface btn-sm" onClick={() => copy(token, 'tok')}>{copied === 'tok' ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}</button>
          <button type="button" className="btn btn-surface btn-sm" onClick={() => setToken(null)}>Done</button>
        </div>
      )}
      {bot === null && (
        <div className="vc-note bm-note">
          <Server size={14} />
          <span>This server has no system bot yet. Make one to add slash commands that use the server&apos;s name and picture. It stays out of the member list.</span>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={create}><Plus size={13} /> Create system bot</button>
        </div>
      )}
      {bot && (
        <>
          <div className="bm-bot">
            <div className="bm-main">
              <div className="bm-name sbot-state"><b>{name}</b> <span className="vc-sys-tag"><Server size={11} />SERVER</span>
                <small><i className={`sbot-dot${bot.online ? ' on' : ''}`} /> {bot.online ? 'Online' : 'Offline'}</small></div>
              <div className="bm-api">
                <div><BookOpen size={14} /> <b>REST</b> <code>{origin}/bot/v1</code></div>
                <div><b>Gateway</b> <code>{gateway}</code></div>
                <div><b>Auth</b> <code>Authorization: Bot &lt;token&gt;</code> - it gets READY, GUILD_CREATE and INTERACTION_CREATE, and registers guild commands only</div>
              </div>
              <div className="bm-actions">
                <span className="grow" />
                <button type="button" className="btn btn-surface btn-sm" onClick={() => copy(bot.id, 'id')}>{copied === 'id' ? <Check size={13} /> : <Server size={13} />} ID {bot.id}</button>
                <button type="button" className="btn btn-surface btn-sm" disabled={busy} onClick={reset}><RefreshCw size={13} /> Reset token</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={del}><Trash2 size={13} /> Delete</button>
              </div>
            </div>
          </div>
          <div className="sbot-perms">
            <div className="vc-sec-t">Permissions</div>
            <small className="vc-hint">What the system bot may do in this server. It has no roles, so only these count (channels that hide things from @everyone still hide them from it).</small>
            {PERM_LIST.filter(([k]) => !HIDDEN.has(k)).map(([k, label, hint]) => (
              <Toggle key={k} label={label} hint={hint} on={has(bot.permissions, P[k])} disabled={!has(mine, P[k]) && !owner} onChange={v => toggle(k, v)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
