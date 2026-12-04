// the arrow in the corner of a conversation while you're scrolled up: back to the newest message, with how many came in meanwhile.
// Its own component (and its own scroll listener) so scrolling doesn't draw the whole message list again.
import { useEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';

const FAR = 300; // px from the bottom before it shows without anything new
const idOf = m => m?.nonce || m?.id || null;

export default function JumpDown({ scroller, list, me, onGo, away = false }) {
  const [far, setFar] = useState(false);
  const [from, setFrom] = useState(null); // the newest message when I left the bottom (null = I'm there)
  const last = useRef(null);
  const check = () => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollHeight - el.scrollTop - el.clientHeight;
    setFar(left > FAR);
    setFrom(f => (left < 60 ? null : f || last.current));
  };
  // (checked before the newest one is noted: a message that lands while I'm up here counts)
  useEffect(() => { check(); last.current = idOf(list[list.length - 1]); }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = scroller.current;
    el?.addEventListener('scroll', check, { passive: true });
    return () => el?.removeEventListener('scroll', check);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const at = from ? list.findIndex(m => idOf(m) === from) : -1;
  const count = at < 0 ? 0 : list.slice(at + 1).filter(m => m.author?.username !== me).length;
  if (!away && (!from || (!far && !count))) return null; // (away: older messages are on screen, the newest aren't loaded)
  const label = count ? `Jump to bottom, ${count} new message${count === 1 ? '' : 's'}` : 'Jump to bottom';
  return (
    <div className="vc-down">
      <button type="button" className={count ? 'new' : ''} title="Jump to bottom" aria-label={label} onClick={onGo}>
        {count > 0 && <span>{count > 99 ? '99+' : count} new</span>}<ArrowDown size={18} />
      </button>
    </div>
  );
}
