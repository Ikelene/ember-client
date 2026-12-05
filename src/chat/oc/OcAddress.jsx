// where a server here is found in the originChats app: server.originchats.address, while its homeserver lets that app in.
// server: as in detail[sid].server
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { ocShare } from './text.js';

export function OcAddress({ server, primary }) {
  const [copied, setCopied] = useState(false);
  const address = server.originchats.address, code = server.join_policy !== 'open' ? server.invite : null; // (anyone gets into an open one)
  const text = ocShare(address, code), link = text !== address;
  return (
    <div className="vc-field">
      <div className="vc-row">
        <input className="form-input" readOnly value={text} aria-label={link ? 'originChats invite link' : 'originChats address'} onFocus={e => e.target.select()} />
        <button type="button" className={`btn ${primary ? 'btn-primary' : 'btn-surface'}`} onClick={() => navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? <Check size={15} /> : <Copy size={15} />} Copy</button>
      </div>
      <small className="vc-hint">{link ? 'People with a Rotur account open this to join from the originChats app.' : 'People with a Rotur account add this address as a server in the originChats app.'}{!link && code && <> They also need the code <code>{code}</code>.</>}</small>
    </div>
  );
}
