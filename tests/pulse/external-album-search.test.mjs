import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

function loadPlaylistModel() {
  const { outputText } = ts.transpileModule(read('app/pulse/playlist/playlist-model.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  });
  const model = {};
  new Function('exports', 'require', outputText)(model, () => ({ decodeHtmlEntities: x => x }));
  return model;
}

test('virtual Yandex albums use the ordinary playlist route and collection ID', () => {
  const model = loadPlaylistModel();
  const id = 'ext_album_yandex_123';
  assert.equal(model.normalizePulsePlaylistId(id), id);
  assert.deepEqual(model.getPulsePlaylistTrackParams(id, { type: 1 }), { pid: id });
  assert.deepEqual(model.getPulsePlaylistActionTarget(id, { type: 1 }), {
    forceReload: false, id, kind: 'playlist', shuffle: 0,
  });
  for (const key of ['ext_yandex_123', 'ext_album_vk_123', 'ext_album_yandex_0123', 'ext_album_yandex_123/x']) {
    assert.equal(model.normalizePulsePlaylistId(key), '0');
  }
  assert.equal(model.normalizePulsePlaylistId(42), '42');
});

test('legacy generated playlists resolve to their canonical built-in IDs', () => {
  const model = loadPlaylistModel();
  assert.equal(model.normalizePulsePlaylistId('Top'), '-1');
  assert.equal(model.normalizePulsePlaylistId('New'), '-2');
  assert.equal(model.normalizePulsePlaylistId('Your'), '-5');
  assert.equal(model.isPulsePersonalPlaylist('Your'), true);
});

test('album captions prefer real descriptions and otherwise use the artist, not generic Pulse', () => {
  const model = loadPlaylistModel();
  const caption = model.resolvePulsePlaylistDescription;
  assert.equal(caption({ id: 21, type: 1, desk: '', artist: 'Daft Punk' }), 'Daft Punk');
  assert.equal(caption({ id: 21, type: 1, desk: 'Original soundtrack', artist: 'Daft Punk' }), 'Original soundtrack');
  assert.equal(caption({ id: 21, type: 1, desk: '', artist: '' }), '');
  assert.equal(caption({ id: 21, type: 2, desk: '', artist: 'Daft Punk' }), 'Daft Punk');
  assert.equal(caption({ id: 21, type: 2, desk: '', artist: '' }), 'Pulse');
  const hiddenArtist = { showAlbumArtist: false };
  assert.equal(caption({ id: 21, type: 1, desk: '', artist: 'Daft Punk' }, null, hiddenArtist), '');
  assert.equal(caption({ id: 'ext_album_yandex_123', type: 1, desk: 'Daft Punk', artist: 'Daft Punk' }, null, hiddenArtist), '');
  assert.equal(caption({ id: 21, type: 1, desk: 'Original soundtrack', artist: 'Daft Punk' }, null, hiddenArtist), 'Original soundtrack');
});
