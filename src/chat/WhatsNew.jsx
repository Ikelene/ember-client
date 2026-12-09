// "What's new": the one popup for new Nookara + Ember features (it replaced the old one-off notices). Nookara keeps a
// changelog of Markdown entries (changelog/*.md on the server, changelog.js); GET /account/whats-new gives every entry this
// account hasn't seen yet, newest first, plus the evolving badges (account age, Pro time, Developer, credits) that went up a level
// since it last looked. Closing it (POST /account/whats-new/seen) marks them seen for the account, so it's the same on
// every device, and someone who missed an update sees it next time they open Ember.
import { useEffect, useMemo, useState } from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';
import { apiFetch } from '../api.js';
import { renderBody } from './text.jsx';
import { changelogBlocks } from './changelogBlocks.js';

const MD_CTX = { linkImages: false, bio: true, legacy: true }; // (the profile-bio markdown: no embeds or players)
function Entry({ e }) {
  const blocks = useMemo(() => changelogBlocks(e.markdown), [e.markdown]);
  return (
    <article className="vc-wn-entry">
      <header><b>{e.title || 'Update'}</b><time dateTime={e.date}>{dateText(e.date)}</time></header>
      {blocks.map((b, i) => b.kind === 'heading' ? <h4 key={i}>{b.text}</h4>
        : b.kind === 'images' ? <div key={i} className="vc-wn-imgs">{b.images.map((im, j) => <figure key={j}><img src={im.src} alt={im.alt} loading="lazy" />{im.alt && <figcaption>{im.alt}</figcaption>}</figure>)}</div>
        : <div key={i} className="vc-wn-md vc-bio">{renderBody(b.text, MD_CTX).nodes}</div>)}
    </article>
  );
}

function Evolved({ ev }) {
  return (
    <article className="vc-wn-entry vc-wn-evolved">
      <header><b>Your badge evolved</b><span>{ev.family}</span></header>
      <div className="vc-wn-evo">
        <figure><img src={ev.from.icon_url} alt="" /><figcaption>{ev.from.name}</figcaption></figure>
        <ArrowRight size={20} aria-hidden="true" />
        <figure className="to"><img src={ev.to.icon_url} alt="" /><figcaption>{ev.to.name}</figcaption></figure>
      </div>
      <p>{ev.to.description} <em className="vc-tip-lvl">Level {ev.to.level}{ev.max_level ? ` of ${ev.max_level}` : ''}</em></p>
    </article>
  );
}

const dateText = d => { const t = Date.parse(`${d}T12:00:00Z`); return Number.isNaN(t) ? d : new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };

export function WhatsNew() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    apiFetch('/account/whats-new')
      .then(d => { if (live && (d?.entries?.length || d?.evolutions?.length)) setData({ entries: d.entries || [], evolutions: d.evolutions || [] }); })
      .catch(() => {}); // offline / an older Nookara: asked again next time Ember opens
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (!data) return undefined;
    const key = e => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  if (!data) return null;
  function close() {
    apiFetch('/account/whats-new/seen', { method: 'POST', body: JSON.stringify({ ids: data.entries.map(e => e.id) }) }).catch(() => {});
    setData(null);
  }
  const n = data.entries.length + data.evolutions.length;
  return (
    <div className="vc-modal-back" role="presentation">
      <div className="vc-dialog vc-whatsnew" role="dialog" aria-modal="true" aria-labelledby="vc-wn-t">
        <h3 id="vc-wn-t"><Sparkles size={19} /> What's new</h3>
        {n > 1 && <p className="vc-dialog-sub">{n} updates since you last looked, newest first.</p>}
        <div className="vc-wn-list">
          {data.evolutions.map(ev => <Evolved key={`evo-${ev.slug}`} ev={ev} />)}
          {data.entries.map(e => <Entry key={e.id} e={e} />)}
        </div>
        <div className="vc-dialog-btns">
          <button type="button" className="btn btn-primary" autoFocus onClick={close}>Got it</button>
        </div>
      </div>
    </div>
  );
}
