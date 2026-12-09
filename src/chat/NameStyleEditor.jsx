// The "Name style" and "Video background" parts of editing your profile (VELORA profile-cosmetics.js).
// The same file is in VELORA dashboard-src/src/lib/NameStyleEditor.jsx: keep the two together.
//   <NameStyleEditor value={{ name_font, name_effect, color_gradient }} onChange={v => ...} color="#hex" name="shown name" pro tr={...} />
//     value.color_gradient: { angle, stops } | null; with Pro off a saved one comes in with locked: true and can't be edited
//   <VideoBgEditor video={{ url, poster, locked? } | null} pro busy onPick={file => ...} onRemove={() => ...} tr={...} />
// tr(key, english, vars): the site passes its translations, Ember plain English.
import { useRef, useState } from 'react';
import { Lock, Minus, Plus, RotateCcw, Trash2, Upload, Video } from 'lucide-react';
import { NAME_FONTS, FREE_FONTS, NAME_EFFECTS, EFFECT_LABELS, LookName, VideoBg, lookOf, gradientCss } from './nameLook.jsx';

const en = (k, s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, x) => vars[x] ?? '') : s);
const HEX = /^#[0-9a-f]{6}$/i;
export const DEFAULT_GRADIENT = { angle: 90, stops: ['#ff7ac6', '#8a7dff'] };
const PRESETS = [
  ['#ff7ac6', '#8a7dff'], ['#ffb86b', '#ff5f6d'], ['#4facfe', '#00f2fe'], ['#43e97b', '#38f9d7'],
  ['#fddb92', '#d1fdff'], ['#a18cd1', '#fbc2eb'], ['#f83600', '#f9d423'], ['#30cfd0', '#330867'],
  ['#ff9a9e', '#fad0c4', '#fbc2eb'], ['#5ee7df', '#b490ca'], ['#e0c3fc', '#8ec5fc'], ['#ff0080', '#7928ca', '#2af598'],
];

export function NameStyleEditor({ value, onChange, color, name, pro, tr = en }) {
  const v = value || {};
  const set = patch => onChange({ ...v, ...patch });
  const g = v.color_gradient;
  const locked = !!g?.locked && !pro;
  const gradOn = !!g && !g.locked ? true : !!g?.locked;
  const stops = g?.stops || DEFAULT_GRADIENT.stops;
  const angle = Number.isFinite(+g?.angle) ? +g.angle : 90;
  const setGrad = patch => set({ color_gradient: { angle, stops, ...patch } });
  const preview = lookOf({ name_font: v.name_font, name_effect: v.name_effect, color_gradient: locked ? null : g });
  const hostRef = useRef(null);
  const fontName = v.name_font && typeof v.name_font === 'object' ? v.name_font.name : v.name_font || '';

  return (
    <div className="nk-style-ed">
      <div className="nk-style-preview" ref={hostRef} title={tr('me.profile.name_style.hover', 'Hover to play the animation')}>
        <LookName look={preview} color={HEX.test(color || '') ? color : undefined} hostRef={hostRef}>{name || 'Your name'}</LookName>
        <small>{v.name_effect ? tr('me.profile.name_style.hover', 'Hover to play the animation') : ' '}</small>
      </div>

      <div className="bf-pe-label">{tr('me.profile.name_style.font', 'Username font')}</div>
      <div className="nk-font-grid" role="listbox" aria-label={tr('me.profile.name_style.font', 'Username font')}>
        <button type="button" role="option" aria-selected={!fontName} className={`nk-font-opt${!fontName ? ' on' : ''}`} onClick={() => set({ name_font: null })}>
          <span className="nk-font-sample">Aa</span><small>{tr('me.profile.name_style.default_font', 'Default')}</small>
        </button>
        {Object.entries(NAME_FONTS).map(([n]) => {
          const look = lookOf({ name_font: { name: n } });
          const shut = !pro && !FREE_FONTS.has(n); // (a Pro font, and no Pro: shown with a lock, hover says how to get it)
          return (
            <button key={n} type="button" role="option" aria-selected={fontName === n} aria-disabled={shut || undefined}
              className={`nk-font-opt${fontName === n ? ' on' : ''}${shut ? ' locked' : ''}`} onClick={() => { if (!shut) set({ name_font: n }); }}
              title={shut ? tr('me.profile.name_style.font_locked', '{font} comes with Nookara Pro. Get Pro to unlock every font.', { font: n }) : n}>
              {shut && <Lock size={12} className="nk-font-lock" aria-hidden="true" />}
              <LookName look={look} className="nk-font-sample">{(name || 'Aa').slice(0, 10)}</LookName><small>{n}</small>
            </button>
          );
        })}
      </div>

      <div className="bf-pe-label">{tr('me.profile.name_style.effect', 'Hover animation')}</div>
      <div className="nk-chips">
        <button type="button" className={`nk-chip${!v.name_effect ? ' on' : ''}`} onClick={() => set({ name_effect: null })}>{tr('me.profile.name_style.none', 'None')}</button>
        {NAME_EFFECTS.map(fx => {
          const chipRef = { current: null };
          return (
            <button key={fx} type="button" ref={el => { chipRef.current = el; }} className={`nk-chip${v.name_effect === fx ? ' on' : ''}`} onClick={() => set({ name_effect: fx })}>
              <LookName look={lookOf({ name_effect: fx, color_gradient: fx === 'slide' && !locked && g ? g : null })} color={HEX.test(color || '') ? color : undefined} hostRef={chipRef}>{tr(`me.profile.name_style.fx_${fx}`, EFFECT_LABELS[fx])}</LookName>
            </button>
          );
        })}
      </div>

      <div className="bf-pe-label nk-label-row">
        {tr('me.profile.name_style.gradient', 'Gradient accent')}
        {!pro && <span className="nk-pro-tag"><Lock size={11} /> Pro</span>}
      </div>
      <div className="nk-chips">
        <button type="button" className={`nk-chip${!gradOn ? ' on' : ''}`} onClick={() => set({ color_gradient: null })}>{tr('me.profile.name_style.solid', 'Solid colour')}</button>
        <button type="button" className={`nk-chip${gradOn ? ' on' : ''}`} disabled={!pro} onClick={() => setGrad({})}>{tr('me.profile.name_style.gradient_on', 'Gradient')}</button>
      </div>
      {locked && <div className="bf-pe-hint nk-locked"><Lock size={12} /> {tr('me.profile.name_style.gradient_locked', 'Your gradient is saved but hidden while you don’t have Nookara Pro. It comes back when you resubscribe.')}</div>}
      {!pro && !locked && <div className="bf-pe-hint">{tr('me.profile.name_style.gradient_pro', 'Gradient names come with Nookara Pro.')}</div>}
      {gradOn && !locked && (
        <div className="nk-grad-ed">
          <div className="nk-grad-bar" style={{ background: gradientCss({ angle: 90, stops }) }} />
          <div className="nk-grad-stops">
            {stops.map((s, i) => (
              <label key={i} className="nk-stop" style={{ background: s }} title={s}>
                <input type="color" value={s} onChange={e => setGrad({ stops: stops.map((x, j) => (j === i ? e.target.value.toLowerCase() : x)) })} />
              </label>
            ))}
            <button type="button" className="btn btn-surface btn-sm" disabled={stops.length >= 5} onClick={() => setGrad({ stops: [...stops, stops[stops.length - 1]] })} title={tr('me.profile.name_style.add_stop', 'Add a colour')}><Plus size={13} /></button>
            <button type="button" className="btn btn-surface btn-sm" disabled={stops.length <= 2} onClick={() => setGrad({ stops: stops.slice(0, -1) })} title={tr('me.profile.name_style.remove_stop', 'Remove a colour')}><Minus size={13} /></button>
          </div>
          <label className="nk-angle">
            <span>{tr('me.profile.name_style.angle', 'Angle')}</span>
            <input type="range" min="0" max="359" value={angle} onChange={e => setGrad({ angle: Number(e.target.value) })} />
            <b>{angle}°</b>
          </label>
          <div className="nk-presets">
            {PRESETS.map(p => <button key={p.join()} type="button" className="nk-preset" style={{ background: gradientCss({ angle: 90, stops: p }) }} onClick={() => setGrad({ stops: [...p] })} aria-label={p.join(' to ')} />)}
          </div>
          <div className="bf-pe-hint">{tr('me.profile.name_style.gradient_hint', 'Older apps show the first colour.')}</div>
        </div>
      )}
    </div>
  );
}

export function VideoBgEditor({ video, pro, busy, error, onPick, onRemove, tr = en }) {
  const input = useRef(null);
  const [seen, setSeen] = useState(false);
  const locked = !!video?.locked || (!!video && !pro);
  return (
    <div className="nk-video-ed">
      <div className="bf-pe-label nk-label-row">
        {tr('me.profile.video_bg.label', 'Video background')}
        {!pro && <span className="nk-pro-tag"><Lock size={11} /> Pro</span>}
      </div>
      <div className="nk-video-row">
        <div className={`nk-video-thumb${locked ? ' locked' : ''}`}>
          {video ? <VideoBg video={{ ...video, locked: false }} className="nk-video-prev" /> : <Video size={20} />}
          {locked && <span className="nk-video-lock"><Lock size={16} /></span>}
        </div>
        <div className="nk-video-actions">
          <div className="nk-btns">
            <button type="button" className="btn btn-primary btn-sm" disabled={!pro || busy} onClick={() => input.current?.click()}>
              <Upload size={13} /> {busy ? tr('me.profile.video_bg.working', 'Making it smaller…') : video ? tr('me.profile.video_bg.change', 'Change') : tr('me.profile.video_bg.upload', 'Upload a video')}
            </button>
            {video && <button type="button" className="btn btn-surface btn-sm" disabled={busy} onClick={onRemove}><Trash2 size={13} /> {tr('me.profile.video_bg.remove', 'Remove')}</button>}
          </div>
          <input ref={input} type="file" accept="video/mp4,video/webm,video/quicktime,video/x-matroska,image/gif" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setSeen(true); onPick(f); } }} />
          <small className="bf-pe-hint">
            {locked ? <><Lock size={11} /> {tr('me.profile.video_bg.locked', 'Locked: nobody else sees it while you don’t have Nookara Pro. It comes back when you resubscribe.')}</>
              : !pro ? tr('me.profile.video_bg.pro', 'Plays behind your profile on Nookara and in Ember. Comes with Nookara Pro.')
                : tr('me.profile.video_bg.hint', 'Plays muted behind your profile. Up to 60 MB; we keep the first 15 seconds at up to 720p, without sound.')}
          </small>
          {error && seen && <small className="bf-pe-hint nk-err"><RotateCcw size={11} /> {error}</small>}
        </div>
      </div>
    </div>
  );
}

export const VIDEO_ERRORS = {
  pro_only: 'Video backgrounds come with Nookara Pro.', bad_video: 'That video couldn’t be read. Try an MP4 or WebM.',
  file_too_large: 'That video is over 60 MB.', unsupported_type: 'Pick a video or a GIF.', busy: 'Lots of videos are being made right now. Try again in a minute.',
  upload_suspended: 'Uploads are paused on your account.',
};
