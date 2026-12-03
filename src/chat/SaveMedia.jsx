// the bookmark on a picture / video / sound in a message: keeps a copy in Saved Media (your Nookara storage)
import { useState } from 'react';
import { BookmarkPlus, BookmarkCheck, Loader2 } from 'lucide-react';
import { useChat, saveToMedia, canCopy } from './store.js';
import { isOpened } from './mediaCopy.js';

// sure: an attachment of the message itself (always kept on its server, so it can be copied); a link in the text has to be checked
export function SaveButton({ url, name, sure, className = 'vc-att-save' }) {
  const signedIn = useChat(s => s.signedIn); // (Saved Media is on the Nookara account)
  const [st, setSt] = useState(null); // null | 'busy' | 'done'
  if (!signedIn || !(sure || canCopy(url))) return null;
  const save = async e => {
    e.preventDefault(); e.stopPropagation();
    if (st) return;
    setSt('busy');
    setSt(await saveToMedia(url, name) ? 'done' : null);
  };
  const title = st === 'done' ? 'Saved to Saved Media' : st === 'busy' ? 'Saving...' : isOpened(url) ? "Save to Saved Media (the copy isn't end-to-end encrypted)" : 'Save to Saved Media';
  return (
    <button type="button" className={`${className}${st ? ` ${st}` : ''}`} title={title} aria-label={title} onClick={save}>
      {st === 'busy' ? <Loader2 size={15} className="vc-spin" /> : st === 'done' ? <BookmarkCheck size={15} /> : <BookmarkPlus size={15} />}
    </button>
  );
}

// a player with the bookmark beside it (on top of it, it would cover the player's own buttons)
export function SavableMedia({ a, name, children }) {
  return <div className="vc-media-wrap" data-media-url={a.url} data-media-name={name || ''}>{children}{!a.local && <SaveButton url={a.url} name={name} sure />}</div>;
}
