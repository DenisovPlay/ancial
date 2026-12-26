import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPageMetadata, DEFAULT_SEO, NO_INDEX, resolveShareImage, SITE_CONFIG } from '../../app/seo.ts';

test('the canonical URL and Open Graph URL refer to the same public page', () => {
  const metadata = createPageMetadata({ title: 'Community', canonical: '/$community' });
  const canonical = `${SITE_CONFIG.url}/$community`;
  assert.equal(metadata.alternates?.canonical, canonical);
  assert.equal(metadata.openGraph?.url, canonical);
  assert.equal(createPageMetadata({ title: 'Missing endpoint' }).openGraph?.url, undefined);
});

test('shared media has the same cover on Open Graph and X unless explicitly overridden', () => {
  const artwork = [{ url: 'https://cdn.example/cover.webp', alt: 'Artwork' }];
  const metadata = createPageMetadata({ title: 'Track', openGraph: { images: artwork } });
  assert.deepEqual(metadata.twitter?.images, artwork);
  const custom = createPageMetadata({ title: 'Track', openGraph: { images: artwork }, twitter: { images: '/custom.webp' } });
  assert.equal(custom.twitter?.images, '/custom.webp');
  assert.ok(createPageMetadata({ title: 'Track' }).twitter?.images);
});

test('metadata inherits crawl directives unless the page explicitly sets them', () => {
  assert.equal(Object.hasOwn(createPageMetadata({ title: 'Public' }), 'robots'), false);
  assert.deepEqual(createPageMetadata({ title: 'Private', robots: NO_INDEX }).robots, { index: false, follow: false });
});

test('default site metadata includes the AdSense account tag', () => {
  assert.equal(DEFAULT_SEO.other?.['google-adsense-account'], 'ca-pub-9947484450577422');
});

test('share image URLs support relative and protocol-relative covers', () => {
  const base = 'https://media.example/';
  assert.equal(resolveShareImage('/img/cover.webp', base), 'https://media.example/img/cover.webp');
  assert.equal(resolveShareImage('//cdn.example/cover.webp', base), 'https://cdn.example/cover.webp');
  assert.equal(resolveShareImage('data:image/png;base64,AA==', base), undefined);
  assert.equal(resolveShareImage('https://[invalid', base), undefined);
});
