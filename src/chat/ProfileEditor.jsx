import { isRotur, ROTUR_DOMAIN } from './rotur.js';
import { HeadBar } from './unsaved.jsx';
import { siteHref } from './hosts.js';
import { Handle } from './Handle.jsx';
// Settings > Profile in Ember: the Nookara profile editor (same fields + endpoints as /me#profile,
// components/tabs/ProfileTab.jsx) laid out like Fluxer: fields on the left, live "Profile preview" on the
// right (the same card as your bottom-left pop-out). Saving goes through the unsaved-changes bar.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldAlert, LogIn, Smile } from 'lucide-react';
import { api, uploadMedia } from '../api.js';
import { NameStyleEditor, VideoBgEditor, VIDEO_ERRORS } from './NameStyleEditor.jsx';
import { MyServerTag } from './ServerTag.jsx';
import { applyAccentColor } from '../theme.js';
import ImageCropper from '../components/ImageCropper.jsx';
import { inMemory } from './cropImage.js';
import { COUNTRIES, TIMEZONES } from '../profile-locales.js';
import { useChat, useScopeStatus, loginAgain, ask, patchState, getState, remember, forgetProfile, fullHandle, nookaraDomain } from './store.js';
import { HomeChip } from './homeLabels.jsx';
import { imgHint, warnImage } from './imgHints.js';
import { PopoutCard } from './ProfilePopout.jsx';
import { localTimeFrom } from './profileActions.js';
import ServerProfileEditor, { ProfileTargetPicker } from './ServerProfileEditor.jsx';
import { useProfileTargets, askLeave } from './serverProfile.js';
import { pictureAccept } from './accept.js';
import AccountProfileEditor from './AccountProfileEditor.jsx';
import FriendsProfileEditor from './FriendsProfileEditor.jsx';

import { accountTarget } from './accountProfileCore.js';
import EmojiPicker from './EmojiPicker.jsx';
import { bioLength, bioEmojiCount, BIO_EMOJI_MAX } from './bioLength.js';

const isHex = c => /^#[0-9a-f]{6}$/i.test(c || '');
const UPLOAD_ERRORS = {
  gif_pro_only: type => `Animated ${type === 'banner' ? 'banners' : 'profile pictures'} need Nookara Pro.`,
  file_too_large: () => 'That file is too big.',
  upload_suspended: () => 'Uploads are currently suspended on your account.',
};
// display names (Nookara display-names.js): what the server's refusals mean
const DISPLAY_NAME_ERRORS = {
  invalid_display_name: "That display name can't be used.",
  display_name_too_long: 'Display names are at most 32 characters.',
  display_name_bad_characters: 'Display names can only use letters, numbers, symbols and single spaces (no invisible or control characters).',
  display_name_at: "Display names can't start with @.",
  display_name_reserved: 'That name is reserved for Nookara and its staff - pick another.',
  display_name_impersonation: "That's a Nookara staff member's name - pick another.",
};
const RENAME_ERRORS = { invalid_username: 'Usernames are 2-32 letters, numbers, _ - or .', username_taken: 'That username is taken - pick another.', same_username: 'That is already your username.', no_free_rename: 'Your free username change has expired.' };

// onDirty(bool) lets the dialog ask before leaving with unsaved changes
// the cropped picture as it will look once saved (a still frame for GIFs; the server keeps them animated)
function cropPreview(file, crop) {
  return new Promise((resolve, reject) => {
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const c = crop || { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
        const k = Math.min(1, 1024 / Math.max(c.w, c.h));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(c.w * k)); cv.height = Math.max(1, Math.round(c.h * k));
        cv.getContext('2d').drawImage(img, c.x, c.y, c.w, c.h, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(src);
        cv.toBlob(b => (b ? resolve(URL.createObjectURL(b)) : reject(new Error('no_blob'))), 'image/png');
      } catch (e) { URL.revokeObjectURL(src); reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(src); reject(new Error('bad_image')); };
    img.src = src;
  });
}

// Settings > Profile: your global (Nookara) profile, or - picked in the dropdown - your profile on one Ember server (ServerProfileEditor)
// (signed out of Nookara there is no global one: only the profiles of accounts on servers that have their own. `open`: the target to start on)
export default function ProfileEditor({ onDirty, target: open }) {
  const targets = useProfileTargets();
  const signedIn = useChat(s => s.signedIn);
  const homeTarget = useChat(s => (s.home ? accountTarget(s.home.origin) : null)); // (a homeserver session: its own account's profile first)
  const [target, setTarget] = useState(open || (signedIn ? 'global' : (targets.some(t => t.sid === homeTarget) ? homeTarget : targets[0]?.sid) || 'global'));
  const dirtyRef = useRef(false);
  const track = (d, nudge) => { dirtyRef.current = !!d; onDirty?.(d, nudge); };
  const choose = async v => { if (v === target) return; if (dirtyRef.current && !(await askLeave())) return; dirtyRef.current = false; onDirty?.(false); setTarget(v); };
  const friends = target === 'friends' && signedIn;
  const cur = friends ? { sid: 'friends' } : targets.find(t => t.sid === target) || (signedIn ? null : targets.find(t => t.sid === homeTarget) || targets[0]) || null; // (a server that went away: back to the global one)
  // where the account lives (Matrix-style: the homeserver is part of who you are)
  const rotur = useChat(s => isRotur(s.home?.account));
  const livesOn = useChat(s => (s.home ? (isRotur(s.home.account) ? ROTUR_DOMAIN : s.home.domain) : s.signedIn && s.me ? nookaraDomain() : ''));
  const livesAs = useChat(s => (s.home ? s.home.account?.handle || '' : s.signedIn && s.me ? fullHandle(s.me.username) : '')); // (strings: a new object each time would redraw forever)
  const lives = livesOn ? { domain: livesOn, handle: livesAs } : null;
  if (!cur && !signedIn) return <div className="inline-msg">{rotur ? 'Your name, picture and profile come from your Rotur account. Change them on rotur.dev, and they update here when you next sign in.' : homeTarget ? 'Your homeserver is still connecting, or it has no profiles to edit. Try again in a moment.' : 'Sign in with Nookara to edit your profile.'}</div>;
  return (
    <>
      {lives && <p className="vc-hint bf-pe-home"><HomeChip domain={lives.domain} /> Your account lives on {lives.domain}. Everyone sees you as <Handle handle={lives.handle} />.</p>}
      {(targets.length > 0 || signedIn) && (
        <div className="bf-pe-target">
          <span className="bf-pe-target-label">Profile type</span>
          <ProfileTargetPicker value={cur ? cur.sid : 'global'} targets={targets} onChange={choose} noGlobal={!signedIn} />
        </div>
      )}
      {friends ? <FriendsProfileEditor onDirty={track} />
        : cur?.account ? <AccountProfileEditor key={cur.sid} origin={cur.account} onDirty={track} />
        : cur ? <ServerProfileEditor key={cur.sid} sid={cur.sid} onDirty={track} /> : <GlobalProfile onDirty={track} />}

    </>
  );
}

function GlobalProfile({ onDirty }) {
  const [user, setUser] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const presence = useChat(s => s.presence[s.me?.username]);

  const load = () => api.getMe().then(d => {
    setUser(d);
    // the rest of Ember (your panel, member lists, cached profile cards) picks up the new look
    const me = getState().me;
    if (me) {
      patchState({ me: { ...me, username: d.account.username, display_name: d.account.display_name || null, pfp: d.profile.pfp || null, color: d.profile.color || null, rank: d.account.rank, pro: !!d.account.pro } });
      remember([{ username: d.account.username, pfp: d.profile.pfp || null, color: d.profile.color || null, name_font: d.profile.name_font || null, name_effect: d.profile.name_effect || null, color_gradient: d.profile.color_gradient && !d.profile.color_gradient.locked ? d.profile.color_gradient : null }]);
      forgetProfile(d.account.username);
      dispatchEvent(new CustomEvent('vc-profile-changed', { detail: { username: d.account.username, display_name: d.account.display_name || null } })); // message headers refetch your pronouns + show your display name
    }
    applyAccentColor(d.profile.color);
    return d;
  });
  useEffect(() => { load().catch(() => setLoadErr("Couldn't load your profile.")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (loadErr) return <div className="inline-msg error">{loadErr}</div>;
  if (!user) return <div className="bf-sd-loading">Loading your profile...</div>;
  return <Editor user={user} reload={load} presence={presence} onDirty={onDirty} />;
}

function Editor({ user, reload, presence, onDirty }) {
  const lock = useScopeStatus('ACCOUNT_WRITE'); // this login (Ember app token) may not be allowed to edit the account
  const locked = !!lock;
  const profile = user.profile || {};
  const account = user.account || {};
  const username = account.username || '';
  const bioLimit = user.bio_limit ?? 200;
  const initial = () => ({ displayName: (account.display_name || '').trim(), bio: profile.bio || '', pronouns: (profile.pronouns || '').trim(), website: (profile.website || '').trim(), country: profile.country || '', timezone: profile.timezone || '', color: profile.color || '' });
  const [f, setF] = useState(initial);
  const [base, setBase] = useState(initial);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const fieldsDirty = Object.keys(f).some(k => (k === 'website' || k === 'pronouns' || k === 'displayName' ? f[k].trim() : f[k]) !== base[k]);
  // avatar / banner wait for Save changes too: { file, crop, url } (url = a cropped preview) or 'remove'
  const [media, setMedia] = useState({});
  // name font / hover animation / gradient (Nookara profile-cosmetics.js): saved with the rest; a locked gradient (Pro ended) stays as it is
  const pro = !!user.supporter;
  const lookFrom = () => ({ name_font: profile.name_font?.name || null, name_effect: profile.name_effect || null, color_gradient: profile.color_gradient || null });
  const [look, setLook] = useState(lookFrom);
  const [baseLook, setBaseLook] = useState(lookFrom);
  const lookChanges = {};
  if (look.name_font !== baseLook.name_font) lookChanges.name_font = look.name_font;
  if (look.name_effect !== baseLook.name_effect) lookChanges.name_effect = look.name_effect;
  if (JSON.stringify(look.color_gradient) !== JSON.stringify(baseLook.color_gradient)) lookChanges.color_gradient = look.color_gradient ? { angle: look.color_gradient.angle, stops: look.color_gradient.stops } : null;
  const lookDirty = Object.keys(lookChanges).length > 0;
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoErr, setVideoErr] = useState(null);
  async function uploadVideo(file) {
    setVideoBusy(true); setVideoErr(null);
    try { await uploadMedia('/media/video-bg', file); await reload(); } catch (e) { setVideoErr(VIDEO_ERRORS[e.message] || "That didn't upload. Try again?"); }
    setVideoBusy(false);
  }
  async function removeVideo() {
    setVideoBusy(true); setVideoErr(null);
    try { await api.clearVideoBg(); await reload(); } catch { setVideoErr("Couldn't remove it. Try again?"); }
    setVideoBusy(false);
  }
  const dirty = fieldsDirty || lookDirty || !!media.pfp || !!media.banner;
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);
  const [justSaved, setJustSaved] = useState(false);
  const [shake, setShake] = useState(0);
  useEffect(() => { onDirty?.(dirty, () => setShake(n => n + 1)); }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onDirty?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = e => { e.preventDefault(); e.returnValue = ''; };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => { if (!shake) return undefined; const t = setTimeout(() => setShake(0), 700); return () => clearTimeout(t); }, [shake]);

  // the bio: a custom emoji counts as one character, at most BIO_EMOJI_MAX of them (bioLength.js, the same rule as Nookara)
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
  async function save() {
    if (f.color && !isHex(f.color)) { setMsg({ type: 'error', text: 'Accent colours look like #9d8ad1.' }); setShake(n => n + 1); return; }
    if (bioLen > bioLimit) { setMsg({ type: 'error', text: `Bio too long (max ${bioLimit} characters).` }); setShake(n => n + 1); return; }
    if (bioEmojis > BIO_EMOJI_MAX) { setMsg({ type: 'error', text: `Bios can have at most ${BIO_EMOJI_MAX} custom emojis.` }); setShake(n => n + 1); return; }
    setSaving(true); setMsg(null);
    try {
      if (fieldsDirty || lookDirty) {
        const color = lookChanges.color_gradient ? lookChanges.color_gradient.stops[0] : f.color || null; // (a gradient: the plain colour is its first one)
        await api.updateMe({ display_name: f.displayName.trim() || null, bio: f.bio, pronouns: f.pronouns.trim(), timezone: f.timezone || undefined, country_code: f.country || undefined, website: f.website.trim(), color, ...lookChanges });
        const nf = { ...f, color: color || '', website: f.website.trim(), pronouns: f.pronouns.trim(), displayName: f.displayName.trim() };
        setF(nf); setBase(nf); setBaseLook(look);
      }
      for (const type of ['pfp', 'banner']) {
        const m = media[type];
        if (!m) continue;
        try {
          if (m === 'remove') await (type === 'banner' ? api.clearBanner() : api.clearPfp());
          else await uploadMedia(`/media/${type}`, m.file, m.crop);
        } catch (err) { throw Object.assign(err, { media: type, removing: m === 'remove' }); }
        dropMedia(type);
      }
      setJustSaved(true); setTimeout(() => setJustSaved(false), 1400);
      reload().catch(() => {});
    } catch (e) {
      if (e.media) {
        const what = e.media === 'banner' ? 'banner' : 'avatar';
        setMsg({ type: 'error', text: e.removing ? `Couldn't remove your ${what}.` : (UPLOAD_ERRORS[e.message] || (() => 'Upload failed. Try a smaller image.'))(e.media) });
        setShake(n => n + 1); setSaving(false); reload().catch(() => {});
        return;
      }
      const m = { bio_too_long: `Bio too long (max ${bioLimit} characters).`, bio_too_many_emojis: `Bios can have at most ${BIO_EMOJI_MAX} custom emojis.`, invalid_website: "That website link doesn't look right - use something like https://your-site.com", website_blocked_domain: "That website is on Nookara's blocked list.", bio_blocked_domain: `Your bio links to ${e.domain || 'a site'}, which is on Nookara's blocked list.`, pro_only: e.feature === 'name_font' ? 'That font comes with Nookara Pro.' : 'Gradient names come with Nookara Pro.', invalid_gradient: 'Gradients need 2 to 5 colours.', unknown_font: "That font isn't one of Nookara's.", unknown_effect: "That animation isn't one of Nookara's." };
      setMsg({ type: 'error', text: m[e.message] || DISPLAY_NAME_ERRORS[e.message] || "Couldn't save - try again." });
      setShake(n => n + 1);
    }
    setSaving(false);
  }

  // username (only while a free change is available, same as /me)
  const renameUntil = account.free_rename_until;
  const canRename = !!renameUntil && new Date(renameUntil) > new Date();
  const [renameOpen, setRenameOpen] = useState(false);
  const [newName, setNewName] = useState(username);
  const [renaming, setRenaming] = useState(false);
  const [renameMsg, setRenameMsg] = useState(null);
  async function doRename(e) {
    e.preventDefault();
    const name = newName.trim();
    if (!(await ask({ title: `Change your username to "${name}"?`, text: "This is your one free change and it can't be undone.", confirm: 'Change it' }))) return;
    setRenaming(true); setRenameMsg(null);
    try { await api.changeUsername(name); setRenameOpen(false); setRenameMsg({ type: 'success', text: 'Username changed.' }); await reload(); }
    catch (err) { setRenameMsg({ type: 'error', text: RENAME_ERRORS[err.message] || "Couldn't change it - try again." }); }
    setRenaming(false);
  }

  // avatar + banner: pick -> crop -> upload (the server cuts it, GIFs stay animated)
  const pfpInput = useRef(null);
  const bannerInput = useRef(null);
  const [cropping, setCropping] = useState(null);
  const [mediaMsg, setMediaMsg] = useState(null);
  // (a copy in memory: a photo straight from a phone's picker may not load as a picture, see cropImage.js inMemory)
  const pick = (e, type) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) { setMediaMsg(null); warnImage(file, type === 'pfp' ? 'pfp' : 'banner', false, { cropped: true }); inMemory(file).catch(() => file).then(f => setCropping({ type, file: f })); } };
  const dropMedia = type => setMedia(x => { if (x[type]?.url) URL.revokeObjectURL(x[type].url); const n = { ...x }; delete n[type]; return n; });
  async function stage(type, file, crop) {
    setCropping(null); setMediaMsg(null);
    const url = await cropPreview(file, crop).catch(() => URL.createObjectURL(file));
    setMedia(x => { if (x[type]?.url) URL.revokeObjectURL(x[type].url); return { ...x, [type]: { file, crop, url } }; });
  }
  const remove = type => setMedia(x => { if (x[type]?.url) URL.revokeObjectURL(x[type].url); return { ...x, [type]: 'remove' }; });
  const mediaRef = useRef(media); mediaRef.current = media;
  useEffect(() => () => Object.values(mediaRef.current).forEach(m => m?.url && URL.revokeObjectURL(m.url)), []);
  const shown = type => (media[type] === 'remove' ? null : media[type]?.url || profile[type] || null);

  const [visibility, setVisibility] = useState(profile.visibility || 'public');
  const [visMsg, setVisMsg] = useState(null);
  async function saveVisibility(v) {
    const prev = visibility;
    setVisibility(v); setVisMsg(null);
    try { await api.updateMe({ profile_visibility: v }); dispatchEvent(new Event('ember-profile-visibility')); setVisMsg({ type: 'success', text: 'Saved.' }); }
    catch { setVisibility(prev); setVisMsg({ type: 'error', text: "Couldn't save that - try again." }); }
  }

  const card = {
    username,
    display_name: f.displayName.trim(),
    pfp: shown('pfp'),
    banner: shown('banner'),
    color: f.color,
    ...look, color_gradient: look.color_gradient?.locked ? null : look.color_gradient,
    video_bg: profile.video_bg && !profile.video_bg.locked ? profile.video_bg : null,
    bio: f.bio,
    pronouns: f.pronouns.trim(),
    website: f.website.trim(),
    badges: account.badges || [],
    rank: account.rank,
    created: account.joined_at || null,
    localTime: localTimeFrom({ timeZone: f.timezone }),
  };

  return (
    <div className="bf-pe">
      <div className="bf-pe-intro">
        <h3>Profile customization</h3>
        <p>Edit your profile appearance and see a live preview</p>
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
            <div className="bf-pe-label">Username</div>
            <button type="button" className="btn btn-primary btn-sm" disabled={!canRename || renaming} onClick={() => { setRenameMsg(null); setNewName(username); setRenameOpen(true); }}>Change username</button>
            <div className="bf-pe-hint">{canRename ? `One free change, until ${new Date(renameUntil).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}.` : "You don't have a username change available."}</div>
            {canRename && renameOpen && (
              <form onSubmit={doRename} className="bf-pe-row">
                <input className="form-input" value={newName} onChange={e => setNewName(e.target.value)} maxLength={32} autoComplete="off" autoFocus />
                <button className="btn btn-primary btn-sm" type="submit" disabled={renaming || !newName.trim() || newName.trim() === username}>{renaming ? 'Changing...' : 'Change'}</button>
                <button className="btn btn-surface btn-sm" type="button" disabled={renaming} onClick={() => setRenameOpen(false)}>Cancel</button>
              </form>
            )}
            {renameMsg && <div className={`inline-msg ${renameMsg.type}`}>{renameMsg.text}</div>}
          </div>

          <div className="bf-pe-sec">
            <div className="bf-pe-label">Display name</div>
            <div className="bf-pe-row">
              <input id="bf-pe-display-name" className="form-input" type="text" placeholder="Your name, the way you like it" maxLength={40} autoComplete="off" value={f.displayName} onChange={e => set('displayName', e.target.value)} />
              {f.displayName && <button type="button" className="btn btn-surface btn-sm" onClick={() => set('displayName', '')}>Clear</button>}
            </div>
            <div className="bf-pe-hint">Shown instead of your username in Ember and on your profile. People still mention you as @{username}. Leave it empty to use your username.</div>
          </div>

          <div className="bf-pe-sec">
            <div className="bf-pe-label">Pronouns</div>
            <input className="form-input" type="text" placeholder="e.g. she/her" maxLength={40} autoComplete="off" value={f.pronouns} onChange={e => set('pronouns', e.target.value)} />
            <div className="bf-pe-hint">Shown under your name on your profile.</div>
          </div>

          <div className="bf-pe-sec">
            <div className="bf-pe-label">Avatar</div>
            <div className="bf-pe-row">
              <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => pfpInput.current?.click()}>Change avatar</button>
              {shown('pfp') && <button type="button" className="btn btn-surface btn-sm" disabled={saving} onClick={() => remove('pfp')}>Remove avatar</button>}
              {media.pfp && <button type="button" className="btn btn-surface btn-sm" disabled={saving} onClick={() => dropMedia('pfp')}>Undo</button>}
            </div>
            <input ref={pfpInput} type="file" accept={pictureAccept('image/jpeg,image/png,image/gif,image/webp')} hidden onChange={e => pick(e, 'pfp')} />
            <small className="vc-hint vc-img-hint">{imgHint('pfp', false)}</small>
          </div>

          <div className="bf-pe-sec">
            <div className="bf-pe-label">Banner</div>
            <div className="bf-pe-row">
              <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => bannerInput.current?.click()}>Change banner</button>
              {shown('banner') && <button type="button" className="btn btn-surface btn-sm" disabled={saving} onClick={() => remove('banner')}>Remove banner</button>}
              {media.banner && <button type="button" className="btn btn-surface btn-sm" disabled={saving} onClick={() => dropMedia('banner')}>Undo</button>}
            </div>
            <input ref={bannerInput} type="file" accept={pictureAccept('image/jpeg,image/png,image/gif,image/webp')} hidden onChange={e => pick(e, 'banner')} />
            <small className="vc-hint vc-img-hint">{imgHint('banner', false)}</small>
            {mediaMsg && <div className={`inline-msg ${mediaMsg.type}`}>{mediaMsg.text}</div>}
          </div>

          <div className="bf-pe-sec">
            <div className="bf-pe-label">Accent colour</div>
            <div className="bf-pe-row">
              <input type="text" className="form-input bf-pe-hex" value={f.color} onChange={e => set('color', e.target.value.trim())} placeholder="#9d8ad1" maxLength={7} spellCheck={false} />
              <label className="bf-pe-swatch" style={{ background: isHex(f.color) ? f.color : 'var(--surface-3)' }} data-tip="Pick a colour">
                <input type="color" value={isHex(f.color) ? f.color : '#9d8ad1'} onChange={e => set('color', e.target.value)} />
              </label>
              {f.color && <button type="button" className="btn btn-surface btn-sm" onClick={() => set('color', '')}>Reset</button>}
            </div>
            <div className="bf-pe-hint">Your name colour on your profile, and Nookara's theme colour everywhere for you.</div>
          </div>

          <div className="bf-pe-sec">
            <NameStyleEditor value={look} onChange={setLook} color={isHex(f.color) ? f.color : undefined} name={f.displayName.trim() || username} pro={pro} />
          </div>

          <div className="bf-pe-sec">
            <div className="bf-pe-label">Server tag</div>
            <MyServerTag />
          </div>

          <div className="bf-pe-sec">
            <VideoBgEditor video={profile.video_bg || null} pro={pro} busy={videoBusy} error={videoErr} onPick={uploadVideo} onRemove={removeVideo} />
          </div>

          <div className="bf-pe-sec">
            <div className="bf-pe-label">About me</div>
            <div className="bf-pe-bio">
              <textarea ref={bioRef} className="form-textarea" placeholder="Tell people a little about yourself..." value={f.bio} onChange={e => set('bio', e.target.value)} rows={5} />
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

          <div className="bf-pe-sec">
            <div className="bf-pe-label">Website</div>
            <input className="form-input" type="url" inputMode="url" placeholder="https://your-site.com" maxLength={200} value={f.website} onChange={e => set('website', e.target.value)} />
          </div>

          <div className="bf-pe-sec bf-pe-two">
            <div>
              <div className="bf-pe-label">Country</div>
              <select className="form-select" value={f.country} onChange={e => set('country', e.target.value)}>
                <option value="">Not specified</option>
                {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </div>
            <div>
              <div className="bf-pe-label">Profile local time</div>
              <select className="form-select" value={f.timezone} onChange={e => set('timezone', e.target.value)}>
                <option value="">Not shown</option>
                {TIMEZONES.map(tz => <option key={tz} value={tz}>{tz}</option>)}
              </select>
            </div>
          </div>
          <div className="bf-pe-hint bf-pe-hint-up">Other people only see your UTC offset (your local time), never the time zone itself.</div>

          <div className="bf-pe-sec">
            <div className="bf-pe-label">Profile visibility</div>
            <div className="bf-pe-vis">
              {[['public', 'Public', 'Anyone can see your full profile.'], ['friends', 'Friends only', 'Only friends see more than your name and picture.']].map(([v, title, desc]) => (
                <label key={v} className={`bf-pe-vis-opt${visibility === v ? ' on' : ''}`}>
                  <input type="radio" name="bf-profile-visibility" value={v} checked={visibility === v} onChange={() => saveVisibility(v)} />
                  <span><b>{title}</b><small>{desc}</small></span>
                </label>
              ))}
            </div>
            {visMsg && <div className={`inline-msg ${visMsg.type}`}>{visMsg.text}</div>}
          </div>

          <div className="bf-pe-sec">
            <div className="bf-pe-label">Profile badges</div>
            <a className="btn btn-surface btn-sm" href={siteHref(`/u/${encodeURIComponent(username)}?edit=badges`)} target="_blank" rel="noopener">Customize your Badge Arcade badges</a>
          </div>
        </fieldset>

        <aside className="bf-pe-preview">
          <div className="bf-pe-preview-label">Profile preview</div>
          <PopoutCard preview p={card} status={presence?.status || 'online'} custom={presence?.custom} />
        </aside>
      </div>

      <HeadBar><div className={`bf-pe-bar${dirty || justSaved ? ' on' : ''}${shake ? ' shake' : ''}${justSaved && !dirty ? ' saved' : ''}`} key={shake ? `s${shake}` : 'bar'} role="status" aria-hidden={!(dirty || justSaved)}>
        <span className="bf-pe-bar-text">{justSaved && !dirty ? 'Saved!' : msg?.type === 'error' ? msg.text : 'You have unsaved changes.'}</span>
        {dirty && <button type="button" className="bf-pe-bar-reset" onClick={() => { setF(base); setLook(baseLook); setMsg(null); dropMedia('pfp'); dropMedia('banner'); }} disabled={saving}>Reset</button>}
        {dirty && <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</button>}
      </div></HeadBar>

      {cropping && createPortal(
        <div className="bf-pe-crop">
          <ImageCropper
            file={cropping.file}
            aspect={cropping.type === 'banner' ? 3 : 1}
            round={cropping.type === 'pfp'}
            title={cropping.type === 'banner' ? 'Crop your banner' : 'Crop your avatar'}
            onCancel={() => setCropping(null)}
            onDone={crop => stage(cropping.type, cropping.file, crop)}
          />
        </div>,
        document.body,
      )}
    </div>
  );
}
