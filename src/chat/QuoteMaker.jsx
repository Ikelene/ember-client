// "Make a quote" on a message: Mahi's quote picture, drawn here (quoteImage.js), then sent to the chat, copied or downloaded.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Send, Copy, Download, RefreshCw } from 'lucide-react';
import { toast } from './store.js';
import { renderQuote, loadPicture } from './quoteImage.js';
import { NOOKARA_ORIGIN } from './hosts.js';

export function openQuoteMaker(detail) { dispatchEvent(new CustomEvent('vc-quote-maker', { detail })); }

export function QuoteMakerHost() {
  const [at, setAt] = useState(null);
  useEffect(() => {
    const on = e => setAt({ ...e.detail, k: Date.now() });
    addEventListener('vc-quote-maker', on);
    return () => removeEventListener('vc-quote-maker', on);
  }, []);
  return at ? <QuoteDialog key={at.k} q={at} onClose={() => setAt(null)} /> : null;
}

const fileName = name => `quote-${String(name || 'someone').replace(/[^\w-]+/g, '_').slice(0, 40)}.png`;

function QuoteDialog({ q, onClose }) {
  const [blob, setBlob] = useState(null);
  const [url, setUrl] = useState(null);
  const [err, setErr] = useState(false);
  const [n, setN] = useState(0); // "Redraw": new grain
  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const pic = q.picture ? await loadPicture([q.picture, `${NOOKARA_ORIGIN}/media-proxy?u=${encodeURIComponent(q.picture)}`]) : null;
        const c = await renderQuote({ picture: pic, text: q.text, name: q.name });
        const b = await new Promise(r => c.toBlob(r, 'image/png'));
        if (gone || !b) return;
        setBlob(b);
        setUrl(old => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(b); });
      } catch { if (!gone) setErr(true); }
    })();
    return () => { gone = true; };
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const file = () => new File([blob], fileName(q.name), { type: 'image/png' });
  const send = () => {
    const ev = new CustomEvent('vc-attach-files', { detail: { files: [file()] }, cancelable: true });
    dispatchEvent(ev);
    if (!ev.defaultPrevented) { toast("Open a chat you can send pictures in first."); return; }
    onClose();
  };
  const copy = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Quote copied', true); } catch { toast("Couldn't copy it - try Download instead."); }
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = url; a.download = fileName(q.name);
    document.body.appendChild(a); a.click(); a.remove();
  };
  return createPortal(
    <div className="vc-modal-back" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="vc-dialog vc-quote" role="dialog" aria-label="Make a quote">
        <div className="vc-quote-head"><b>Make a quote</b><button type="button" className="vc-ico-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="vc-quote-pic">
          {url ? <img src={url} alt={`Quote of ${q.name}: ${q.text}`} /> : <span>{err ? "Couldn't draw that quote." : 'Drawing...'}</span>}
        </div>
        <div className="vc-dialog-btns">
          <button type="button" className="btn btn-surface" onClick={() => setN(x => x + 1)} disabled={!blob} title="Draw it again (new grain)"><RefreshCw size={15} /> Redraw</button>
          <span className="grow" />
          <button type="button" className="btn btn-surface" onClick={copy} disabled={!blob}><Copy size={15} /> Copy</button>
          <button type="button" className="btn btn-surface" onClick={download} disabled={!blob}><Download size={15} /> Download</button>
          <button type="button" className="btn btn-primary" onClick={send} disabled={!blob}><Send size={15} /> Add to message</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
