// The open settings page's sections, listed under its button in the sidebar (Nat 2026-12-11, like Fluxer): every card with a
// title on the page is a section. Clicking one scrolls to it; the one you are reading is lit as you scroll.
// Works for Ember's settings and for Server / Channel settings (both use the same dialog markup: .bf-sd, .bf-sd-content).
import { useEffect, useRef, useState } from 'react';
import './settings-fluxer.css';

const TITLES = '.card > .card-header .card-title';

function read(box) {
  const out = [];
  for (const t of box.querySelectorAll(TITLES)) {
    const card = t.closest('.card');
    const name = (t.textContent || '').replace(/\s+/g, ' ').trim();
    if (!card || !name || card.offsetParent === null) continue;
    out.push({ name, card });
  }
  return out;
}

export function SectionNav({ page }) {
  const ref = useRef(null);
  const [list, setList] = useState([]);
  const [on, setOn] = useState(0);
  const listRef = useRef(list);
  listRef.current = list;

  useEffect(() => {
    const dlg = ref.current?.closest('.bf-sd');
    if (!dlg) return undefined;
    let raf = 0, box = null;
    const spy = () => {
      if (!box) return;
      const top = box.getBoundingClientRect().top + 90;
      const l = listRef.current;
      let i = 0;
      l.forEach((s, k) => { if (s.card.getBoundingClientRect().top <= top) i = k; });
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4 && l.length) i = l.length - 1; // (the end of the page: the last one)
      setOn(i);
    };
    const scan = () => {
      raf = 0;
      const b = dlg.querySelector('.bf-sd-content');
      if (b !== box) { box?.removeEventListener('scroll', spy); box = b; box?.addEventListener('scroll', spy, { passive: true }); }
      const next = box ? read(box) : [];
      setList(prev => (prev.length === next.length && prev.every((s, k) => s.name === next[k].name && s.card === next[k].card) ? prev : next));
      spy();
    };
    const mo = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(scan); });
    mo.observe(dlg.querySelector('.bf-sd-main') || dlg, { childList: true, subtree: true, characterData: true });
    scan();
    return () => { mo.disconnect(); cancelAnimationFrame(raf); box?.removeEventListener('scroll', spy); };
  }, [page]);

  const jump = (s, k) => {
    const box = s.card.closest('.bf-sd-content');
    if (!box) return;
    box.scrollTo({ top: box.scrollTop + s.card.getBoundingClientRect().top - box.getBoundingClientRect().top - 18, behavior: 'smooth' });
    setOn(k);
  };

  return (
    <div ref={ref} className={`bf-sd-secs${list.length >= 2 ? '' : ' none'}`} role="list">
      {list.length >= 2 && list.map((s, k) => (
        <button type="button" role="listitem" key={`${k}-${s.name}`} className={k === on ? 'on' : ''} onClick={() => jump(s, k)}>{s.name}</button>
      ))}
    </div>
  );
}
