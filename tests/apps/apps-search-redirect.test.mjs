import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import ts from 'typescript';
import * as searchQuery from '../../app/lib/search-query.ts';

const require = createRequire(import.meta.url);
function moduleFrom(path, deps) {
  const { outputText } = ts.transpileModule(
    readFileSync(new URL('../../app/apps/' + path, import.meta.url), 'utf8'),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
  );
  const mod = {};
  new Function('exports', 'require', outputText)(mod, name => deps[name] ?? require(name));
  return mod;
}

test('the native and web ZYNT redirects preserve the same decoded input without producing an extra parameter or hash', async () => {
  const query = ' гонки & C++ #3 / 50% %26 ';
  const calls = [];
  const read = () => new URLSearchParams({ q: query });
  const native = moduleFrom('query-redirects.tsx', {
    react: { useEffect: effect => effect() },
    'next/navigation': { useRouter: () => ({ replace: href => calls.push(href) }), useSearchParams: read },
    '../lib/search-query': searchQuery,
  });
  native.AppsSearchRedirect();
  const web = moduleFrom('search/page.tsx', {
    '../../seo': { createPageMetadata: () => ({}) },
    'next/navigation': { redirect: href => calls.push(href) },
    '../query-redirects': native,
    '../../lib/platform': { IS_NATIVE_APP: false },
    '../../lib/search-query': searchQuery,
  });
  await web.default({ searchParams: Promise.resolve({ q: [query, 'ignore'] }) });
  assert.deepEqual(calls, [searchQuery.appsSearchHref(query), searchQuery.appsSearchHref(query)]);
  for (const href of calls) {
    const url = new URL(href, 'https://zypo.cc');
    assert.deepEqual([...url.searchParams], [['q', query]]);
    assert.equal(url.hash, '');
  }
});
