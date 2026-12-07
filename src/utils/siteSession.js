// Keeps the visitor's place on the main site while they read the blog.
//
// When they leave the page (to read a post, say), the terminal's output, the
// view they were in and how far they had scrolled are saved for this tab. When
// they come back with the browser's back button, or with a blog link that
// returns to the site, the page picks up where they left off instead of
// rebooting. A fresh visit or a reload still starts clean.

const SESSION_KEY = 'cogsworth-session';
const RETURN_KEY = 'cogsworth-return';
const MAX_ENTRIES = 200;

function storage() {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

// Only plain text and HTML entries can be saved; live demos start fresh.
export function savableEntries(entries) {
  return entries
    .filter((entry) => entry.type === 'command' || (entry.type === 'output' && typeof entry.html === 'string'))
    .slice(-MAX_ENTRIES);
}

export function saveSiteSession(state) {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(SESSION_KEY, JSON.stringify({ ...state, history: savableEntries(state.history || []) }));
  } catch {
    // Full or blocked storage: the site still works, it just won't resume.
  }
}

// Called by the blog's "back to the site" links.
export function markReturningToSite() {
  const store = storage();
  try {
    store?.setItem(RETURN_KEY, '1');
  } catch {
    // Ignore.
  }
}

function cameBack() {
  try {
    const navigation = performance.getEntriesByType?.('navigation')?.[0];
    if (navigation?.type === 'back_forward') return true;
  } catch {
    // Older browsers: fall through to the flag.
  }
  return false;
}

let taken;

// The saved state, if the visitor is coming back to the page; otherwise null.
// The answer is worked out once per page load, so calling it again is safe.
export function takeSiteSessionToRestore() {
  if (taken === undefined) taken = readSessionToRestore();
  return taken;
}

export function resetSiteSessionForTests() {
  taken = undefined;
}

function readSessionToRestore() {
  const store = storage();
  if (!store) return null;

  let returning = cameBack();
  try {
    if (store.getItem(RETURN_KEY) === '1') returning = true;
    store.removeItem(RETURN_KEY);
  } catch {
    // Ignore.
  }
  if (!returning) return null;

  try {
    const saved = JSON.parse(store.getItem(SESSION_KEY) || 'null');
    if (!saved || !Array.isArray(saved.history) || !saved.history.length) return null;
    return saved;
  } catch {
    return null;
  }
}

// Which view the visitor last had open on the site: 'terminal' or 'gui'.
export function lastSiteView() {
  try {
    const saved = JSON.parse(storage()?.getItem(SESSION_KEY) || 'null');
    return saved?.terminalMode === false ? 'gui' : 'terminal';
  } catch {
    return 'terminal';
  }
}
