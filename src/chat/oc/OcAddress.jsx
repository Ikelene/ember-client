// where a server here is found in the originChats app: server.originchats.address, while its homeserver lets that app in
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { OcIcon } from './OcMark.jsx';
import { ocShare } from './text.js';

export function OcAddress({ address, label = true }) {
  const [copied, setCopied] = useState(false);
  const text = ocShare(address), link = text !== address;
  return (
    <div className={`vc-field${label ? ' vc-gap-top' : ''}`}>{label && <span><OcIcon size={14} className="vc-inline-ico" /> On originChats</span>}
      <div className="vc-row">
        <input className="form-input" readOnly value={text} aria-label={link ? 'originChats invite link' : 'originChats address'} onFocus={e => e.target.select()} />
        <button type="button" className="btn btn-surface" onClick={() => navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? <Check size={15} /> : <Copy size={15} />} Copy</button>
      </div>
      <small className="vc-hint">{link ? 'People with a Rotur account open this to join from the originChats app.' : 'People with a Rotur account add this address as a server in the originChats app.'}</small>
    </div>
  );
}
