import { toInternalPath } from './internal-link.ts';
import { toNativeRouteHref } from './native-route-href.ts';
import { IS_NATIVE_APP } from './platform.ts';

const ROUTE_ATTRIBUTE = 'data-native-html-route';
const ROUTE_SELECTOR = `button[${ROUTE_ATTRIBUTE}]`;
const MENTION_SELECTOR = 'a[data-user], a[data-group]';

/** Only run on the detached output of the HTML sanitizer, never on the live document. */
export function replaceSanitizedLinksWithButtons(fragment: DocumentFragment) {
  for (const anchor of fragment.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    if (anchor.hasAttribute('download') || (anchor.target && anchor.target.toLowerCase() !== '_self')) continue;
    if (anchor.closest('[contenteditable="true"]') || anchor.parentElement?.closest('button, a')) continue;
    // A block link should stay inline markup rather than become an invalid button with interactive descendants.
    if (anchor.querySelector('a, button, [contenteditable="true"], h2, h3, h4, div, p, blockquote, ul, ol, table')) continue;
    const href = toNativeRouteHref(anchor.getAttribute('href') ?? '');
    if (!href) continue;

    const button = fragment.ownerDocument.createElement('button');
    button.type = 'button';
    button.setAttribute(ROUTE_ATTRIBUTE, href);
    for (const { name, value } of Array.from(anchor.attributes)) {
      if (name === 'class' || name === 'title' || name === 'data-user' || name === 'data-group' || name.startsWith('aria-')) {
        button.setAttribute(name, value);
      }
    }
    button.classList.add('cursor-pointer', 'max-w-full', 'text-left', '[overflow-wrap:anywhere]');
    button.append(...Array.from(anchor.childNodes));
    anchor.replaceWith(button);
  }
}

export function isUnmodifiedPrimaryClick(event: MouseEvent) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function closestRouteCandidate(target: EventTarget | null, selector: string) {
  if (!(target instanceof Element)) return null;
  const node = target.closest(selector);
  return node?.closest('[contenteditable="true"]') ? null : node;
}

export function nativeHtmlRouteHref(target: EventTarget | null) {
  if (!IS_NATIVE_APP) return null;
  const button = closestRouteCandidate(target, ROUTE_SELECTOR);
  return button ? toNativeRouteHref(button.getAttribute(ROUTE_ATTRIBUTE) ?? '') : null;
}

/** Web mention links retain modifiers/new tabs; on native, use the same callback for real buttons. */
export function localHtmlRouteHref(target: EventTarget | null) {
  const route = nativeHtmlRouteHref(target);
  if (route) return route;
  const mention = closestRouteCandidate(target, MENTION_SELECTOR) as HTMLAnchorElement | null;
  if (!mention || (mention.target && mention.target.toLowerCase() !== '_self') || mention.hasAttribute('download')) return null;
  return toInternalPath(mention.getAttribute('href') ?? '');
}
