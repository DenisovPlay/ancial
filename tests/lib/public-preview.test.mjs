import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import * as config from '../../app/config.ts';
import * as seo from '../../app/seo.ts';
import * as cleanPreview from '../../app/lib/notifications/clean-preview.ts';
import * as media from '../../app/lib/public-media-url.ts';

const source = readFileSync(new URL('../../app/lib/public-preview.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

function loadPreview(request) {
  const mocks = {
    react: { cache: fn => fn },
    'next/navigation': { notFound: () => { throw new Error('HTTP 404'); } },
    '../config': config,
    '../seo': seo,
    './https-get': { httpsGetJson: request },
    './notifications/clean-preview': cleanPreview,
    './public-media-url': media,
  };
  const exports = {};
  new Function('exports', 'require', outputText)(exports, id => mocks[id]);
  return exports;
}

test('guest post metadata uses the excerpt and the first safe public cover', async () => {
  const { createPublicPreviewMetadata, requirePublicPreview } = loadPreview(url => {
    assert.equal(url.origin, new URL(config.API_BASE).origin);
    assert.equal(url.searchParams.get('kind'), 'post');
    assert.equal(url.searchParams.get('key'), '12');
    return { success: true, data: {
      indexable: true, slug: '12', title: '',
      description: '&lt;script&gt;hidden script&lt;/script&gt;<b>Public</b> [collage]hidden.webp[/collage] article',
      covers: ['https://third-party.example/cover.jpg', '/image.php?file=posts%2F12.webp'],
      email: 'private@example.test',
    } };
  });
  const preview = await requirePublicPreview('post', '12');
  const metadata = createPublicPreviewMetadata(preview, { title: 'Post', canonical: '/feed/post/12', openGraph: { type: 'article' } });
  assert.equal(metadata.title, 'Public article');
  assert.equal(metadata.description, 'Public article');
  assert.equal(metadata.openGraph.type, 'article');
  assert.deepEqual(metadata.openGraph.images, [{ url: '/image.php?file=posts%2F12.webp' }]);
  assert.deepEqual(metadata.twitter.images, metadata.openGraph.images);
  assert.doesNotMatch(JSON.stringify(metadata), /private@example|hidden script|third-party/);
});

test('missing and unlisted resources expose no preview, and outages preserve the generic fallback', async () => {
  const { createPublicPreviewMetadata, requirePublicPreview } = loadPreview(url => {
    switch (url.searchParams.get('key')) {
      case '1': return { success: false, error: 'pagenotfound' };
      case '2': return { success: true, data: { indexable: false, title: 'Unlisted game' } };
      default: return { success: false, error: 'errorhappend' };
    }
  });
  await assert.rejects(requirePublicPreview('game', '1'), /HTTP 404/);
  const defaults = { title: 'ZYNT', canonical: '/apps/game/2' };
  const unlisted = createPublicPreviewMetadata(await requirePublicPreview('game', '2'), defaults);
  assert.equal(unlisted.title, 'ZYNT');
  assert.deepEqual(unlisted.robots, seo.NO_INDEX);
  const unavailable = createPublicPreviewMetadata(await requirePublicPreview('game', '3'), defaults);
  assert.equal(unavailable.title, 'ZYNT');
  assert.equal(unavailable.robots, undefined);
});
