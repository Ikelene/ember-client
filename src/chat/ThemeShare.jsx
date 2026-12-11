// Shared themes in Ember (themeShare.js has the link format). A theme link in a message becomes a "Shared you a theme!" card
// with a preview of its colours and picture and an Import button; opening a theme link (?theme=) shows the same card in a
// window. Imported themes live in Settings > Theme (look.js), where they can be switched off or removed. Ikelene 2026-12-11
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Palette, Check, X } from 'lucide-react';
import { decodeTheme, themeRef, themeSummary } from './themeShare.js';
import { addImport, getImports, setImportOn, subscribeLook, THEMES } from './look.js';
import { toast } from './store.js';

const decoded = new Map(); // code -> Promise<theme|null>
const decode = code => { if (!decoded.has(code)) decoded.set(code, decodeTheme(code)); return decoded.get(code); };
function useTheme(code) {
  const [t, setT] = useState(undefined);
  useEffect(() => { let live = true; setT(undefined); decode(code).then(v => { if (live) setT(v); }); return () => { live = false; }; }, [code]);
  return t;
}
const sameTheme = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const useImports = () => useSyncExternalStore(subscribeLook, getImports);

// the little picture of a theme: its app colour (or picture), a side panel, a few lines of chat in its colours
export function ThemePreview({ t }) {
  const base = THEMES[t.theme] || THEMES.dark;
  const s = themeSummary(t, base);
  return (
    <div className="th-prev" style={{ '--th-app': s.app, '--th-panel': s.panel, '--th-text': s.text, '--th-accent': s.accent }} aria-hidden="true">
      {s.wall && <><span className="th-prev-wall" style={{ backgroundImage: `url("${s.wall.replace(/["\\\n]/g, '')}")`, filter: `blur(${Math.round(s.blur / 3)}px)` }} /><span className="th-prev-cover" style={{ opacity: s.fade / 100 }} /></>}
      <span className="th-prev-side" />
      <span className="th-prev-main"><i /><i /><i /></span>
    </div>
  );
}

export function ThemeCard({ code, mine = false, by = '', onDone }) {
  const t = useTheme(code);
  const list = useImports();
  if (t === undefined) return <div className="th-card"><div className="th-bad">Opening the theme...</div></div>;
  if (!t) return <div className="th-card"><div className="th-bad">This theme link is broken or too new for this version of Ember.</div></div>;
  const had = list.find(x => sameTheme(x.t, t));
  const s = themeSummary(t, THEMES[t.theme] || THEMES.dark);
  const add = () => { addImport(t, by); toast(t.css ? 'Theme on. It has its own CSS (anything it loaded from other sites was taken out). Turn it off in Settings > Theme.' : 'Theme on. Turn it off any time in Settings > Theme.'); onDone?.(); };
  return (
    <div className="th-card">
      <div className="th-card-top"><Palette size={14} /> {mine ? 'You shared a theme' : 'Shared you a theme!'}</div>
      <ThemePreview t={t} />
      <div className="th-card-body">
        <div className="th-card-name">
          <b>{t.name}</b>
          <span className="th-swatches">
            {[s.app, s.panel, s.accent, s.text].map((c, i) => <i key={i} style={{ background: c }} title={c} />)}
            <small>{[t.wall && 'background', t.css && 'CSS', t.radius && `${t.radius} corners`].filter(Boolean).join(' · ')}</small>
          </span>
        </div>
        {had?.on
          ? <button type="button" className="btn btn-surface btn-sm" onClick={() => { setImportOn(had.id, false); toast('Theme off.'); }}><Check size={14} /> On</button>
          : <button type="button" className="btn btn-primary btn-sm" onClick={had ? () => { setImportOn(had.id, true); onDone?.(); } : add}>{had ? 'Turn on' : 'Import'}</button>}
      </div>
    </div>
  );
}

// the theme links in one message
export function ThemeLinks({ urls, mine, by }) {
  const codes = [...new Set((urls || []).map(themeRef).filter(Boolean))].slice(0, 2);
  return codes.map(c => <ThemeCard key={c} code={c} mine={mine} by={by} />);
}

export const openThemeLink = (code, by = '') => dispatchEvent(new CustomEvent('vc-theme-open', { detail: { code, by } }));

// opening a theme link: Ember opened from one (?theme=), or one clicked in a message
export function ThemeLinkHost() {
  const [open, setOpen] = useState(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const code = q.get('theme');
    if (code) {
      setOpen({ code, by: '' });
      q.delete('theme');
      history.replaceState(history.state, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
    }
    const on = e => setOpen(e.detail);
    addEventListener('vc-theme-open', on);
    return () => removeEventListener('vc-theme-open', on);
  }, []);
  if (!open) return null;
  return (
    <div className="th-modal" role="dialog" aria-modal="true" aria-label="Shared theme" onClick={e => { if (e.target === e.currentTarget) setOpen(null); }}>
      <div className="th-modal-box">
        <h3>A shared theme</h3>
        <p>Import it to try it on. Your own theme stays as it is underneath: switch the import off or remove it in Settings &gt; Theme.</p>
        <ThemeCard code={open.code} by={open.by} onDone={() => setOpen(null)} />
        <div className="th-modal-foot"><button type="button" className="btn btn-surface btn-sm" onClick={() => setOpen(null)}><X size={14} /> Close</button></div>
      </div>
    </div>
  );
}
