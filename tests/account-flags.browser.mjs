// Warning flags (PROTOCOL §4c.8) in a real browser, with a stand-in store: the badge and note on a profile, the DM banner
// (dismissed until the flag changes), and "Send anyway?" before the first message. Screenshots go to tests/out/.
// node tests/account-flags.browser.mjs   (ESBUILD_MODULE / PLAYWRIGHT_MODULE / BROWSER_PATH as in the other browser tests)
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const { build } = await import(process.env.ESBUILD_MODULE || 'esbuild');
const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const chromium = pw.chromium || pw.default.chromium;
const root = fileURLToPath(new URL('../', import.meta.url)), chat = join(root, 'src/chat').replaceAll('\\', '/');
const require = createRequire(join(root, 'package.json'));
const out = join(root, 'tests/out');
mkdirSync(out, { recursive: true });

const store = `import{useSyncExternalStore}from'react';
const flag={type:'scam',label:'Potential scammer',reason:'Asks people for gift cards',set_at:5,source:'home',domain:'b.example'};
let state={instances:[{origin:'http://chat',homeserver:{domain:'nookara.cc'},status:'open'}],home:{origin:'http://home',domain:'a.example',id:'l:1@a.example'},social:{friends:[],incoming:[],outgoing:[],blocked:[],dms:[{id:'d1@a.example',group:false,members:[{id:'l:1@a.example',display_name:'Me'},{id:'l:3@b.example',display_name:'Bea',flag}],others:[{id:'l:3@b.example',display_name:'Bea',flag}]}]}},listeners=new Set();
export const getState=()=>state;export const setState=p=>{state={...state,...p};listeners.forEach(f=>f())};
export const useChat=f=>useSyncExternalStore(cb=>{listeners.add(cb);return()=>listeners.delete(cb)},()=>f(state));
window.asked=[];export const ask=o=>{window.asked.push(o);return Promise.resolve(window.askAnswer)};
export const socialFriendAction=(w,id)=>{window.blockedId=id};export const patchState=p=>setState(p);export const lookup=async u=>({id:288,username:u});export const nookaraDomain=()=>'nookara.cc';export const toggleBlock=u=>{window.nkBlocked=u};export const toast=t=>{window.toasted=t};export const accountFlagEvent=()=>{};`;
const entry = `import React from'react';import{createRoot}from'react-dom/client';import{DmFlagBanner,NookaraDmFlagBanner,FlagTag,FlagNote}from'${chat}/FlagBadge.jsx';import{needsFlagConfirm,confirmFlaggedSend}from'${chat}/flagActions.js';import{getState,setState}from'store';
window.F={needsFlagConfirm,confirmFlaggedSend,getState,setState};
function App(){const dm=getState().social.dms[0],f=dm.others[0].flag;return <div className="vc"><div className="vc-convo" style={{display:'flex',flexDirection:'column'}}><DmFlagBanner id="d1@a.example"/><div id="nk"><NookaraDmFlagBanner username="happy"/></div><div style={{padding:16}}>messages...</div></div><div className="card" style={{padding:16,width:340}}><div className="pe-name">Bea<FlagTag flag={f}/></div><FlagNote flag={f}/></div></div>}
createRoot(document.getElementById('root')).render(<App/>);`;
const built = await build({
  stdin: { contents: entry, loader: 'jsx', resolveDir: root }, bundle: true, write: false, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'empty' },
  plugins: [{ name: 'fixture', setup(b) {
    b.onResolve({ filter: /^react(?:-dom)?(?:\/.*)?$|^lucide-react$/ }, a => ({ path: require.resolve(a.path) }));
    b.onResolve({ filter: /^store$|\/store\.js$/ }, () => ({ path: 'store', namespace: 'fx' }));
    b.onResolve({ filter: /\/homeApi\.js$/ }, () => ({ path: 'homeApi', namespace: 'fx' }));
    b.onResolve({ filter: /\/compat\.js$/ }, () => ({ path: 'compat', namespace: 'fx' }));
    b.onResolve({ filter: /\/ids\.js$/ }, () => ({ path: 'ids', namespace: 'fx' }));
    b.onLoad({ filter: /.*/, namespace: 'fx' }, a => ({ contents: a.path === 'store' ? store : a.path === 'ids' ? 'export const instOf=k=>String(k||"").split("|")[0];' : a.path === 'homeApi' ? 'export const hsCall=async(o,p)=>(window.hsCalls=(window.hsCalls||[]).concat(p),{profile:{flag:{type:"scam",label:"Potential scammer",reason:"Business partner scam",set_at:7,source:"home",domain:"nookara.cc"}}});' : 'export const isNookara=k=>k==="nookara";', loader: 'js' }));
  } }],
});
const css = ['chat.css', 'FlagBadge.css'].map(f => readFileSync(join(chat, f), 'utf8')).join('\n');
const server = createServer((req, res) => {
  if (req.url === '/app.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end(built.outputFiles[0].text); }
  res.setHeader('Content-Type', 'text/html');
  res.end(`<!doctype html><style>${css}:root{--muted:#9a9aa5;--accent:#e8875a}body{background:#111214;color:#eee;margin:0;font-family:sans-serif}</style><div id="root"></div><script src="/app.js"></script>`);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 420 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForSelector('.vc-convo > .vc-flag-banner');
  const text = await page.textContent('.vc-convo > .vc-flag-banner');
  assert.match(text, /Bea is flagged: Potential scammer/);
  assert.match(text, /Verify everything they tell you, or don't talk to them at all/);
  assert.match(text, /Reason: Asks people for gift cards/);
  assert.match(text, /Flagged by the moderators of b\.example/);
  assert.equal(await page.locator('.vc-convo > .vc-flag-banner svg').count() >= 2, true); // (lucide icons, no emoji)
  assert.match(await page.textContent('.vc-flag-tag'), /Potential scammer/);
  assert.match(await page.textContent('.vc-flag-note'), /Asks people for gift cards/);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.vc-convo > .vc-flag-banner button.block')).borderRadius), '0px');
  await page.screenshot({ path: join(out, 'account-flags-dark.png') });
  // Block asks first, then blocks
  await page.evaluate(() => { window.askAnswer = true; });
  await page.click('.vc-convo > .vc-flag-banner button.block');
  await page.waitForFunction(() => window.blockedId === 'l:3@b.example');
  // the first message asks; "Don't send" keeps asking, "Send anyway" stops it for this flag
  assert.equal(await page.evaluate(() => F.needsFlagConfirm({dm:'d1@a.example'})), true);
  await page.evaluate(() => { window.askAnswer = false; });
  assert.equal(await page.evaluate(() => F.confirmFlaggedSend({dm:'d1@a.example'})), false);
  assert.equal(await page.evaluate(() => F.needsFlagConfirm({dm:'d1@a.example'})), true);
  assert.match(await page.evaluate(() => window.asked.at(-1).confirm), /Send anyway/);
  await page.evaluate(() => { window.askAnswer = true; });
  assert.equal(await page.evaluate(() => F.confirmFlaggedSend({dm:'d1@a.example'})), true);
  assert.equal(await page.evaluate(() => F.needsFlagConfirm({dm:'d1@a.example'})), false);
  // dismissing hides it, also after a reload; a changed flag shows it again
  await page.click('.vc-convo > .vc-flag-banner button.dismiss');
  assert.equal(await page.locator('.vc-convo > .vc-flag-banner').count(), 0);
  await page.reload(); await page.waitForSelector('.vc-flag-tag');
  assert.equal(await page.locator('.vc-convo > .vc-flag-banner').count(), 0);
  await page.evaluate(() => { const s = F.getState(), o = { ...s.social.dms[0].others[0], flag: { type: 'spam', label: 'Spam', reason: '', set_at: 9, source: 'homeserver', domain: 'a.example' } }; F.setState({ social: { ...s.social, dms: [{ ...s.social.dms[0], others: [o] }] } }); });
  await page.waitForSelector('.vc-convo > .vc-flag-banner');
  assert.match(await page.textContent('.vc-convo > .vc-flag-banner'), /Bea is flagged: Spam/);
  assert.equal(await page.evaluate(() => F.needsFlagConfirm({dm:'d1@a.example'})), true); // (a new flag asks again)
  // a Nookara DM: asked of the homeserver that speaks for Nookara accounts, confirm before sending there too
  await page.waitForSelector('#nk .vc-flag-banner');
  assert.match(await page.textContent('#nk .vc-flag-banner'), /happy is flagged: Potential scammer/);
  assert.deepEqual(await page.evaluate(() => window.hsCalls), ['/api/v2/social/profile/v%3A288%40nookara.cc']);
  assert.equal(await page.evaluate(() => F.needsFlagConfirm({ kind: 'dm', username: 'happy' })), true);
  assert.equal(await page.evaluate(() => F.needsFlagConfirm({ kind: 'dm', username: 'someone' })), false);
  await page.evaluate(() => { window.askAnswer = true; });
  await page.click('#nk .vc-flag-banner button.block');
  await page.waitForFunction(() => window.nkBlocked === 'happy');
  // light theme + Modern (rounded)
  await page.evaluate(() => { document.documentElement.classList.add('vc-light', 'vc-rounded'); document.body.style.background = '#f4f4f6'; document.body.style.color = '#16161b'; });
  await page.screenshot({ path: join(out, 'account-flags-light-modern.png') });
  assert.deepEqual(errors, []);
  console.log('account flags browser check: OK');
} finally { await browser.close(); server.close(); }
