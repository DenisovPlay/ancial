import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import IconSpriteLoader from './icon-sprite-loader';

const CORE_ICON_IDS = new Set([
  'IC-home',
  'IC-feed',
  'IC-chats',
  'IC-friends',
  'IC-compass',
  'IC-music',
  'IC-wallet',
  'IC-movie',
  'IC-cinema',
  'IC-games',
  'IC-user',
  'IC-search',
  'IC-notification',
  'IC-settings',
  'IC-chevron-left',
  'IC-chevron-right',
  'IC-chevron-down',
  'IC-chevron-down-stroke',
  'IC-close',
  'IC-times',
  'IC-plus',
  'IC-loader',
  'IC-more',
  'IC-play',
  'IC-pause',
  'IC-heart',
  'IC-heart-filled',
  'IC-check',
  'IC-menu',
  'IC-globe',
  'IC-clock',
  'IC-qr-scanner',
  'IC-book',
  'IC-login',
  'IC-signup',
  'IC-auth-eye',
  'IC-auth-eye-off',
  'IC-eye',
  'IC-eye-off',
  'IC-check-bold',
  'IC-error-bang',
  'IC-warning-triangle',
  'IC-info-i',
]);

let coreSpriteMarkup: string | null = null;

function buildCoreIconSpriteMarkup(): string {
  const full = readFileSync(join(process.cwd(), 'public/icons.svg'), 'utf8');
  const symbolRegex = /<symbol\b[^>]*\bid="([^"]+)"[^>]*>[\s\S]*?<\/symbol>/g;
  const matched: string[] = [];
  for (const m of full.matchAll(symbolRegex)) {
    if (CORE_ICON_IDS.has(m[1])) {
      matched.push(m[0]);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" style="position: absolute; width: 0; height: 0; overflow: hidden; pointer-events: none;">${matched.join('')}</svg>`;
}

function getCoreIconSpriteMarkup() {
  if (process.env.NODE_ENV === 'development') {
    return buildCoreIconSpriteMarkup();
  }
  if (!coreSpriteMarkup) {
    coreSpriteMarkup = buildCoreIconSpriteMarkup();
  }
  return coreSpriteMarkup;
}

export default function IconSprite() {
  return (
    <>
      <div
        id="icon-sprite-root"
        aria-hidden="true"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: getCoreIconSpriteMarkup() }}
        className="absolute w-0 h-0 overflow-hidden pointer-events-none -z-50 opacity-0"
        style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none', opacity: 0 }}
      />
      <IconSpriteLoader />
    </>
  );
}
