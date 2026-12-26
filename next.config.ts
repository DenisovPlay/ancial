import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

import { API_BASE, CINEMA_API_BASE } from './app/config';
import { IMAGE_HOSTS } from './app/lib/image-hosts';
import pkg from './package.json';

/**
 * Сборка приложения (Capacitor): `NEXT_PUBLIC_BUILD_TARGET=app` → статический экспорт в `out/`.
 * Веб-конфиг ниже не зависит от флага и остаётся прежним.
 */
const IS_APP_BUILD = process.env.NEXT_PUBLIC_BUILD_TARGET === 'app';

const NON_INDEXABLE_PATHS = [
  '/amc/:path*', '/apps/library/:path*', '/apps/overlay/:path*', '/apps/search', '/call/:path*',
  '/creators/:path*', '/emailverif', '/feed/create', '/feed/edit', '/friends', '/groups', '/login',
  '/messages/:path*', '/notifications', '/oauth/:path*', '/pay/:path*', '/pulse/library/:path*',
  '/pulse/my', '/pulse/search/:path*', '/redirect', '/settings/:path*', '/signup', '/wallet/:path*',
];
const NO_INDEX_HEADERS = [{ key: 'X-Robots-Tag', value: 'noindex' }];

export default function nextConfig(phase: string): NextConfig {
  const buildId =
    process.env.NEXT_PUBLIC_BUILD_ID ||
    (phase === PHASE_PRODUCTION_BUILD
      ? `${pkg.version}-${Date.now().toString(36)}`
      : 'dev');

  const webConfig: NextConfig = {
    output: 'standalone',
    env: {
      NEXT_PUBLIC_BUILD_ID: buildId,
    },
    experimental: {
      agentUpgrade: 'security',
      optimizePackageImports: ['framer-motion'],
    },
    // Дев-сервер по умолчанию отдаёт свои ресурсы (HMR и прочее) только своему хосту.
    // Разрешаем локальную сеть, чтобы открывать сборку с телефона и второго компьютера.
    allowedDevOrigins: ['192.168.1.18', '192.168.1.*', '*.local'],
    images: {
      localPatterns: [
        {
          pathname: '/**',
        },
      ],
      dangerouslyAllowSVG: true,
      dangerouslyAllowLocalIP: true,
      contentDispositionType: 'inline',
      contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
      remotePatterns: IMAGE_HOSTS.filter(({ optimize }) => optimize !== false).flatMap(({ hostname, insecure }) =>
        (insecure ? (['https', 'http'] as const) : (['https'] as const)).map((protocol) => ({
          protocol,
          hostname,
          pathname: '/**',
        })),
      ),
    },
    async headers() {
      return [
        ...NON_INDEXABLE_PATHS.map((source) => ({ source, headers: NO_INDEX_HEADERS })),
        { source: '/', has: [{ type: 'query' as const, key: 'q', value: '.*\\S.*' }], headers: NO_INDEX_HEADERS },
        { source: '/feed', has: [{ type: 'query' as const, key: 'topic', value: 'bookmarked' }], headers: NO_INDEX_HEADERS },
        {
          // Сам Service Worker нельзя кэшировать прокси/CDN (например, expires 12h на *.js):
          // иначе браузеры пользователей не видят новую версию SW_VERSION даже с updateViaCache: 'none'.
          source: '/firebase-messaging-sw.js',
          headers: [
            { key: 'Cache-Control', value: 'no-store, must-revalidate' },
            { key: 'Service-Worker-Allowed', value: '/' },
          ],
        },
        {
          // Любой запрос к странице (включая HEAD, curl, ботов и prefetcher БЕЗ заголовка Accept: text/html,
          // а также RSC-навигацию) обязан получать no-store, must-revalidate.
          // Иначе Next отдаёт для пререндер-страниц дефолтный `s-maxage=31536000`, и прокси-кэш
          // (nginx/aapanel) кэширует HTML старого билда на год по URL без учёта Accept →
          // браузеры получают старую разметку со ссылками на уже удалённые /_next/static чанки (404).
          // Хэшированную статику, public-ассеты и проксируемые API/медиа это правило не трогает.
          source:
            '/((?!_next/static|_next/image|img/|fonts/|includes/|api/|anui/|apps/included/|engine/|image\\.php|track\\.php|favicon\\.ico|icons\\.svg|manifest\\.webmanifest|robots\\.txt|sitemap).*)',
          headers: [{ key: 'Cache-Control', value: 'no-store, must-revalidate' }],
        },
      ];
    },
    async redirects() {
      return [
        {
          source: '/legal',
          destination: '/about/legal',
          permanent: true,
        },
        { source: '/about.php', destination: '/about', permanent: true },
      ];
    },
    async rewrites() {
      return {
        afterFiles: [
          { // Proxy for group links
            source: '/$:link',
            destination: '/group/:link',
          },
          { // Proxy for profile links
            source: '/@:login',
            destination: '/profile/:login',
          },
        ],
        fallback: [
          { // Proxy for Cinema API requests
            source: '/api/V2/cinema/:path*',
            destination: `${CINEMA_API_BASE.replace(/\/$/, '')}/:path*`,
          },
          { // Proxy for API requests only when there is no local route handler
            source: '/api/:path*',
            destination: `${API_BASE}/api/:path*`,
          },
          // AMC
          {
            source: '/amc',
            destination: `${API_BASE.replace(/\/$/, '')}/amc/index.php`,
          },
          {
            source: '/amc/:path*',
            destination: `${API_BASE.replace(/\/$/, '')}/amc/:path*`,
          },
          // OAuth SSO authorize endpoint
          {
            source: '/oauth/authorize',
            destination: `${API_BASE.replace(/\/$/, '')}/api/V2/oauth/Authorize.php`,
          },
          { // Proxy for image.php
            source: '/image.php',
            destination: `${API_BASE}/image.php`,
          },
          { // Proxy for track.php
            source: '/track.php',
            destination: `${API_BASE}/track.php`,
          },
          { // Proxy for legacy engine endpoints still used by settings flows
            source: '/engine/:path*',
            destination: `${API_BASE}/engine/:path*`,
          },
          { // Proxy for static assets like images, CSS, etc. that are served from the API server
            source: '/includes/:path*',
            destination: `${API_BASE}/includes/:path*`,
          },

          { // Proxy for legacy in-site apps (Pixel Battle, bingo и т.д.)
            source: '/anui/:path*',
            destination: `${API_BASE}/anui/:path*`,
          },
          { // Proxy for weather app and other included legacy apps
            source: '/apps/included/:path*',
            destination: `${API_BASE}/apps/included/:path*`,
          },
          { // Proxy for sitemap
            source: '/sitemap',
            destination: `${API_BASE}/sitemap.php`,
          },
          { // Proxy for sitemap.xml
            source: '/sitemap.xml',
            destination: `${API_BASE}/sitemap.php`,
          },
        ],
      };
    },
  };

  /**
   * Приложение: HTML/JS/CSS внутри APK, данные — напрямую с бэкенда (API_BASE, CORS + Bearer).
   * Экспорт не поддерживает rewrites/redirects/headers/proxy — они в приложении и не нужны:
   * пути к бэкенду собирает apiUrl(), красивые адреса /@login и /$link разбирает клиентский роутинг.
   * Картинки — свой загрузчик (оптимизатора Next в APK нет).
   */
  const appConfig: NextConfig = {
    output: 'export',
    trailingSlash: true,
    env: {
      NEXT_PUBLIC_BUILD_ID: buildId,
    },
    experimental: webConfig.experimental,
    images: {
      loader: 'custom',
      loaderFile: './app/lib/app-image-loader.ts',
    },
  };

  return IS_APP_BUILD ? appConfig : webConfig;
}
