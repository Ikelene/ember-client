// Adding a server (address -> its community -> log in -> join) and an instance's own settings tabs (for its admins), which
// live inside the normal Server settings dialog. One instance is one community: the address is the server.
import { useEffect, useState } from 'react';
import { Server, ShieldCheck, KeyRound, Users, Check, Trash2, RefreshCw, Plus, TriangleAlert, Mic } from 'lucide-react';

import { apiFetch } from '../api.js';
import { Dialog } from './Dialogs.jsx';
import { initials } from './initials.js';
import { Avatar } from './Profile.jsx';
import { useChat, go, toast, errorText } from './store.js';
import { Toggle } from './roles.jsx';
import { PlatformIcon } from './platforms.jsx';
import { discover, nookaraSession, localSession, addInstance, loginInstance, instanceConn, refreshInstance, joinCommunity, joinByAddress, hostOf, canHomeConnect, homeConnect, nookaraSignsIn, openOcPlace } from './instances.js';
import { communityOf, hasSeveral, parseAddress, anyInvite } from './addresses.js';
import { K } from './ids.js';
import { dialog } from './dialogs.js';
import { parseOcInvite } from './oc/text.js';
import { parseEmberLink } from './tokens.js';
import { startSignIn, hasNookara } from './session.js';
import { UnsavedBar } from './unsaved.jsx';

import { useUnsaved } from './useUnsaved.js';
import { hsCall } from './homeApi.js';
import { PlanGate } from './PlanGate.jsx';

import { planOf } from './plans.js';
import { joinLabel, joinHint } from './community.js';
import { EMBER_API, INST_REGISTER_NOOKARA, NOOKARA_WIRE, isNookara, accountsMode, nookaraInfo, nookaraUrl, nookaraRegistration, NOOKARA_URL_FIELD, SERVER_ENV } from '../compat.js';

import { restartInstance } from './restartInstance.js';

// why another homeserver wouldn't take my account (PROTOCOL 4b)
// registering / logging in on a homeserver that hands out accounts by invite or by approval (PROTOCOL §4a Registration)
const REG_TEXT = {
  account_waiting: "Your account is waiting for an admin to approve it. Log in once they have.", account_pending: "Your account is still waiting for an admin to approve it.",
  invite_required: 'This server needs an invite code to make an account.', invalid_invite: "That invite code doesn't work - it may be used up, expired or revoked.",
};
const homeConnectText = (code, host) => ({
  remote_accounts_off: `${host} doesn't take accounts from other homeservers.`, homeserver_not_allowed: `${host} doesn't take accounts from your homeserver.`, homeserver_denied: `${host} doesn't take accounts from your homeserver.`,
  banned: `You're banned from ${host}.`, homeserver_unreachable: `${host} couldn't reach your homeserver.`, homeserver_rate_limited: `${host} is getting too many sign-ins from your homeserver - try again in a bit.`,
  rotur_sign_in: `Sign in with Rotur on ${host} to join its servers.`,
  account_not_hosted_here: "Your account can't sign in to other homeservers.", signed_out: 'Your sign-in ended - sign in again.',
}[code] || `Couldn't sign in to ${host} with your account - you can log in there directly instead.`);

// a server still on the old protocol (before homeservers): no federation, so accounts from other homeservers can't get in
const outdated = info => !!info && !(Number(info.protocol_version) >= 2) && !info.federation;
function InstanceCard({ origin, info }) {
  const c = info.community;
  return (
    <div className="vc-invite-srv vc-inst-card">
      <span className="vc-srv-ico lg">{(c?.icon_url || info.icon_url) ? <img src={c?.icon_url || info.icon_url} alt="" /> : initials(c?.name || info.name)}</span>
      <div><b>{c?.name || info.name}</b><small>{hostOf(origin)}{c && c.member_count != null ? <> - <Users size={13} /> {c.member_count} member{c.member_count === 1 ? '' : 's'}</> : ''}</small>
        <small>{!hasNookara() && canHomeConnect(origin, info) ? <><ShieldCheck size={13} /> Signs you in with your homeserver account</> : nookaraSignsIn(info) ? <><ShieldCheck size={13} /> Signs you in with your Nookara account</> : <><KeyRound size={13} /> Has its own accounts</>}</small>
        {outdated(info) && !nookaraSignsIn(info) && <p className="vc-note"><TriangleAlert size={14} /> This server runs an older version, so only its own accounts work here. Your account from your homeserver will work once its owner updates it.</p>}</div>
    </div>
  );
}

// server: which server there, on a homeserver with several (it came from an address or a Discover card)
export function AddInstance({ url, invite, server, onClose, onSetup }) {
  const [text, setText] = useState(url || '');
  const [found, setFound] = useState(null); // { origin, info }
  const [step, setStep] = useState(url ? 'look' : 'url'); // url | auth | join
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('login');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [code, setCode] = useState(invite || '');
  const [regCode, setRegCode] = useState(''); // a registration invite (registration "invite")
  const [joinPass, setJoinPass] = useState(''); // (a server with a join password)
  const [asked, setAsked] = useState(false);
  const conns = useChat(s => s.instances);
  const mine = useChat(s => s.servers);
  const live = found && conns.find(i => i.origin === found.origin);
  const base = found ? { ...found.info, ...(live ? { community: live.community, claimed: live.claimed } : {}) } : null;
  // (a server the homeserver doesn't list: nothing is known about it until it's asked)
  const info = base && server != null ? { ...base, community: communityOf(base, server) || { sid: server, name: 'This server', join_policy: 'open', unlisted: true } } : base && hasSeveral(base) ? { ...base, community: null } : base;
  // a homeserver with several servers and no word on which one: this is about the homeserver, never one of its servers
  const hub = i => server == null && hasSeveral(i);
  const isHub = !!info && hub(info);
  const member = found && !isHub && mine.find(m => m.inst === found.origin && (server == null || m.sid === K(found.origin, server)));

  async function look(value = text) {
    const oc = parseOcInvite(value); // (https://originchats.com/invite/...)
    if (oc) { onClose(); dialog('oc-join', null, oc); return; }
    const place = parseEmberLink(value.trim()); // (a link to a channel there works too)
    if (place?.oc) { onClose(); openOcPlace(place); return; }
    const at = anyInvite(value); // an invite link (any form): the homeserver behind it says which server
    if (at) { onClose(); joinByAddress(at); return; }
    if (parseAddress(value)) { setErr("Servers don't have addresses any more. Ask someone in it for an invite link."); return; }
    setBusy(true); setErr('');
    try {
      const d = await discover(value);
      if (d.info.oc) { onClose(); dialog('oc-join', null, { origin: d.origin, info: d.info, invite }); return; } // an originChats server: its own pop-up says what's limited
      setFound(d); setText(d.origin);
      // on a homeserver session: my homeserver, or one that lets other homeservers' accounts in, connects with my account right away
      if (!instanceConn(d.origin)?.session && canHomeConnect(d.origin, d.info) && d.info.claimed !== false) {
        try {
          const c = await homeConnect(d.origin, d.info);
          if (!d.info.community && c.isAdmin && server == null && !hub(d.info)) onSetup?.(d.origin); else setStep('join');
        } catch (e) { setErr(homeConnectText(e.message, hostOf(d.origin))); setStep('auth'); }
      }
      // a server that uses Nookara accounts, while signed in: no Connect step, it connects with this account right away
      else if (!instanceConn(d.origin)?.session && nookaraSignsIn(d.info) && hasNookara() && d.info.claimed !== false && (d.info.community || server != null || hub(d.info))) {
        try { await authed(await nookaraSession(d.origin), d); } catch { setStep('auth'); }
      } else setStep(instanceConn(d.origin)?.session ? 'join' : 'auth');
    } catch (e) { setErr(errorText(e.message)); setStep('url'); }
    setBusy(false);
  }
  useEffect(() => { if (url) look(url); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // opened from an invite link, or a server anyone can join: join right after connecting (then it opens)
  useEffect(() => { if (step === 'join' && (invite || info?.community?.join_policy === 'open') && live?.status === 'open' && !asked && !member) { setAsked(true); join(invite); } }, [step, live?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // I have servers on this homeserver already and this isn't an invite: nothing to join, open it
  // (unless it lists a server I'm not in yet: then the list below offers it)
  const notIn = isHub && step === 'join' ? (found.info.communities || []).filter(c => c?.sid != null && !mine.some(m => m.sid === K(found.origin, c.sid))) : [];
  const here = isHub && !invite && step === 'join' && live?.status === 'open' && mine.some(m => m.inst === found.origin) && !notIn.length;
  useEffect(() => { if (here) { onClose(); go({ kind: 'instance', inst: found.origin }); } }, [here]); // eslint-disable-line react-hooks/exhaustive-deps

  // logged in: it goes on the rail; a server that isn't set up yet is set up now
  async function authed(got, f = found) {
    const { origin } = f;
    const c = await addInstance(origin, f.info, got);
    // (a server waiting for its owner to claim it back after switching accounts mode still has its community: people join it as usual)
    if ((f.info.claimed === false && !f.info.community) || (!f.info.community && c.isAdmin && server == null && !hub(f.info))) { onSetup?.(origin); return; }
    setStep('join');
  }
  async function viaNookara() {
    if (!hasNookara()) { startSignIn({ add: found.origin }); return; }
    setBusy(true); setErr('');
    try { await authed(await nookaraSession(found.origin)); }
    catch (e) { setErr(e.message === 'insufficient_scope' ? 'This login has no chat permission - sign in with Nookara again and approve it.' : errorText(e.message)); }
    setBusy(false);
  }
  async function viaLocal(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const inv = tab === 'register' && regMode === 'invite' ? regCode.trim() : undefined;
      if (live) { await loginInstance(found.origin, tab, user.trim(), pass, inv); if (found.info.claimed === false) onSetup?.(found.origin); else setStep('join'); }
      else await authed(await localSession(found.origin, tab, user.trim(), pass, inv));
    } catch (er) { setErr(REG_TEXT[er.message] || errorText(er.message)); }
    setBusy(false);
  }
  // a homeserver with several servers: the ones it lists publicly, to join from here (an unlisted one needs an invite)
  const listed = notIn;
  const [joining, setJoining] = useState(null);
  async function joinListed(c) {
    setJoining(c.sid);
    try {
      const r = await joinCommunity(found.origin, undefined, undefined, c.sid);
      if (r.pending) toast(`Asked to join ${c.name || 'the server'}.`, true);
      else { onClose(); setTimeout(() => go({ kind: 'server', sid: r.sid }), 200); }
    } catch (e) { toast(errorText(e.message)); }
    setJoining(null);
  }
  async function join(withCode) {
    const at = withCode && anyInvite(withCode); // an invite link, maybe to a server on another homeserver
    if (at) { onClose(); joinByAddress(at); return; }
    setBusy(true);
    try {
      const r = await joinCommunity(found.origin, withCode, withCode ? undefined : joinPass, server ?? undefined);
      if (r.pending) { setAsked(true); toast(`Asked to join ${info.community?.name || 'the server'}.`, true); }
      else { onClose(); setTimeout(() => go({ kind: 'server', sid: r.sid }), 200); }
    } catch (e) { setAsked(false); toast(errorText(e.message)); } // (nothing was asked: no "Request sent")
    setBusy(false);
  }
  const regMode = found ? info.accounts?.registration || info.registration : null; // open | invite | approval | closed
  const closedSignup = found && info.accounts_mode === 'local' && !['open', 'invite', 'approval'].includes(regMode) && info.claimed !== false;
  const back = () => { setStep('url'); setFound(null); setErr(''); };

  return (
    <Dialog title="Join a server" sub="Paste an invite link, or type a homeserver's address to find it, sign in and join - it then shows up in the list on the left." onClose={onClose} wide className="vc-inst-dialog">
      {close => (
        <>
          {(step === 'url' || step === 'look') && (
            <form onSubmit={e => { e.preventDefault(); look(); }}>
              <label className="vc-field"><span>Invite link or homeserver</span>
                <div className="vc-row"><input className="form-input" autoFocus placeholder="https://nookara.cc/i/... or chat.example.com" value={text} onChange={e => setText(e.target.value)} />
                  <button className="btn btn-primary" type="submit" disabled={!text.trim() || busy}>{busy ? 'Looking...' : 'Continue'}</button></div></label>
              {err && <p className="vc-err"><TriangleAlert size={14} /> {err}</p>}
              <div className="vc-dialog-btns"><span className="grow" /><button type="button" className="btn btn-surface" onClick={close}>Cancel</button></div>
            </form>
          )}
          {step === 'auth' && found && (
            <>
              <InstanceCard origin={found.origin} info={info} />
              {info.community?.description && <p className="vc-dialog-sub">{info.community.description}</p>}
              {(info.claimed === false || (!info.community && !isHub)) && <p className="vc-note"><Server size={14} /> {info.claimed === false ? (info.community ? 'This server is waiting for its owner to claim it back.' : 'Nobody owns this server yet.') : "This server isn't set up yet."} {info.accounts_mode === 'local' ? 'Make an account' : 'Connect'}{info.claimed === false ? (info.community ? ' and, if it\'s yours, claim it with its setup code.' : ' and you can set it up with its setup code.') : '.'}</p>}
              {nookaraSignsIn(info) ? (
                <>
                  {!hasNookara() && <p className="vc-note"><ShieldCheck size={14} /> This server uses Nookara accounts. Sign in with Nookara first, then connect.</p>}
                  {err && <p className="vc-err"><TriangleAlert size={14} /> {err}</p>}
                  <div className="vc-dialog-btns"><button type="button" className="btn btn-surface" onClick={back}>Back</button><span className="grow" />
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={viaNookara}><ShieldCheck size={15} /> {busy ? 'Connecting...' : hasNookara() ? 'Connect with Nookara' : 'Sign in with Nookara'}</button></div>
                </>
              ) : (
                <form onSubmit={viaLocal}>
                  <div className="vc-tabs flat vc-tabs-tight">
                    <button type="button" className={tab === 'login' ? 'on' : ''} onClick={() => { setTab('login'); setErr(''); }}>Log in</button>
                    <button type="button" className={tab === 'register' ? 'on' : ''} disabled={closedSignup} onClick={() => { setTab('register'); setErr(''); }}>Register</button>
                  </div>
                  {closedSignup && <p className="vc-hint vc-gap-top">This server isn't taking new accounts.</p>}
                  <label className="vc-field vc-gap-top"><span>Username</span><input className="form-input" autoFocus autoComplete="username" value={user} onChange={e => setUser(e.target.value)} maxLength={32} /></label>
                  <label className="vc-field"><span>Password</span><input className="form-input" type="password" autoComplete={tab === 'login' ? 'current-password' : 'new-password'} value={pass} onChange={e => setPass(e.target.value)} /></label>
                  {tab === 'register' && regMode === 'invite' && <label className="vc-field"><span>Invite code</span><input className="form-input" autoComplete="off" autoCapitalize="none" spellCheck={false} value={regCode} onChange={e => setRegCode(e.target.value)} placeholder="from an admin" /></label>}
                  {tab === 'register' && <p className="vc-hint">2-32 letters, numbers, _ or . for the name, and a password of at least 8 characters. This account only exists on this server.{regMode === 'approval' ? ' An admin has to approve it before you can sign in.' : ''}</p>}
                  {err && <p className="vc-err"><TriangleAlert size={14} /> {err}</p>}
                  <div className="vc-dialog-btns"><button type="button" className="btn btn-surface" onClick={back}>Back</button><span className="grow" />
                    <button type="submit" className="btn btn-primary" disabled={busy || !user.trim() || !pass}>{busy ? 'Working...' : tab === 'login' ? 'Log in' : 'Create account'}</button></div>
                </form>
              )}
            </>
          )}
          {step === 'join' && found && (
            <>
              <InstanceCard origin={found.origin} info={info} />
              {info.community?.description && <p className="vc-dialog-sub">{info.community.description}</p>}
              {member && <p className="vc-note ok"><Check size={14} /> You're in this server.</p>}
              {info.claimed === false && info.community && <p className="vc-note"><KeyRound size={14} /> <span>This server is waiting for its owner to claim it back (it switched how people log in). Is it yours?</span> <button type="button" className="btn btn-surface btn-sm" onClick={() => onSetup?.(found.origin)}>Claim it</button></p>}
              {isHub && <p className="vc-hint">You're connected. {listed.length ? 'Join one of its public servers, or paste' : 'Paste'} an invite link to join a server here.</p>}
              {listed.length > 0 && (
                <div className="vc-hub-list">
                  {listed.map(c => (
                    <div key={c.sid} className="vc-hub-row">
                      {c.icon_url ? <img src={c.icon_url} alt="" loading="lazy" /> : <span className="vc-hub-ini">{initials(c.name || '?')}</span>}
                      <span className="vc-hub-txt"><b>{c.name || 'A server'}</b>{c.member_count != null && <small><Users size={11} /> {c.member_count.toLocaleString('en')} {c.member_count === 1 ? 'member' : 'members'}</small>}</span>
                      {c.join_policy === 'invite' || c.join_policy === 'password' ? <small className="vc-hub-note">{c.join_policy === 'invite' ? 'Invite only' : 'Needs a password'}</small>
                        : <button type="button" className="btn btn-primary btn-sm" disabled={joining != null} onClick={() => joinListed(c)}>{joining === c.sid ? 'Joining...' : joinLabel(c.join_policy, 'Join')}</button>}
                    </div>
                  ))}
                </div>
              )}
              {!member && !info.community && !isHub && <p className="vc-note"><Server size={14} /> {info.claimed === false ? 'Nobody owns this server yet.' : "Its owner hasn't set it up yet."} It shows up in your list and opens once it's ready.</p>}
              {!member && info.community && asked && <p className="vc-note"><Check size={14} /> Request sent. You'll be let in when someone accepts it.</p>}
              {!member && info.community && !asked && joinHint(info.community.join_policy) && <p className="vc-hint">{joinHint(info.community.join_policy)}</p>}
              {!member && info.community && !asked && info.community.join_policy === 'password' && (
                <label className="vc-field vc-gap-top"><span>Server password</span><input className="form-input" type="password" autoComplete="off" value={joinPass} onChange={e => setJoinPass(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && joinPass) join(); }} /></label>
              )}
              {!member && (info.community || isHub) && !asked && (
                <form className="vc-field vc-gap-top" onSubmit={e => { e.preventDefault(); if (code.trim()) join(code); }}><span>Have an invite code?</span>
                  <div className="vc-row"><input className="form-input" placeholder="Invite code or link" value={code} onChange={e => setCode(e.target.value)} /><button type="submit" className="btn btn-surface" disabled={!code.trim() || busy}>Join with invite</button></div></form>
              )}
              <div className="vc-dialog-btns"><span className="grow" />
                {member ? <button type="button" className="btn btn-primary" onClick={() => { close(); setTimeout(() => go({ kind: 'server', sid: member.sid }), 200); }}>Open server</button> : <>
                  <button type="button" className="btn btn-surface" onClick={close}>{asked || !info.community ? 'Done' : 'Not now'}</button>
                  {info.community && !asked && info.community.join_policy !== 'invite' && <button type="button" className="btn btn-primary" disabled={busy || (info.community.join_policy === 'password' && !joinPass)} onClick={() => join()}>{joinLabel(info.community.join_policy, 'Join')}</button>}</>}
              </div>
            </>
          )}
        </>
      )}
    </Dialog>
  );
}

// ── an instance's own settings (instance admins only): the Instance pages of Server settings ──
export function InstanceTab({ origin, tab, onDirty }) {
  const inst = useChat(s => s.instances.find(i => i.origin === origin));
  const [cfg, setCfg] = useState(null);
  const [f, setF] = useState({});
  const [secrets, setSecrets] = useState({ cf_app_secret: '', cf_turn_token: '' });
  const [admins, setAdmins] = useState(null);
  const [newAdmin, setNewAdmin] = useState('');
  const [la, setLa] = useState({ username: '', password: '' }); // a local admin account, before switching to local accounts
  const [busy, setBusy] = useState('');
  const [handover, setHandover] = useState(''); // the owner switched to accounts their own isn't: they claim the server back with this after the restart
  const call = (path, o = {}) => apiFetch(`/api/v1${path}`, { inst: origin, ...o });
  useEffect(() => { call('/instance/settings').then(d => { setCfg(d); setF(d); }).catch(e => toast(errorText(e.message))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // accounts + voice save from the "unsaved changes" bar: dirty = the form differs from what the server has (or a secret is typed)
  const fv = f.voice || {};
  const accChanged = !!cfg && !cfg.managed && ((!cfg.accounts_mode_env && accountsMode(f.accounts_mode) !== accountsMode(cfg.accounts_mode)) || (f.registration || 'closed') !== (cfg.registration || 'closed') || (f.public_url || '') !== (cfg.public_url || '') || (nookaraUrl(f) || '') !== (nookaraUrl(cfg) || ''));
  const voiceChanged = !!cfg && ((fv.cf_app_id || '') !== (cfg.voice?.cf_app_id || '') || (fv.cf_turn_key_id || '') !== (cfg.voice?.cf_turn_key_id || '') || !!secrets.cf_app_secret || !!secrets.cf_turn_token);
  const addrChanged = !!cfg && !cfg.managed && ((f.public_url || '') !== (cfg.public_url || '') || (nookaraUrl(f) || '') !== (nookaraUrl(cfg) || ''));
  const changed = tab === 'accounts' ? accChanged : tab === 'voice' ? voiceChanged : tab === 'addresses' ? addrChanged : false;
  const [bar, flashSaved] = useUnsaved(changed, onDirty);
  const reset = () => { setF(cfg); setSecrets({ cf_app_secret: '', cf_turn_token: '' }); };
  useEffect(() => { if (tab === 'admins' && !admins) call('/instance/admins').then(setAdmins).catch(e => toast(errorText(e.message))); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!inst) return null;
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  async function save(patch) {
    setBusy('save');
    try { const d = await call('/instance/settings', { method: 'PATCH', body: JSON.stringify(patch) }); setCfg(d); setF(d); setHandover(d.handover_code || ''); setSecrets({ cf_app_secret: '', cf_turn_token: '' }); if (tab === 'nookara') toast('Saved.', true); else flashSaved(); refreshInstance(origin); }
    catch (e) { toast(errorText(e.message)); }
    setBusy('');
  }
  const voice = f.voice || {};
  const setVoice = (k, v) => set('voice', { ...voice, [k]: v });
  async function adminOp(id, add) {
    try { await call(`/instance/admins/${encodeURIComponent(id)}`, { method: add ? 'PUT' : 'DELETE' }); setNewAdmin(''); setAdmins(await call('/instance/admins')); } catch (e) { toast(errorText(e.message)); }
  }
  if (!cfg) return <div className="vc-loading"><i /><i /><i /></div>;
  const managed = cfg.managed || null; // hosted by Nookara: its plan fixes some settings
  const needsRestart = accountsMode(f.accounts_mode) !== accountsMode(cfg.running_accounts_mode) || cfg.restart_required;
  // switching to local accounts locks out Nookara sign-in: someone has to be able to sign in with a password (and switch back)
  const needLocalAdmin = !cfg.accounts_mode_env && accountsMode(f.accounts_mode) === 'local' && accountsMode(cfg.accounts_mode) !== 'local' && !cfg.local_admins?.length;
  async function makeLocalAdmin() {
    setBusy('local-admin');
    try { const d = await call('/instance/local-admin', { method: 'POST', body: JSON.stringify(la) }); setCfg(c => ({ ...c, local_admins: d.settings.local_admins })); setLa({ username: '', password: '' }); toast(`Made ${d.user.username} - you can save the switch now.`, true); }
    catch (e) { toast(errorText(e.message)); }
    setBusy('');
  }
  return (
    <div className={`vc-settings${tab === 'accounts' || tab === 'voice' || tab === 'addresses' ? ' bf-ss-page' : ''}`}>
      {tab === 'accounts' && managed && (
        <div className="card bf-ss-card"><div className="card-header"><span className="card-title"><KeyRound size={15} /> Who can log in</span></div><div className="card-body">
          <p className="vc-note"><ShieldCheck size={14} /> Hosted by Nookara: people log in with their Nookara account, at <b>{cfg.public_url}</b>. Servers that Nookara hosts can't switch to their own accounts or change their address.</p>
        </div></div>
      )}
      {tab === 'accounts' && !managed && (
        <>
          <div className="card bf-ss-card"><div className="card-header"><span className="card-title"><KeyRound size={15} /> Who can log in</span></div><div className="card-body">
            <div className="vc-field"><span>Accounts</span>
              <div className="bf-pe-vis">
                {[[NOOKARA_WIRE, 'Nookara accounts', 'People log in with the Nookara account they already have. Their Nookara profile shows here, and messages can be signed.', ShieldCheck], ['local', "This server's own accounts", 'People register here with a username and password. No Nookara account needed.', KeyRound]].map(([id, label, hint, I]) => (
                  <label key={id} className={`bf-pe-vis-opt${accountsMode(f.accounts_mode) === id ? ' on' : ''}`}>
                    <input type="radio" name="bf-accounts" checked={accountsMode(f.accounts_mode) === id} disabled={cfg.accounts_mode_env} onChange={() => set('accounts_mode', id)} />
                    <span><b><I size={13} className="vc-inline-ico" /> {label}{cfg.running_accounts_mode === id ? ' (running now)' : ''}</b><small>{hint}</small></span>
                  </label>
                ))}
              </div>
              <small className="vc-hint">Changing it needs a restart, and people with the other kind of account can't log in afterwards.</small></div>
            {cfg.accounts_mode_env && <p className="vc-note"><TriangleAlert size={14} /> This server's environment fixes it ({SERVER_ENV.accounts_mode}={cfg.running_accounts_mode}). Remove that variable to change it here.</p>}
            {!cfg.accounts_mode_env && needsRestart && <p className="vc-note"><TriangleAlert size={14} /> {cfg.restart_required && f.accounts_mode === cfg.accounts_mode ? 'Saved - restart the server to switch.' : 'Save, then restart the server to switch.'}
              {cfg.restart_required && f.accounts_mode === cfg.accounts_mode && <button type="button" className="btn btn-surface btn-sm" onClick={() => restartInstance(origin, inst.name)}><RefreshCw size={13} /> Restart now</button>}</p>}
            {!cfg.accounts_mode_env && inst.isOwner && !handover && accountsMode(f.accounts_mode) !== accountsMode(cfg.running_accounts_mode) && <p className="vc-note"><KeyRound size={14} /> Your own account can't log in after the switch. You'll get a code to claim the server back with {accountsMode(f.accounts_mode) === 'nookara' ? 'your Nookara account' : 'a local account'} - you stay the owner and keep the server.</p>}
            {handover && cfg.restart_required && <p className="vc-note"><KeyRound size={14} /> <span>Keep this code: <b className="vc-mono">{handover}</b>. After the restart, {isNookara(cfg.accounts_mode) ? 'connect with your Nookara account' : 'log in with a local account'} and claim the server with it to stay its owner. It's also in <span className="vc-mono">setup-code.txt</span> in the server's data folder and in its log.</span>
              <button type="button" className="btn btn-surface btn-sm" onClick={() => navigator.clipboard?.writeText(handover).then(() => toast('Copied.', true))}>Copy</button></p>}
            {needLocalAdmin && (
              <div className="bf-ss-reg warn vc-gap-top bf-la">
                <TriangleAlert size={14} /><span><b>Make a local admin account first.</b> After the switch nobody can sign in with Nookara, so you need an account here with a username and password. It becomes an instance admin with the Administrator role, so you can always get back in and switch back.</span>
                {inst.isOwner ? <form className="vc-row bf-la-form" onSubmit={e => { e.preventDefault(); makeLocalAdmin(); }}>
                  <input className="form-input" placeholder="username" autoComplete="off" maxLength={32} value={la.username} onChange={e => setLa(x => ({ ...x, username: e.target.value }))} aria-label="Username" />
                  <input className="form-input" type="password" placeholder="password (8+ characters)" autoComplete="new-password" maxLength={200} value={la.password} onChange={e => setLa(x => ({ ...x, password: e.target.value }))} aria-label="Password" />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={busy === 'local-admin' || !la.username.trim() || la.password.length < 8}><Plus size={13} /> Make account</button>
                </form> : <small>Only the server's owner can make it.</small>}
              </div>
            )}
            {!cfg.accounts_mode_env && accountsMode(f.accounts_mode) === 'local' && cfg.local_admins?.length > 0 && <p className="vc-note"><Check size={14} /> Local admin account{cfg.local_admins.length === 1 ? '' : 's'}: <b>{cfg.local_admins.join(', ')}</b>. Sign in with {cfg.local_admins.length === 1 ? 'it' : 'one'} after the switch.</p>}
            {accountsMode(f.accounts_mode) === 'local' && (
              <label className="vc-field vc-gap-top"><span>Registration</span>
                <select className="form-input" value={f.registration || 'closed'} onChange={e => set('registration', e.target.value)}><option value="open">Anyone can make an account</option><option value="closed">Closed - no new accounts</option></select></label>
            )}
          </div></div>
          <AddressesCard f={f} set={set} />
          <UnsavedBar changed={changed} bar={bar} busy={busy === 'save'} disabled={needLocalAdmin} onReset={reset} onSave={() => save({ ...(cfg.accounts_mode_env ? {} : { accounts_mode: f.accounts_mode }), registration: f.registration, public_url: f.public_url, [NOOKARA_URL_FIELD]: nookaraUrl(f) })} />
        </>
      )}
      {tab === 'addresses' && !managed && (
        <>
          <AddressesCard f={f} set={set} />
          <UnsavedBar changed={changed} bar={bar} busy={busy === 'save'} onReset={reset} onSave={() => save({ public_url: f.public_url, [NOOKARA_URL_FIELD]: nookaraUrl(f) })} />
        </>
      )}
      {tab === 'voice' && managed && !managed.limits?.custom_voice_keys && (
        <>
          <p className="vc-note"><Mic size={14} /> Your plan uses Nookara's voice{nookaraInfo(cfg)?.voice?.cap_minutes ? `, ${Number(nookaraInfo(cfg).voice.cap_minutes).toLocaleString()} minutes a month` : ''}.</p>
        </>
      )}
      {tab === 'voice' && (
        <PlanGate block={managed && !managed.limits?.custom_voice_keys ? { what: 'custom_voice_keys', plan: managed.plan } : null}>
          <p className="vc-dialog-sub">Voice channels run on Cloudflare Realtime. Make an app and a TURN key in your Cloudflare dashboard and paste them here. Secrets are never shown again once saved.</p>
          <label className="vc-field"><span>Realtime app ID</span><input className="form-input" value={voice.cf_app_id || ''} onChange={e => setVoice('cf_app_id', e.target.value)} /></label>
          <label className="vc-field"><span>Realtime app secret {cfg.voice?.has_app_secret && <em className="vc-set"><Check size={12} /> set</em>}</span><input className="form-input" type="password" autoComplete="off" placeholder={cfg.voice?.has_app_secret ? 'Set - leave blank to keep it' : ''} value={secrets.cf_app_secret} onChange={e => setSecrets(s => ({ ...s, cf_app_secret: e.target.value }))} /></label>
          <label className="vc-field"><span>TURN key ID</span><input className="form-input" value={voice.cf_turn_key_id || ''} onChange={e => setVoice('cf_turn_key_id', e.target.value)} /></label>
          <label className="vc-field"><span>TURN key token {cfg.voice?.has_turn_token && <em className="vc-set"><Check size={12} /> set</em>}</span><input className="form-input" type="password" autoComplete="off" placeholder={cfg.voice?.has_turn_token ? 'Set - leave blank to keep it' : ''} value={secrets.cf_turn_token} onChange={e => setSecrets(s => ({ ...s, cf_turn_token: e.target.value }))} /></label>
          <UnsavedBar changed={changed} bar={bar} busy={busy === 'save'} onReset={reset} onSave={() => save({ voice: { cf_app_id: voice.cf_app_id || '', cf_turn_key_id: voice.cf_turn_key_id || '', cf_app_secret: secrets.cf_app_secret, cf_turn_token: secrets.cf_turn_token } })} />
        </PlanGate>
      )}
      {tab === 'nookara' && <NookaraTab origin={origin} cfg={cfg} setCfg={d => { setCfg(d); setF(d); }} save={save} busy={busy} />}
      {tab === 'admins' && (
        <>
          <p className="vc-dialog-sub">Admins can change this server's settings. They have no special power in the server itself unless they're a member with roles. {inst.isOwner ? '' : 'Only the owner can add or remove admins.'}</p>
          {!admins && <div className="vc-loading"><i /><i /><i /></div>}
          <div className="vc-rows">
            {admins && [admins.owner, ...admins.admins.filter(a => a.id !== admins.owner?.id)].filter(Boolean).map(a => (
              <div key={a.id} className="vc-list-row">
                <Avatar user={a} size={32} />
                <span className="vc-list-txt"><b>{a.username}</b><small className="vc-mono">{a.id}{a.id === admins.owner?.id ? ' - owner' : ''}</small></span>
                <span className="grow" />
                {inst.isOwner && a.id !== admins.owner?.id && <button type="button" className="vc-ico-btn danger" title="Remove admin" onClick={() => adminOp(a.id, false)}><Trash2 size={15} /></button>}
              </div>
            ))}
          </div>
          {inst.isOwner && (
            <form className="vc-field vc-gap-top" onSubmit={e => { e.preventDefault(); if (newAdmin.trim()) adminOp(newAdmin.trim(), true); }}><span>Add an admin by user ID</span>
              <div className="vc-row"><input className="form-input" placeholder="v:123 or l:7" value={newAdmin} onChange={e => setNewAdmin(e.target.value)} /><button type="submit" className="btn btn-primary" disabled={!newAdmin.trim()}><Plus size={14} /> Add</button></div>
              <small className="vc-hint">Nookara accounts are v:&lt;their Nookara ID&gt;, accounts of this server are l:&lt;number&gt;. People who have logged in once can be made admins; their ID shows with "Copy account ID" in developer mode.</small></form>
          )}
        </>
      )}
    </div>
  );
}
// the homeserver's public address and the Nookara it uses (both accounts modes)
const AddressesCard = ({ f, set }) => (
  <div className="card bf-ss-card"><div className="card-header"><span className="card-title"><Server size={15} /> Addresses</span></div><div className="card-body">
    <label className="vc-field"><span>Public address</span><input className="form-input" value={f.public_url || ''} onChange={e => set('public_url', e.target.value)} /><small className="vc-hint">The address people reach this server at. Nookara sign-ins are made out to it, so change it with care.</small></label>
    <label className="vc-field"><span>Nookara address</span><input className="form-input" value={nookaraUrl(f) || ''} onChange={e => set(NOOKARA_URL_FIELD, e.target.value)} /><small className="vc-hint">Which Nookara signs people in, and gives this server its services (both accounts modes).</small></label>
  </div></div>
);
// ── Nookara & directory: the relays (registration, voice minutes), the public directory listing, payouts for tiers ──
const ago = t => (t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
function NookaraTab({ origin, cfg, setCfg, save, busy }) {
  const inst = useChat(s => s.instances.find(i => i.origin === origin));
  const signedIn = useChat(s => s.signedIn);
  const [work, setWork] = useState('');
  const v = nookaraInfo(cfg) || {};
  const off = (nookaraRegistration(cfg) || 'auto') === 'off';
  const dir = v.directory || {};
  async function register() {
    setWork('register');
    try { const d = await apiFetch(`/api/v1${INST_REGISTER_NOOKARA}`, { inst: origin, method: 'POST' }); setCfg(d); toast(nookaraInfo(d)?.registered ? 'Registered with Nookara.' : 'Nookara said no - see below.', !!nookaraInfo(d)?.registered); }
    catch (e) { toast(errorText(e.message)); }
    setWork('');
  }
  // the owner proves ownership with a short proof the instance signs; that goes to Nookara with the owner's own Nookara login
  // (Ember's Nookara token never goes to the instance)
  // where paid-role credits go now (Nookara knows; the owner or the current payee may ask)
  const [payee, setPayee] = useState(undefined); // undefined loading, null couldn't tell, { linked, payee, linked_at, you }
  const loadPayee = () => apiFetch(`${EMBER_API}/instances/payout?url=${encodeURIComponent(origin)}`).then(setPayee).catch(() => setPayee(null));
  useEffect(() => { if (inst?.isOwner && signedIn && !off) loadPayee(); }, [origin, inst?.isOwner, signedIn, off]); // eslint-disable-line react-hooks/exhaustive-deps
  async function payouts() {
    setWork('payout');
    try {
      const a = await apiFetch('/api/v1/instance/owner-attestation', { inst: origin });
      await apiFetch(`${EMBER_API}/instances/payout`, { method: 'POST', body: JSON.stringify({ attestation: a.attestation }) });
      toast('Payouts for tiers now go to your Nookara account.', true);
      loadPayee();
    } catch (e) { toast(errorText(e.message)); }
    setWork('');
  }
  const voice = v.voice;
  return (
    <>
      <p className="vc-dialog-sub">Nookara gives this server push notifications, credit payments for paid roles, voice when you have no Cloudflare keys of your own, imports from Discord / Fluxer and a listing in the public directory. Nothing else is shared.</p>
      {!cfg.managed && <Toggle label="Use Nookara's services" hint={off ? 'Off: this server never contacts Nookara (no push, payments, voice minutes or directory).' : 'On: this server registers with Nookara and uses the services above.'} on={!off} disabled={busy === 'save'} onChange={on => save({ nookara_registration: on ? 'auto' : 'off' })} />}

      {!off && (
        <div className="vc-br-note vc-gap-top">
          <div className="vc-row"><p className="grow">{v.registered ? <><Check size={13} className="vc-inline-ico" /> <b>Registered</b>{v.trusted ? ' - trusted by Nookara' : ''}{v.registered_at ? ` since ${ago(v.registered_at)}` : ''}</> : <><TriangleAlert size={13} className="vc-inline-ico" /> <b>Not registered yet</b></>}</p>
            <button type="button" className="btn btn-surface btn-sm" disabled={!!work} onClick={register}><RefreshCw size={13} /> {work === 'register' ? 'Registering...' : 'Register now'}</button></div>
          {v.instance_id && <p>ID <span className="vc-mono">{v.instance_id}</span>{nookaraUrl(v) ? ` on ${hostOf(nookaraUrl(v))}` : ''}</p>}
          {v.last_error && <p className="vc-err"><TriangleAlert size={14} /> {errorText(v.last_error) === 'Something went wrong.' ? v.last_error : errorText(v.last_error)}</p>}
          <p>Voice: {v.voice_backend === 'direct' ? "your own Cloudflare keys" : voice ? (voice.cap_minutes == null ? `Nookara's voice, no limit (${Number(voice.used_minutes || 0).toLocaleString()} minutes this month)` : `Nookara's voice - ${Number(voice.used_minutes || 0).toLocaleString()} of ${Number(voice.cap_minutes).toLocaleString()} minutes used this month`) : 'not available'}</p>
          {voice?.cap_minutes != null && <div className="vc-game-bar vc-imp-bar"><i style={{ width: `${Math.min(100, (Number(voice.used_minutes || 0) / Math.max(1, voice.cap_minutes)) * 100)}%` }} /></div>}
        </div>
      )}
      <h3 className="vc-game-sec-title">Discover</h3>
      <p className="vc-dialog-sub">{cfg.listed ? (dir.hidden_by_staff ? "Listed, but Nookara's staff have hidden the listing." : dir.last_error ? `Listed - the last update failed: ${dir.last_error}` : `Listed in Discover${dir.pushed_at ? ` - updated ${ago(dir.pushed_at)}` : ''}.`) : 'Not listed in Discover.'} Show it in Discover and set its tags in Server &gt; Overview.</p>
      {inst?.isOwner && signedIn && !off && (
        <>
          <h3 className="vc-game-sec-title">Payouts</h3>
          <p className="vc-dialog-sub">Credits servers pay for tiers on this homeserver go to its owner's Nookara account. Paid roles pay each server's own owner instead (they link theirs in the server's roles shop).</p>
          {payee === undefined ? <div className="vc-loading"><i /><i /><i /></div> : payee?.linked && payee.payee ? (
            <div className="vc-list-row bf-payee">
              <Avatar user={{ username: payee.payee.username, pfp: payee.payee.pfp }} size={32} />
              <span className="vc-list-txt"><b>Payouts go to {payee.payee.username}{payee.you ? ' (you)' : ''}</b><small>Linked{payee.linked_at ? ` ${ago(payee.linked_at)}` : ''} - their Nookara account gets the credits from tiers.</small></span>
            </div>
          ) : <p className="vc-note"><TriangleAlert size={14} /> {payee === null ? "Couldn't check where payouts go right now." : "Not linked yet - servers can't buy tiers until an account is linked to receive the credits."}</p>}
          <div className="vc-dialog-btns"><span className="grow" /><button type="button" className="btn btn-primary" disabled={!!work || !v.registered} data-tip={v.registered ? undefined : 'Register with Nookara first'} onClick={payouts}>{work === 'payout' ? 'Linking...' : payee?.linked && payee.you ? 'Link again' : payee?.linked ? 'Send payouts to me instead' : 'Link payouts to my Nookara account'}</button></div>

        </>
      )}
    </>
  );
}

// ── Bridge bots (Settings > Homeservers > Bridges, for the homeserver's admins): its own Discord / Fluxer / Matrix bots
// (tokens are write-only; only the last 4 characters come back) ──
const BRIDGE_NAME = { discord: 'Discord', fluxer: 'Fluxer', matrix: 'Matrix' };
const BRIDGE_STATE = { off: 'Off', connecting: 'Connecting...', ready: 'Connected', waiting: 'Not connected - trying again soon', error: 'Stopped - check the token', stopped: 'Stopped' };
export function BridgeBots({ origin, onPlan, gated }) {
  const [d, setD] = useState(null);
  const [tok, setTok] = useState({ discord: '', fluxer: '', matrix: '' });
  const [hs, setHs] = useState(''); // the Matrix homeserver address being typed
  const [busy, setBusy] = useState('');
  const call = (o = {}) => hsCall(origin, '/api/v1/bridge/settings', o);
  useEffect(() => { if (gated) return undefined; let live = true; const load = () => call().then(x => live && setD(x.bridges)).catch(e => { if (!live) return; const p = planOf(e); if (p) { live = false; onPlan?.({ ...p, what: 'bridges' }); } else toast(errorText(e.message)); }); load(); const t = setInterval(load, 5000); return () => { live = false; clearInterval(t); }; }, [gated]); // eslint-disable-line react-hooks/exhaustive-deps
  async function put(p, token, extra = {}) {
    setBusy(p);
    try { const x = await call({ method: 'PATCH', body: { [p]: { token, ...extra } } }); setD(x.bridges); setTok(t => ({ ...t, [p]: '' })); if (p === 'matrix') setHs(''); toast(token === null ? 'Removed.' : 'Saved.', true); }
    catch (e) {
      toast(e.message === 'invalid_token' ? `That ${BRIDGE_NAME[p]} token didn't work.${p === 'matrix' ? ' Check that it belongs to an account on that homeserver.' : ''}`
        : e.message === 'invalid_homeserver' ? "That homeserver address can't be used. It has to be a public https address, like https://matrix.org."
          : e.message === 'platform_unreachable' ? `Couldn't reach ${BRIDGE_NAME[p]} at that address.` : errorText(e.message));
    }
    setBusy('');
  }
  // bridged members (PROTOCOL §16.8): the bot asks for the privileged member + presence intents
  async function setMembers(p, on) {
    setBusy(p);
    try { const x = await call({ method: 'PATCH', body: { [p]: { members: on } } }); setD(x.bridges); } catch (e) { toast(errorText(e.message)); }
    setBusy('');
  }
  if (!d && !gated) return <div className="vc-loading"><i /><i /><i /></div>;
  const dd = d || {}; // (gated by the plan: the form shows empty behind the overlay)
  return (
    <>
      <h3 className="vc-game-sec-title">Bridge bots</h3>
      <p className="vc-dialog-sub">Bridges carry messages between the servers on this homeserver and Discord{dd.matrix ? ', Fluxer or Matrix' : ' or Fluxer'} with <b>your own bot</b>. Make a bot in the platform's developer portal (Discord: turn on the Message Content intent) and paste its token here. Each server then links itself in its own Server settings &gt; Bridge, and picks channels in each channel's settings.</p>
      {['discord', 'fluxer'].map(p => {
        const b = dd[p] || {};
        return (
          <div key={p} className="vc-br-note vc-gap-top">
            <div className="vc-row"><PlatformIcon p={p} size={20} /><p className="grow"><b>{p === 'discord' ? 'Discord' : 'Fluxer'}</b> - {b.configured ? `${BRIDGE_STATE[b.state] || b.state}${b.bot ? ` as ${b.bot.username}` : ''}` : 'no bot'}</p>
              {b.configured && b.source !== 'env' && <button type="button" className="btn btn-danger btn-sm" disabled={!!busy} onClick={() => put(p, null)}><Trash2 size={13} /> Remove</button>}</div>
            {b.error && <p className="vc-err"><TriangleAlert size={14} /> {b.error}</p>}
            {b.source === 'env' && <p className="vc-hint">Set by the server's environment ({p === 'discord' ? SERVER_ENV.discord : SERVER_ENV.fluxer}).</p>}
            {b.configured && 'members' in b && <Toggle label="Show bridged members" hint={`Servers can list the people in their linked ${BRIDGE_NAME[p]} server, with their status and activity.${p === 'discord' ? ' Turn on the Server Members and Presence intents for the bot in the Discord Developer Portal first.' : ''}`} on={b.members !== 'off'} disabled={!!busy} onChange={v => setMembers(p, v)} />}
            {b.members === 'intents_refused' && <p className="vc-err"><TriangleAlert size={14} /> {BRIDGE_NAME[p]} refused the member intents, so members are off. Turn on Server Members and Presence for the bot in the developer portal, then switch this off and on again.</p>}
            <form className="vc-row" onSubmit={e => { e.preventDefault(); if (tok[p].trim()) put(p, tok[p].trim()); }}>
              <input className="form-input" type="password" autoComplete="off" placeholder={b.token ? `Saved (${b.token}) - paste a new one to replace it` : 'Bot token'} value={tok[p]} onChange={e => setTok(t => ({ ...t, [p]: e.target.value }))} />
              <button type="submit" className="btn btn-primary" disabled={!tok[p].trim() || !!busy}>{busy === p ? 'Checking...' : 'Save'}</button>
            </form>
          </div>
        );
      })}
      {dd.matrix && (() => { // a Matrix bot is an ordinary account: where it lives (its homeserver) and its access token
        const b = dd.matrix;
        const ready = (hs.trim() || b.homeserver) && (tok.matrix.trim() || b.token) && (hs.trim() || tok.matrix.trim());
        return (
          <div className="vc-br-note vc-gap-top">
            <div className="vc-row"><PlatformIcon p="matrix" size={20} /><p className="grow"><b>Matrix</b> - {b.configured ? `${b.state === 'error' ? 'Stopped - check the token' : BRIDGE_STATE[b.state] || b.state}${b.bot ? ` as ${b.bot.username}` : ''}` : 'no bot'}</p>
              {b.configured && b.source !== 'env' && <button type="button" className="btn btn-danger btn-sm" disabled={!!busy} onClick={() => put('matrix', null)}><Trash2 size={13} /> Remove</button>}</div>
            {b.error && <p className="vc-err"><TriangleAlert size={14} /> {b.error === 'invalid_token' ? 'The homeserver no longer accepts this token. Paste a new one.' : b.error}</p>}
            {b.source === 'env' && <p className="vc-hint">Set by the server's environment ({SERVER_ENV.matrix_homeserver}, {SERVER_ENV.matrix_token}).</p>}
            <p className="vc-hint">Make an ordinary Matrix account for the bot on any homeserver, then paste that homeserver's address and the account's access token (in Element: Settings &gt; Help &amp; About &gt; Access Token). Invite the bot to the rooms you want to bridge. Rooms with encryption on can't be bridged.</p>
            <form className="vc-br-mx" onSubmit={e => { e.preventDefault(); if (ready) put('matrix', tok.matrix.trim(), hs.trim() ? { homeserver: hs.trim() } : {}); }}>
              <input className="form-input" type="text" autoComplete="off" spellCheck={false} aria-label="Matrix homeserver address" placeholder={b.homeserver ? `Homeserver: ${b.homeserver}` : 'Homeserver address, e.g. https://matrix.org'} value={hs} onChange={e => setHs(e.target.value)} />
              <div className="vc-row">
                <input className="form-input" type="password" autoComplete="off" aria-label="Matrix access token" placeholder={b.token ? `Saved (${b.token}) - paste a new one to replace it` : 'Access token'} value={tok.matrix} onChange={e => setTok(t => ({ ...t, matrix: e.target.value }))} />
                <button type="submit" className="btn btn-primary" disabled={!ready || !!busy}>{busy === 'matrix' ? 'Checking...' : 'Save'}</button>
              </div>
            </form>
          </div>
        );
      })()}
    </>
  );
}
