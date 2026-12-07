// The script on every blog page (/blog/ and /blog/<slug>/).
//
// The pages themselves are plain HTML built from Markdown (see blog/), so they
// read fine and preview well without this. It adds what the main site has
// around its content: the header with name, clock, weather and icons, the
// moving network in the background, and the theme toggle, all shared with the
// site so moving between the two feels like one place.

import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import { SiteHeader } from '../components/SiteHeader.jsx';
import { useAnimatedNetwork } from '../hooks/useAnimatedNetwork.js';
import { applyTheme, getSavedTheme } from '../utils/themeUtils.js';
import { lastSiteView, markReturningToSite } from '../utils/siteSession.js';
import '../../style.css';
import '../../blog/blog.css';

const canvasRef = { current: document.getElementById('network-canvas') };
const SCROLL_KEY = `cogsworth-blog-scroll:${window.location.pathname}`;

function BlogChrome() {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('darkMode') === 'true');
  // The header's view button takes the visitor back to the site, in the view
  // they were last using there.
  const [backToTerminal] = useState(() => lastSiteView() !== 'gui');

  useAnimatedNetwork(canvasRef);

  useEffect(() => {
    document.body.classList.toggle('dark', darkMode);
    localStorage.setItem('darkMode', String(darkMode));
    applyTheme(getSavedTheme(), darkMode);
  }, [darkMode]);

  return (
    <SiteHeader
      darkMode={darkMode}
      onToggleTheme={() => setDarkMode((current) => !current)}
      onToggleView={() => {
        markReturningToSite();
        window.location.assign('/');
      }}
      terminalMode={!backToTerminal}
      viewTitle={backToTerminal ? 'Back to the terminal' : 'Back to the standard view'}
    />
  );
}

// Links back to the site's home pick up the terminal where the visitor left it.
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
  const url = new URL(link.href, window.location.href);
  if (url.origin === window.location.origin && url.pathname === '/') {
    markReturningToSite();
  }
});

// The post scrolls inside its card, as the site does, so the browser can't
// remember how far down the visitor was. Do it here: coming back to the post
// list from a post returns to the same spot.
const card = document.getElementById('gui-mode');
if (card) {
  const navigation = performance.getEntriesByType?.('navigation')?.[0];
  if (navigation?.type === 'back_forward' || navigation?.type === 'reload') {
    const saved = Number(sessionStorage.getItem(SCROLL_KEY));
    if (saved > 0 && !window.location.hash) card.scrollTop = saved;
  }
  window.addEventListener('pagehide', () => {
    try {
      sessionStorage.setItem(SCROLL_KEY, String(card.scrollTop));
    } catch {
      // Storage full or blocked: nothing to restore later, which is fine.
    }
  });
  // Let arrow keys, space and Page Down scroll the post straight away.
  if (!window.location.hash && document.activeElement === document.body) {
    card.focus({ preventScroll: true });
  }
}

const header = document.getElementById('blog-header');
if (header) {
  ReactDOM.createRoot(header).render(
    <React.StrictMode>
      <BlogChrome />
      <Analytics />
    </React.StrictMode>
  );
}
