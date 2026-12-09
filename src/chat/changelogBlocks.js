// The What's new popup's Markdown (WhatsNew.jsx), cut into blocks: # headings, lines of ![pictures](https://...) as one row
// of pictures, and the rest as chat markdown (text.jsx renderBody, the profile-bio flavour)
const IMG_TOKEN = /!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)/g;
const IMG_LINE = /^\s*(?:!\[[^\]]*\]\(https:\/\/[^)\s]+\)\s*)+$/;

// Markdown -> blocks: # headings, lines of ![pictures](https://...) as a row of pictures, the rest as chat markdown
export function changelogBlocks(md) {
  const out = [];
  let text = [];
  const flush = () => { if (text.join('\n').trim()) out.push({ kind: 'text', text: text.join('\n').trim() }); text = []; };
  for (const line of String(md || '').replace(/\r\n/g, '\n').split('\n')) {
    const h = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) { flush(); out.push({ kind: 'heading', text: h[1] }); continue; }
    if (IMG_LINE.test(line)) {
      flush();
      const images = [...line.matchAll(IMG_TOKEN)].map(m => ({ alt: m[1], src: m[2] }));
      const last = out[out.length - 1];
      if (last?.kind === 'images') last.images.push(...images); else out.push({ kind: 'images', images });
      continue;
    }
    text.push(line);
  }
  flush();
  return out;
}
