// Ember's settings (the gear by your name), laid out like Fluxer's: a sidebar with "Search settings...",
// your profile card (= Edit profile), then grouped pages with icons; the page on the right with its title
// and a close X. The pages are the same Ember settings as My Account > Chat (ChatSettingsTab) plus
// the profile editor.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, LogOut, Pencil, ChevronLeft, ChevronRight, Search, UserRound, CircleUser, Shield, Bell, MessageSquare, Monitor, Sparkles, SlidersHorizontal, Bot, Info, Bug, LifeBuoy, ExternalLink, Users, ShieldOff, Palette, Type, Mic, LayoutTemplate, SmilePlus, AtSign, Building2, Lock, SquareUser, AudioLines } from 'lucide-react';
import { E2eeSettings } from './E2ee.jsx';
import { PersonalExpressionsPage } from './PersonalPages.jsx';
import { AccountsPage } from './settings/AccountsPages.jsx';
import VoicePage from './settings/VoicePage.jsx';
import SoundsPage from './settings/SoundsPage.jsx';
import HomeAccountPage from './settings/HomeAccountPage.jsx';
import HomeserversPage from './settings/HomeserversPage.jsx';
import { useHomeSession } from './homeSessions.js';
import { useAdminHomeservers } from './homeApi.js';
import { showHomeservers } from './homeservers.js';
import { ThemePage, TextLayoutPage, BlockingPage, NotifLevels } from './settings/LookPages.jsx';
import { effectiveDesign, subscribeDesign } from './design.js';
import ChatSettingsTab, { DesignSettings } from '../components/tabs/ChatSettingsTab.jsx';
import { GROUPS, matches, useDesktopMac, desktopAppTitle } from '../components/tabs/chatSettings.js';
import ProfileEditor from './ProfileEditor.jsx';
import { ProfileFieldsPage } from './ProfileFields.jsx';
import { OpenLinksCard } from './settings/OpenLinksCard.jsx';
import { canOpenLinks } from './settings/openLinks.js';
import { useChat, ask, getState } from './store.js';
import { NameText } from './displayNames.js';
import { isWebEmber } from '../api.js';
import { EmberLogo } from './EmberLogo.jsx';
import { signOutNookara, startSignIn } from './session.js';
import { Avatar } from './Profile.jsx';
import { hasAccountProfile } from './accountProfileCore.js';
import './SettingsDialog.css';
import { desktopBridge, SITE_TOKEN, SITE_ME_CACHE } from '../compat.js';
import { useNarrow } from './useNarrow.js';
import { SectionNav } from './settings/SectionNav.jsx';

const rowText = title => (GROUPS.find(([t]) => t === title)?.[1] || []).flatMap(([, label, hint, choices]) => [label, hint, ...(choices || []).map(c => c[1])]);
// what each page answers to in the search box (its title, its rows, and a few words for the pages that aren't simple rows)
// (a 5th field: 'desktop' = only in the desktop app, 'modern' = only in the Modern look, 'home' = only with a homeserver (v2)
// sign-in, 'hs' = only once this device uses a homeserver; 'signed' pages need a Nookara sign-in)
// grouped like Fluxer (Nat 2026-12-11): Your account, Profile, App settings, Developer; About sits with the links at the bottom
const PAGES = [
  ['Your account', [
    ['homeaccount', 'My account', AtSign, ['Homeserver account', 'Handle', 'Sign-in methods', 'Login methods', 'Link a login', 'Unlink', 'Password', 'Single sign-on', 'SSO', 'Google', 'GitHub', 'Manage this account'], 'home'],
    ['Account', 'Nookara account', CircleUser, ['Log out', 'Sign out', 'Account management', 'Email', 'Password', 'Security', 'Signing key', 'Message signing', 'Signed messages', 'Sign messages as you', 'Ed25519']],
    ['Privacy', 'Privacy', Shield, rowText('Privacy')],
    ['e2ee', 'Encrypted DMs', Lock, ['Encrypted DMs', 'End-to-end encryption', 'E2EE', 'Recovery code', 'New recovery code', 'Approve a device', 'Passphrase', 'Change passphrase', 'Linked apps', 'Keys'], 'home'],
    ['blocking', 'Blocking', ShieldOff, ['Blocked', 'Block', 'Unblock', 'Blocked users', 'Hide messages']],
    ['accounts', 'Accounts', Users, ['Accounts', 'Sign out', 'Log out', 'Switch accounts', 'Other accounts', 'Signed in', 'Sign out of everything']],
    ['homeservers', 'Homeservers', Building2, ['Homeserver', 'Add homeserver', 'Sign in to another homeserver', 'Reconnect', 'Forget', 'Sign out', 'Connected', 'Admin', 'Accounts & sign-in', 'Registration', 'Sign-in methods', 'Login methods', 'OpenID Connect', 'OIDC', 'OAuth', 'Single sign-on', 'SSO', 'Callback address', 'Client secret', 'Who can create servers', 'Admins', 'Federation', 'Reports', 'Uploads', 'Upload limit', 'Biggest file', 'File size', 'Bridges', 'Bridge bot', 'Bridge bots', 'Discord bot', 'Discord token', 'Fluxer bot', 'Fluxer token', 'Matrix bot', 'Matrix token', 'Cloudflare', 'Realtime app', 'TURN', 'Backups', 'Restore a backup', 'Nookara registration', 'Payouts', 'Push relay', 'Directory', 'Server info', 'Server version', 'Server update', 'Update the server', 'Restart', 'Uptime', 'Public address'], 'hs'],
  ]],
  ['Profile', [
    ['profile', 'My profile', UserRound, ['Edit profile', 'Profile customization', 'Username', 'Change username', 'Avatar', 'Profile picture', 'Banner', 'Accent colour', 'Accent color', 'About me', 'Bio', 'Website', 'Country', 'Local time', 'Time zone', 'Profile visibility', 'Friends only', 'Badges']],
    ['fields', 'Profile fields', SquareUser, ['Custom fields', 'Custom profile fields', 'Profile fields', 'Add field', 'Custom client', 'Extra info']],
    ['expressions', 'Personal Expressions', SmilePlus, ['Emojis', 'Personal emoji', 'Personal emojis', 'My emojis', 'Custom emoji', 'Add emoji', 'Stickers', 'Personal sticker', 'Personal stickers', 'My stickers', 'Add sticker', 'Save sticker', 'Lock my emojis and stickers', 'Clone lock']],
  ]],
  ['App settings', [
    ['design', 'Design', LayoutTemplate, ['Design', 'Look', 'Classic', 'Modern', 'Rounded', 'Square', 'Layout', 'Messages', 'Bubbles', 'Chat bubbles']],
    ['theme', 'Theme', Palette, ['Theme', 'Colours', 'Colors', 'Custom colours', 'Accent', 'Background', 'Corners', 'Roundness', 'Mention highlight', 'Wallpaper', 'Background picture', 'Blur', 'Fade', 'Quick CSS', 'Custom CSS', 'Share theme', 'Import theme', 'Imported themes', 'Dark', 'Midnight', 'AMOLED', 'Nord', 'Dracula'], 'modern'],
    ['text', 'Text & layout', Type, ['Font', 'Text size', 'Density', 'Compact', 'Emoji size', 'Scrollbars', 'Who posted recently', 'Client icons', 'Roboto']],
    ['Notifications', 'Notifications', Bell, [...rowText('Notifications'), 'Push notifications', 'Windows notifications', 'macOS notifications', 'Browser notifications', 'Server notifications', 'Mute server']],
    ['Messages', 'Messages', MessageSquare, rowText('Messages')],
    ['sounds', 'Sounds', AudioLines, ['Sounds', 'Sound pack', 'Sound packs', 'Message sounds', 'Custom sounds', 'Notification sound', 'Ringtone', 'Send sound', 'Receive sound', 'Bot sound', 'Import pack', 'Export pack', 'ScratchCord V2', 'AOL', 'Playstation']],
    ['voice', 'Voice & video', Mic, ['Microphone', 'Mic', 'Input', 'Output', 'Speakers', 'Headphones', 'Camera', 'Video', 'Sensitivity', 'Noise suppression', 'Mic test', 'Volume', 'Soundboard']],
    ['Windows app', 'Windows app', Monitor, ['Desktop app', 'Start with Windows', 'Start minimized', 'Minimize to tray', 'Discord game status', 'RPC', 'Detect games I play'], 'desktop'],
    ['Extras', 'Extras', Sparkles, [...rowText('Extras'), 'Radio', 'Stream address', 'Volume']],
    ['Advanced', 'Advanced', SlidersHorizontal, [...rowText('Advanced'), 'Invite links', 'Open invite links', 'web+ember', 'Open links in this app']],
  ]],
  ['Developer', [
    ['Bots', 'Bots', Bot, ['Bot accounts', 'Bot token', 'Bot API', 'Applications', 'Create a bot']],
  ]],
];
const ABOUT = ['About', 'About', Info, ['Ember', 'Ikelene', 'Creator', 'Author', 'Version', 'Build', 'Copyright', 'License']];

// the desktop app page on a Mac: its name and words (no Discord RPC there)
const MAC_APP_WORDS = ['Desktop app', 'Mac', 'Open at login', 'Start hidden', 'Menu bar', 'Detect games I play'];
// help links at the bottom of the sidebar: they open in the browser (the desktop app hands them to the system's browser)
const HELP = [
  ['Report a bug', Bug, 'https://nookara.cc/bug-report', ['Bug report', 'Bug', 'Problem', 'Broken', 'Feedback', 'Help']],
  ['Get support', LifeBuoy, 'https://nookara.cc/support', ['Support', 'Help', 'Contact', 'Question']],
];
function openOutside(url) {
  const d = desktopBridge();
  if (d?.openExternal) { Promise.resolve(d.openExternal(url)).catch(() => {}); return; }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export default function SettingsDialog({ page: startPage, target, hs, onClose }) {
  const narrow = useNarrow();
  const [mview, setMview] = useState(startPage ? 'page' : 'list'); // phones: which screen is showing
  const depth = useRef(0); // history entries this dialog added (phones: the dialog, then an opened page)
  const closingRef = useRef(false);
  const closeRef = useRef(null);
  const me = useChat(s => s.me);
  const signedIn = useChat(s => s.signedIn);
  const serverAccount = useChat(s => s.instances.some(hasAccountProfile)); // an account of a server's own has a profile to edit, Nookara or not
  const desktop = !!desktopBridge()?.isDesktop || typeof desktopBridge()?.getAppSettings === 'function';
  const mac = useDesktopMac();
  const home = !!useHomeSession(); // signed in on a homeserver the v2 way: its account has a page
  const hsAdmin = useAdminHomeservers().length > 0;
  const connections = useChat(s => s.instances.length);
  const anyHome = showHomeservers({ connections, home, admin: hsAdmin, signedIn });
  const [page, setPage] = useState(startPage || (signedIn ? 'profile' : home ? 'homeaccount' : 'Account'));
  const [q, setQ] = useState('');
  const [closing, setClosing] = useState(false);
  const dirty = useRef({ on: false, nudge: null });
  const content = useRef(null);
  const search = useRef(null);

  // pages that exist here, and the ones that match the search
  // signed out of Nookara (web Ember): only the pages that don't need an account
  const [design, setDesignState] = useState(() => effectiveDesign());
  useEffect(() => subscribeDesign(() => setDesignState(effectiveDesign())), []);
  const groups = useMemo(() => PAGES.map(([g, items]) => [g, items.filter(it => (it[4] !== 'desktop' || desktop) && (it[4] !== 'modern' || design === 'rounded') && (it[4] !== 'home' || home) && (it[4] !== 'hs' || anyHome) && (signedIn || ['Account', 'About', 'theme', 'text', 'voice', 'accounts', 'homeaccount', 'homeservers', 'e2ee'].includes(it[0]) || (it[0] === 'profile' && serverAccount) || (it[0] === 'fields' && home) || (it[0] === 'Advanced' && canOpenLinks())))
    .map(it => (it[4] === 'desktop' && mac ? [it[0], desktopAppTitle(true), it[2], MAC_APP_WORDS, it[4]] : it))]).filter(([, items]) => items.length), [desktop, signedIn, mac, design, serverAccount, home, anyHome]);
  // (My profile is the card at the top; it's only listed while searching)
  const shown = useMemo(() => groups.map(([g, items]) => [g, items.filter(([id, label, , words]) => (id !== 'profile' || q.trim()) && matches(q, label, ...words))]).filter(([, items]) => items.length), [groups, q]);
  const aboutShown = matches(q, ABOUT[1], ...ABOUT[3]);
  const help = useMemo(() => HELP.filter(([label, , , words]) => matches(q, label, ...words)), [q]);
  const all = [...shown.flatMap(([, items]) => items), ...(aboutShown ? [ABOUT] : [])];
  // typing a search jumps to the first matching page if the open one doesn't match
  useEffect(() => { if (!narrow && q.trim() && all.length && !all.some(it => it[0] === page)) setPage(all[0][0]); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (content.current) content.current.scrollTop = 0; }, [page]);

  // unsaved profile changes: ask before leaving the page / closing
  async function leaveOk() {
    if (!dirty.current.on) return true;
    dirty.current.nudge?.();
    return ask({ title: 'Discard your changes?', text: page === 'homeservers' ? "Your changes aren't saved yet." : "Your profile changes aren't saved yet.", confirm: 'Discard', danger: true });
  }
  async function go(id) {
    if (narrow) {
      if (id !== page && !(await leaveOk())) return;
      dirty.current.on = false; setPage(id);
      if (mview !== 'page') { history.pushState({ bfSd: 'page' }, '', location.href); depth.current = 2; setMview('page'); }
      return;
    }
    if (id === page) return;
    if (await leaveOk()) { dirty.current.on = false; setPage(id); }
  }
  async function close(fromPop) {
    if (closingRef.current) return;
    if (!(await leaveOk())) {
      if (fromPop === true) { history.pushState({ bfSd: 'open' }, '', location.href); depth.current = 1; if (mview === 'page') { history.pushState({ bfSd: 'page' }, '', location.href); depth.current = 2; } }
      return;
    }
    closingRef.current = true;
    setClosing(true);
    if (fromPop !== true && depth.current > 0) { const d = depth.current; depth.current = 0; history.go(-d); }
    setTimeout(onClose, 160);
  }
  closeRef.current = close;
  // phones: the dialog and each opened page are history entries, so the browser / Android back button steps back
  useEffect(() => {
    if (!narrow) return undefined;
    history.pushState({ bfSd: 'open' }, '', location.href); depth.current = 1;
    if (mview === 'page') { history.pushState({ bfSd: 'page' }, '', location.href); depth.current = 2; }
    const onPop = () => {
      const s = history.state?.bfSd;
      if (s === 'page') { setMview('page'); depth.current = 2; }
      else if (s === 'open') {
        depth.current = 1;
        leaveOk().then(ok => { if (ok) { dirty.current.on = false; setMview('list'); } else { history.pushState({ bfSd: 'page' }, '', location.href); depth.current = 2; } });
      } else { depth.current = 0; closeRef.current(true); }
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, [narrow]); // eslint-disable-line react-hooks/exhaustive-deps
  const backToList = () => { if (depth.current >= 2) history.back(); else setMview('list'); };
  useEffect(() => {
    const onKey = e => {
      if (e.key !== 'Escape' || getState().ask || document.querySelector('.crop-back, .vc-ctx')) return;
      if (q && document.activeElement === search.current) { setQ(''); return; }
      close();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }); // re-bound each render so it sees the current page / search

  const logout = async () => {
    if (isWebEmber()) { await signOutNookara(); return; } // Ember's own sign-in only; the website's session stays
    try { localStorage.removeItem(SITE_TOKEN); localStorage.removeItem(SITE_ME_CACHE); } catch { /* fine */ }
    if (desktopBridge()?.logout) await desktopBridge().logout();
    else location.assign('/login');
  };
  const current = [...groups.flatMap(([, items]) => items), ABOUT].find(it => it[0] === page);
  useEffect(() => { if (!current && groups.length) setPage(groups[0][1][0][0]); }, [current, groups]); // (a Modern-only page while switching to Classic)
  const Icon = current?.[2];

  return createPortal(
    <div className={`vc-modal-back bf-sd-back${closing ? ' out' : ''}`} onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <section className={`bf-sd${narrow ? ` m m-${mview}` : ''}`} role="dialog" aria-modal="true" aria-label="Settings">
        <nav className="bf-sd-side" aria-label="Settings pages">
          <header className="bf-sd-mhead"><h2>Settings</h2><button type="button" className="bf-sd-x" aria-label="Close settings" onClick={() => close()}><X size={20} /></button></header>
          <label className="bf-sd-search">
            <Search size={15} />
            <input ref={search} type="search" placeholder="Search settings..." value={q} onChange={e => setQ(e.target.value)} aria-label="Search settings" />
            {q && <button type="button" aria-label="Clear search" onClick={() => { setQ(''); search.current?.focus(); }}><X size={14} /></button>}
          </label>
          {me && (
            <button type="button" className={`bf-sd-me${page === 'profile' ? ' on' : ''}`} onClick={() => go('profile')} data-tip="Edit profile" data-tip-side="right">
              <Avatar user={me} size={34} status={getState().presence[me.username]?.status || 'online'} />
              <span><b><NameText u={{ username: me.username }} fallback={me.username} /></b><small><Pencil size={12} /> Edit your profile</small></span>
              <ChevronRight className="bf-sd-chev" size={18} />
            </button>
          )}
          {shown.map(([g, items]) => (
            <div className="bf-sd-group" key={g}>
              <div className="bf-sd-group-t">{g}</div>
              {items.map(([id, label, ItemIcon]) => [
                <button type="button" key={id} className={page === id ? 'on' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => go(id)}>
                  <ItemIcon size={17} /> {label}<ChevronRight className="bf-sd-chev" size={18} />
                </button>,
                page === id && !narrow && <SectionNav key={`${id}-secs`} page={page} />,
              ])}
            </div>
          ))}
          {(aboutShown || help.length > 0 || (signedIn && !q.trim())) && (
            <div className="bf-sd-group bf-sd-foot" key="help">
              {aboutShown && [
                <button type="button" key="About" className={page === 'About' ? 'on' : ''} aria-current={page === 'About' ? 'page' : undefined} onClick={() => go('About')}>
                  <Info size={17} /> About<ChevronRight className="bf-sd-chev" size={18} />
                </button>,
                page === 'About' && !narrow && <SectionNav key="About-secs" page={page} />,
              ]}
              {help.map(([label, ItemIcon, url]) => (
                <button type="button" key={url} onClick={() => openOutside(url)}>
                  <ItemIcon size={17} /> {label}<ExternalLink className="bf-sd-ext" size={14} />
                </button>
              ))}
              {signedIn && !q.trim() && (
                <button type="button" className="bf-sd-signout" onClick={async () => { if (await ask({ title: 'Sign out?', text: 'You can sign back in any time.', confirm: 'Sign out', danger: true })) logout(); }}>
                  <LogOut size={17} /> Sign out
                </button>
              )}
            </div>
          )}
          {!shown.length && !help.length && !aboutShown && <div className="bf-sd-none">No settings match "{q.trim()}".</div>}
          <a className="bf-sd-byline" href="https://nookara.cc" target="_blank" rel="noopener noreferrer"><EmberLogo size={18} /><b>Ember</b><span>by Nookara</span></a>
        </nav>
        <div className="bf-sd-main">
          <header className="bf-sd-head">
            <button type="button" className="bf-sd-backbtn" aria-label="Back to settings" onClick={backToList}><ChevronLeft size={22} /></button>
            {['accounts', 'voice', 'theme', 'text', 'blocking', 'design', 'expressions', 'homeaccount', 'homeservers'].includes(page)
              ? <h2 className="bf-sd-crumbs"><span>Settings</span><ChevronRight size={14} />{(g => (g && g !== current?.[1] ? <><span>{g}</span><ChevronRight size={14} /></> : null))(groups.find(([, items]) => items.some(it => it[0] === page))?.[0])}<b>{current?.[1]}</b></h2>
              : <h2>{Icon && <Icon size={19} />} {current?.[1] || 'Settings'}</h2>}
            <button type="button" className="bf-sd-x" aria-label="Close settings" data-tip="Close (Esc)" onClick={() => close()}><X size={18} /></button>
          </header>
          <div className="bf-sd-content" ref={content} key={page}>
            {page === 'profile' ? <ProfileEditor target={target} onDirty={(on, nudge) => { dirty.current = { on, nudge }; }} />
              : page === 'fields' ? <ProfileFieldsPage />
              : page === 'homeaccount' ? <HomeAccountPage />
              : page === 'homeservers' ? <HomeserversPage start={startPage === 'homeservers' ? hs : null} onDirty={(on, nudge) => { dirty.current = { on, nudge }; }} />
              : page === 'accounts' ? <AccountsPage onHomeservers={anyHome ? () => go('homeservers') : undefined} />
                  : page === 'expressions' ? <PersonalExpressionsPage />
                  : page === 'design' ? <DesignSettings />
                  : page === 'voice' ? <VoicePage />
                  : page === 'sounds' ? <SoundsPage />
                    : page === 'theme' ? <ThemePage />
                      : page === 'text' ? <TextLayoutPage />
                        : page === 'blocking' ? <BlockingPage />
                        : page === 'e2ee' ? <div className="bf-sd-extra"><E2eeSettings /></div>
                          : <>
                            <ChatSettingsTab embedded bare page={page} query={matches(q, current?.[1] || '') ? '' : q} web={isWebEmber()} onLogout={signedIn ? logout : undefined} onLogin={signedIn ? undefined : () => startSignIn()} />
                            {page === 'Notifications' && signedIn && <div className="bf-sd-extra"><NotifLevels /></div>}
                            {page === 'Advanced' && <div className="bf-sd-extra"><OpenLinksCard /></div>}
                          </>}
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
