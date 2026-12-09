// Settings > Sounds: sound packs (Ember's Default, the built-in message packs, your own) and your own sound for
// every event Ember plays, each with a preview, replace, reset and its own volume. All of it is kept on this
// computer (chat/customSounds.js: IndexedDB + localStorage); nothing is uploaded. When sounds play at all (the
// Sounds switch, Do Not Disturb, muted channels) is decided in chat/store.js exactly as before.
import { useEffect, useRef, useState } from 'react';
import { AudioLines, Play, Upload, RotateCcw, Download, Pencil, Trash2, FolderOpen, PackagePlus, Check, X, Package } from 'lucide-react';
import { SettingsPage, SCard, OptionCards } from './ui.jsx';
import { SOUND_EVENTS, ACCEPT, MAX_BYTES, MAX_SECONDS, LONG_SECONDS } from '../soundPackFile.js';
import { subscribeCustomSounds, userPacks, myFile, customSource, soundVolume, setSoundVolume, setMySound, resetMySound, savePackFromMine, renamePack, deletePack, exportPack, importPack, hasMySounds, soundsLoaded } from '../customSounds.js';
import { SOUND_PACKS, getMessageSounds, setMessageSounds, subscribeMessageSounds, playPackSound, hasMessageSound } from '../messageSounds.js';
import { previewSound } from '../store.js';
import './sounds-page.css';

const MESSAGE = ['send', 'receive', 'bot'];
const BASE_VOL = { ringtone: 70, dm: 60, mention: 60, notify: 60 }; // what Ember plays them at (others 50)
const GROUPS = [
  ['notify', 'Notifications', 'DMs, mentions and the bell. Ember plays the Notification sound you picked under Notifications.'],
  ['message', 'Messages', 'Sending, receiving and bots. The Default pack has none of these; a pack or your own sound adds them.'],
  ['calls', 'Calls & voice', 'Ringing, joining and leaving voice, mute and deafen.'],
  ['voice', 'Voice messages', 'Recording, sending and throwing away voice messages.'],
];

function useTick() {
  const [, set] = useState(0);
  useEffect(() => { const a = subscribeCustomSounds(() => set(n => n + 1)), b = subscribeMessageSounds(() => set(n => n + 1)); return () => { a(); b(); }; }, []);
}

// "picked" a pack: 'none' (Default), a built-in id or 'u:<id>'
function PackPicker({ pack }) {
  const own = userPacks();
  const options = [
    { v: 'none', label: 'Default', sub: "Ember's own sounds", art: <AudioLines size={22} /> },
    ...SOUND_PACKS.map(p => ({ v: p.id, label: p.name, sub: 'Send, receive and bot sounds', art: <Package size={22} /> })),
    ...own.map(p => ({ v: `u:${p.id}`, label: p.name, sub: `Yours, ${p.events.length} sound${p.events.length === 1 ? '' : 's'}`, art: <Package size={22} /> })),
  ];
  return <OptionCards value={pack} options={options} cols={3} onPick={v => { setMessageSounds({ pack: v }); setTimeout(() => playPackSound('receive', { force: true }), 60); }} />;
}

function OwnPacks({ pack }) {
  const own = userPacks();
  const [editing, setEditing] = useState(null); // { id, name }
  const [sure, setSure] = useState(null);
  const [msg, setMsg] = useState(null); // { err?, text }
  const [newName, setNewName] = useState('');
  const fileRef = useRef(null);
  const say = (text, err = false) => setMsg({ text, err });
  async function run(fn, ok) { try { const r = await fn(); if (ok) say(ok(r)); } catch (e) { say(e.message || 'That did not work.', true); } }
  async function doExport(id) {
    await run(async () => {
      const { blob, fileName } = await exportPack(id);
      const u = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = u; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 10000);
    });
  }
  const mineNow = hasMySounds();
  return (
    <SCard title="Your packs" sub="Packs you made or imported. Share one by exporting it and sending the file; whoever gets it imports it here.">
      {own.length ? own.map(p => (
        <div className="sx-list-row snd-pack" key={p.id}>
          <span className="sx-row-ico"><Package size={16} /></span>
          {editing?.id === p.id ? (
            <form className="snd-rename" onSubmit={e => { e.preventDefault(); run(() => renamePack(p.id, editing.name)).then(() => setEditing(null)); }}>
              <input className="form-input" autoFocus maxLength={40} value={editing.name} aria-label="Pack name" onChange={e => setEditing({ id: p.id, name: e.target.value })} onKeyDown={e => { if (e.key === 'Escape') setEditing(null); }} />
              <button type="submit" className="btn btn-surface btn-sm" title="Save name" aria-label="Save name"><Check size={14} /></button>
              <button type="button" className="btn btn-surface btn-sm" title="Cancel" aria-label="Cancel" onClick={() => setEditing(null)}><X size={14} /></button>
            </form>
          ) : (
            <div className="sx-row-txt"><b>{p.name}{pack === `u:${p.id}` && <em className="snd-on">On</em>}</b><span>{p.events.map(id => SOUND_EVENTS.find(e => e.id === id)?.label).join(', ')}</span></div>
          )}
          {editing?.id !== p.id && <div className="sx-row-ctl">
            <button type="button" className="btn btn-surface btn-sm" title="Rename" aria-label={`Rename ${p.name}`} onClick={() => { setSure(null); setEditing({ id: p.id, name: p.name }); }}><Pencil size={14} /></button>
            <button type="button" className="btn btn-surface btn-sm" title="Export" aria-label={`Export ${p.name}`} onClick={() => doExport(p.id)}><Download size={14} /></button>
            {sure === p.id
              ? <button type="button" className="btn btn-danger btn-sm" onClick={() => { setSure(null); run(async () => { await deletePack(p.id); if (pack === `u:${p.id}`) setMessageSounds({ pack: 'none' }); }, () => `Deleted ${p.name}.`); }}><Trash2 size={14} /> Delete it</button>
              : <button type="button" className="btn btn-surface btn-sm" title="Delete" aria-label={`Delete ${p.name}`} onClick={() => setSure(p.id)}><Trash2 size={14} /></button>}
          </div>}
        </div>
      )) : <p className="snd-empty">No packs of your own yet. Pick some sounds below and save them as one, or import a pack someone sent you.</p>}
      <div className="snd-pack-actions">
        <form className="snd-save" onSubmit={e => { e.preventDefault(); run(async () => { const id = await savePackFromMine(newName); setMessageSounds({ pack: `u:${id}` }); setNewName(''); }, () => 'Saved. Your new pack is on.'); }}>
          <input className="form-input" maxLength={40} placeholder="New pack name" value={newName} aria-label="New pack name" onChange={e => setNewName(e.target.value)} disabled={!mineNow} />
          <button type="submit" className="btn btn-surface btn-sm" disabled={!mineNow || !newName.trim()} title={mineNow ? 'Save the sounds playing now as a pack' : 'Pick a sound of your own below first'}><PackagePlus size={14} /> Save my sounds as a pack</button>
        </form>
        <button type="button" className="btn btn-surface btn-sm" onClick={() => fileRef.current?.click()}><FolderOpen size={14} /> Import a pack</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(() => importPack(f), r => `Imported ${r.name}.${r.skipped.length ? ` ${r.skipped.length} sound${r.skipped.length === 1 ? '' : 's'} this Ember doesn't know were left out.` : ''} Pick it above to use it.`); }} />
      </div>
      {msg && <p className={`snd-msg${msg.err ? ' err' : ''}`} role={msg.err ? 'alert' : 'status'}>{msg.text}</p>}
    </SCard>
  );
}

function sourceText(ev, pack) {
  const src = customSource(ev);
  if (src === 'mine') return `Your sound: ${myFile(ev).name}`;
  const own = pack.startsWith('u:') ? userPacks().find(p => `u:${p.id}` === pack) : null;
  if (src === 'pack') return `From ${own?.name || 'your pack'}`;
  if (MESSAGE.includes(ev)) {
    const b = SOUND_PACKS.find(p => p.id === pack);
    if (b) return `From ${b.name}`;
    if (ev === 'bot' && hasMessageSound('bot')) return 'Same as receiving';
    return 'None';
  }
  return "Ember's sound";
}

function EventRow({ e, pack, globalVol }) {
  const fileRef = useRef(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const msgKind = MESSAGE.includes(e.id);
  const fallback = msgKind ? Math.round(globalVol * 100) : (BASE_VOL[e.id] ?? 50);
  const v = soundVolume(e.id);
  const vol = v == null ? fallback : Math.round(v * 100);
  const mine = customSource(e.id) === 'mine';
  const canPlay = !msgKind || hasMessageSound(e.id);
  const play = () => (msgKind ? playPackSound(e.id, { force: true }) : previewSound(e.id));
  async function pick(f) {
    setErr(''); setBusy(true);
    try { await setMySound(e.id, f); setTimeout(play, 60); } catch (x) { setErr(x.message || "Ember couldn't use that file."); }
    setBusy(false);
  }
  return (
    <div className={`snd-ev${mine ? ' mine' : ''}`}>
      <div className="snd-ev-main">
        <div className="sx-row-txt"><b>{e.label}</b><span>{e.sub}</span><small className="snd-src">{sourceText(e.id, pack)}</small></div>
        <div className="sx-row-ctl">
          <button type="button" className="btn btn-surface btn-sm" title="Play" aria-label={`Play ${e.label}`} disabled={!canPlay} onClick={play}><Play size={14} /></button>
          <button type="button" className="btn btn-surface btn-sm" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={14} /> {mine ? 'Replace' : 'Choose file'}</button>
          {(mine || v != null) && <button type="button" className="btn btn-surface btn-sm" title="Back to the default sound and volume" aria-label={`Reset ${e.label}`} onClick={() => { setErr(''); setSoundVolume(e.id, null); resetMySound(e.id).catch(x => setErr(x.message)); }}><RotateCcw size={14} /> Reset</button>}
          <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={x => { const f = x.target.files?.[0]; x.target.value = ''; if (f) pick(f); }} />
        </div>
      </div>
      <div className="snd-ev-vol">
        <input type="range" min={0} max={100} value={vol} aria-label={`${e.label} volume`} onChange={x => setSoundVolume(e.id, Number(x.target.value) / 100)} onPointerUp={() => { if (canPlay) play(); }} />
        <span>{vol}%</span>
      </div>
      {err && <p className="snd-msg err" role="alert">{err}</p>}
    </div>
  );
}

export default function SoundsPage() {
  useTick();
  const c = getMessageSounds();
  const own = c.pack.startsWith('u:') && userPacks().some(p => `u:${p.id}` === c.pack);
  const pack = c.pack.startsWith('u:') && soundsLoaded() && !own ? 'none' : c.pack; // (a pack deleted elsewhere = Default)
  return (
    <SettingsPage icon={AudioLines} title="Sounds" sub="Sound packs and your own sounds. They stay on this computer: nothing is uploaded.">
      <p className="cs-note snd-note">The Sounds switch under Notifications, Do Not Disturb and muted channels still decide when a sound plays. These only change which sound it is.</p>
      <SCard title="Sound pack" sub="A set of sounds. Your own sounds below play over whichever pack is on.">
        <PackPicker pack={pack} />
        <div className="snd-ev-vol snd-pack-vol">
          <b>Message sound volume</b>
          <input type="range" min={0} max={100} value={Math.round(c.volume * 100)} aria-label="Message sound volume" onChange={e => setMessageSounds({ volume: Number(e.target.value) / 100 })} onPointerUp={() => playPackSound('receive', { force: true })} />
          <span>{Math.round(c.volume * 100)}%</span>
        </div>
      </SCard>
      <OwnPacks pack={pack} />
      {GROUPS.map(([g, title, sub]) => (
        <SCard key={g} title={title} sub={sub}>
          {SOUND_EVENTS.filter(e => e.group === g).map(e => <EventRow key={e.id} e={e} pack={pack} globalVol={c.volume} />)}
        </SCard>
      ))}
      <p className="snd-limits">Your own sounds: MP3, OGG, WAV, M4A or WebM, up to {MAX_BYTES / 1024 / 1024} MB and {MAX_SECONDS} seconds ({LONG_SECONDS} for the ringtone).</p>
    </SettingsPage>
  );
}
