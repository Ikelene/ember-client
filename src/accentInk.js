// What to draw ON the accent colour (button text, the knob of a switch): dark on a pale accent such as the default white, white on
// the rest, as it always was. Called after anything that changes --accent (theme.js, chat/look.js); CSS uses var(--accent-ink).
export function inkFor(color) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(color || '').trim());
  if (!m) return '#ffffff';
  const [r, g, b] = m.slice(1).map(h => parseInt(h, 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 190 ? '#16141c' : '#ffffff';
}
export function syncAccentInk() {
  const body = document.body;
  if (!body || typeof getComputedStyle !== 'function') return;
  body.style.setProperty('--accent-ink', inkFor(getComputedStyle(body).getPropertyValue('--accent')));
}
