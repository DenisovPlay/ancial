/** Update the current search entry, without adding another Back step or touching a page we already left. */
export function savePulseSearchQuery(value: string) {
  const url = new URL(window.location.href);
  if (url.pathname.replace(/\/$/, '') !== '/pulse/search') return;
  url.searchParams.set('q', value);
  url.searchParams.delete('focus');
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
}
