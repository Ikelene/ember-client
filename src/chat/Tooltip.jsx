// Ember's own hover tooltips, for everything: any element with a title (or data-tip) gets this
// instead of the browser's. The title moves into data-tip on first hover, so the browser one never
// shows. data-tip-side="right" puts it beside the element; data-tip-server="<sid>" shows a server card; data-tip-alias='{json}'
// shows who really posted an aliased message (Alias.jsx) - that one also shows on keyboard focus; data-tip-via='{json}' is
// the "sent from" card of a message's client chip (ClientVia.jsx); data-tip-badge='{json}' is a profile badge's big card
// ({ name, icon, description }).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AtSign, Globe, TriangleAlert, Info, ShieldAlert, CircleCheck, BellOff } from 'lucide-react';
import { useChat, statusOf, loadMembers, isMuted } from './store.js';
import { NOOKARA } from './ids.js';
import { OcIcon } from './oc/OcMark.jsx';
import { AliasTip } from './Alias.jsx';
import { ViaTip } from './ClientVia.jsx';
import { badgeNextText } from './badgeTip.js';
import { ServerTipVoice } from './VoiceParts.jsx';

// where the mouse last was, so a tip whose element got re-rendered can find the new one under the pointer
const mouse = { x: -1, y: -1 };
const TIP_ATTRS = ['data-tip', 'data-tip-server', 'data-tip-alias', 'data-tip-via', 'data-tip-badge'];
const sameTip = (a, b) => TIP_ATTRS.every(k => a.getAttribute(k) === b.getAttribute(k));

export function TooltipHost() {
  const [tip, setTip] = useState(null); // { el, text, side, server, rect }
  const curRef = useRef(null);
  useEffect(() => {
    let timer = null, shownAt = 0;
    const find = t => (t instanceof Element ? t.closest('[title], [data-tip], [data-tip-server], [data-tip-alias], [data-tip-via], [data-tip-badge]') : null);
    const aliasOf = el => { try { return JSON.parse(el.getAttribute('data-tip-alias') || 'null'); } catch { return null; } };
    const viaOf = el => { try { return JSON.parse(el.getAttribute('data-tip-via') || 'null'); } catch { return null; } };
    const badgeOf = el => { try { return JSON.parse(el.getAttribute('data-tip-badge') || 'null'); } catch { return null; } };
    const over = e => {
      mouse.x = e.clientX; mouse.y = e.clientY;
      const el = find(e.target);
      if (el === curRef.current) return;
      curRef.current = el;
      clearTimeout(timer);
      if (!el) { if (shownAt) shownAt = Date.now(); setTip(null); return; }
      if (el.hasAttribute('title')) {
        const t = el.getAttribute('title');
        el.removeAttribute('title');
        if (t) {
          el.setAttribute('data-tip', t);
          if (!el.hasAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', t);
        }
      }
      const text = el.getAttribute('data-tip');
      const server = el.getAttribute('data-tip-server');
      const alias = aliasOf(el);
      const via = viaOf(el);
      const badge = badgeOf(el);
      if (!text && !server && !alias && !via && !badge) { setTip(null); return; }
      // moving from one tip straight to the next shows it right away
      const quick = Date.now() - shownAt < 400;
      timer = setTimeout(() => {
        if (curRef.current !== el || !document.contains(el)) return;
        shownAt = Date.now();
        setTip({ el, text, server, alias, via, badge, title: el.getAttribute('data-tip-title'), kind: el.getAttribute('data-tip-kind'), side: el.getAttribute('data-tip-side') || 'top', rect: el.getBoundingClientRect() });
      }, quick ? 40 : 380);
    };
    const hide = () => { curRef.current = null; clearTimeout(timer); setTip(null); };
    // only a scroll that moves the hovered element hides its tip: a new message scrolling the chat under an open
    // profile card used to close the badge card in it
    const scrolled = e => { const t = e.target; if (curRef.current && (t === document || t === document.documentElement || (t instanceof Node && t.contains(curRef.current)))) hide(); };
    // keyboard: an alias mark shows its tip while it has focus
    const focusIn = e => {
      const el = e.target instanceof Element && e.target.matches('[data-tip-alias]') ? e.target : null;
      const alias = el && aliasOf(el);
      if (!alias) return;
      curRef.current = el; clearTimeout(timer); shownAt = Date.now();
      setTip({ el, alias, side: 'top', rect: el.getBoundingClientRect() });
    };
    const focusOut = e => { if (e.target === curRef.current && e.target.matches?.('[data-tip-alias]')) hide(); };
    document.addEventListener('mouseover', over, true);
    document.addEventListener('mousedown', hide, true);
    document.addEventListener('keydown', hide, true);
    document.addEventListener('scroll', scrolled, true);
    document.addEventListener('focusin', focusIn, true);
    document.addEventListener('focusout', focusOut, true);
    addEventListener('blur', hide);
    return () => {
      document.removeEventListener('mouseover', over, true);
      document.removeEventListener('mousedown', hide, true);
      document.removeEventListener('keydown', hide, true);
      document.removeEventListener('scroll', scrolled, true);
      document.removeEventListener('focusin', focusIn, true);
      document.removeEventListener('focusout', focusOut, true);
      removeEventListener('blur', hide);
    };
  }, []);
  // the element went away: when the same tip's element is still under the mouse (a re-render, like a new message
  // arriving), move the tip onto it; otherwise (closed menu, moved away) drop it
  useEffect(() => {
    if (!tip) return undefined;
    const t = setInterval(() => {
      if (document.contains(tip.el)) return;
      const under = document.elementFromPoint(mouse.x, mouse.y);
      const el = under && under.closest('[data-tip], [data-tip-server], [data-tip-alias], [data-tip-via], [data-tip-badge]');
      if (el && el !== tip.el && sameTip(el, tip.el)) {
        if (curRef.current === tip.el) curRef.current = el;
        setTip(x => x && { ...x, el, rect: el.getBoundingClientRect() });
      } else setTip(null);
    }, 250);
    return () => clearInterval(t);
  }, [tip]);
  if (!tip) return null;
  return createPortal(<Tip tip={tip} />, document.body);
}

function Tip({ tip }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width: w, height: h } = el.getBoundingClientRect();
    const r = tip.rect;
    const pad = 8, gap = 8;
    let side = tip.side, left, top;
    if (side === 'right') {
      left = r.right + gap + 2; top = r.top + r.height / 2 - h / 2;
      if (left + w > innerWidth - pad) side = 'top';
    }
    if (side === 'top') {
      left = r.left + r.width / 2 - w / 2; top = r.top - h - gap;
      if (top < pad) { side = 'bottom'; }
    }
    if (side === 'bottom') { left = r.left + r.width / 2 - w / 2; top = r.bottom + gap; }
    const clampedLeft = Math.max(pad, Math.min(innerWidth - w - pad, left));
    setPos({ left: clampedLeft, top: Math.max(pad, Math.min(innerHeight - h - pad, top)), side, arrow: side === 'right' ? null : r.left + r.width / 2 - clampedLeft });
  }, [tip]);
  return (
    <div ref={ref} className={`vc-tooltip side-${pos?.side || tip.side}${tip.server ? ' rich' : ''}${tip.alias ? ' alias' : ''}${tip.badge ? ' badge' : ''}${tip.title ? ` card k-${tip.kind || 'info'}` : ''}`} role="tooltip"
      style={pos ? { left: pos.left, top: pos.top, '--ax': pos.arrow != null ? `${pos.arrow}px` : undefined } : { left: -9999, top: -9999 }}>
      {tip.badge ? <BadgeTip b={tip.badge} /> : tip.server ? <ServerTip sid={tip.server} /> : tip.alias ? <AliasTip a={tip.alias} /> : tip.via ? <ViaTip t={tip.via} /> : tip.title ? <CardTip title={tip.title} text={tip.text} kind={tip.kind} /> : tip.text}
    </div>
  );
}

function ServerTip({ sid }) {
  const s = useChat(st => st.servers.find(x => x.sid === sid));
  const members = useChat(st => st.members[sid]);
  const st = useChat(x => x); // presence, Nookara names, signed in
  // the same count as the rail badge: a muted server's mentions don't show anywhere (its channel list hides them too), so the card says muted
  useEffect(() => { if (s?.inst && !members) loadMembers(sid); }, [sid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return null;
  const pings = (s.mentions || 0) + (st.srvMentions?.[sid] || 0);
  // with the member list loaded, count who's online right now (an instance: its Nookara accounts, from the home socket); otherwise what the server said
  const online = members ? (s.inst && !st.signedIn ? null : members.filter(m => { const v = statusOf(sid, m, st); return v && v !== 'offline'; }).length) : s.online;
  return (
    <div className="vc-tip-server">
      <b>{s.name}</b>
      {s.inst && s.inst !== NOOKARA && <em className="vc-tip-host"><Globe size={11} />{st.instances?.find(i => i.origin === s.inst)?.homeserver?.domain || s.inst.replace(/^https?:\/\//, '')}</em>}
      {st.instances?.find(i => i.origin === s.inst)?.oc && <em className="vc-tip-host oc-tip"><OcIcon size={12} />originChats server, some things are limited</em>}
      <span>
        {online != null && <><i className="dot on" />{online} online</>}
        <i className="dot" />{s.member_count} member{s.member_count === 1 ? '' : 's'}
      </span>
      <ServerTipVoice sid={sid} />
      {isMuted(sid) ? <small className="muted"><BellOff size={11} /> Muted</small>
        : pings > 0 && <small><AtSign size={11} /> {pings} mention{pings === 1 ? '' : 's'} waiting</small>}
    </div>
  );
}

// a profile badge: the big icon, its name and how it's earned. An evolving one (account age, Pro time, Developer, credits) also has
// a "Level N" pill and a Progress bar to the next level, like Rotur's badge card
function BadgeTip({ b }) {
  const lvl = Number(b.level) || 0, max = Number(b.max) || 0;
  return (
    <div className="vc-tip-badge">
      {b.icon && <img src={b.icon} alt="" />}
      <div className="vc-tip-badge-head"><b>{b.name}</b>{lvl > 0 && max > 0 && <em className="vc-tip-lvl">Level {lvl}</em>}</div>
      {b.description && <span>{b.description}</span>}
      {lvl > 0 && max > 0 && (
        <div className="vc-tip-prog">
          <div className="vc-tip-prog-h"><span>Progress</span><span>{lvl} / {max}</span></div>
          <div className="vc-tip-bar"><i style={{ width: `${Math.round(Math.min(1, lvl / max) * 100)}%` }} /></div>
          <small>{badgeNextText(b.progress)}</small>
        </div>
      )}
    </div>
  );
}

// a "card" tip (data-tip-title + data-tip-kind warn | danger | ok | info): an icon, a bold title and a line of text
const CARD_ICON = { warn: TriangleAlert, danger: ShieldAlert, ok: CircleCheck, info: Info };
function CardTip({ title, text, kind }) {
  const Icon = CARD_ICON[kind] || Info;
  return <div className="vc-tip-card"><Icon size={17} /><div><b>{title}</b>{text && <span>{text}</span>}</div></div>;
}
