import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { BoundedMap } from '../../app/lib/bounded-map.ts';
import * as draftSync from '../../app/lib/draft-sync.ts';

const source = readFileSync(new URL('../../app/lib/drafts.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function fixture() {
  const stored = new Map();
  const reply = Promise.withResolvers();
  const written = Promise.withResolvers();
  const modules = {
    './api-v2': { AncialAPI: {
      getDraft: () => reply.promise,
      clearDrafts: async () => {},
      setDraft: async () => written.resolve(),
    } },
    './bounded-map': { BoundedMap },
    './cache.ts': { cache: {
      get: key => stored.get(key),
      set: (key, value) => stored.set(key, value),
      remove: key => stored.delete(key),
      clear: () => stored.clear(),
    } },
    './draft-sync.ts': draftSync,
    './entry-nav': { clearEntryNamespace: () => {} },
    './global-ws': {},
  };
  const drafts = {};
  new Function('exports', 'require', compiled)(drafts, name => modules[name]);
  return { drafts, reply, written };
}

test('a read started before clearing drafts cannot restore deleted content', async () => {
  const { drafts, reply } = fixture();
  const opening = drafts.loadDraft('dialog', '42');
  await drafts.clearAllDrafts();
  reply.resolve({ draft: { payload: 'deleted text', ts: 100 } });
  assert.equal(await opening, null);
  assert.equal(drafts.getLocalDraft('dialog', '42'), null);
});

test('a stale reply cannot restore a draft after its individual deletion was sent', async () => {
  const { drafts, reply, written } = fixture();
  const opening = drafts.loadDraft('dialog', '42');
  drafts.saveDraft('dialog', '42', '');
  drafts.flushDrafts();
  await written.promise;
  reply.resolve({ draft: { payload: 'deleted text', ts: 100 } });
  assert.equal(await opening, null);
  assert.equal(drafts.getLocalDraft('dialog', '42'), null);
  await drafts.clearAllDrafts();
});
