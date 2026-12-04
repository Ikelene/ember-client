// Which homeserver a server is on (its header, the rail, Discovery and invites). People don't carry a homeserver label in
// lists: their profile shows their full @username@domain.
import { Globe } from 'lucide-react';
import { useHomeTint } from './homeTint.js';
import { HsVerified } from './verifiedHomes.jsx';

// a small label with a homeserver's domain
// img: the homeserver's own icon, instead of the globe
export function HomeChip({ domain, title, icon = true, img = '', className = '' }) {
  const tint = useHomeTint(domain || null); // (tinted with the homeserver's own accent when this device knows it)
  if (!domain) return null;
  return <span className={`vc-hs-chip ${className}${tint ? ' tinted' : ''}`} style={tint || undefined} title={title || `On the homeserver ${domain}`}>{img ? <img src={img} alt="" loading="lazy" onError={e => { e.currentTarget.hidden = true; }} /> : icon && <Globe size={10} aria-hidden="true" />}{domain}<HsVerified domain={domain} size={11} /></span>;
}
