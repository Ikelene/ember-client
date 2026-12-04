// Polls: the answers under a message, who picked what, and the window to make one. polls.js has the rest.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus, Smile, X } from 'lucide-react';
import { Dialog } from './Dialogs.jsx';
import EmojiPicker from './EmojiPicker.jsx';
import { Avatar } from './Profile.jsx';
import { renderBody } from './text.jsx';
import { errorText, sendPoll, setPoll, toast, useFace } from './store.js';
import { DURATIONS, POLL_MAX, isOver, leftText, loadVoters, percents, pick, sendVote } from './polls.js';
import './polls.css';

const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const plain = (text, ctx) => renderBody(text, { ...ctx, bio: true, linkImages: false }).nodes;

export function Poll({ m, ctx }) {
  const p = m.poll, [now, setNow] = useState(Date.now()), [peek, setPeek] = useState(false), [busy, setBusy] = useState(null), [who, setWho] = useState(false);
  const over = isOver(p, now);
  useEffect(() => { // the time left counts down, and the moment it runs out nobody can vote any more
    if (over || !p.ends_at) return undefined;
    const t = setTimeout(() => setNow(Date.now()), Math.min(30000, Math.max(250, p.ends_at - Date.now())));
    return () => clearTimeout(t);
  }, [now, over, p.ends_at]);
  const mine = p.mine || [], shown = over || mine.length > 0 || peek, pct = percents(p), top = Math.max(...p.answers.map(a => a.votes));
  async function choose(id) {
    if (busy || over || m.pending) return;
    const next = pick(p, id);
    setBusy(id);
    try { setPoll(m, (await sendVote(m, next)).poll); if (!next.length) setPeek(false); } catch (e) { toast(errorText(e.message)); } finally { setBusy(null); }
  }
  const left = leftText(p, now);
  return (
    <div className={`vc-poll${shown ? ' shown' : ''}${over ? ' over' : ''}`}>
      <div className="vc-poll-list" role={p.multiple ? 'group' : 'radiogroup'} aria-label="Answers">
        {p.answers.map((a, i) => {
          const on = mine.includes(a.id), won = over && top > 0 && a.votes === top;
          return (
            <button type="button" key={a.id} role={p.multiple ? 'checkbox' : 'radio'} aria-checked={on} className={`vc-poll-a${on ? ' on' : ''}${won ? ' won' : ''}${busy === a.id ? ' busy' : ''}`} disabled={over} onClick={() => choose(a.id)}
              title={over ? undefined : on ? 'Take your vote back' : undefined}>
              {shown && <span className="vc-poll-bar" style={{ width: `${pct[i]}%` }} />}
              <span className={`vc-poll-mark${p.multiple ? ' box' : ''}`}>{on && <Check size={13} strokeWidth={3} />}</span>
              <span className="vc-poll-text">{plain(a.text, ctx)}</span>
              {shown && <span className="vc-poll-n"><small>{plural(a.votes, 'vote')}</small><b>{pct[i]}%</b></span>}
            </button>
          );
        })}
      </div>
      <div className="vc-poll-foot">
        {p.anonymous || !p.voters ? <span>{plural(p.voters, p.multiple ? 'voter' : 'vote')}</span> : <button type="button" onClick={() => setWho(true)} title="See who voted">{plural(p.voters, p.multiple ? 'voter' : 'vote')}</button>}
        {left && <span>{left}</span>}
        {p.multiple && !over && <span>Pick as many as you like</span>}
        {p.anonymous && <span title="Nobody sees who picked what">Anonymous</span>}
        {!over && !mine.length && <button type="button" onClick={() => setPeek(x => !x)}>{peek ? 'Hide results' : 'Show results'}</button>}
      </div>
      {who && <Voters m={m} ctx={ctx} onClose={() => setWho(false)} />}
    </div>
  );
}

function Voter({ u }) {
  const f = useFace(u);
  return <li><Avatar user={f} size={26} /><b>{f.display_name || u.username}</b>{(f.display_name || u.username) !== u.username && <small>@{u.username}</small>}</li>;
}
function Voters({ m, ctx, onClose }) {
  const [list, setList] = useState(null), [err, setErr] = useState('');
  useEffect(() => { let gone = false; loadVoters(m).then(d => { if (!gone) setList(d.answers); }, e => { if (!gone) setErr(errorText(e.message)); }); return () => { gone = true; }; }, [m.poll.voters, m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Dialog title="Who voted" onClose={onClose} className="vc-voters">
      {close => (
        <>
          <div className="vc-voters-list">
            {err && <p>{err}</p>}
            {!list && !err && <p>Loading...</p>}
            {list?.map(a => (
              <section key={a.id}>
                <h4><span>{plain(m.poll.answers.find(x => x.id === a.id)?.text || '', ctx)}</span><small>{a.count}</small></h4>
                <ul>{a.users.map(u => <Voter key={u.id} u={{ ...u, inst: m.inst }} />)}</ul>
                {a.count > a.users.length && <p>and {(a.count - a.users.length).toLocaleString()} more</p>}
              </section>
            ))}
          </div>
          <div className="vc-dialog-btns"><span className="grow" /><button type="button" className="btn btn-surface" onClick={close}>Close</button></div>
        </>
      )}
    </Dialog>
  );
}

let row = 0;
const blank = () => ({ k: ++row, text: '', emoji: '' });
// view: where it goes; question: what was in the message box already
export function NewPoll({ view, question: first = '', replyTo, onClose, onSent }) {
  const [question, setQuestion] = useState(first.slice(0, POLL_MAX.question)), [rows, setRows] = useState(() => [blank(), blank()]);
  const [duration, setDuration] = useState(1440), [multiple, setMultiple] = useState(false), [anonymous, setAnonymous] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [picking, setPicking] = useState(null); // { k, rect }: the answer an emoji is being picked for
  const answers = rows.map(r => [r.emoji, r.text.trim()].filter(Boolean).join(' ')).filter(Boolean);
  const twice = new Set(answers.map(a => a.toLowerCase())).size !== answers.length;
  const ready = question.trim() && answers.length >= 2 && !twice;
  const change = (k, x) => setRows(l => l.map(r => (r.k === k ? { ...r, ...x } : r)));
  async function send(e, close) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true); setErr('');
    try { await sendPoll(view, question.trim(), { answers, multiple, anonymous, duration: duration || null }, replyTo); onSent?.(); close(); } catch (x) { if (x.message !== 'sign_failed') setErr(errorText(x.message)); setBusy(false); }
  }
  // Enter in an answer goes to the next one (a new one after the last) instead of sending a half-written poll
  function keys(e, i) {
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const form = e.currentTarget.closest('form');
    if (i === rows.length - 1 && rows.length < POLL_MAX.answers && (rows[i].text.trim() || rows[i].emoji)) setRows(l => [...l, blank()]);
    setTimeout(() => form.querySelectorAll('.vc-npoll-a input')[i + 1]?.focus(), 0);
  }
  const Switch = ({ on, set, label, hint }) => (
    <div className="vc-npoll-switch"><span><b>{label}</b><small>{hint}</small></span><button type="button" role="switch" aria-checked={on} aria-label={label} className={`cs-switch${on ? ' on' : ''}`} onClick={() => set(!on)}><i /></button></div>
  );
  return (
    <Dialog title="Make a poll" onClose={onClose}>
      {close => (
        <form className="vc-npoll" onSubmit={e => send(e, close)}>
          <label className="vc-field"><span>Question</span><input className="form-input" autoFocus={!question} maxLength={POLL_MAX.question} value={question} onChange={e => setQuestion(e.target.value)} placeholder="What do you want to ask?" /></label>
          <div className="vc-field"><span>Answers</span>
            {rows.map((r, i) => (
              <div className="vc-npoll-a" key={r.k}>
                <button type="button" className="vc-ico-btn vc-emoji-btn vc-npoll-e" title={r.emoji ? 'Take the emoji off' : 'Add an emoji'} onClick={e => { if (r.emoji) { change(r.k, { emoji: '' }); setPicking(null); } else { const rect = e.currentTarget.getBoundingClientRect(); setPicking(p => (p?.k === r.k ? null : { k: r.k, rect })); } }}>{r.emoji ? plain(r.emoji, { sid: view.sid }) : <Smile size={18} />}</button>
                <input className="form-input" aria-label={`Answer ${i + 1}`} autoFocus={!!first && i === 0} maxLength={POLL_MAX.answer} value={r.text} placeholder={`Answer ${i + 1}`} onChange={e => change(r.k, { text: e.target.value })} onKeyDown={e => keys(e, i)} />
                <button type="button" className="vc-ico-btn" title="Remove this answer" disabled={rows.length <= 2} onClick={() => setRows(l => l.filter(x => x.k !== r.k))}><X size={16} /></button>
              </div>
            ))}
            {rows.length < POLL_MAX.answers && <button type="button" className="vc-npoll-add" onClick={() => setRows(l => [...l, blank()])}><Plus size={15} />Add an answer</button>}
          </div>
          <label className="vc-field"><span>Open for</span><select className="form-input" value={duration} onChange={e => setDuration(Number(e.target.value))}>{DURATIONS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          {picking && createPortal(
            <div className="vc-react-pop vc-npoll-pop" style={{ left: Math.max(8, Math.min(picking.rect.left, innerWidth - 360)), top: picking.rect.top - 438 > 8 ? picking.rect.top - 438 : Math.max(8, Math.min(picking.rect.bottom + 8, innerHeight - 438)) }}>
              <EmojiPicker onPick={emoji => { change(picking.k, { emoji }); setPicking(null); }} onClose={() => setPicking(null)} />
            </div>,
            document.body,
          )}
          {Switch({ on: multiple, set: setMultiple, label: 'More than one answer', hint: 'People can pick as many as they like' })}
          {Switch({ on: anonymous, set: setAnonymous, label: 'Anonymous', hint: 'Nobody sees who picked what' })}
          {(err || twice) && <p className="oc-err">{err || 'Two of the answers are the same.'}</p>}
          <div className="vc-dialog-btns"><span className="grow" /><button type="button" className="btn btn-surface" onClick={close}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy || !ready}>{busy ? 'Sending...' : 'Send poll'}</button></div>
        </form>
      )}
    </Dialog>
  );
}
