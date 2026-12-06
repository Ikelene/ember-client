// Every helper a src file calls that some other src module exports must be imported (or defined) in that file.
// Vite builds fine without it, and the page then throws "x is not defined" at the first call
// (the channel editor called configFor without importing it, so making any channel said "Something went wrong.").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve('src');
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(jsx?|mjs)$/.test(e.name)) files.push(p);
  }
})(SRC);
// comments and string contents out, so a name in a hint text or a comment doesn't count as a call
const strip = s => s
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1')
  .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, '""');
const texts = new Map(files.map(f => [f, fs.readFileSync(f, 'utf8')]));
const exported = new Set();
for (const t of texts.values()) for (const m of t.matchAll(/export (?:async )?(?:function\*?|const|let) ([A-Za-z_$][\w$]*)/g)) exported.add(m[1]);
const GLOBALS = new Set(['fetch', 'setTimeout', 'clearTimeout', 'alert', 'confirm', 'open', 'close', 'print', 'focus', 'blur', 'stop', 'find', 'scroll', 'atob', 'btoa', 'structuredClone', 'queueMicrotask',
  'translate', 'scale', 'rotate', 'rgb', 'rgba', 'url', 'calc', 'var']); // + CSS functions written in template strings
const esc = s => s.replace(/\$/g, '\\$');

test('helpers from other modules are imported where they are called', () => {
  const missing = [];
  for (const [f, raw] of texts) {
    const t = strip(raw);
    for (const name of exported) {
      const n = esc(name);
      if (GLOBALS.has(name) || !new RegExp(String.raw`(?<![.\w$#/])${n}\(`).test(t)) continue;
      const known = new RegExp([
        String.raw`import[^;]*[{,\s]${n}[\s,}]`, // import { name }
        String.raw`import ${n}\b`, // import name from
        String.raw`(function\*?|const|let|var|class)\s+${n}\b`, // defined here
        String.raw`[({,]\s*${n}\s*[,)}=]`, // a parameter or destructured
        String.raw`\b${n}\s*=>`, // name => ...
        String.raw`\.\.\.${n}\b`,
        String.raw`\[[^\]]*\b${n}\b[^\]]*\]\s*=`, // const [a, name] = ...
        String.raw`^\s*(static\s+)?(async\s+)?${n}\s*\([^)]*\)\s*\{`, // a class method
      ].join('|'), 'm');
      if (!known.test(t)) missing.push(`${path.relative(SRC, f)}: ${name}`);
    }
  }
  assert.deepEqual(missing, []);
});
