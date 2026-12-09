// The tab strip on top of the composer's pickers (Fluxer-style: GIFs, Media, Game Clips, Stickers, Emojis as small pills).
// The GIF picker (MediaPicker) and the emoji picker are two components; this strip is the same in both, and picking a tab that
// belongs to the other one swaps the picker (Messages.jsx wires that through onGifs / onMedia / onEmojis / onStickers).
// tabs: [key, label, onClick, extra?] - falsy entries are left out
export default function PickerTabs({ tabs, on }) {
  return (
    <div className="vc-xtabs" role="tablist">
      {tabs.filter(Boolean).map(([k, label, click, extra]) => (
        <button type="button" role="tab" key={k} aria-selected={on === k} className={on === k ? 'on' : ''} onClick={click}>{label}{extra}</button>
      ))}
    </div>
  );
}
