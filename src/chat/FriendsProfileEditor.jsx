// Settings > Profile > "Friends-only profile": a second picture, banner, name, pronouns and bio that only your friends see
// (Nookara /account/friends-profile). Anything left empty shows the global profile's value; server profiles still win.
import { useEffect, useState } from 'react';
import { apiFetch, uploadMedia } from '../api.js';
import ImageCropper from '../components/ImageCropper.jsx';
import { pictureAccept } from './accept.js';

const fields = p => ({ display_name: p?.display_name || '', bio: p?.bio || '', pronouns: p?.pronouns || '' });

export default function FriendsProfileEditor({ onDirty }) {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(fields());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [crop, setCrop] = useState(null);
  const changed = !!profile && JSON.stringify(form) !== JSON.stringify(fields(profile));
  useEffect(() => { apiFetch('/account/friends-profile').then(d => { setProfile(d.profile); setForm(fields(d.profile)); }).catch(() => setMsg({ type: 'error', text: "Couldn't load it." })); }, []);
  useEffect(() => { onDirty?.(changed); }, [changed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onDirty?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(work, done) {
    setBusy(true); setMsg(null);
    try { const d = await work(); setProfile(d.profile); if (done) { setForm(fields(d.profile)); setMsg({ type: 'success', text: done }); } }
    catch (e) { setMsg({ type: 'error', text: e.data?.message || (e.message === 'bio_too_long' ? 'That bio is too long.' : "That didn't work. Try again?") }); }
    setBusy(false);
  }
  const set = k => e => setForm({ ...form, [k]: e.target.value });
  const any = profile && Object.values(profile).some(Boolean);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 520 }}>
      <p className="vc-hint">Only your friends see this. Empty fields show your global profile, and server profiles still come first.</p>
      {['pfp', 'banner'].map(kind => (
        <div key={kind} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {profile?.[`${kind}_url`] && <img src={profile[`${kind}_url`]} alt="" style={{ width: kind === 'pfp' ? 56 : 168, height: 56, borderRadius: kind === 'pfp' ? '50%' : 6, objectFit: 'cover' }} />}
          <label className="btn btn-surface">
            {kind === 'pfp' ? 'Upload picture' : 'Upload banner'}
            <input type="file" accept={pictureAccept("image/*")} hidden disabled={busy || !profile} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) setCrop({ kind, file }); }} />
          </label>
          {profile?.[`${kind}_url`] && <button type="button" className="btn btn-surface" disabled={busy} onClick={() => run(() => apiFetch(`/account/friends-profile/${kind}`, { method: 'DELETE' }))}>Remove</button>}
        </div>
      ))}
      <input className="form-input" placeholder="Display name" maxLength={32} value={form.display_name} onChange={set('display_name')} />
      <input className="form-input" placeholder="Pronouns" maxLength={40} value={form.pronouns} onChange={set('pronouns')} />
      <textarea className="form-input" placeholder="About me" rows={4} value={form.bio} onChange={set('bio')} />
      {msg && <div className={`inline-msg ${msg.type}`}>{msg.text}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-primary" disabled={busy || !changed} onClick={() => run(() => apiFetch('/account/friends-profile', { method: 'PATCH', body: JSON.stringify(form) }), 'Saved.')}>Save</button>
        {any && <button type="button" className="btn btn-surface" disabled={busy} onClick={() => run(() => apiFetch('/account/friends-profile', { method: 'DELETE' }), 'Removed. Friends see your global profile.')}>Remove friends-only profile</button>}
      </div>
      {crop && <ImageCropper file={crop.file} aspect={crop.kind === 'banner' ? 3 : 1} round={crop.kind === 'pfp'} title={crop.kind === 'banner' ? 'Crop your banner' : 'Crop your avatar'} onCancel={() => setCrop(null)}
        onDone={box => { const { kind, file } = crop; setCrop(null); run(() => uploadMedia(`/account/friends-profile/${kind}`, file, box)); }} />}
    </div>
  );
}
