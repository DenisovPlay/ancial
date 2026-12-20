import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const read = path => readFileSync(new URL('../../app/' + path, import.meta.url), 'utf8');
const compile = source => ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
}).outputText;
const trackPage = compile(read('pulse/track/[id]/track-content.tsx'));
const engine = read('context/PulsePlayerEngine.tsx');
const queueSource = compile(engine.slice(engine.indexOf('  const queueTrackNext = '), engine.indexOf('  const playLoadedTrackRef = ')));

test('Pulse track menu and similar rows use normal queue insertion and the no-playlist hint', async () => {
  const { window } = new JSDOM('<main></main>');
  const names = ['window', 'document', 'IS_REACT_ACT_ENVIRONMENT'];
  const previous = Object.fromEntries(names.map(k => [k, globalThis[k]]));
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = require('react-dom/client');
  const root = createRoot(document.querySelector('main'));
  const h = React.createElement;
  const empty = () => null;
  const log = [];
  const notices = [];
  const fetched = [];
  const current = [{ sid: 11 }, { sid: 12 }, { sid: 13 }];
  const queueFixture = {
    isRemotePlayback: () => false,
    sendDeviceCommand: () => { throw new Error('unexpected remote command'); },
    notify: note => notices.push(note),
    queueDirtyRef: { current: false },
    currentIsPlaylistRef: { current: true },
    playlistRef: { current: current },
    indexRef: { current: 1 },
    fetchTrackCollection: async (kind, id) => { fetched.push([kind, id]); return { tracks: [{ sid: id }] }; },
    setPlaylistState: tracks => { queueFixture.playlistRef.current = tracks; log.push(tracks.map(t => t.sid)); },
    lang: {},
  };
  const playNextTrack = new Function(...Object.keys(queueFixture), queueSource + '\nreturn queueTrackNext;')(...Object.values(queueFixture));
  const player = { currentSongId: 12, isPlaying: true, playNextTrack };
  const auth = { isAuthenticated: true, user: { id: 1 }, lang: {} };
  const favoriteIds = [];
  const getFavoriteIdsSnapshot = () => ({ revision: 0, ids: [] });
  let available = true;
  const similar = [{ sid: 'ext_yandex_77' }];
  const mocks = {
    '../../../lib/go-back': { goBackOr: empty },
    'next/navigation': { useRouter: () => ({ push: empty }) },
    '../../../components/navigation': {
      Dropdown: ({ children }) => h('div', { 'data-main-menu': '' }, children),
      DropdownItem: ({ children, onClick }) => h('button', { onClick }, children),
    },
    '../../../context/AuthContext': { useAuth: () => auth },
    '../../../context/PulsePlayerContext': { usePulsePlayer: () => player },
    '../../../components/report-modal': { default: empty },
    '../../../hooks/use-pulse-note': { usePulseNote: () => empty },
    '../../../hooks/use-pulse-track-report': { usePulseTrackReport: () => ({ reportTrack: empty }) },
    '../../../lib/report-reasons': { buildPulseTrackReportReasons: () => [] },
    '../../../hooks/use-require-auth': { useRequireAuth: () => () => true },
    '../../../lib/api-v2': { AncialAPI: {
      pulseGetTrack: async () => ({ track: { id: 42, name: 'Track', artist: 'Artist' } }),
      pulseGetPlaylist: async () => similar,
    } },
    '../../../lib/cache': { cache: { get: () => null, set: empty } },
    '../../pulse-image': { PULSE_COVER_IMAGE_SIZES: {}, PulseCoverImage: empty },
    '../../player/use-pulse-favorite-ids': { usePulseFavoriteIds: () => ({ favoriteIds, getFavoriteIdsSnapshot }) },
    '../../dislikes/dislike-utils': { isTrackMarkedItself: () => false, matchingDislikedArtists: () => [] },
    '../../dislikes/use-dislike-actions': { useDislikeActions: () => ({}) },
    '../../dislikes/use-pulse-dislikes': { usePulseDislikes: () => ({ artists: [] }) },
    '../../pulse-components': {
      DEFAULT_TRACK_IMAGE: '',
      PulseEmptyState: empty,
      PulseLegalFooter: empty,
      PulsePageHeader: empty,
      PulseTrackFooterActions: empty,
      PulseTrackRow: ({ onQueueTrackNext, track }) => h('button', { id: 'similar', onClick: () => onQueueTrackNext(track.sid) }, 'Следующим'),
      TrackCollectionPanel: ({ tracks, onRenderTrack }) => tracks?.map((track, index) => h(React.Fragment, { key: track.sid }, onRenderTrack(track, index))) ?? null,
      cn: (...classes) => classes.filter(Boolean).join(' '),
      decodeHtmlEntities: text => text,
      getArtistIds: () => [],
      getImageUrl: () => '',
      isTrackAvailable: () => available,
      normalizeText: text => String(text ?? '').trim(),
      toNumber: value => Number(value) || 0,
    },
    '../../../hooks/use-pulse-track-share': { usePulseTrackShare: () => ({}) },
    '../../pulse-header': { PulseHeader: empty },
    '../../../lib/user-geo': { useUserCountry: () => '' },
    '../../../components/svg-icon': { default: empty },
  };
  const mod = {};
  new Function('exports', 'require', trackPage)(mod, name => mocks[name] ?? require(name));
  const nextFromMenu = () => [...document.querySelectorAll('[data-main-menu] button')].find(b => b.textContent === 'Следующим');
  const render = () => act(async () => root.render(h(mod.default, { trackId: '42' })));

  try {
    await render();
    await act(async () => nextFromMenu().click());
    assert.deepEqual(log[0], [11, 12, 42, 13]);

    await act(async () => document.querySelector('#similar').click());
    assert.deepEqual(log[1], [11, 12, 'ext_yandex_77', 42, 13]);
    assert.deepEqual(fetched, [['track', 42], ['track', 'ext_yandex_77']]);

    queueFixture.currentIsPlaylistRef.current = false;
    queueFixture.playlistRef.current = [];
    await act(async () => nextFromMenu().click());
    assert.equal(log.length, 2);
    assert.equal(fetched.length, 2);
    assert.match(notices.at(-1).content, /Включите любой трек из плейлиста/);

    available = false;
    await render();
    assert.equal(nextFromMenu(), undefined);
  } finally {
    await act(async () => root.unmount());
    window.close();
    Object.assign(globalThis, previous);
  }
});
