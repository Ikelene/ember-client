// Dynamic UI (PROTOCOL 18.4): draws the parts a plugin's page or message is made of. It is all data: text stays text, never HTML or markdown.
import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ArrowDown, Check, ChevronDown, Copy, ExternalLink, Info, Search, TriangleAlert, CircleCheck, CircleX, Volume2, X } from 'lucide-react';
import { ask, errorText, toast } from '../store.js';
import { viewPicture } from '../mediaViewer.js';
import { viaProxy } from '../mediaProxy.js';
import { PluginIcon } from './icons.jsx';
import { bestUnit, enterButton, fromInput, inputsFor, inputsOf, isMulti, keepTyped, clockParts, problem, timeText, toInput, UNIT_SECONDS, valueOf } from './core.js';
import { Chart, Sparkline, Stat } from './Chart.jsx';
import './dynamic.css';

const Ctx = createContext(null);
const ERRORS = {
  app_offline: "That app isn't connected any more.", app_timeout: "The app didn't answer in time.", bot_offline: "That bot isn't online right now.", unknown_action: 'This just changed. Have another look and try again.', action_disabled: "That can't be used right now.", plugin_offline: "The plugin isn't connected right now.",
  plugin_timeout: "The plugin didn't answer in time.", invalid_values: 'Check what you filled in.', rate_limited: 'Slow down a little.', too_many_plugins: 'This server already has as many plugins as it can.',
  not_connected: "That plugin isn't connected any more.", already_linked: 'That plugin was just linked somewhere else.', not_linked: "That plugin isn't linked here any more.", plugin_not_linked: "That plugin isn't linked here any more.",
};
export const pluginError = e => { const code = e?.error || e?.message; return ERRORS[code] || errorText(code); };
const copyText = t => navigator.clipboard?.writeText(t).then(() => toast('Copied to your clipboard.', true), () => toast("Couldn't copy that."));
async function openUrl(href) {
  let host = href;
  try { host = new URL(href).host; } catch { /* as it is */ }
  if (await ask({ title: 'Open this website?', text: 'You are leaving Ember. This goes to:', link: { host, href }, confirm: 'Open link' })) window.open(href, '_blank', 'noopener,noreferrer');
}

// one clock for everything that counts
const ticks = new Set();
let clock = null;
function useNow(every) {
  const [, tick] = useReducer(x => x + 1, 0);
  useEffect(() => {
    if (!every) return undefined;
    let n = 0;
    const f = () => { if (++n % every === 0) tick(); };
    ticks.add(f);
    clock ||= setInterval(() => ticks.forEach(x => x()), 1000);
    return () => { ticks.delete(f); if (!ticks.size) { clearInterval(clock); clock = null; } };
  }, [every]);
  return Date.now();
}

// plain text, or pieces with their own look
export function Rich({ v }) {
  if (!Array.isArray(v)) return v == null ? null : String(v);
  return v.map((s, i) => {
    const style = { color: s.color, fontWeight: s.b ? 700 : undefined, fontStyle: s.i ? 'italic' : undefined, textDecoration: [s.u && 'underline', s.s && 'line-through'].filter(Boolean).join(' ') || undefined };
    if (s.link) return <a key={i} href={s.link} style={style} target="_blank" rel="noopener noreferrer nofollow" title={s.link} onClick={e => { e.preventDefault(); openUrl(s.link); }}>{s.text}</a>;
    return s.code ? <code key={i} style={style}>{s.text}</code> : <span key={i} style={style}>{s.text}</span>;
  });
}
function Pic({ src, size, pixelated, className = '', alt = '' }) {
  const [bad, setBad] = useState(null);
  if (bad === src) return null;
  return <img className={`${className}${pixelated ? ' dy-pixel' : ''}`} src={viaProxy(src)} alt={alt} width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(src)} />;
}
export const Badge = ({ b }) => <span className={`dy-badge t-${b.tone || 'neutral'}`} style={b.color ? { '--t': b.color } : undefined}><PluginIcon name={b.icon} size={12} />{b.text}</span>;
const Badges = ({ list }) => (list?.length ? <span className="dy-badges">{list.map((b, i) => <Badge key={i} b={b} />)}</span> : null);

// ── inputs ──
function Field({ n, children, row, id }) {
  const { errors } = useContext(Ctx), bad = errors[n.id];
  const text = <>{n.label && <span className="dy-label">{n.label}{n.required && <i title="Needed"> *</i>}</span>}{n.hint && <small className="dy-hint">{n.hint}</small>}</>;
  return (
    <div className={`dy-field${row ? ' row' : ''}${bad ? ' bad' : ''}${n.disabled ? ' off' : ''}`} role="group" aria-label={n.label || undefined}>
      {(n.label || n.hint) && (id ? <label htmlFor={id}>{text}</label> : <div>{text}</div>)}
      {children}
      {bad && <small className="dy-bad" role="alert">{bad}</small>}
    </div>
  );
}
const past = new Map(); // what was sent from an input with `history`: page + id -> list
function TextInput({ n }) {
  const { typed, set, nodes, press, scope } = useContext(Ctx), id = useId(), v = valueOf(n, typed);
  const at = useRef(-1), key = `${scope}|${n.id}`;
  const keys = e => {
    if (e.nativeEvent.isComposing) return;
    const list = past.get(key) || [];
    if (n.history && !n.multiline && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && list.length) {
      const next = at.current + (e.key === 'ArrowUp' ? 1 : -1);
      if (next >= list.length) return;
      e.preventDefault();
      at.current = Math.max(-1, next);
      set(n, at.current < 0 ? '' : list[at.current]);
    }
    if (e.key === 'Enter' && !n.multiline) {
      const b = enterButton(nodes, n.id);
      if (!b) return;
      e.preventDefault();
      if (n.history && String(v).trim()) past.set(key, [String(v), ...list.filter(x => x !== v)].slice(0, 100));
      at.current = -1;
      press(b);
    }
  };
  const p = { id, className: 'form-input', value: v, placeholder: n.placeholder, maxLength: n.max_length, disabled: n.disabled, onChange: e => { at.current = -1; set(n, e.target.value); }, onKeyDown: keys, autoComplete: 'off' };
  return <Field n={n} id={id}>{n.multiline ? <textarea {...p} rows={4} /> : <input {...p} spellCheck={!n.history} />}</Field>;
}
function NumberInput({ n }) {
  const { typed, set } = useContext(Ctx), id = useId();
  return <Field n={n} id={id}><input id={id} className="form-input dy-number" type="number" inputMode="decimal" value={valueOf(n, typed)} placeholder={n.placeholder} min={n.min} max={n.max} step={n.step || 'any'} disabled={n.disabled} onChange={e => set(n, e.target.value)} /></Field>;
}
function Slider({ n }) {
  const { typed, set } = useContext(Ctx), id = useId(), v = valueOf(n, typed);
  return <Field n={n} id={id}><div className="dy-slider"><input id={id} type="range" value={v} min={n.min} max={n.max} step={n.step} disabled={n.disabled} style={{ '--at': `${((v - n.min) / (n.max - n.min)) * 100}%` }} onChange={e => set(n, Number(e.target.value))} /><output htmlFor={id}>{v}</output></div></Field>;
}
function Toggle({ n }) {
  const { typed, set } = useContext(Ctx), on = valueOf(n, typed);
  return <Field n={n} row><button type="button" role="switch" aria-checked={on} aria-label={n.label || n.id} className={`cs-switch${on ? ' on' : ''}`} disabled={n.disabled} onClick={() => set(n, !on)}><i /></button></Field>;
}
function Select({ n }) {
  const { typed, set } = useContext(Ctx), id = useId(), v = valueOf(n, typed);
  if (n.source || n.multiple) return <Picker n={n} />;
  const groups = [...new Set(n.options.map(o => o.group).filter(Boolean))];
  const opt = o => <option key={o.value} value={o.value} disabled={o.disabled} title={o.hint}>{o.label}</option>;
  return (
    <Field n={n} id={id}>
      <select id={id} className="form-input" value={v} disabled={n.disabled} onChange={e => set(n, e.target.value)}>
        {(v === '' || !n.required) && <option value="" disabled={n.required}>{n.placeholder || 'Pick one'}</option>}
        {n.options.filter(o => !o.group).map(opt)}
        {groups.map(g => <optgroup key={g} label={g}>{n.options.filter(o => o.group === g).map(opt)}</optgroup>)}
      </select>
    </Field>
  );
}
// the mark before a picked thing: a role's colour, # for a channel, a speaker for a voice channel
function Mark({ n, o }) {
  if (n.source === 'roles') return <i className="dy-mark role" style={{ background: o.color || 'var(--muted)' }} />;
  if (n.source === 'channels') return <i className="dy-mark hash">#</i>;
  if (n.source === 'voice_channels') return <Volume2 size={13} className="dy-mark" aria-hidden="true" />;
  return o.color ? <i className="dy-mark role" style={{ background: o.color }} /> : null;
}
// a list to pick from, with a search (roles, channels, members, and any select that picks several). Groups (a channel's category) get a heading
function Picker({ n }) {
  const { typed, set } = useContext(Ctx), id = useId(), v = valueOf(n, typed), many = isMulti(n), [open, setOpen] = useState(false), [find, setFind] = useState(''), box = useRef(null);
  const picked = many ? v : v === '' ? [] : [v], byValue = new Map(n.options.map(o => [o.value, o]));
  useEffect(() => {
    if (!open) return undefined;
    const away = e => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const shown = n.options.filter(o => !find.trim() || `${o.label} ${o.group || ''}`.toLowerCase().includes(find.trim().toLowerCase()));
  const groups = [...new Set(shown.map(o => o.group || ''))];
  const full = many && n.max && picked.length >= n.max;
  const choose = o => {
    if (!many) { set(n, o.value); setOpen(false); return; }
    set(n, picked.includes(o.value) ? picked.filter(x => x !== o.value) : [...picked, o.value]);
  };
  const empty = n.source && !n.options.length ? 'Nothing to pick yet.' : null;
  return (
    <Field n={n} id={id}>
      <div className="dy-pick" ref={box}>
        <button type="button" id={id} className="form-input dy-pick-btn" disabled={n.disabled} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}>
          <span className="dy-pick-val">
            {!picked.length && <span className="dy-pick-ph">{n.placeholder || (many ? 'Pick some' : 'Pick one')}</span>}
            {picked.map(x => { const o = byValue.get(x); return o ? <span key={x} className="dy-chip"><Mark n={n} o={o} />{o.label}{many && !n.disabled && <span role="button" tabIndex={-1} aria-label={`Remove ${o.label}`} onClick={e => { e.stopPropagation(); set(n, picked.filter(y => y !== x)); }}><X size={11} /></span>}</span> : null; })}
          </span>
          <ChevronDown size={15} aria-hidden="true" />
        </button>
        {open && (
          <div className="dy-pick-pop" role="listbox" aria-multiselectable={many || undefined}>
            {n.options.length > 8 && <label className="dy-pick-find"><Search size={13} aria-hidden="true" /><input autoFocus value={find} onChange={e => setFind(e.target.value)} placeholder="Search" aria-label="Search" /></label>}
            <div className="dy-pick-list">
              {empty && <p className="dy-empty">{empty}</p>}
              {groups.map(g => (
                <div key={g}>
                  {g && <small className="dy-pick-g">{g}</small>}
                  {shown.filter(o => (o.group || '') === g).map(o => {
                    const on = picked.includes(o.value), off = n.disabled || o.disabled || (many && !on && full);
                    return <button type="button" key={o.value} role="option" aria-selected={on} className={`dy-pick-o${on ? ' on' : ''}`} disabled={!!off} title={o.hint} onClick={() => choose(o)}><Mark n={n} o={o} /><span>{o.label}</span>{on && <Check size={13} aria-hidden="true" />}</button>;
                  })}
                </div>
              ))}
              {!empty && !shown.length && <p className="dy-empty">No match.</p>}
            </div>
          </div>
        )}
      </div>
    </Field>
  );
}
// seconds: a number and a unit; what is typed (and sent) is whole seconds
function Duration({ n }) {
  const { typed, set } = useContext(Ctx), id = useId(), v = valueOf(n, typed), units = n.units?.length ? n.units : ['hours', 'days', 'weeks'];
  const [unit, setUnit] = useState(() => bestUnit(Number(n.value) || 0, units)), k = UNIT_SECONDS[unit] || 3600;
  const shown = v === '' || v === undefined ? '' : Number((Number(v) / k).toFixed(2));
  return (
    <Field n={n} id={id}>
      <div className="dy-duration">
        <input id={id} className="form-input dy-number" type="number" inputMode="decimal" min={0} step="any" value={shown} disabled={n.disabled} onChange={e => set(n, e.target.value === '' ? '' : Math.round(Number(e.target.value) * k))} />
        <select className="form-input" value={unit} disabled={n.disabled} aria-label="Unit" onChange={e => { setUnit(e.target.value); if (v !== '' && v !== undefined) set(n, Math.round(Number(shown) * UNIT_SECONDS[e.target.value])); }}>
          {units.map(u => <option key={u} value={u}>{u[0].toUpperCase() + u.slice(1)}</option>)}
        </select>
      </div>
    </Field>
  );
}
function DateTime({ n }) {
  const { typed, set } = useContext(Ctx), id = useId(), v = valueOf(n, typed), mode = n.mode || 'datetime';
  return (
    <Field n={n} id={id}>
      <input id={id} className="form-input dy-date" type={mode === 'time' ? 'time' : mode === 'date' ? 'date' : 'datetime-local'} value={toInput(mode, v)} disabled={n.disabled}
        min={n.min !== undefined && mode !== 'time' ? toInput(mode, n.min) : undefined} max={n.max !== undefined && mode !== 'time' ? toInput(mode, n.max) : undefined} onChange={e => set(n, fromInput(mode, e.target.value))} />
    </Field>
  );
}
function Options({ n, many }) {
  const { typed, set } = useContext(Ctx), name = useId(), v = valueOf(n, typed);
  return (
    <Field n={n}>
      <div className="dy-options">
        {n.options.map(o => {
          const on = many ? v.includes(o.value) : v === o.value, full = many && !on && n.max && v.length >= n.max;
          return (
            <label key={o.value} className={`dy-option${on ? ' on' : ''}${n.disabled || o.disabled || full ? ' off' : ''}`}>
              <input type={many ? 'checkbox' : 'radio'} name={name} checked={on} disabled={n.disabled || o.disabled || !!full} onChange={() => set(n, many ? (on ? v.filter(x => x !== o.value) : [...v, o.value]) : o.value)} />
              <i className={many ? 'box' : 'dot'}>{many && on && <Check size={13} />}</i>
              <span><b>{o.label}</b>{o.hint && <small>{o.hint}</small>}</span>
            </label>
          );
        })}
      </div>
    </Field>
  );
}

// ── what can be pressed ──
const STYLE = { primary: 'btn btn-primary', secondary: 'btn btn-surface', danger: 'btn btn-danger', link: 'dy-linkbtn' };
function Button({ n }) {
  const { press, busy, offline, icons } = useContext(Ctx), mine = !!n.id && busy === n.id;
  const off = n.disabled || (n.id && (!!busy || offline));
  return (
    <button type="button" className={`dy-btn ${icons ? `ic s-${n.style || 'secondary'}` : STYLE[n.style] || STYLE.secondary}${mine ? ' busy' : ''}`} disabled={off} title={icons ? n.label : n.url || (n.id && offline ? ERRORS.plugin_offline : undefined)} aria-label={icons ? n.label : undefined}
      onClick={() => (n.url ? openUrl(n.url) : n.copy !== undefined ? copyText(n.copy) : press(n))}>
      {mine ? <i className="dy-spin" aria-hidden="true" /> : <PluginIcon name={n.icon} size={icons ? 17 : 15} />}{!icons && <><span>{n.label}</span>{n.url && <ExternalLink size={13} aria-hidden="true" />}</>}
    </button>
  );
}
function List({ n }) {
  const { press, busy, offline } = useContext(Ctx);
  if (!n.items.length) return n.empty ? <p className="dy-empty">{n.empty}</p> : null;
  const inside = x => <>
    {x.image ? <Pic className="dy-item-pic" src={x.image} size={32} pixelated={x.pixelated} /> : x.icon ? <span className={`dy-item-ico t-${x.tone || 'neutral'}`}><PluginIcon name={x.icon} size={18} /></span> : null}
    <span className="dy-item-text"><b><Rich v={x.title} /></b>{x.text && <small><Rich v={x.text} /></small>}</span>
    <Badges list={x.badges} />
  </>;
  return (
    <div className={`dy-list${n.layout === 'grid' ? ' grid' : ''}`}>
      {n.items.map((x, i) => (n.id
        ? <button type="button" key={x.value} className={`dy-item${x.tone ? ` t-${x.tone}` : ''}`} disabled={!!busy || offline} onClick={() => press(n, x)}>{inside(x)}</button>
        : <div key={x.value ?? i} className={`dy-item${x.tone ? ` t-${x.tone}` : ''}`}>{inside(x)}</div>))}
    </div>
  );
}

// ── a log: stays at the newest line until I scroll up ──
const clockOf = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
function Log({ n }) {
  const { logs, older } = useContext(Ctx), l = logs?.[n.id], lines = l?.lines || [], box = useRef(null), stick = useRef(true), from = useRef(null);
  const [down, setDown] = useState(false), [busy, setBusy] = useState(false);
  const last = lines.at(-1), first = lines[0]?.seq;
  useLayoutEffect(() => {
    const el = box.current;
    if (from.current !== null) { el.scrollTop += el.scrollHeight - from.current; from.current = null; return; } // (older lines came in above)
    if (stick.current) el.scrollTop = el.scrollHeight;
  }, [last, first, lines.length]);
  const onScroll = () => { const el = box.current; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30; setDown(!stick.current); };
  async function more() {
    setBusy(true);
    try { from.current = box.current.scrollHeight; await older(n.id); } catch (e) { from.current = null; toast(pluginError(e)); }
    setBusy(false);
  }
  return (
    <div className={`dy-log${n.tall ? ' tall' : ''}`}>
      <div className="dy-log-lines" ref={box} onScroll={onScroll} role="log" tabIndex={0}>
        {l?.has_more && <button type="button" className="dy-log-older" disabled={busy} onClick={more}>{busy ? 'Loading...' : 'Show older lines'}</button>}
        {!lines.length && <p className="dy-empty">{n.empty || 'Nothing here yet.'}</p>}
        {lines.map(x => (
          <div key={x.seq} className={`dy-line${x.tone ? ` t-${x.tone}` : ''}${x.by ? ' by' : ''}`}>
            <time title={new Date(x.t).toLocaleString()}>{clockOf(x.t)}</time>
            {x.label && <b>{x.label}</b>}
            <span><Rich v={x.text} /></span>
            {x.by && <em>{x.by.avatar && <Pic src={x.by.avatar} size={16} />}{x.by.name}</em>}
          </div>
        ))}
      </div>
      {down && <button type="button" className="dy-log-down" onClick={() => { stick.current = true; setDown(false); box.current.scrollTop = box.current.scrollHeight; }}><ArrowDown size={14} /> Newest</button>}
    </div>
  );
}

// ── everything else ──
const NOTICE = { neutral: Info, accent: Info, success: CircleCheck, warning: TriangleAlert, danger: CircleX };
function Notice({ n }) {
  const I = NOTICE[n.tone] || Info;
  return <div className={`dy-notice t-${n.tone || 'neutral'}`}><I size={17} /><div>{n.title && <b><Rich v={n.title} /></b>}<span><Rich v={n.text} /></span></div></div>;
}
function Time({ n }) {
  const now = useNow(n.style === 'duration' || n.style === 'countdown' ? 1 : n.style === 'relative' ? 20 : 0);
  if (n.size === 'large') {
    const parts = clockParts(n, now);
    return (
      <div className="dy-time dy-clock" role="timer" aria-label={[n.label, timeText(n, now)].filter(Boolean).join(' ')} title={new Date(n.at).toLocaleString()}>
        {(n.label || n.icon) && <span className="dy-clock-head"><PluginIcon name={n.icon} size={15} />{n.label && <span>{n.label}</span>}</span>}
        {parts
          ? <span className="dy-clock-tiles" aria-hidden="true">{parts.map(p => <span key={p.u}><b>{p.v}</b><small>{p.u}</small></span>)}</span>
          : <b className="dy-clock-text">{timeText(n, now)}</b>}
      </div>
    );
  }
  return <span className={`dy-time${n.size === 'small' ? ' s-small' : ''}`} title={new Date(n.at).toLocaleString()}><PluginIcon name={n.icon} size={14} />{n.label && <span>{n.label}</span>}<b>{timeText(n, now)}</b></span>;
}
function Progress({ n }) {
  const pc = n.max > 0 ? Math.min(100, (n.value / n.max) * 100) : 0;
  return (
    <div className={`dy-progress t-${n.tone || 'accent'}`}>
      {n.label && <span><span>{n.label}</span><b>{n.max === 100 ? `${Math.round(pc)}%` : `${n.value.toLocaleString()} / ${n.max.toLocaleString()}`}</b></span>}
      <div role="progressbar" aria-valuemin={0} aria-valuemax={n.max} aria-valuenow={n.value} aria-label={n.label || undefined}><i style={{ width: `${pc}%` }} /></div>
    </div>
  );
}
function Card({ n }) {
  return (
    <section className={`dy-card${n.tone ? ` t-${n.tone}` : ''}`}>
      {(n.title || n.subtitle || n.image || n.icon || n.badges?.length > 0) && (
        <header>
          {n.image ? <Pic className="dy-card-pic" src={n.image} size={48} pixelated={n.pixelated} /> : n.icon && <span className="dy-card-ico"><PluginIcon name={n.icon} size={20} /></span>}
          <div>{n.title && <h3><Rich v={n.title} /></h3>}{n.subtitle && <p><Rich v={n.subtitle} /></p>}</div>
          <Badges list={n.badges} />
        </header>
      )}
      {n.children?.length > 0 && <div className={`dy-col g-${n.gap || 'medium'}`}><Nodes list={n.children} /></div>}
    </section>
  );
}
const H = { 1: 'h2', 2: 'h3', 3: 'h4' };
const DRAW = {
  column: n => <div className={`dy-col g-${n.gap || 'medium'}${n.align ? ` a-${n.align}` : ''}`}><Nodes list={n.children} /></div>,
  row: n => <div className={`dy-row g-${n.gap || 'small'} a-${n.align || 'center'}${n.justify ? ` j-${n.justify}` : ''}`}><Nodes list={n.children} /></div>,
  grid: n => <div className={`dy-grid g-${n.gap || 'medium'}`} style={{ '--n': n.columns }}><Nodes list={n.children} /></div>,
  form: n => <div className={`dy-col g-${n.gap || 'medium'}`} role="form"><Nodes list={n.children} /></div>,
  card: n => <Card n={n} />, divider: () => <hr className="dy-hr" />, spacer: () => <span className="dy-spacer" />,
  heading: n => { const T = H[n.level] || 'h3'; return <T className={`dy-h l${n.level}`}><Rich v={n.text} /></T>; },
  text: n => <p className={`dy-text s-${n.size || 'normal'}${n.tone ? ` t-${n.tone}` : ''}`}><Rich v={n.text} /></p>,
  badge: n => <Badge b={n} />,
  icon: n => <span className={`dy-ico${n.tone ? ` t-${n.tone}` : ''}`}><PluginIcon name={n.icon} size={n.size === 'small' ? 15 : n.size === 'large' ? 34 : 21} /></span>,
  image: n => <img className={`dy-img vc-viewable${n.pixelated ? ' dy-pixel' : ''}`} src={viaProxy(n.url)} alt={n.alt || ''} width={n.width} height={n.height} style={n.width && n.height ? { aspectRatio: `${n.width} / ${n.height}` } : undefined} loading="lazy" referrerPolicy="no-referrer" onClick={() => viewPicture(n.url)} />,
  code: n => <div className="dy-code"><code>{n.text}</code>{n.copy !== false && <button type="button" className="btn btn-surface" title="Copy" aria-label="Copy" onClick={() => copyText(n.text)}><Copy size={14} /></button>}</div>,
  notice: n => <Notice n={n} />,
  fields: n => <dl className="dy-fields">{n.items.map((x, i) => <div key={i}><dt><PluginIcon name={x.icon} size={13} />{x.label}</dt><dd><Rich v={x.value} /></dd></div>)}</dl>,
  list: n => <List n={n} />, progress: n => <Progress n={n} />, time: n => <Time n={n} />, log: n => <Log n={n} />,
  input: n => <TextInput n={n} />, number: n => <NumberInput n={n} />, slider: n => <Slider n={n} />, toggle: n => <Toggle n={n} />, select: n => <Select n={n} />,
  radio: n => <Options n={n} />, checkboxes: n => (n.source ? <Picker n={n} /> : <Options n={n} many />), button: n => <Button n={n} />,
  duration: n => <Duration n={n} />, datetime: n => <DateTime n={n} />,
  chart: n => <Chart n={n} />, sparkline: n => <Sparkline n={n} />, stat: n => <Stat n={n} />,
};
// a part from a newer homeserver: what's in it still shows
function Nodes({ list }) {
  return (list || []).map((n, i) => <Part key={n.id || `${i}.${n.type}`} n={n} />);
}
const Part = ({ n }) => (Object.hasOwn(DRAW, n.type) ? DRAW[n.type](n) : n.children ? <Nodes list={n.children} /> : null);

// icons: buttons are only their icon (a status row). nodes: what to draw. act(body): sends an action -> the answer. scope: whose typed text this is. logs / older: for log parts
export function Parts({ nodes, act, scope, logs, older, offline = false, icons = false, className = '', gap = 'medium' }) {
  const [typed, setTyped] = useState({}), [errors, setErrors] = useState({}), [busy, setBusy] = useState(null);
  const last = useRef(nodes), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const now = last.current === nodes ? typed : keepTyped(last.current, nodes, typed);
  useEffect(() => { const before = last.current; if (before === nodes) return; last.current = nodes; setTyped(t => keepTyped(before, nodes, t)); }, [nodes]);
  const ctx = useMemo(() => ({
    nodes, typed: now, errors, busy, offline, icons, logs, older, scope,
    set: (n, v) => { setTyped(t => ({ ...t, [n.id]: v })); setErrors(({ [n.id]: _, ...e }) => e); },
    press: async (n, item) => {
      if (busy || offline) return;
      const going = n.type === 'button' && n.submit !== false ? inputsFor(nodes, n.id) : [], bad = {};
      for (const x of going) { const p = problem(x, valueOf(x, now)); if (p) bad[x.id] = p; }
      setErrors(bad);
      if (Object.keys(bad).length) return;
      if (n.confirm && !(await ask({ title: n.confirm.title, text: n.confirm.text, confirm: n.confirm.button || n.label || 'Yes', danger: n.style === 'danger' }))) return;
      setBusy(n.id);
      try {
        const r = await act({ id: n.id, value: item ? item.value : n.value, values: Object.fromEntries(going.map(x => [x.id, valueOf(x, now)])) });
        if (r?.toast?.text) toast(r.toast.text, r.ok !== false && r.toast.tone !== 'danger' && r.toast.tone !== 'warning');
        if (alive.current) {
          const here = new Set(inputsOf(last.current).map(x => x.id));
          setErrors(Object.fromEntries(Object.entries(r?.errors || {}).filter(([k]) => here.has(k))));
          if (r?.reset) setTyped(t => Object.fromEntries(Object.entries(t).filter(([k]) => !going.some(x => x.id === k))));
        }
      } catch (e) { if (alive.current && e.errors) setErrors(e.errors); toast(pluginError(e)); }
      if (alive.current) setBusy(null);
    },
  }), [nodes, now, errors, busy, offline, icons, logs, older, scope, act]);
  return <Ctx.Provider value={ctx}><div className={`dy dy-col g-${gap} ${className}`}><Nodes list={nodes} /></div></Ctx.Provider>;
}
