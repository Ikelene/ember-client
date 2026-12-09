// Message requests in a DM (dm-privacy.js, like TikTok): someone who isn't a friend can send up to 5 messages before you answer.
// The person asked reads them here and gets Accept / Decline in place of the message box; the sender sees how many are left.
import { useState } from 'react';
import { MessageCircle, Check, X } from 'lucide-react';
import { useChat, toast, errorText, go, ask, answerDmRequest } from './store.js';

export const useDmRequest = view => useChat(s => (view?.kind === 'dm' && view.username ? s.dmReq?.[String(view.username).toLowerCase()] || null : null));

// in place of the composer: they asked me
export function DmRequestBar({ view, req }) {
  const [busy, setBusy] = useState(false);
  const name = view.username;
  async function answer(yes) {
    if (!yes && !(await ask({ title: `Decline ${name}'s message request?`, text: "They won't be able to send you more messages, and they aren't told.", confirm: 'Decline', danger: true }))) return;
    setBusy(true);
    try {
      await answerDmRequest(req.id, name, yes);
      toast(yes ? `${name} can message you now.` : 'Message request declined.', true);
      if (!yes) go({ kind: 'home' });
    } catch (e) { toast(errorText(e.message)); } finally { setBusy(false); }
  }
  return (
    <div className="vc-dmreq-bar">
      <div className="vc-dmreq-text"><MessageCircle size={16} /><span><b>{name}</b> wants to message you. They can't see whether you've read this until you accept.</span></div>
      <div className="vc-dmreq-btns">
        <button type="button" className="btn btn-surface btn-sm" disabled={busy} onClick={() => answer(false)}><X size={14} /> Decline</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => answer(true)}><Check size={14} /> Accept</button>
      </div>
    </div>
  );
}

// above the composer: I asked them
export function DmRequestNote({ req }) {
  if (!req?.outgoing) return null;
  const left = Math.max(0, Number(req.left) || 0);
  return (
    <div className="vc-dmreq-note"><MessageCircle size={13} />
      {left > 0 ? `Message request: they'll see your messages once they accept. You can send ${left} more.` : "Message request sent. You can send more once they accept."}
    </div>
  );
}
