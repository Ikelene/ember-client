// Settings > Profile > "Friends-only profile": a second picture, banner, name, pronouns and bio that only your friends see
// (Nookara /account/friends-profile). Laid out like the global editor (ProfileEditor.jsx): fields on the left, the live
// preview card on the right, changes saved from the unsaved-changes bar. Anything left empty shows the global profile's
// value, so the preview falls back to it; server profiles still win.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldAlert, LogIn, Smile } from 'lucide-react';
import { api, apiFetch, uploadMedia } from '../api.js';
import ImageCropper from '../components/ImageCropper.jsx';
import { HeadBar } from './unsaved.jsx';
import { inMemory, cropPreview } from './cropImage.js';
import { warnImage } from './imgHints.js';
import { pictureAccept } from './accept.js';
import { PopoutCard } from './ProfilePopout.jsx';
import { localTimeFrom } from './profileActions.js';
import EmojiPicker from './EmojiPicker.jsx';
import { bioLength, bioEmojiCount, BIO_EMOJI_MAX } from './bioLength.js';
import { useChat, useScopeStatus, loginAgain, forgetProfile } from './store.js';

const PICTURES = 'image/jpeg,image/png,image/gif,image/webp';
const fields = p => ({ displayName: p?.display_name || '', bio: p?.bio || '', pronouns: p?.pronouns || '' });
const ERRORS = {
  file_too_large: 'That picture is too big (15 MB at most).',
  bad_image: "That picture couldn't be read.",
  upload_suspended: 'Your uploads are suspended right now.',
  bio_too_many_emojis: `Bios can have at most ${BIO_EMOJI_MAX} custom emojis.`,
};

export default function FriendsProfileEditor({ onDirty }) {
  const [loaded, setLoaded] = useState(null); // { user: the global account, profile: the friends-only one }
  const [loadErr, setLoadErr] = useState('');
  useEffect(() => {
    Promise.all([api.getMe(), apiFetch('/account/friends-profile')])
      .then(([user, d]) => setLoaded({ user, profile: d.profile }))
      .catch(() => setLoadErr("Couldn't load your friends-only profile."));
  }, []);
  if (loadErr) return <div className="inline-msg error">{loadErr}</div>;
  if (!loaded) return <div className="bf-sd-loading">Loading your profile...</div>;
  return <Editor user={loaded.user} initial={loaded.profile} onDirty={onDirty} />;
}

function Editor({ user, initial, onDirty }) {
  const lock = useScopeStatus('ACCOUNT_WRITE');
  const locked = !!lock;
  const presence = useChat(s => s.presence[s.me?.username]);
  const global = user.profile || {};
  const account = user.account || {};
  const bioLimit = user.bio_limit ?? 200;
  const [saved, setSaved] = useState(initial); // what Nookara holds
  const [f, setF] = useState(() => fields(initial));
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const base = fields(saved);
  const fieldsDirty = Object.keys(f).some(k => f[k] !== base[k]);
  // pictures wait for Save changes too: { file, crop, url } or 'remove' (back to the global one)
  const [media, setMedia] = useState({});
  const dirty = fieldsDirty || !!media.pfp || !!media.banner;
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);
  const [justSaved, setJustSaved] = useState(false);
  const [shake, setShake] = useState(0);
  const nudge = () => setShake(n => n + 1);
  useEffect(() => { onDirty?.(dirty, nudge); }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onDirty?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = e => { e.preventDefault(); e.returnValue = ''; };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => { if (!shake) return undefined; const t = setTimeout(() => setShake(0), 700); return () => clearTimeout(t); }, [shake]);

  const bioLen = bioLength(f.bio), bioEmojis = bioEmojiCount(f.bio);
  const bioRef = useRef(null);
  const [bioPick, setBioPick] = useState(null); // the emoji button's rect while the picker is open
  function addToBio(tok) {
    const ta = bioRef.current;
    const at = ta ? ta.selectionStart : f.bio.length, end = ta ? ta.selectionEnd : at;
    const next = f.bio.slice(0, at) + tok + f.bio.slice(end);
    if (bioLength(next) > bioLimit || bioEmojiCount(next) > BIO_EMOJI_MAX) return;
    set('bio', next);
    requestAnimationFrame(() => { if (ta) { ta.focus(); ta.setSelectionRange(at + tok.length, at + tok.length); } });
  }

  const pfpInput = useRef(null);
  const bannerInput = useRef(null);
  const [cropping, setCropping] = useState(null);
  const pick = (e, type) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) { setMsg(null); warnImage(file, type === 'pfp' ? 'pfp' : 'banner', false, { cropped: true }); inMemory(file).catch(() => file).then(x => setCropping({ type, file: x })); } };
  const dropMedia = type => setMedia(x => { if (x[type]?.url) URL.revokeObjectURL(x[type].url); const n = { ...x }; delete n[type]; return n; });
  async function stage(type, file, crop) {
    setCropping(null);
    const url = await cropPreview(file, crop).catch(() => URL.createObjectURL(file));
    setMedia(x => { if (x[type]?.url) URL.revokeObjectURL(x[type].url); return { ...x, [type]: { file, crop, url } }; });
  }
  const remove = type => setMedia(x => { if (x[type]?.url) URL.revokeObjectURL(x[type].url); return { ...x, [type]: 'remove' }; });
  const mediaRef = useRef(media); mediaRef.current = media;
  useEffect(() => () => Object.values(mediaRef.current).forEach(m => m?.url && URL.revokeObjectURL(m.url)), []);
  const own = type => (media[type] === 'remove' ? null : media[type]?.url || saved?.[`${type}_url`] || null); // the friends-only picture

  const done = () => { forgetProfile(account.username); setJustSaved(true); setTimeout(() => setJustSaved(false), 1400); };
  const fail = e => { setMsg({ type: 'error', text: ERRORS[e.message] || e.data?.message || (e.message === 'bio_too_long' ? `Bio too long (max ${bioLimit} characters).` : "Couldn't save - try again.") }); nudge(); };
  async function save() {
    if (bioLen > bioLimit) return fail(new Error('bio_too_long'));
    if (bioEmojis > BIO_EMOJI_MAX) return fail(new Error('bio_too_many_emojis'));
    setSaving(true); setMsg(null);
    try {
      if (fieldsDirty) {
        const d = await apiFetch('/account/friends-profile', { method: 'PATCH', body: JSON.stringify({ display_name: f.displayName.trim(), bio: f.bio, pronouns: f.pronouns.trim() }) });
        setSaved(d.profile); setF(fields(d.profile));
      }
      for (const type of ['pfp', 'banner']) {
        const m = media[type];
        if (!m) continue;
        const d = m === 'remove' ? await apiFetch(`/account/friends-profile/${type}`, { method: 'DELETE' }) : await uploadMedia(`/account/friends-profile/${type}`, m.file, m.crop);
        setSaved(d.profile);
        dropMedia(type);
      }
      done();
    } catch (e) { fail(e); }
    setSaving(false);
  }
  async function removeAll() {
    setSaving(true); setMsg(null);
    try {
      const d = await apiFetch('/account/friends-profile', { method: 'DELETE' });
      setSaved(d.profile); setF(fields(d.profile)); dropMedia('pfp'); dropMedia('banner');
      done();
    } catch (e) { fail(e); }
    setSaving(false);
  }

  // what friends will see: the friends-only value, else the global one
  const card = {
    username: account.username || '',
    display_name: f.displayName.trim() || account.display_name || '',
    pfp: own('pfp') || global.pfp || null,
    banner: own('banner') || global.banner || null,
    color: global.color || '',
    name_font: global.name_font?.name || null,
    name_effect: global.name_effect || null,
    color_gradient: global.color_gradient?.locked ? null : global.color_gradient || null,
    video_bg: global.video_bg && !global.video_bg.locked ? global.video_bg : null,
    bio: f.bio || global.bio || '',
    pronouns: f.pronouns.trim() || global.pronouns || '',
    website: global.website || '',
    badges: account.badges || [],
    rank: account.rank,
    created: account.joined_at || null,
    localTime: localTimeFrom({ timeZone: global.timezone }),
  };

  const picture = (type, noun, input) => (
    <div className="bf-pe-sec">
      <div className="bf-pe-label">{type === 'pfp' ? 'Avatar' : 'Banner'}</div>
      <div className="bf-pe-row">
        <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => input.current?.click()}>Change {noun}</button>
        {own(type) && <button type="button" className="btn btn-surface btn-sm" disabled={saving} onClick={() => (saved?.[`${type}_url`] ? remove(type) : dropMedia(type))}>Remove {noun}</button>}
        {media[type] && <button type="button" className="btn btn-surface btn-sm" disabled={saving} onClick={() => dropMedia(type)}>Undo</button>}
      </div>
      <input ref={input} type="file" accept={pictureAccept(PICTURES)} hidden onChange={e => pick(e, type)} />
      <div className="bf-pe-hint">{own(type) ? 'Only your friends see this one.' : `Friends see your global ${noun}.`} GIFs are saved as a still picture.</div>
    </div>
  );
  const any = saved && Object.values(saved).some(Boolean);

  return (
    <div className="bf-pe">
      <div className="bf-pe-intro">
        <h3>Friends-only profile</h3>
        <p>Only your friends see this. Anything left empty shows your global profile, and server profiles still come first.</p>
      </div>
      {locked && (
        <div className="bf-pe-lock" role="status">
          <ShieldAlert size={18} />
          <span>{lock === 'disabled' ? 'An admin turned off profile editing for your account.' : "Ember doesn't have permission to edit your profile."}</span>
          {lock !== 'disabled' && <button type="button" className="btn btn-primary btn-sm" onClick={loginAgain}><LogIn size={14} /> Log in again</button>}
        </div>
      )}
      <div className="bf-pe-cols">
        <fieldset className={`bf-pe-form${locked ? ' locked' : ''}`} disabled={locked}>
          <div className="bf-pe-sec">
            <div className="bf-pe-label">Display name</div>
            <div className="bf-pe-row">
              <input className="form-input" type="text" placeholder={account.display_name || account.username} maxLength={40} autoComplete="off" value={f.displayName} onChange={e => set('displayName', e.target.value)} />
              {f.displayName && <button type="button" className="btn btn-surface btn-sm" onClick={() => set('displayName', '')}>Clear</button>}
            </div>
            <div className="bf-pe-hint">What your friends see instead of your usual name.</div>
          </div>

          <div className="bf-pe-sec">
            <div className="bf-pe-label">Pronouns</div>
            <input className="form-input" type="text" placeholder={global.pronouns || 'e.g. she/her'} maxLength={40} autoComplete="off" value={f.pronouns} onChange={e => set('pronouns', e.target.value)} />
            <div className="bf-pe-hint">Shown under your name on your profile.</div>
          </div>

          {picture('pfp', 'avatar', pfpInput)}
          {picture('banner', 'banner', bannerInput)}

          <div className="bf-pe-sec">
            <div className="bf-pe-label">About me</div>
            <div className="bf-pe-bio">
              <textarea ref={bioRef} className="form-textarea" placeholder="Something just for your friends..." value={f.bio} onChange={e => set('bio', e.target.value)} rows={5} />
              <button type="button" className="bf-pe-bio-emoji vc-emoji-btn" aria-label="Add an emoji" data-tip="Emoji" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setBioPick(p => (p ? null : r)); }}><Smile size={18} /></button>
            </div>
            {bioPick && createPortal(
              <div className="vc-react-pop bf-pe-emoji-pop" style={{ left: Math.max(8, Math.min(bioPick.right - 352, innerWidth - 360)), top: bioPick.top - 438 > 8 ? bioPick.top - 438 : Math.max(8, Math.min(bioPick.bottom + 8, innerHeight - 438)) }}>
                <EmojiPicker personalOnly onPick={addToBio} onClose={() => setBioPick(null)} />
              </div>,
              document.body,
            )}
            <div className={`bf-pe-hint${bioLen > bioLimit || bioEmojis > BIO_EMOJI_MAX ? ' bad' : ''}`}>{bioLen} / {bioLimit} characters{bioEmojis ? `, ${bioEmojis} / ${BIO_EMOJI_MAX} custom emojis (each counts as one character)` : ''}. {'Supports markdown: **bold**, *italic*, __underline__, ~~strike~~, `code`, ||spoiler||, [links](https://...), lists, > quotes, -# small text and # headers.'}</div>
          </div>

          {any && (
            <div className="bf-pe-sec">
              <div className="bf-pe-label">Remove friends-only profile</div>
              <button type="button" className="btn btn-surface btn-sm" disabled={saving} onClick={removeAll}>Remove it</button>
              <div className="bf-pe-hint">Your friends will see your global profile again.</div>
            </div>
          )}
        </fieldset>

        <aside className="bf-pe-preview">
          <div className="bf-pe-preview-label">What friends see</div>
          <PopoutCard preview p={card} status={presence?.status || 'online'} custom={presence?.custom} />
        </aside>
      </div>

      <HeadBar><div className={`bf-pe-bar${dirty || justSaved ? ' on' : ''}${shake ? ' shake' : ''}${justSaved && !dirty ? ' saved' : ''}`} key={shake ? `s${shake}` : 'bar'} role="status" aria-hidden={!(dirty || justSaved)}>
        <span className="bf-pe-bar-text">{justSaved && !dirty ? 'Saved!' : msg?.type === 'error' ? msg.text : 'You have unsaved changes.'}</span>
        {dirty && <button type="button" className="bf-pe-bar-reset" onClick={() => { setF(base); setMsg(null); dropMedia('pfp'); dropMedia('banner'); }} disabled={saving}>Reset</button>}
        {dirty && <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</button>}
      </div></HeadBar>
      {msg && !dirty && <div className="inline-msg error">{msg.text}</div>}

      {cropping && createPortal(
        <div className="bf-pe-crop">
          <ImageCropper file={cropping.file} aspect={cropping.type === 'banner' ? 3 : 1} round={cropping.type === 'pfp'}
            title={cropping.type === 'banner' ? 'Crop your banner' : 'Crop your avatar'}
            onCancel={() => setCropping(null)} onDone={crop => stage(cropping.type, cropping.file, crop)} />
        </div>,
        document.body,
      )}
    </div>
  );
}
