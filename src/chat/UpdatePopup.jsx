// The desktop app's update popup (bottom-right corner): a new version is downloading (progress) -> once it's in, Restart to update.
// The website has none: a new build is simply there the next time the page loads.
import { useEffect, useState } from 'react';
import { RotateCw, X, Download } from 'lucide-react';
import { EmberLogo } from './EmberLogo.jsx';
import { isDesktopApp } from './emberLogo.js';
import { desktopBridge } from '../compat.js';

const mb = n => (n ? `${(n / 1048576).toFixed(n > 104857600 ? 0 : 1)} MB` : '');

export function UpdatePopup() {
  const [app, setApp] = useState(null);  // { state: 'downloading' | 'ready', version, progress, got, total }
  const [hide, setHide] = useState({});  // what you closed: 'dl:<version>', 'ready:<version>'
  useEffect(() => {
    if (!isDesktopApp() || !desktopBridge().onUpdate) return undefined;
    return desktopBridge().onUpdate(u => { if (u?.state === 'downloading' || u?.state === 'ready') setApp(u); else if (u?.state === 'error') setApp(a => (a?.state === 'downloading' ? null : a)); });
  }, []);
  const close = k => setHide(h => ({ ...h, [k]: true }));

  // the desktop app first (restarting it also loads the newest website)
  if (app?.state === 'ready' && !hide[`ready:${app.version}`]) {
    return (
      <div className="vc-upd" role="status">
        <span className="vc-upd-ico"><EmberLogo size={34} /></span>
        <div className="vc-upd-txt"><b>Ember {app.version} is ready</b><span>Restart Ember to update. If you don't, it updates by itself next time you quit.</span></div>
        <div className="vc-upd-btns">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => desktopBridge().installUpdate()}><RotateCw size={14} /> Restart to update</button>
          <button type="button" className="vc-ico-btn" title="Later" onClick={() => close(`ready:${app.version}`)}><X size={15} /></button>
        </div>
      </div>
    );
  }
  if (app?.state === 'downloading' && !hide[`dl:${app.version}`]) {
    const pct = Math.max(0, Math.min(100, app.progress || 0));
    return (
      <div className="vc-upd" role="status">
        <span className="vc-upd-ico"><EmberLogo size={34} /></span>
        <div className="vc-upd-txt">
          <b>Downloading Ember {app.version}</b>
          <span>{pct}%{app.total ? ` - ${mb(app.got)} of ${mb(app.total)}` : ''}. Keep chatting, it's in the background.</span>
          <i className="vc-upd-bar"><i style={{ width: `${pct}%` }} /></i>
        </div>
        <div className="vc-upd-btns">
          <span className="vc-upd-dl"><Download size={16} /></span>
          <button type="button" className="vc-ico-btn" title="Hide (it keeps downloading)" onClick={() => close(`dl:${app.version}`)}><X size={15} /></button>
        </div>
      </div>
    );
  }
  return null;
}
