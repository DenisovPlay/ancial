import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('', { url: 'capacitor://localhost/feed' });
Object.assign(globalThis, { window, document: window.document, Element: window.Element });
process.env.NEXT_PUBLIC_BUILD_TARGET = 'app';
const { sanitizeUserHtml } = await import('../../app/lib/sanitize-html.ts');
const { isUnmodifiedPrimaryClick, localHtmlRouteHref, nativeHtmlRouteHref } = await import('../../app/lib/html-route-actions.ts');

function render(raw: string, mode: 'navigation' | 'inert' | undefined) {
  const page = document.createElement('div');
  page.innerHTML = sanitizeUserHtml(raw, { preloadImages: true, nativeLinkMode: mode });
  return page;
}

test('native rich links keep formatted content and turn internal mentions and pages into real buttons', () => {
  const page = render([
    '<a class="mention" href="/@anna" data-user="anna" aria-label="Профиль Анны"><strong>@anna</strong></a>',
    '<a href="https://zypo.cc/$study" data-group="study" target="_self">$study</a>',
    '<a data-internal="1" href="/feed/post/7?q=x&amp;y=2#reply" title="Open">the post</a>',
    '<img src="/img/a.webp" alt="Independent image">',
  ].join(''), 'navigation');
  assert.equal(page.querySelectorAll('a').length, 0);
  const [mention, group, post] = Array.from(page.querySelectorAll('button'));
  assert.equal(mention.type, 'button');
  assert.equal(mention.dataset.user, 'anna');
  assert.equal(mention.getAttribute('aria-label'), 'Профиль Анны');
  assert.equal(mention.classList.contains('mention'), true);
  assert.equal(mention.getAttribute('href'), null);
  assert.equal(localHtmlRouteHref(mention.querySelector('strong')), '/@anna');
  assert.equal(group.dataset.group, 'study');
  assert.equal(nativeHtmlRouteHref(group), '/$study');
  assert.equal(post.title, 'Open');
  assert.equal(nativeHtmlRouteHref(post), '/feed/post/7?q=x&y=2#reply');
  assert.equal(page.querySelector('img')?.hasAttribute('data-zimg'), true);
});

test('external, download, separate target, hash and guarded hand-off anchors remain links', () => {
  const links = [
    'https://example.test/path',
    'mailto:person@example.test',
    'tel:+18880000000',
    '#section',
    '/redirect?link=https%3A%2F%2Fexample.test',
    '/pay?order=8',
    '/api/V2/media/Image.php?id=3',
  ];
  const page = render([
    ...links.map(href => `<a href="${href}"><span>Open</span></a>`),
    '<a href="/documents/file" download="file">Download</a>',
    '<a href="/@person" target="_blank" rel="noopener noreferrer">Separate window</a>',
  ].join(''), 'navigation');
  assert.equal(page.querySelectorAll('button').length, 0);
  const anchors = Array.from(page.querySelectorAll('a'));
  assert.deepEqual(anchors.map(anchor => anchor.getAttribute('href')), [...links, '/documents/file', '/@person']);
  assert.equal(anchors.at(-2)?.download, 'file');
  assert.equal(anchors.at(-1)?.target, '_blank');
});

test('native route metadata is only generated after sanitizing; editor and nested previews remain non-routing', () => {
  const raw = [
    '<button data-native-html-route="/settings" formaction="https://example.test">Fake</button>',
    '<a href="javascript:alert(1)" onclick="alert(1)">Unsafe</a>',
    '<a href="/feed/post/7"><b>Preview</b></a>',
  ].join('');
  const display = render(raw, 'navigation');
  const [fake, legitimate] = Array.from(display.querySelectorAll('button'));
  assert.equal(nativeHtmlRouteHref(fake), null);
  assert.equal(nativeHtmlRouteHref(legitimate), '/feed/post/7');
  assert.equal(display.querySelector('a')?.hasAttribute('href'), false);
  assert.doesNotMatch(display.innerHTML, /onclick|formaction|javascript:/);

  const editor = render(raw, undefined);
  assert.equal(editor.querySelector('a[href="/feed/post/7"]')?.textContent, 'Preview');
  assert.equal(editor.querySelector('[data-native-html-route]'), null);
  const preview = render(raw, 'inert');
  assert.equal(preview.querySelector('button, a'), null);
  assert.equal(preview.querySelector('b')?.textContent, 'Preview');
});

test('delegated routing ignores canceled and browser-modified clicks', () => {
  assert.equal(isUnmodifiedPrimaryClick(new window.MouseEvent('click')), true);
  for (const mouse of [{ button: 1 }, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }]) {
    assert.equal(isUnmodifiedPrimaryClick(new window.MouseEvent('click', mouse)), false);
  }
  const canceled = new window.MouseEvent('click', { cancelable: true });
  canceled.preventDefault();
  assert.equal(isUnmodifiedPrimaryClick(canceled), false);
});
