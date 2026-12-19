import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { goBackOr } from '../../app/lib/go-back.ts';
import { initEntryNav } from '../../app/lib/entry-nav.ts';
import { savePulseSearchQuery } from '../../app/pulse/search/search-history.ts';

test('branded Pulse back follows artist and raw search entries, without following unrelated history away', async () => {
  const dom = new JSDOM('', { url: 'https://zypo.cc/pulse/artist/1', referrer: 'https://example.org/search' });
  const { window } = dom;
  const keys = ['window', 'document', 'history', 'location'];
  const previous = Object.fromEntries(keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const fallback = [];
  const router = { back: () => window.history.back(), push: (href) => fallback.push(href) };
  const back = () => goBackOr(router, '/pulse', { internalOnly: true });
  const goBack = () => new Promise((resolve) => {
    window.addEventListener('popstate', resolve, { once: true });
    back();
  });

  try {
    for (const key of keys) Object.defineProperty(globalThis, key, { configurable: true, value: key === 'window' ? window : window[key] });
    initEntryNav();
    back();
    assert.deepEqual(fallback, ['/pulse'], 'direct entries do not leave the app');

    history.pushState({ next: true }, '', '/pulse/search?q=11&focus=1');
    savePulseSearchQuery(' 112 + 45 ');
    assert.equal(new URL(window.location.href).searchParams.get('q'), ' 112 + 45 ');
    assert.equal(new URL(window.location.href).searchParams.has('focus'), false);

    history.pushState({ next: true }, '', '/pulse/artist/42');
    savePulseSearchQuery('stale timer');
    assert.equal(window.location.search, '', 'the search timer cannot modify a page after leaving search');
    history.pushState({ next: true }, '', '/pulse/playlist/73');
    history.replaceState({ next: true }, '', '/pulse/playlist/73?shuffle=0');
    assert.equal(history.state.next, true, 'existing framework state survives history instrumentation');
    await goBack();
    assert.equal(window.location.pathname, '/pulse/artist/42');
    await goBack();
    assert.equal(window.location.pathname, '/pulse/search');
    assert.equal(new URL(window.location.href).searchParams.get('q'), ' 112 + 45 ');
    assert.deepEqual(fallback, ['/pulse']);

    let navigationBack = 0;
    const navigationRouter = { back: () => { navigationBack++; }, push: (href) => fallback.push(href) };
    Object.defineProperty(window, 'navigation', { configurable: true, value: {
      addEventListener() {},
      currentEntry: { index: 1 },
      entries: () => [{ index: 0, url: 'https://example.org/outside' }],
    } });
    goBackOr(navigationRouter, '/pulse', { internalOnly: true });
    assert.equal(navigationBack, 0);
    window.navigation.entries = () => [{ index: 0, url: 'https://zypo.cc/pulse/artist/42' }];
    goBackOr(navigationRouter, '/pulse', { internalOnly: true });
    assert.equal(navigationBack, 1);
  } finally {
    dom.window.close();
    for (const key of keys) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else delete globalThis[key];
    }
  }
});
