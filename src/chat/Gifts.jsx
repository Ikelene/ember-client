// Nookara Pro gifts in Ember (Nookara pro-gifts.js, docs/PRO-GIFTS.md):
//   GiftPopup      "<name> sent you Nookara Pro for <time>!" with Claim: a gift link opened (#/gift/<code>, ember.nookara.cc/gift/<code>)
//                  or a gift card clicked in chat (vc-gift event, Chat.jsx)
//   GiftEmbed      the card a gift link in a message shows (inviteLink.js giftRef), which opens the popup
//   GiftInventory  your gifts: buy one with credits (money is coming soon), copy a link again, redeem one yourself, who claimed which.
//                  Opened from your profile pop-out (vc-gifts event)
// Everything asks Nookara (the Nookara account), never a homeserver.
import { useEffect, useState } from 'react';
import { Gift, Copy, Check, Coins, CreditCard, Sparkles, Minus, Plus, ExternalLink } from 'lucide-react';
import { apiFetch, getToken } from '../api.js';
import { useChat, toast } from './store.js';
import { copy } from './menus.js';
import { Dialog } from './Dialogs.jsx';
import { NOOKARA_ORIGIN } from './hosts.js';
import { giftLength, giftError, giftStatusLine } from './giftText.js';
import './Gifts.css';

const day = iso => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
export const openGift = code => dispatchEvent(new CustomEvent('vc-gift', { detail: { code } }));
export const openGifts = () => dispatchEvent(new Event('vc-gifts'));

// GET /gifts/:code, shared by the card and the popup (a card drawn many times asks once)
const looks = new Map();
function lookGift(code, fresh = false) {
  if (fresh || !looks.has(code)) looks.set(code, apiFetch(`/gifts/${encodeURIComponent(code)}`).catch(e => { looks.delete(code); throw e; }));
  return looks.get(code);
}
function useGift(code) {
  const [g, setG] = useState(undefined); // undefined = loading, null = not found / can't ask
  const signedIn = useChat(s => s.signedIn);
  useEffect(() => {
    let live = true;
    if (!getToken()) { setG(null); return undefined; }
    lookGift(code).then(d => live && setG(d), () => live && setG(null));
    return () => { live = false; };
  }, [code, signedIn]);
  return [g, setG];
}

function GiftIcon({ from, size = 'lg' }) {
  return <span className={`vc-srv-ico ${size} vc-gift-ico`}>{from?.pfp_url ? <img src={from.pfp_url} alt="" /> : <Gift size={size === 'lg' ? 20 : 26} />}</span>;
}

// ── the card under a message with a gift link ──
export function GiftEmbed({ code, url }) {
  const [g] = useGift(code);
  if (g === undefined) return <div className="vc-invite-card vc-gift-card vl-rise"><small className="vc-invite-kicker"><Gift size={12} /> Nookara Pro gift</small><div className="vc-loading"><i /><i /><i /></div></div>;
  if (!g) return <a className="vc-invite-fallback" href={url} target="_blank" rel="noopener noreferrer nofollow">{url}</a>;
  const length = giftLength(g.weeks);
  const gone = g.status !== 'active';
  return (
    <div className={`vc-invite-card vc-gift-card vl-rise${gone ? ' gone' : ''}`}>
      <small className="vc-invite-kicker"><Gift size={12} /> Nookara Pro gift</small>
      <div className="vc-invite-main">
        <GiftIcon from={g.from} />
        <div className="vc-invite-info">
          <b>{length} of Nookara Pro</b>
          <span>{g.from ? `From @${g.from.username}` : 'A gift'}{gone && <small className="vc-gift-state">{g.status === 'redeemed' ? (g.redeemed_by_you ? 'You claimed it' : 'Claimed') : 'No longer valid'}</small>}</span>
        </div>
        <button type="button" className={`btn ${gone ? 'btn-surface' : 'btn-primary'}`} onClick={() => openGift(code)}>{gone ? 'View' : 'Open'}</button>
      </div>
    </div>
  );
}

// ── the popup ──
export function GiftPopup({ code, onClose }) {
  const [g, setG] = useGift(code);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);
  const signedIn = useChat(s => s.signedIn);
  const length = g ? giftLength(g.weeks) : '';
  async function claim() {
    setBusy(true); setErr('');
    try {
      const out = await apiFetch(`/gifts/${encodeURIComponent(code)}/redeem`, { method: 'POST', body: '{}' });
      setDone(out);
      lookGift(code, true).then(setG, () => {});
    } catch (e) { setErr(giftError(e.message)); }
    setBusy(false);
  }
  const title = !getToken() || !signedIn ? 'Sign in to claim'
    : g === null ? 'Gift not found'
      : done ? 'Gift claimed!'
        : g ? `${g.from ? g.from.username : 'Someone'} sent you Nookara Pro for ${length}!` : 'Opening your gift...';
  return (
    <Dialog title={title} onClose={onClose} className="vc-gift-dialog">
      {close => {
        if (!getToken() || !signedIn) return (
          <>
            <p className="vc-dialog-sub">Nookara Pro gifts go on a Nookara account. Sign in to Ember with your Nookara account, then open the link again.</p>
            <div className="vc-dialog-btns"><span className="grow" /><a className="btn btn-surface" href={`${NOOKARA_ORIGIN}/gift/${encodeURIComponent(code)}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open on Nookara</a><button type="button" className="btn btn-primary" onClick={close}>OK</button></div>
          </>
        );
        if (g === undefined) return <div className="vc-loading"><i /><i /><i /></div>;
        if (g === null) return (
          <>
            <p className="vc-dialog-sub">That gift link doesn't work. Check it was copied in full.</p>
            <div className="vc-dialog-btns"><span className="grow" /><button type="button" className="btn btn-primary" onClick={close}>OK</button></div>
          </>
        );
        return (
          <>
            <div className="vc-gift-hero">
              <span className="vc-gift-box">{done ? <Sparkles size={34} /> : <Gift size={34} />}</span>
              {g.from && <span className="vc-gift-from">{g.from.pfp_url ? <img src={g.from.pfp_url} alt="" /> : null}@{g.from.username}</span>}
              <b className="vc-gift-len">{length} of Nookara Pro</b>
            </div>
            {done ? <p className="vc-dialog-sub">{done.applied_to === 'new' ? `You have Nookara Pro until ${day(done.pro_until)}. It ends by itself: nothing is charged.` : `Added on top of the Pro you have. It now runs until ${day(done.pro_until)}.`}</p>
              : g.status === 'active' ? <p className="vc-dialog-sub">{g.mine ? 'This is your gift. Send its link to someone, or claim it yourself.' : 'Claim it and the time goes on your Nookara account. Already have Pro? It is added on top.'}</p>
                : <p className="vc-dialog-sub vc-gift-gone">{g.status === 'redeemed' ? (g.redeemed_by_you ? 'You already claimed this gift.' : 'Someone already claimed this gift.') : 'This gift no longer works.'}</p>}
            {err && <div className="vc-err">{err}</div>}
            <div className="vc-dialog-btns">
              {g.mine && g.status === 'active' && !done && <button type="button" className="btn btn-surface" onClick={() => copy(g.link, 'Gift link copied')}><Copy size={14} /> Copy link</button>}
              <span className="grow" />
              {done || g.status !== 'active'
                ? <button type="button" className="btn btn-primary" onClick={close}>{done ? 'Yay!' : 'OK'}</button>
                : <><button type="button" className="btn btn-surface" onClick={close}>Not now</button><button type="button" className="btn btn-primary" disabled={busy} onClick={claim}><Gift size={14} /> {busy ? 'Claiming...' : 'Claim'}</button></>}
            </div>
          </>
        );
      }}
    </Dialog>
  );
}

// ── your gifts ──
const QUICK = [1, 4, 12, 52];
export function GiftInventory({ onClose }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [weeks, setWeeks] = useState(4);
  const [busy, setBusy] = useState('');
  const [fresh, setFresh] = useState(null);
  const [copied, setCopied] = useState(null);
  const [balance, setBalance] = useState(null);
  const me = useChat(s => s.me);
  const price = data?.price_per_week || 50;
  const max = data?.max_weeks || 520;
  const cost = weeks * price;
  const load = () => apiFetch('/gifts/mine').then(d => { setData(d); setErr(''); }, e => setErr(giftError(e.message)));
  const loadBalance = () => apiFetch('/currency/balance').then(d => setBalance(Number(d.balance)), () => {});
  useEffect(() => { load(); loadBalance(); }, []);
  const setW = v => setWeeks(Math.max(1, Math.min(max, Math.floor(Number(v)) || 1)));
  async function buy() {
    setBusy('buy'); setErr('');
    try {
      const out = await apiFetch('/gifts', { method: 'POST', body: JSON.stringify({ weeks, pay: 'credits' }) });
      setFresh(out.gift.code);
      toast('Gift ready - copy its link and send it', true);
      await load(); loadBalance();
    } catch (e) { setErr(giftError(e.message)); }
    setBusy('');
  }
  async function redeem(g) {
    setBusy(g.code); setErr('');
    try {
      const out = await apiFetch(`/gifts/${g.code}/redeem`, { method: 'POST', body: '{}' });
      toast(`Pro added - it now runs until ${day(out.pro_until)}`, true);
      await load();
    } catch (e) { setErr(giftError(e.message)); }
    setBusy('');
  }
  const copyLink = g => { copy(g.link, 'Gift link copied'); setCopied(g.code); setTimeout(() => setCopied(c => (c === g.code ? null : c)), 1500); };
  return (
    <Dialog title="Pro gifts" sub="Buy Nookara Pro for someone and send them the link. Each link can be claimed once." onClose={onClose} wide className="vc-gifts-dialog">
      {() => (
        <>
          <section className="vc-gifts-buy">
            <div className="vc-gifts-col">
              <span className="vc-gifts-label">Weeks</span>
              <div className="vc-gifts-step">
                <button type="button" className="btn btn-surface" aria-label="One week less" disabled={weeks <= 1} onClick={() => setW(weeks - 1)}><Minus size={14} /></button>
                <input className="form-input" type="number" min={1} max={max} value={weeks} onChange={e => setW(e.target.value)} aria-label="Weeks" />
                <button type="button" className="btn btn-surface" aria-label="One week more" disabled={weeks >= max} onClick={() => setW(weeks + 1)}><Plus size={14} /></button>
              </div>
              <div className="vc-gifts-quick">{QUICK.map(w => <button type="button" key={w} className={weeks === w ? 'on' : ''} onClick={() => setW(w)}>{giftLength(w)}</button>)}</div>
            </div>
            <div className="vc-gifts-col">
              <span className="vc-gifts-label">Total</span>
              <div className="vc-gifts-total"><Coins size={18} /> {cost.toLocaleString()} credits</div>
              <small className="vc-muted">{giftLength(weeks)} · {price} credits a week{balance != null && !Number.isNaN(balance) ? ` · you have ${balance.toLocaleString()}` : ''}</small>
              <div className="vc-gifts-methods">
                <button type="button" className="vc-gifts-method on"><Coins size={14} /> Credits</button>
                <button type="button" className="vc-gifts-method" disabled title="Coming soon"><CreditCard size={14} /> Money <small>Coming soon</small></button>
              </div>
              <button type="button" className="btn btn-primary" disabled={!!busy || (balance != null && cost > balance)} onClick={buy}><Gift size={14} /> {busy === 'buy' ? 'Buying...' : 'Buy gift'}</button>
            </div>
          </section>
          {err && <div className="vc-err">{err}</div>}
          <div className="vc-gifts-head">Your gifts</div>
          <div className="vc-gifts-list">
            {!data && !err && <div className="vc-loading"><i /><i /><i /></div>}
            {data && !data.gifts.length && <div className="vc-empty-note">No gifts yet.</div>}
            {data?.gifts.map(g => (
              <div key={g.id} className={`vc-gifts-row ${g.status}${fresh === g.code ? ' fresh' : ''}`}>
                <span className="vc-gifts-ico">{g.status === 'redeemed' ? <Sparkles size={16} /> : <Gift size={16} />}</span>
                <div className="vc-gifts-main">
                  <b>{giftLength(g.weeks)} of Nookara Pro</b>
                  <small><span className={`vc-gifts-st ${g.status}`}>{giftStatusLine(g, me?.id, day)}</span> · {g.source === 'staff' ? 'From Nookara staff' : `Bought ${day(g.created_at)}`}</small>
                  {g.status === 'active' && <code className="vc-gifts-link">{g.link}</code>}
                </div>
                {g.status === 'active' && (
                  <div className="vc-gifts-acts">
                    <button type="button" className="btn btn-surface btn-sm" onClick={() => copyLink(g)}>{copied === g.code ? <Check size={13} /> : <Copy size={13} />} {copied === g.code ? 'Copied' : 'Copy link'}</button>
                    <button type="button" className="btn btn-surface btn-sm" disabled={!!busy} onClick={() => redeem(g)}>{busy === g.code ? 'Redeeming...' : 'Redeem for me'}</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
