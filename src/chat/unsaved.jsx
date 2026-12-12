import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';

// the "unsaved changes" bar sits over the settings header (desktop), so it shows whatever the scroll: it is moved out of the
// scrolling page into .bf-sd-main. On phones (.bf-sd.m) and outside settings it stays where it is.
export function HeadBar({ children }) {
  const mark = useRef(null);
  const [host, setHost] = useState(null);
  useLayoutEffect(() => { const el = mark.current?.closest('.bf-sd:not(.m) .bf-sd-main') || null; setHost(h => (h === el ? h : el)); });
  return <>{!host && children}<span ref={mark} hidden />{host && createPortal(children, host)}</>;
}

// leaving a settings page with unsaved changes: no question, the bar flashes red (Discord-style) and you stay.
// nudge = the page's own way to shake its bar; the open bar is shaken here too, for pages that have none.
export function blockLeave(nudge) {
  nudge?.();
  for (const b of document.querySelectorAll('.bf-sd .bf-pe-bar.on')) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 700); }
  return false;
}
// busy: saving right now; disabled: can't save yet (a field is invalid)
export function UnsavedBar({ changed, bar, busy, disabled, onReset, onSave }) {
  return (
    <HeadBar><div className={`bf-pe-bar${changed || bar === 'saved' ? ' on' : ''}${bar ? ` ${bar}` : ''}`} role="status">
      <span className="bf-pe-bar-text">{bar === 'saved' && !changed ? <><Check size={14} className="vc-inline-ico" /> Saved</> : 'You have unsaved changes.'}</span>
      {changed && <button type="button" className="bf-pe-bar-reset" onClick={onReset}>Reset</button>}
      {changed && <button type="button" className="btn btn-primary btn-sm" disabled={busy || disabled} onClick={onSave}>{busy ? 'Saving...' : 'Save changes'}</button>}
    </div></HeadBar>
  );
}
