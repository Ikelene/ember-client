// Signing in on a homeserver (Ember Protocol v2, homeserver.js), for whatever shows the sign-in (the gate, Settings >
// Homeservers, invites): the homeserver dropdown (HomeserverPicker.jsx). The login itself always happens on the homeserver's
// own page, never here.
import { useState } from 'react';
import { useHomeTint, homeTint } from './homeTint.js';
import { HomeserverPicker } from './HomeserverPicker.jsx';

export function HomeserverIcon({ hs, className = 'lg' }) {
  const [bad, setBad] = useState(false);
  const known = useHomeTint(hs.domain || null);
  const tint = hs.theme || hs.accent ? homeTint(hs) : known; // (its own colours behind its initials, when it has no picture)
  const pic = hs.icon_url && !bad;
  return <span className={`vc-srv-ico ${className}${tint && !pic ? ' tinted' : ''}`} style={tint && !pic ? tint : undefined}>{hs.icon_url && !bad ? <img src={hs.icon_url} alt="" onError={() => setBad(true)} /> : String(hs.name || hs.domain || '?').slice(0, 2).toUpperCase()}</span>;
}

// back = where a full-page trip should come back to (session.js startSignIn); onSignedIn(session) once a pop-up login worked
export function HomeserverLogin({ back, onSignedIn }) {
  return <HomeserverPicker back={back} onSignedIn={onSignedIn} />;
}
