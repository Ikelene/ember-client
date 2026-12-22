// Possible alts on profile cards: for Nookara Moderators, Network Administrators and the owner only
// (Nookara GET /account/alts/:username checks that itself; everyone else gets "not found").
import { useEffect, useState } from 'react';
import { apiFetch, getToken } from '../api.js';
import { useChat } from './store.js';
import { siteHref } from './hosts.js';

const STAFF = new Set(['mod', 'admin', 'owner']);
const LEVEL = { likely: 'Likely alt', possible: 'Possible', weak: 'Weak' };
const cache = new Map(); // username -> { at, p }
const load = name => {
  const hit = cache.get(name);
  if (hit && Date.now() - hit.at < 60000) return hit.p;
  const p = apiFetch(`/account/alts/${encodeURIComponent(name)}`).then(d => d.matches || []).catch(() => { cache.delete(name); return []; });
  cache.set(name, { at: Date.now(), p });
  return p;
};

export function useAlts(username) {
  const staff = useChat(s => STAFF.has(s.me?.rank));
  const [state, setState] = useState({ name: '', list: [] });
  useEffect(() => {
    if (!staff || !username || !getToken()) return undefined;
    let gone = false;
    load(username).then(list => !gone && setState({ name: username, list }));
    return () => { gone = true; };
  }, [staff, username]);
  return staff && state.name === username ? state.list : [];
}

function Square({ a }) {
  return a.pfp ? <img className="vc-alt-pfp" src={a.pfp} alt="" /> : <span className="vc-alt-pfp letter">{a.username.slice(0, 1).toUpperCase()}</span>;
}

// the row on the small card: the count, with up to three square pictures (more than three: two and "+N")
export function AltsStrip({ alts, onOpen }) {
  const shown = alts.length > 3 ? alts.slice(0, 2) : alts;
  return (
    <button type="button" className="vc-alts-strip" onClick={onOpen} title="Show possible alts">
      <span>{alts.length} possible alt{alts.length === 1 ? '' : 's'}</span>
      <span className="vc-alts-stack">
        {shown.map(a => <Square key={a.username} a={a} />)}
        {alts.length > shown.length && <span className="vc-alt-pfp more">+{alts.length - shown.length}</span>}
      </span>
    </button>
  );
}

// the tab on the large profile
export function AltsList({ alts }) {
  return (
    <div className="vc-alts-list">
      {alts.map(a => (
        <a key={a.username} className="vc-alts-row" href={siteHref(`/admin#accounts/${encodeURIComponent(a.username)}`)} target="_blank" rel="noopener noreferrer">
          <Square a={a} />
          <span className="vc-alts-who"><b>{a.name || a.username}</b><small>@{a.username} · {(a.reasons || []).join(', ')}</small></span>
          <span className={`vc-alts-level ${a.level}`}>{LEVEL[a.level]}</span>
        </a>
      ))}
      <p className="vc-hint">A shared connection is a clue, not proof. Open one to see it in the staff panel.</p>
    </div>
  );
}
