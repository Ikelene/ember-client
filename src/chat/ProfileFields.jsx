// Custom profile fields and played games on a profile, and the cards in Settings that edit them.
//   <FieldFacts fields>        the simple ones, as facts on a profile's About tab
//   <NookaraFields id>         the same for a Nookara account, asked for by its user id
//   <PlayedGames username>     playtime per game: Hyperfocus and everywhere else (profile > Activity)
//   <ProfileFieldsPage>        Settings > Profile fields: my own fields (whatever app added them), and what they are for
//   <ProfileFieldsTip>         the bubble on the settings button that tells about them, once per account
//   <SavedGamesCard>           Settings > Privacy: the games that were saved, to hide or delete
import { useEffect, useState } from 'react';
import { Eye, EyeOff, Gamepad2, Plus, SquareUser, Trash2 } from 'lucide-react';
import { apiFetch } from '../api.js';
import { isRotur } from './rotur.js';
import { useChat, ask, toast, errorText, nookaraDomain, socialProfileById, forgetSocialProfile, socialAccount, patchState, getState } from './store.js';
import { socialFetch } from './socialApi.js';
import { viaProxy } from './mediaProxy.js';
import { normOrigin } from './ids.js';
import { SCard } from './settings/ui.jsx';
import { FIELD_ERRORS, editText, fieldLabel, keyFrom, playedText, playHistory, shownFields, simple, valueFrom } from './profileFields.js';
import './profile-fields.css';

export function FieldFacts({ fields }) {
  return shownFields(fields).map(f => <div className="pe-fact" key={f.key} title={f.key}><b>{f.label}</b><span className="pf-value">{f.text}</span></div>);
}
export function NookaraFields({ id }) {
  const [fields, setFields] = useState(null);
  const signedIn = useChat(s => !!socialAccount(s)); // (a homeserver is only asked for someone who is signed in)
  useEffect(() => {
    let live = true;
    setFields(null);
    if (id != null && signedIn) Promise.resolve(socialProfileById(`v:${id}@${nookaraDomain()}`)).then(p => live && setFields(p?.fields || null)).catch(() => {});
    return () => { live = false; };
  }, [id, signedIn]);
  return <FieldFacts fields={fields} />;
}

export function PlayedGames({ username }) {
  const [list, setList] = useState(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    setList(null); setAll(false);
    apiFetch(`/hyperfocus/profile/${encodeURIComponent(username)}`).then(d => live && setList(d?.private ? [] : playHistory(d))).catch(() => live && setList([]));
    return () => { live = false; };
  }, [username]);
  if (!list?.length) return null;
  return (
    <div className="pf-games">
      <div className="vc-sec-t">Games played</div>
      {(all ? list : list.slice(0, 6)).map(g => (
        <div className="pf-game" key={`${g.source || 'hf'}${g.id}`}>
          <GameIcon src={g.icon} />
          <span><b>{g.name}</b><small>{playedText(g.seconds)}</small></span>
        </div>
      ))}
      {list.length > 6 && !all && <button type="button" className="btn btn-surface btn-sm" onClick={() => setAll(true)}>Show all {list.length}</button>}
    </div>
  );
}
function GameIcon({ src }) {
  const [bad, setBad] = useState(false);
  return <span className="pf-icon">{src && !bad ? <img src={viaProxy(src)} alt="" loading="lazy" onError={() => setBad(true)} /> : <Gamepad2 size={18} />}</span>;
}

const say = e => FIELD_ERRORS[e.message] || (e.status === 404 && e.message !== 'field_not_found' ? FIELD_ERRORS.not_found : errorText(e.message));
// ── the one-time bubble. Seen is kept with the account, never on this device: a Nookara account's in its notices (POST
// /account/notices/:id/seen), a homeserver account's in its settings there ──
const TIP = 'profile-fields', TIP_SETTING = 'seen_profile_fields';
export function ProfileFieldsTip({ onOpen }) {
  const show = useChat(s => s.fieldsTip);
  const signedIn = useChat(s => s.signedIn);
  const home = useChat(s => (!s.signedIn && s.home && !isRotur(s.home.account) && s.instances.find(i => i.origin === normOrigin(s.home.origin))?.status === 'open' ? normOrigin(s.home.origin) : null));
  useEffect(() => {
    let live = true;
    patchState({ fieldsTip: false });
    const ask = signedIn ? apiFetch('/account/notices').then(d => (d?.notices || []).includes(TIP))
      : home ? apiFetch('/chat/settings', { inst: home }).then(async d => !!d?.settings && d.settings[TIP_SETTING] !== true && !!(await socialFetch('/profile/fields')).fields)
      : Promise.resolve(false);
    ask.then(on => { if (live && on) patchState({ fieldsTip: true }); }).catch(() => {}); // (offline, or a homeserver without them: asked again next time)
    return () => { live = false; };
  }, [signedIn, home]);
  if (!show) return null;
  return (
    <div className="pf-tip" role="status">
      <b><SquareUser size={15} /> New: profile fields</b>
      <p>Put anything you like on your profile. Custom clients can add their own fields and show them however they want.</p>
      <div className="vc-dialog-btns">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { fieldsTipSeen(); onOpen(); }}>Have a look</button>
        <button type="button" className="btn btn-surface btn-sm" onClick={fieldsTipSeen}>Got it</button>
      </div>
    </div>
  );
}
function fieldsTipSeen() {
  const s = getState();
  if (!s.fieldsTip) return;
  patchState({ fieldsTip: false });
  if (s.signedIn) apiFetch(`/account/notices/${TIP}/seen`, { method: 'POST' }).catch(() => {});
  else if (s.home) apiFetch('/chat/settings', { method: 'PATCH', inst: normOrigin(s.home.origin), body: JSON.stringify({ [TIP_SETTING]: true }) }).catch(() => {});
}

export function ProfileFieldsPage() {
  useEffect(fieldsTipSeen, []); // (they found it)
  const where = useChat(s => (s.home ? s.home.domain : nookaraDomain()));
  const rotur = useChat(s => isRotur(s.home?.account));
  if (rotur) return <p className="vc-hint pf-intro">Your profile comes from your Rotur account, and Rotur accounts don't have profile fields here.</p>;
  return (
    <>
      <p className="vc-hint pf-intro">Profile fields are names and values kept with your account on {where}. Ember shows the simple ones on your profile. Other clients can add their own, like a theme, a badge or a save file, and show them however they want.</p>
      <ProfileFieldsCard />
    </>
  );
}
function ProfileFieldsCard() {
  const me = useChat(s => socialAccount(s)?.account?.id ?? socialAccount(s)?.id ?? null);
  const [fields, setFields] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(''), [value, setValue] = useState('');
  const [edits, setEdits] = useState({});
  useEffect(() => {
    let live = true;
    setFields(null); setErr(''); setEdits({});
    socialFetch('/profile/fields').then(d => live && setFields(d.fields || {})).catch(e => live && setErr(say(e)));
    return () => { live = false; };
  }, [me]);
  const run = async fn => {
    setBusy(true);
    try { await fn(); forgetSocialProfile(); return true; } catch (e) { toast(say(e)); return false; } finally { setBusy(false); }
  };
  const put = (key, v) => run(async () => { await socialFetch(`/profile/fields/${encodeURIComponent(key)}`, { method: 'PUT', body: { value: v } }); setFields(f => ({ ...f, [key]: v })); setEdits(({ [key]: _, ...rest }) => rest); });
  const remove = async key => {
    if (!(await ask({ title: `Remove ${fieldLabel(key)}?`, text: 'It disappears from your profile. An app that added it may need it, and can add it again.', confirm: 'Remove', danger: true }))) return;
    run(async () => { await socialFetch(`/profile/fields/${encodeURIComponent(key)}`, { method: 'DELETE' }); setFields(({ [key]: _, ...rest }) => rest); });
  };
  const add = async e => {
    e.preventDefault();
    const key = keyFrom(name);
    if (!key) { toast(FIELD_ERRORS.invalid_field_key); return; }
    if (Object.hasOwn(fields, key)) { toast(`You already have a field called ${key}.`); return; }
    if (value.trim() && await put(key, value.trim())) { setName(''); setValue(''); }
  };
  const keys = Object.keys(fields || {}).sort();
  return (
    <SCard title="Your fields" sub="Everyone who can see your profile can see these, on every homeserver.">
      {err && <div className="inline-msg">{err}</div>}
      {fields && !keys.length && <div className="vc-empty-note">No fields yet. Add your first one below.</div>}
      {fields && keys.map(key => {
        const v = fields[key], plain = simple(v), text = edits[key] ?? editText(v);
        return (
          <form className="pf-edit" key={key} onSubmit={e => { e.preventDefault(); if (text.trim()) put(key, valueFrom(text.trim(), v)); }}>
            <label><b>{fieldLabel(key)}</b><small>{key}</small>
              {plain ? <input className="form-input" value={text} maxLength={2000} disabled={busy} onChange={e => setEdits(x => ({ ...x, [key]: e.target.value }))} /> : <span className="pf-data">Data saved by an app</span>}</label>
            {edits[key] !== undefined && edits[key] !== editText(v) && <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !text.trim()}>Save</button>}
            <button type="button" className="btn btn-surface btn-sm" disabled={busy} title="Remove" aria-label={`Remove ${fieldLabel(key)}`} onClick={() => remove(key)}><Trash2 size={14} /></button>
          </form>
        );
      })}
      {fields && (
        <form className="pf-add" onSubmit={add}>
          <input className="form-input" value={name} maxLength={60} placeholder="Name, like Favourite game" aria-label="Field name" disabled={busy} onChange={e => setName(e.target.value)} />
          <input className="form-input" value={value} maxLength={2000} placeholder="Value" aria-label="Field value" disabled={busy} onChange={e => setValue(e.target.value)} />
          <button type="submit" className="btn btn-surface btn-sm" disabled={busy || !name.trim() || !value.trim()}><Plus size={14} /> Add</button>
        </form>
      )}
    </SCard>
  );
}

export function SavedGamesCard({ saving }) {
  const [games, setGames] = useState(null);
  const load = () => apiFetch('/chat/games').then(d => setGames(d.games || [])).catch(() => setGames(null));
  useEffect(() => { load(); }, []);
  if (!games) return null; // (Nookara is older than this)
  const act = async (path, o, next) => { try { await apiFetch(path, o); setGames(next); } catch (e) { toast(errorText(e.message)); load(); } };
  const wipe = async () => { if (await ask({ title: 'Delete all saved games?', text: "The playtime of every game below is gone for good. Your Hyperfocus playtime isn't touched.", confirm: 'Delete all', danger: true })) act('/chat/games', { method: 'DELETE' }, []); };
  return (
    <div className="card pf-saved">
      <div className="card-header"><span className="card-title">Saved games</span>{games.length > 0 && <button type="button" className="btn btn-surface btn-sm" onClick={wipe}><Trash2 size={14} /> Delete all</button>}</div>
      <div className="card-body">
        <p className="vc-hint">{saving ? 'Games you play outside Hyperfocus while your activity is shared. They are on your profile and in website embeds. Hidden games stay hidden when you play them again.' : 'Saving is off. Games that were saved before are still on your profile until you hide or delete them.'}</p>
        {games.map(g => (
          <div className={`pf-game${g.hidden ? ' hidden' : ''}`} key={g.id}>
            <GameIcon src={g.icon} />
            <span><b>{g.name}</b><small>{playedText(g.seconds)}{g.hidden ? ', hidden' : ''}</small></span>
            <button type="button" className="btn btn-surface btn-sm" title={g.hidden ? 'Show on my profile' : 'Hide from my profile'} aria-label={`${g.hidden ? 'Show' : 'Hide'} ${g.name}`}
              onClick={() => act(`/chat/games/${g.id}`, { method: 'PATCH', body: JSON.stringify({ hidden: !g.hidden }) }, games.map(x => (x.id === g.id ? { ...x, hidden: !g.hidden } : x)))}>{g.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
            <button type="button" className="btn btn-surface btn-sm" title="Delete" aria-label={`Delete ${g.name}`} onClick={() => act(`/chat/games/${g.id}`, { method: 'DELETE' }, games.filter(x => x.id !== g.id))}><Trash2 size={14} /></button>
          </div>
        ))}
        {!games.length && <div className="vc-empty-note">No saved games yet.</div>}
      </div>
    </div>
  );
}
