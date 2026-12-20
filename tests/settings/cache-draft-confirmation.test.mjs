import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../../app/settings/cache/cache-content.tsx', import.meta.url), 'utf8');
const body = source.slice(source.indexOf('  const clearSelectedCache ='), source.indexOf('  const handleSelectAutoSaveMode ='));
const compiled = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

function fixture(local, withDrafts = () => Promise.resolve()) {
  let selection = new Set(local);
  let pending = null;
  const deleted = [];
  let draftCalls = 0;
  const states = [];
  const clearingRef = { current: false };
  const mock = {
    cacheData: { categories: {
      feed: { subcategories: { posts: { keys: ['feed-posts'] }, images: { keys: ['feed-images'] } } },
      drafts: { subcategories: { post: { keys: ['post-draft'] }, dialog: { keys: ['chat-draft'] } } },
    } },
    setPendingDraftClear: value => { pending = value; },
    setSelectedCats: () => {},
    setSelectedSubs: value => { selection = value; },
    clearAllDrafts: () => { draftCalls++; return withDrafts(); },
    window: { localStorage: { removeItem: key => deleted.push(key) } },
    loadCacheData: () => {},
    clearingRef,
    setIsClearing: busy => states.push(busy),
  };
  const makeHandlers = new Function(...Object.keys(mock), 'selectedSubs', 'pendingDraftClear', compiled + '\nreturn { handleClear, confirmDraftClear };');
  const handlers = () => makeHandlers(...Object.values(mock), selection, pending);
  return { handlers, calls: () => draftCalls, pending: () => pending, change: value => { selection = new Set(value); }, close: () => { pending = null; }, deleted, states };
}

test('ordinary cache clears immediately without touching draft storage', () => {
  const f = fixture(['feed:posts']);
  f.handlers().handleClear();
  assert.deepEqual(f.deleted, ['feed-posts']);
  assert.equal(f.calls(), 0);
  assert.equal(f.pending(), null);
});

test('one draft subsection requests consent before clearing anything; cancelling preserves the selection', () => {
  const f = fixture(['feed:posts', 'drafts:post']);
  f.handlers().handleClear();
  assert.deepEqual([...f.pending()], ['feed:posts', 'drafts:post']);
  assert.equal(f.calls(), 0);
  assert.deepEqual(f.deleted, []);
  f.close();
  f.handlers().confirmDraftClear();
  assert.equal(f.calls(), 0);
  f.handlers().handleClear();
  assert.deepEqual([...f.pending()], ['feed:posts', 'drafts:post']);
});

test('confirmation clears precisely the captured cache selection and calls all-drafts deletion once', async () => {
  let finish;
  const f = fixture(['feed:posts', 'drafts:dialog'], () => new Promise(resolve => { finish = resolve; }));
  f.handlers().handleClear();
  f.change(['feed:images']);
  const confirm = f.handlers().confirmDraftClear;
  confirm();
  confirm();
  assert.equal(f.calls(), 1);
  assert.deepEqual(f.states, [true]);
  assert.deepEqual(f.deleted, []);
  finish();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.deleted, ['feed-posts', 'chat-draft']);
  assert.deepEqual(f.states, [true, false]);
});

test('the existing destructive modal warns about all devices and has a cancel path, with RU/EN/BE text', async () => {
  assert.match(source, /<ConfirmDeleteModal[\s\S]*?onClose=\{\(\) => setPendingDraftClear\(null\)\}[\s\S]*?onConfirm=\{confirmDraftClear\}/);
  for (const [locale, expected] of Object.entries({ ru: /всех устройствах/, en: /every device/, be: /ўсіх прыладах/ })) {
    const { [locale]: dict } = await import('../../app/locales/' + locale + '.ts');
    assert.ok(dict.cache_delete_drafts_title);
    assert.match(dict.cache_delete_drafts_warning, expected);
  }
});
