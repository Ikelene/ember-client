// What I'm doing right now, stacked at the bottom left above my status: one row per activity (music, games, apps). An app can put
// its own controls on its row (activity.ui, only ever sent to me): icon buttons on the row, anything bigger behind the arrow.
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { apiFetch } from '../api.js';
import { viaProxy } from './mediaProxy.js';
import { ActivityIcon } from './Profile.jsx';
import { VERB, onPlatform } from './profiles.jsx';
import { Parts } from './dynamic/Parts.jsx';
import { activityLine, playhead, splitUi, viaApp } from './activityUi.js';
import './status-stack.css';

const keyOf = a => a.ui_key || `${a.app || ''}|${a.source || ''}|${a.key || a.name}`;
const opened = new Set(); // the rows I opened stay open while the song changes

function Playhead({ a }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (a.paused) return undefined; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [a.paused]);
  return <span className="ss-track" aria-hidden="true"><i style={{ width: `${(playhead(a, Math.max(now, Number(a.progress_at) || 0)) / a.duration) * 100}%` }} /></span>;
}
function Row({ a }) {
  const id = keyOf(a), [open, setOpen] = useState(() => opened.has(id)), [bad, setBad] = useState(null);
  const { quick, rest } = useMemo(() => splitUi(a.ui), [a.ui]);
  const act = useMemo(() => body => apiFetch('/chat/presence/activity/action', { method: 'POST', body: JSON.stringify({ ...body, key: a.ui_key }) }), [a.ui_key]);
  const art = a.image || a.icon, verb = onPlatform(a) ? `Playing on ${onPlatform(a)}` : VERB[a.type];
  const toggle = () => { if (open) opened.delete(id); else opened.add(id); setOpen(!open); };
  return (
    <li className={`ss-row${open && rest.length ? ' open' : ''}`}>
      <div className="ss-line">
        <span className="ss-art">{art && bad !== art ? <img src={viaProxy(art)} alt="" onError={() => setBad(art)} /> : <ActivityIcon a={a} size={18} />}</span>
        <span className="ss-txt" data-tip={[a.name, a.details, a.state, viaApp(a) && `via ${viaApp(a)}`].filter(Boolean).join('\n')}>
          <b>{a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer nofollow">{a.name}</a> : a.name}</b>
          <small>{activityLine(a, verb)}</small>
        </span>
        {quick.length > 0 && <Parts nodes={quick} act={act} scope={id} icons className="ss-quick" />}
        {rest.length > 0 && <button type="button" className="ss-more" aria-expanded={open} aria-label={open ? 'Fewer controls' : 'More controls'} data-tip={open ? 'Fewer controls' : 'More controls'} onClick={toggle}><ChevronDown size={16} /></button>}
      </div>
      {Number(a.duration) > 0 && <Playhead a={a} />}
      {open && rest.length > 0 && <Parts nodes={rest} act={act} scope={id} gap="small" className="ss-rest" />}
    </li>
  );
}
export function StatusStack({ activities }) {
  if (!activities?.length) return null;
  return <ul className="ss" aria-label="What you're doing">{activities.map(a => <Row key={keyOf(a)} a={a} />)}</ul>;
}
