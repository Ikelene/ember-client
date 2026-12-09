import './tzfix.js'; // first: Alberta's UTC-6 before anything formats a time
import './compat.js' // before anything reads storage: moves Ember's old storage keys to their new names (see compat.js)
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import Chat from './pages/Chat.jsx'
import { shortLinkHash } from './chat/shortLinks.js'
import { onEmberHost, clientUrl } from './chat/hosts.js'
import { pathToRoute } from './chat/routePaths.js'

// ember.nookara.cc, before anything reads the address:
//  - a short share link (/invite/..., /server/...) becomes the route it stands for
//  - an old /#/... or /chat#/... link (or /app#/... from the homepage) gets its clean /app/... address (routePaths.js)
if (onEmberHost()) {
  const h = shortLinkHash(location.pathname)
  if (h) history.replaceState(null, '', clientUrl(h))
  else if (/^#\/./.test(location.hash)) { const u = clientUrl(location.hash); if (!u.includes('#')) history.replaceState(null, '', u + location.search) }
  else if (pathToRoute(location.pathname) === null) history.replaceState(null, '', '/app' + location.search) // (/chat: an older install)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Chat />
  </StrictMode>,
)

