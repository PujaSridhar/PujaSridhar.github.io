import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  lastSiteView,
  markReturningToSite,
  resetSiteSessionForTests,
  saveSiteSession,
  savableEntries,
  takeSiteSessionToRestore,
} from './siteSession.js';

function fakeStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

const HISTORY = [
  { id: '1', type: 'output', html: 'Booting Cogsworth' },
  { id: '2', type: 'command', text: 'projects' },
  { id: '3', type: 'component', componentName: 'AllocDemo', props: {} },
];

beforeEach(() => {
  globalThis.window = { sessionStorage: fakeStorage() };
  resetSiteSessionForTests();
});

afterEach(() => {
  delete globalThis.window;
});

describe('siteSession', () => {
  it('keeps text and HTML output but not live demos', () => {
    expect(savableEntries(HISTORY).map((entry) => entry.id)).toEqual(['1', '2']);
  });

  it('starts fresh on a new visit or a reload', () => {
    saveSiteSession({ history: HISTORY, terminalMode: true });
    expect(takeSiteSessionToRestore()).toBeNull();
  });

  it('picks up where the visitor left off when they come back from the blog', () => {
    saveSiteSession({ history: HISTORY, commandHistory: ['projects'], terminalMode: false, activeTab: 'Blog', guiScroll: 120 });
    markReturningToSite();
    const restored = takeSiteSessionToRestore();
    expect(restored.history).toHaveLength(2);
    expect(restored.activeTab).toBe('Blog');
    expect(restored.guiScroll).toBe(120);
    // Asking again in the same page load gives the same answer.
    expect(takeSiteSessionToRestore()).toBe(restored);
  });

  it('only honours the return flag once', () => {
    saveSiteSession({ history: HISTORY });
    markReturningToSite();
    takeSiteSessionToRestore();
    resetSiteSessionForTests();
    expect(takeSiteSessionToRestore()).toBeNull();
  });

  it('remembers which view the visitor last used', () => {
    expect(lastSiteView()).toBe('terminal');
    saveSiteSession({ history: HISTORY, terminalMode: false });
    expect(lastSiteView()).toBe('gui');
  });
});
