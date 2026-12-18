const localOrigin = 'https://zypo.invalid';

export function loginHref(backurl: string): string {
  return `/login?backurl=${encodeURIComponent(backurl)}`;
}

export function loginReturnPath(search: string): string {
  const target = new URLSearchParams(search).get('backurl');
  if (!target || !target.startsWith('/') || target.startsWith('//') || [...target].some(char => {
    const code = char.charCodeAt(0);
    return code <= 32 || code === 92 || code === 127;
  })) return '/';

  const url = new URL(target, localOrigin);
  // Do not navigate to a login loop or let dot-segment normalization produce a network-path reference.
  if (url.origin !== localOrigin || url.pathname.startsWith('//') || /^\/(login|signup)\/?$/i.test(url.pathname)) return '/';
  return url.pathname + url.search + url.hash;
}
