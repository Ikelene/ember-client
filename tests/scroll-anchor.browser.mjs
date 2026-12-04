// Run from the repo root after npm ci: BROWSER_PATH=/path/to/chromium node tests/scroll-anchor.browser.mjs
// Reading further up, the message in the middle of the screen must not move when things load above it, below it, or when older
// messages arrive; at the bottom the view stays at the bottom; jumping to a message keeps it in the middle.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const { build } = await import(process.env.ESBUILD_MODULE || 'esbuild');
const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright'), chromium = pw.chromium || pw.default.chromium;
const root = fileURLToPath(new URL('../', import.meta.url)), chat = join(root, 'src/chat').replaceAll('\\', '/');
const entry = `import React from 'react';import{createRoot}from'react-dom/client';import{MessageList}from'${chat}/Messages.jsx';import{getState,patchState,jumpToMessage,handleEvent}from'${chat}/store.js';
localStorage.setItem('velora_token','test');
const now=Date.now(),mk=(i,who)=>({id:'m'+i,body:'message '+i+(i%5?'':' '+'long words here '.repeat(40)),attachments:[],author:{username:who||(i%7<4?'Friend':'Tester')},created_at:now-(400-i)*60000,imId:i});
const range=(a,b)=>Array.from({length:b-a},(_,i)=>mk(a+i));
patchState({me:{username:'Tester'},signedIn:true,view:{kind:'dm',username:'Friend'},msgs:{'d:friend':{list:range(100,200),loaded:true,hasMore:false},'d:other':{list:range(200,300),loaded:true,hasMore:false}}});
const box=p=>{const b=getState().msgs['d:friend'];patchState({msgs:{...getState().msgs,'d:friend':{...b,...p(b)}}});};
window.older=()=>box(b=>({list:[...range(50,100),...b.list],loading:false}));
window.busy=()=>box(()=>({loading:true}));
window.drop=id=>box(b=>({list:b.list.filter(m=>m.id!==id)}));
window.arrive=id=>box(b=>({list:[...b.list,{...mk(1,'Friend'),id,created_at:Date.now()}]}));
window.jumpCh=id=>jumpToMessage({kind:'channel',sid:'s1',cid:'c1'},id);
window.live=id=>handleEvent({type:'chat_message',message:ch(id)});window.box1=()=>getState().msgs['c:c1'];
window.jump=id=>jumpToMessage({kind:'dm',username:'Friend'},id);
const ch=i=>({id:String(i),channel:'c1',server:'s1',body:'line '+i,attachments:[],author:{username:i%7<4?'Friend':'Tester'},created_at:now-(2000-i)*1000});
window.openCh=()=>{patchState({view:{kind:'channel',sid:'s1',cid:'c1'},msgs:{...getState().msgs,'c:c1':{list:Array.from({length:50},(_,i)=>ch(951+i)),loaded:true,hasMore:true}}});r.render(<div className="vc"><main className="vc-main" style={{display:'flex',flexDirection:'column',height:'100vh'}}><MessageList view={{kind:'channel',sid:'s1',cid:'c1'}} onUser={()=>{}} onReply={()=>{}} canPost title={{icon:null,big:'c',sub:'t'}}/></main></div>);};
const r=createRoot(document.getElementById('root'));
window.show=u=>r.render(<div className="vc"><main className="vc-main" style={{display:'flex',flexDirection:'column',height:'100vh'}}><MessageList view={{kind:'dm',username:u}} onUser={()=>{}} onReply={()=>{}} canPost title={{icon:null,big:u,sub:'t'}}/></main></div>);window.show('Friend');`;
const built = await build({ stdin: { contents: entry, loader: 'jsx', resolveDir: root }, jsx: 'automatic', bundle: true, write: false, loader: { '.json': 'json', '.css': 'empty', '.png': 'dataurl', '.svg': 'dataurl' }, define: { __EMBER_COMMIT__: '"test"', __EMBER_REPO__: '"test/test"', 'process.env.NODE_ENV': '"production"' } });
const css = readFileSync(join(root, 'src/styles.css'), 'utf8') + readFileSync(join(chat, 'chat.css'), 'utf8') + readFileSync(join(chat, 'panel.css'), 'utf8');
const asked = []; let total = 1000;
const server = createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/app.js') { res.setHeader('content-type', 'text/javascript'); return res.end(built.outputFiles[0].text); }
  if (url === '/chat/channels/c1/messages') { // 1000 messages, one a second
    const q = new URL(req.url, 'http://x').searchParams, before = Number(q.get('before')), after = Number(q.get('after')), n = Number(q.get('limit')), now = Date.now();
    asked.push(q.toString());
    let ids = Array.from({ length: total }, (_, i) => i + 1).filter(i => (!before || i < before) && (!after || i > after));
    ids = after ? ids.slice(0, n) : ids.slice(-n);
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify({ messages: ids.map(i => ({ id: String(i), channel: 'c1', server: 's1', body: 'line ' + i, attachments: [], author: { username: i % 7 < 4 ? 'Friend' : 'Tester' }, created_at: now - (2000 - i) * 1000 })), has_more: ids.length === n }));
  }
  if (url !== '/') { res.setHeader('content-type', 'application/json'); return res.end('{}'); }
  res.setHeader('content-type', 'text/html');
  res.end(`<!doctype html><meta charset="utf-8"><style>${css}body{margin:0}</style><div id="root"></div><script src="/app.js"></script>`);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH, headless: true });
const ok = [];
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } }), errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.locator('.vc-msg[data-id="m199"]').waitFor();
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    window.sc = () => document.querySelector('.vc-scroll');
    window.row = id => document.querySelector(`.vc-msg[data-id="${id}"]`);
    window.left = () => sc().scrollHeight - sc().clientHeight - sc().scrollTop;
    window.midRow = () => { const b = sc().getBoundingClientRect(), y = b.top + b.height / 2; return [...document.querySelectorAll('.vc-msg')].find(r => r.getBoundingClientRect().bottom >= y); };
    window.frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    // where the middle message is on every frame while `what` happens: the furthest it got from where it was
    window.watch = async what => {
      const m = midRow(), b = sc().getBoundingClientRect(), edge = m.getBoundingClientRect().top < b.top + b.height / 2 ? 'bottom' : 'top';
      const ty = () => { const t = getComputedStyle(m).transform; return t === 'none' ? 0 : new DOMMatrix(t).m42; }; // (a row that just came in slides up into place by itself)
      const at = m.getBoundingClientRect()[edge] - ty(); let worst = 0;
      for (const step of [].concat(what)) { step(m); for (let i = 0; i < 6; i++) { await frame(); worst = Math.max(worst, Math.abs(m.getBoundingClientRect()[edge] - ty() - at)); } }
      return worst;
    };
    window.grow = (r, px) => { const d = document.createElement('div'); d.style.height = px + 'px'; r.appendChild(d); };
  });
  const still = async (name, fn) => { const w = await page.evaluate(fn); assert.ok(w <= 1.01, `${name}: the middle message moved ${w}px`); ok.push(`${name} (${w.toFixed(2)}px)`); };
  assert.ok(await page.evaluate(() => left()) < 2, 'opens at the bottom');
  await page.evaluate(async () => { grow(row('m150'), 300); grow(row('m199'), 300); await frame(); await frame(); });
  assert.ok(await page.evaluate(() => left()) < 2, 'stays at the bottom while things load'); ok.push('stays at the bottom');

  await page.mouse.move(500, 350);
  await page.mouse.wheel(0, -2500); await page.waitForTimeout(400);
  await still('a picture loads above the screen', () => watch(m => grow(document.querySelectorAll('.vc-msg')[3], 333)));
  await still('a picture loads on screen above the middle', () => watch(m => grow(m.previousElementSibling, 220)));
  await still('a picture loads on screen below the middle', () => watch(m => grow(m.nextElementSibling, 220)));
  await still('the middle message itself grows', () => watch(m => grow(m, 120)));
  await still('something above gets shorter', () => watch(m => { document.querySelectorAll('.vc-msg')[3].lastElementChild.remove(); }));
  await still('a new message arrives', () => watch(() => arrive('n1')));
  await still('a message above is deleted', () => watch(() => drop('m110')));
  await still('older messages load', () => watch([() => busy(), () => older()]));
  // the same, right at the top, and while the wheel is turning
  await page.evaluate(async () => { sc().scrollTop = 0; await frame(); await frame(); });
  await still('a picture loads at the very top', () => watch(m => grow(m.previousElementSibling || m.nextElementSibling, 150)));
  const drift = await page.evaluate(async () => {
    sc().scrollTop = 3000; await frame(); await frame();
    const m = midRow(), at = m.getBoundingClientRect().bottom;
    for (let i = 0; i < 10; i++) { sc().scrollTop -= 10; grow(document.querySelectorAll('.vc-msg')[2], 40); await frame(); }
    await frame(); return m.getBoundingClientRect().bottom - at - 100;
  });
  assert.ok(Math.abs(drift) <= 3, `scrolling while things load only moves by the scrolling (off by ${drift}px)`); ok.push('scrolling while things load');

  await page.evaluate(() => jump('m120')); await page.waitForTimeout(400);
  await page.evaluate(async () => { grow(document.querySelectorAll('.vc-msg')[5], 500); await frame(); await frame(); });
  const off = await page.evaluate(() => { const r = row('m120').getBoundingClientRect(), b = sc().getBoundingClientRect(); return (r.top + r.bottom) / 2 - (b.top + b.bottom) / 2; });
  assert.ok(Math.abs(off) < 3, `jumping to a message keeps it in the middle (off by ${off}px)`); ok.push('jump to a message');

  await page.locator('.vc-down button').click();
  await page.waitForTimeout(80);
  await page.evaluate(() => grow(row('m190'), 260)); // loads while it glides
  await page.waitForTimeout(1500);
  assert.ok(await page.evaluate(() => left()) < 2, 'the button lands at the bottom'); ok.push('jump to the bottom');
  // a slow scroll up gets away from the bottom
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, -4); await page.waitForTimeout(40); }
  await page.evaluate(async () => { grow(row('m120'), 50); await frame(); await frame(); });
  assert.ok(await page.evaluate(() => left()) > 30, 'a slow scroll up is not pulled back down'); ok.push('slow scroll up');

  await page.mouse.wheel(0, -2000); await page.waitForTimeout(300);
  await page.evaluate(() => show('Other')); await page.locator('.vc-msg[data-id="m299"]').waitFor();
  assert.ok(await page.evaluate(() => left()) < 2, 'another conversation opens at its bottom'); ok.push('switching conversations');

  // a message far up in a channel: what's around it is loaded, not everything in between
  await page.evaluate(() => openCh()); await page.locator('.vc-msg[data-id="1000"]').waitFor(); await page.waitForTimeout(300);
  asked.length = 0;
  await page.evaluate(() => jumpCh('300')); await page.locator('.vc-msg[data-id="300"]').waitFor(); await page.waitForTimeout(500);
  const mid = id => page.evaluate(id => { const r = row(id).getBoundingClientRect(), b = sc().getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - (b.top + b.bottom) / 2); }, id);
  assert.ok(await mid('300') < 3, 'the old message is in the middle');
  assert.ok(asked.length <= 4, 'few requests: ' + asked.join(' | ')); assert.ok(await page.evaluate(() => box1().newer)); ok.push(`jump far up (${asked.length} requests)`);
  await page.evaluate(() => live(1001)); total = 1001;
  assert.ok(!await page.evaluate(() => !!row('1001')), 'a new message is not stuck on the end of old ones'); ok.push('live messages stay out of the window');
  const gaps = () => page.evaluate(() => { const l = box1().list.map(m => Number(m.id)); return l.filter((x, i) => i && x !== l[i - 1] + 1).length; });
  await page.mouse.move(500, 350);
  for (let i = 0; i < 200 && await page.evaluate(() => box1().newer); i++) { await page.mouse.wheel(0, 1500); await page.waitForTimeout(40); }
  assert.equal(await page.evaluate(() => box1().newer), false, 'scrolling down gets back to the newest'); assert.equal(await gaps(), 0);
  assert.ok(await page.evaluate(() => box1().list.at(-1).id === '1001')); ok.push('scroll back down to the newest, no gaps');
  await page.evaluate(() => jumpCh('1')); await page.waitForTimeout(700);
  await page.evaluate(() => jumpCh('20')); await page.waitForTimeout(700);
  // (already loaded by now or a window again: either way it's there)
  assert.ok(await page.evaluate(() => !!row('20')));
  await page.evaluate(() => { openCh(); }); await page.waitForTimeout(200);
  await page.evaluate(() => jumpCh('400')); await page.locator('.vc-msg[data-id="400"]').waitFor(); await page.waitForTimeout(400);
  await page.locator('.vc-down button').click(); await page.locator('.vc-msg[data-id="1001"]').waitFor(); await page.waitForTimeout(400);
  assert.ok(await page.evaluate(() => left()) < 2 && !await page.evaluate(() => box1().newer)); assert.equal(await gaps(), 0); ok.push('the button goes from old messages to the newest');
  assert.deepEqual(errors, []);
} finally { await browser.close(); server.close(); }
console.log(ok.map(c => 'PASS ' + c).join('\n'));
