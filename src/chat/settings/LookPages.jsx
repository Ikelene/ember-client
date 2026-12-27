// Settings pages for how Ember looks (Modern only: Theme, Text & layout) and two that work in both looks (Blocking, and the
// per-server notification levels shown on the Notifications page). Appearance lives in look.js (per device).
import { useEffect, useRef, useState } from 'react';
import { Palette, Type, ShieldOff, Bell, Trash2, Upload, MessageCircle, Server, Check, RotateCcw, UserX, Link2, Copy, Code2, Share2 } from 'lucide-react';
import { SettingsPage, SCard, SRow, OptionCards, Switch, ResetButton, PreviewArea } from './ui.jsx';
import { usePv } from './usePv.js';
import { setLook, resetLook, THEMES, FONTS, setCustomFont, hasCustomFont, DEFAULT_LOOK, getImports, setImportOn, removeImport, subscribeLook } from '../look.js';
import { useSyncExternalStore } from 'react';
import { packTheme, encodeTheme, themeLink, colorsFromPixels, wallOk, CSS_MAX } from '../themeShare.js';
import { ThemePreview } from '../ThemeShare.jsx';
import { uploadMedia, errorText } from '../store.js';
import { useChat, setNotify, notifyOf, toggleBlock, removeHidden, toast, ask, saveSettings } from '../store.js';
import { ServerIcon } from '../ServerIcon.jsx';
import { Avatar } from '../Profile.jsx';
import './look-pages.css';
import { useLook } from './lookValue.js';

const ACCENTS = ['#e88fb4', '#5865f2', '#3b82f6', '#06b6d4', '#14b8a6', '#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444', '#ec4899', '#a78bfa'];

// a tiny Ember: sidebar, a few messages (one mentions you), the composer. Parts get outlined while their setting is hovered.
export function MiniChat() {
  const hl = usePv;
  return (
    <PreviewArea>
      <div className={`lp-mini${hl(['bg', 'theme'])}`}>
        <div className={`lp-mini-side${hl(['theme', 'radius'])}`}>
          <i className="lp-ch on" /><i className="lp-ch" /><i className="lp-ch" />
        </div>
        <div className={`lp-mini-main${hl(['theme', 'radius'])}`}>
          <div className={`lp-msgs${hl('density')}`}>
            <div className="lp-msg"><span className="lp-av" style={{ background: '#d68ee0' }} /><div><b style={{ color: '#d68ee0' }}>ada</b> <small>3:41 PM</small><p className={`lp-text${hl(['text-size', 'font', 'text'])}`}>just shipped the new sidebar <span className={`lp-emoji${hl('emoji')}`}>&#x1F389;</span></p></div></div>
            <div className="lp-msg"><span className="lp-av" style={{ background: '#6fcf8f' }} /><div><b style={{ color: '#6fcf8f' }}>deploybot</b> <small>3:42 PM</small><p className={`lp-text${hl(['text-size', 'font', 'text'])}`}>Build #412 passed in 48s.</p></div></div>
            <div className={`lp-msg mention${hl('mention')}`}><span className="lp-av" style={{ background: '#8ab4f8' }} /><div><b style={{ color: '#8ab4f8' }}>sol</b> <small>3:45 PM</small><p className={`lp-text${hl(['text-size', 'font', 'text'])}`}><span className={`lp-at${hl('accent')}`}>@you</span> can you check the popout too?</p></div></div>
          </div>
          <div className={`lp-composer${hl('radius')}`}><span>Message #general</span><i className={`lp-send${hl('accent')}`} /></div>
        </div>
      </div>
    </PreviewArea>
  );
}

function ColorField({ label, value, fallback, onChange }) {
  return (
    <label className="lp-color">
      <span>{label}</span>
      <span className="lp-color-row">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : fallback} onChange={e => onChange(e.target.value)} aria-label={`${label} colour`} />
        <input className="form-input" value={value} placeholder={fallback} maxLength={7} onChange={e => onChange(e.target.value.trim())} />
        <button type="button" className="btn btn-surface btn-sm" disabled={!value} onClick={() => onChange('')}>Reset</button>
      </span>
    </label>
  );
}

// ── Theme ──
export function ThemePage() {
  const L = useLook();
  const t = THEMES[L.theme] || THEMES.dark;
  const imp = useSyncExternalStore(subscribeLook, getImports).find(x => x.on);
  return (
    <SettingsPage icon={Palette} title="Theme" sub="Colours, corners, a background and your own CSS. Saved on this device, Modern look only.">
      <MiniChat />
      {imp && <p className="cs-note">The imported theme <b>{imp.t.name}</b> is on, so it's what you see. Your own settings below come back when you switch it off (Imported themes, further down).</p>}
      <SCard title="Choose a theme" target="theme">
        <div className="lp-themes">
          {Object.entries(THEMES).map(([k, th]) => (
            <button type="button" key={k} className={`lp-theme${L.theme === k ? ' on' : ''}`} onClick={() => setLook({ theme: k, bg: '', panel: '', text: '' })} aria-pressed={L.theme === k}>
              <span className="lp-theme-art" style={{ background: th.app }}>
                <i style={{ background: th.side }} /><i style={{ background: th.main }}><em style={{ background: th.accent || '#e88fb4' }} /><em style={{ background: th.raised }} /></i>
              </span>
              <span className="lp-theme-name">{th.name}{L.theme === k && <Check size={14} />}</span>
            </button>
          ))}
        </div>
      </SCard>
      <SCard title="Custom colours" target="theme">
        <div className="lp-colors">
          <ColorField label="Background" value={L.bg} fallback={t.app} onChange={v => setLook({ bg: v })} />
          <ColorField label="Panels and menus" value={L.panel} fallback={t.raised} onChange={v => setLook({ panel: v })} />
          <ColorField label="Text" value={L.text} fallback={t.text} onChange={v => setLook({ text: v })} />
        </div>
      </SCard>
      <SCard title="Accent colour" sub="Buttons, highlights and links. Theme default is white (some themes bring their own); My profile colour uses your Nookara profile's accent." target="accent">
        <div className="lp-swatches">
          <button type="button" className={`lp-swatch-def${!L.accent ? ' on' : ''}`} onClick={() => setLook({ accent: '' })}>Theme default</button>
          <button type="button" className={`lp-swatch-def${L.accent === 'profile' ? ' on' : ''}`} onClick={() => setLook({ accent: 'profile' })}>My profile colour</button>
          {ACCENTS.map(c => <button type="button" key={c} className={`lp-swatch${L.accent === c ? ' on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setLook({ accent: c })} />)}
        </div>
        <ColorField label="Custom" value={L.accent === 'profile' ? '' : L.accent} fallback={t.accent || '#ffffff'} onChange={v => setLook({ accent: v })} />
      </SCard>
      <SCard title="Corner roundness" target="radius">
        <OptionCards cols={4} value={L.radius} onPick={v => setLook({ radius: v })} options={[
          { v: 'none', label: 'None', sub: 'Sharp corners', art: <span className="lp-corner" style={{ '--r': '0px' }} /> },
          { v: 'small', label: 'Small', sub: 'Default', art: <span className="lp-corner" style={{ '--r': '5px' }} /> },
          { v: 'medium', label: 'Medium', sub: 'Rounder', art: <span className="lp-corner" style={{ '--r': '10px' }} /> },
          { v: 'large', label: 'Large', sub: 'Very round', art: <span className="lp-corner" style={{ '--r': '18px' }} /> },
        ]} />
      </SCard>
      <SCard title="Mention highlight colour" sub="The colour of messages that mention you. Leave it empty for the default red." target="mention">
        <ColorField label="Highlight" value={L.mention} fallback="#b3202a" onChange={v => setLook({ mention: v })} />
      </SCard>
      <BackgroundCard L={L} />
      <QuickCss L={L} />
      <ShareTheme L={L} />
      <ImportedThemes />
      <ResetButton onClick={() => { resetLook(['theme', 'bg', 'panel', 'text', 'accent', 'radius', 'mention', 'wall', 'wallBlur', 'wallFade', 'wallPick', 'wallColors', 'css']); }} />
    </SettingsPage>
  );
}

// ── Background picture, Quick CSS, sharing and imported themes (Ikelene 2026-12-11; themeShare.js, look.js) ──
// a picture's colours: drawn small, then colorsFromPixels. src: a File/Blob, or a link (only works where the site allows it)
async function pictureColors(src) {
  try {
    let bmp;
    if (src instanceof Blob) bmp = await createImageBitmap(src);
    else {
      const img = new Image(); img.crossOrigin = 'anonymous'; img.src = src;
      await img.decode(); bmp = img;
    }
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0, 48, 48);
    return colorsFromPixels(g.getImageData(0, 0, 48, 48).data);
  } catch { return null; }
}

function Slider({ label, value, min, max, unit, onChange }) {
  return (
    <label className="lp-slider"><span>{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} />
      <output>{value}{unit}</output>
    </label>
  );
}

function BackgroundCard({ L }) {
  const file = useRef(null);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState('');
  async function upload(f) {
    if (!f) return;
    if (!/^image\//.test(f.type)) { toast('Pick a picture (PNG, JPG, WebP or GIF).'); return; }
    if (f.size > 25 * 1024 * 1024) { toast('That picture is over 25 MB.'); return; }
    setBusy(true);
    try {
      const [att, colors] = await Promise.all([uploadMedia(f), pictureColors(f)]);
      if (!att?.url) throw new Error('upload_failed');
      setLook({ wall: att.url, wallColors: colors });
      toast('Background set. It was saved to your Saved Media.');
    } catch (e) { toast(errorText(e.message)); } finally { setBusy(false); if (file.current) file.current.value = ''; }
  }
  async function useLink() {
    const u = url.trim();
    if (!wallOk(u, { own: true })) { toast('Paste an https:// link to a picture.'); return; }
    setBusy(true);
    const colors = await pictureColors(u);
    setLook({ wall: u, wallColors: colors });
    setUrl(''); setBusy(false);
    if (!colors && L.wallPick) toast("That site doesn't let Ember read the picture's colours. Upload it instead to use them.");
  }
  const c = L.wallColors;
  return (
    <SCard title="Background" sub="A picture behind Ember, in both chat styles. Blur it and fade Ember's own colours over it so text stays easy to read." target="bg">
      <div className="lp-wall">
        <div className="lp-wall-pic">{L.wall ? <img src={L.wall} alt="" style={{ filter: `blur(${Math.round((L.wallBlur || 0) / 3)}px)` }} /> : <span>No background</span>}</div>
        <div>
          <div className="lp-wall-btns">
            <input ref={file} type="file" accept="image/*" hidden onChange={e => upload(e.target.files?.[0])} />
            <button type="button" className="btn btn-surface btn-sm" disabled={busy} onClick={() => file.current?.click()}><Upload size={14} /> {busy ? 'Working...' : L.wall ? 'Change picture' : 'Upload a picture'}</button>
            {L.wall && <button type="button" className="btn btn-surface btn-sm" onClick={() => setLook({ wall: '', wallColors: null, wallPick: false })}><Trash2 size={14} /> Remove</button>}
          </div>
          <div className="lp-wall-url">
            <input className="form-input" placeholder="or paste a picture link (https://...)" value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') useLink(); }} />
            <button type="button" className="btn btn-surface btn-sm" disabled={busy || !url.trim()} onClick={useLink}><Link2 size={14} /> Use</button>
          </div>
          {L.wall && <>
            <Slider label="Blur" value={L.wallBlur ?? 8} min={0} max={40} unit="px" onChange={v => setLook({ wallBlur: v })} />
            <Slider label="Fade" value={L.wallFade ?? 70} min={0} max={100} unit="%" onChange={v => setLook({ wallFade: v })} />
          </>}
        </div>
      </div>
      {L.wall && (
        <SRow title="Colours from the picture" sub={c ? "Ember's background, panels, text and accent are picked from it (your custom colours above still win)." : "Couldn't read this picture's colours (its site doesn't allow it). Upload the picture to use them."}>
          <Switch on={!!L.wallPick && !!c} label="Colours from the picture" onChange={v => setLook({ wallPick: v && !!c })} />
        </SRow>
      )}
      {L.wall && L.wallPick && c && <div className="lp-picked">Picked: {[c.app, c.raised, c.accent].map(x => <i key={x} style={{ background: x }} title={x} />)}</div>}
    </SCard>
  );
}

function QuickCss({ L }) {
  const [css, setCss] = useState(L.css || '');
  useEffect(() => { setCss(L.css || ''); }, [L.css]);
  useEffect(() => {
    if (css === (L.css || '')) return undefined;
    const t = setTimeout(() => setLook({ css }), 350);
    return () => clearTimeout(t);
  }, [css]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <SCard title="Quick CSS" sub="Your own CSS, put on top of Ember as you type. Saved on this device and shared with your theme. If something breaks, clear it here." target="css">
      <textarea className="lp-css" spellCheck={false} value={css} maxLength={CSS_MAX} placeholder={'/* for example */\n.vc-msg-name { letter-spacing: .02em; }\n.vc-chan-head { backdrop-filter: blur(12px); }'}
        onChange={e => setCss(e.target.value)} onKeyDown={e => { if (e.key === 'Tab') { e.preventDefault(); const el = e.currentTarget; const a = el.selectionStart; const v = `${css.slice(0, a)}  ${css.slice(el.selectionEnd)}`; setCss(v); requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = a + 2; }); } }} aria-label="Quick CSS" />
      <div className="lp-css-foot"><span><Code2 size={12} /> {css.length} / {CSS_MAX}</span>{css && <button type="button" className="btn btn-surface btn-sm" onClick={() => { setCss(''); setLook({ css: '' }); }}>Clear</button>}</div>
    </SCard>
  );
}

function ShareTheme({ L }) {
  const [name, setName] = useState('My theme');
  const [link, setLink] = useState('');
  useEffect(() => { setLink(''); }, [L]);
  const t = packTheme(L, name);
  const outside = L.wall && !wallOk(L.wall);
  async function make() {
    const l = themeLink(await encodeTheme(t));
    setLink(l);
    try { await navigator.clipboard.writeText(l); toast('Theme link copied. Send it to someone in Ember and it shows as a theme card.'); } catch { /* the box below has it */ }
  }
  return (
    <SCard title="Share your theme" sub="Makes a link with your theme in it: colours, corners, background, blur, fade and Quick CSS. In Ember it shows as a card with an Import button." target="theme">
      <ThemePreview t={t} />
      <div className="lp-share">
        <input className="form-input" value={name} maxLength={40} onChange={e => setName(e.target.value)} aria-label="Theme name" placeholder="Theme name" />
        <button type="button" className="btn btn-primary btn-sm" onClick={make}><Share2 size={14} /> Make a link</button>
      </div>
      {outside && <p className="cs-note">Your background is a link to another site, so people who import this get the theme without it. Upload the picture instead to share it.</p>}
      {link && <div className="lp-share" style={{ marginTop: 8 }}>
        <input className="form-input" readOnly value={link} onFocus={e => e.target.select()} aria-label="Theme link" />
        <button type="button" className="btn btn-surface btn-sm" onClick={() => navigator.clipboard?.writeText(link).then(() => toast('Copied.')).catch(() => {})}><Copy size={14} /> Copy</button>
      </div>}
      {link.length > 3800 && <p className="cs-note">This link is long (mostly the Quick CSS), so it may be too long for one message.</p>}
    </SCard>
  );
}

function ImportedThemes() {
  const list = useSyncExternalStore(subscribeLook, getImports);
  if (!list.length) return null;
  return (
    <SCard title="Imported themes" sub="Themes from links. One can be on at a time: while it is, it stands in for your own theme above, which comes back as soon as you switch it off." target="theme">
      <div className="lp-imports">
        {list.map(x => (
          <div className="lp-import" key={x.id}>
            <div className="lp-import-txt"><b>{x.t.name}</b><span>{x.by ? `From ${x.by} · ` : ''}{new Date(x.at).toLocaleDateString()}{x.t.css ? ' · has CSS' : ''}{x.t.wall ? ' · background' : ''}</span></div>
            <Switch on={x.on} label={`Use ${x.t.name}`} onChange={v => setImportOn(x.id, v)} />
            <button type="button" className="btn btn-surface btn-sm" title="Remove this theme" aria-label={`Remove ${x.t.name}`} onClick={() => removeImport(x.id)}><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
    </SCard>
  );
}

// ── Text & layout ──
export function TextLayoutPage() {
  const L = useLook();
  const compact = useChat(s => !!s.settings?.compact);
  const file = useRef(null);
  const [custom, setCustom] = useState(hasCustomFont);
  function pickFont(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!/\.(ttf|otf|woff2?)$/i.test(f.name)) { toast('Pick a .ttf, .otf or .woff font file.'); return; }
    if (f.size > 2.5 * 1024 * 1024) { toast('Pick a font file under 2.5 MB.'); return; }
    const r = new FileReader();
    r.onload = () => { try { setCustomFont(r.result); setCustom(true); setLook({ font: 'custom' }); } catch { toast("That font is too big to keep on this device."); } };
    r.readAsDataURL(f);
  }
  const size = Number(L.textSize) || 15.5;
  return (
    <SettingsPage icon={Type} title="Text & layout" sub="Font, text size, how tightly messages sit, emoji size and scrollbars. Compact layout works in both looks; the rest is for Modern.">
      <MiniChat />
      <SCard title="Message text size" sub="Ctrl + and Ctrl - still zoom everything." target="text-size">
        <div className="lp-slider">
          <input type="range" min="12" max="20" step="0.5" value={size} onChange={e => setLook({ textSize: Number(e.target.value) })} aria-label="Message text size" />
          <b>{size}px</b>
        </div>
        <div className="lp-ticks"><span>Small</span><span>Default</span><span>Large</span><span>Extra large</span></div>
      </SCard>
      <SCard title="Font" target="font">
        <OptionCards cols={3} value={L.font} onPick={v => (v === 'custom' && !custom ? file.current?.click() : setLook({ font: v }))} options={Object.entries(FONTS).map(([k, f]) => ({ v: k, label: f.name, sub: k === 'custom' && !custom ? 'Choose a file' : f.sub, art: <span className="lp-aa" style={{ fontFamily: f.stack, fontWeight: f.weight }}>Aa</span> }))} />
        <div className="lp-fontfile">
          <button type="button" className="btn btn-surface btn-sm" onClick={() => file.current?.click()}><Upload size={14} /> {custom ? 'Replace font file' : 'Browse font file'}</button>
          {custom && <button type="button" className="btn btn-danger btn-sm" onClick={() => { setCustomFont(''); setCustom(false); if (L.font === 'custom') setLook({ font: 'roboto' }); }}><Trash2 size={14} /> Remove</button>}
          <small>Stored on this device only.</small>
          <input ref={file} type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={pickFont} />
        </div>
      </SCard>
      <SCard title="Density" target="density">
        <OptionCards value={L.density} onPick={v => setLook({ density: v })} options={[
          { v: 'spacious', label: 'Spacious', sub: 'More room between messages', art: <span className="lp-lines g3" /> },
          { v: 'comfortable', label: 'Comfortable', sub: 'A bit more room', art: <span className="lp-lines g2" /> },
          { v: 'compact', label: 'Compact', sub: 'Tighter rows (default)', art: <span className="lp-lines g1" /> },
        ]} />
      </SCard>
      <SCard title="Emoji size" target="emoji">
        <OptionCards value={L.emoji} onPick={v => setLook({ emoji: v })} options={[
          { v: 'small', label: 'Small', sub: '16px, subtle', art: <span style={{ fontSize: 16 }}>&#x1F389;</span> },
          { v: 'default', label: 'Medium', sub: '22px (default)', art: <span style={{ fontSize: 22 }}>&#x1F389;</span> },
          { v: 'large', label: 'Large', sub: '30px', art: <span style={{ fontSize: 30 }}>&#x1F389;</span> },
        ]} />
      </SCard>
      <SCard>
        <SRow title="Compact message layout" sub="Smaller pictures and tighter spacing, so more messages fit.">
          <Switch on={compact} onChange={v => saveSettings({ compact: v })} label="Compact message layout" />
        </SRow>
        <SRow title="Hide scrollbars" sub="Lists still scroll; the bars just stay out of sight.">
          <Switch on={L.hideScroll} onChange={v => setLook({ hideScroll: v })} label="Hide scrollbars" />
        </SRow>
        <SRow title="Show who posted recently" sub="Up to 3 pictures next to a channel of people who posted there in the last 10 minutes.">
          <Switch on={L.recentPosters} onChange={v => setLook({ recentPosters: v })} label="Show who posted recently" />
        </SRow>
        <SRow title="Show client icons" sub="Which app a message was sent from, next to the name, where Nookara shares it with you.">
          <Switch on={L.clientIcons} onChange={v => setLook({ clientIcons: v })} label="Show client icons" />
        </SRow>
      </SCard>
      <ResetButton onClick={() => { resetLook(['textSize', 'font', 'density', 'emoji', 'hideScroll', 'recentPosters', 'clientIcons']); }} />
    </SettingsPage>
  );
}

// ── Blocking (both looks) ──
function BlockArt({ mode }) {
  return (
    <span className="lp-block-art">
      <i />
      {mode === 'button' ? <em>Blocked - Show</em> : mode === 'show' ? <i className="hot" /> : null}
      <i />
    </span>
  );
}
export function BlockingPage() {
  const L = useLook();
  const blocks = useChat(s => s.blocks);
  const hidden = useChat(s => s.hidden);
  const people = useChat(s => s.people);
  async function unblock(u) {
    if (!(await ask({ title: `Unblock ${u}?`, text: 'They can message you and see you again, as before.', confirm: 'Unblock' }))) return;
    toggleBlock(u, true);
  }
  return (
    <SettingsPage icon={ShieldOff} title="Blocking" sub="Who you've blocked, and how their messages show.">
      <SCard title="Blocked people">
        {!blocks?.length && <div className="sx-empty"><UserX size={26} /><b>No blocked people</b><span>People you block show up here.</span></div>}
        {blocks?.map(b => (
          <div key={b.username} className="sx-list-row">
            <Avatar user={{ username: b.username, pfp: b.pfp_url || people[b.username]?.pfp }} size={34} />
            <div className="sx-row-txt"><b>{b.username}</b>{b.blocked_at && <span>Blocked {new Date(b.blocked_at).toLocaleDateString()}</span>}</div>
            <button type="button" className="btn btn-surface btn-sm" onClick={() => unblock(b.username)}>Unblock</button>
          </div>
        ))}
      </SCard>
      <SCard title="Blocked or ignored on this device">
        {!hidden.length && <div className="sx-empty"><UserX size={26} /><b>Nobody here</b><span>Accounts from other servers, Rotur, originChats and server accounts that you block or ignore.</span></div>}
        {hidden.map(e => (
          <div key={e.key} className="sx-list-row">
            <Avatar user={{ username: e.name, pfp: e.pfp }} size={34} />
            <div className="sx-row-txt"><b>{e.name}</b><span>{e.mode === 'ignore' ? 'Ignored' : 'Blocked'} {new Date(e.at).toLocaleDateString()}</span></div>
            <button type="button" className="btn btn-surface btn-sm" onClick={() => removeHidden(e.key)}>{e.mode === 'ignore' ? 'Stop ignoring' : 'Unblock'}</button>
          </div>
        ))}
      </SCard>
      <SCard title="Messages from blocked people in servers">
        <OptionCards value={L.blocked} onPick={v => setLook({ blocked: v })} options={[
          { v: 'hide', label: 'Hide fully', sub: "Their messages aren't shown at all", art: <BlockArt mode="hide" /> },
          { v: 'button', label: 'Hide with a button', sub: 'A small notice you can click to show it', art: <BlockArt mode="button" /> },
          { v: 'show', label: 'Show', sub: 'Show their messages like anyone else\'s', art: <BlockArt mode="show" /> },
        ]} />
      </SCard>
    </SettingsPage>
  );
}

// ── Notifications: a level per server (both looks; shown on the Notifications page) ──
export function NotifLevels() {
  const servers = useChat(s => s.servers);
  useChat(s => s.notify);
  const levelOf = target => { const n = notifyOf(target); return n?.muted_until && n.muted_until > Date.now() ? 'mute' : n?.level === 'all' ? 'all' : n?.level === 'none' ? 'mute' : 'mentions'; };
  const pick = (target, v) => setNotify(target, v === 'mute' ? { mute_minutes: -1 } : { level: v, mute_minutes: 0 }).catch?.(() => {});
  const Seg = ({ target }) => {
    const cur = levelOf(target);
    return <div className="sx-seg">{[['all', 'All'], ['mentions', 'Mentions'], ['mute', 'Mute']].map(([v, l]) => <button type="button" key={v} className={cur === v ? 'on' : ''} onClick={() => pick(target, v)}>{l}</button>)}</div>;
  };
  if (!servers.length) return null;
  return (
    <SCard title="Servers" sub="What each server notifies you about. Mute also stops unread badges. Right-click a channel to set it on its own.">
      {servers.map(s => (
        <div key={s.sid} className="sx-list-row">
          <span className="lp-srv"><ServerIcon src={s.icon} name={s.name} /></span>
          <div className="sx-row-txt"><b>{s.name}</b>{s.inst && <span>{String(s.inst).replace(/^https?:\/\//, '')}</span>}</div>
          <Seg target={s.sid} />
        </div>
      ))}
    </SCard>
  );
}
export { RotateCcw, Bell, MessageCircle, Server };
