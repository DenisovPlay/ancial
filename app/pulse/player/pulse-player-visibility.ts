export type PulsePlayerVisibilityMode = 'full' | 'mini';

export function shouldRunPulseFullPlayerWork(
  mode: PulsePlayerVisibilityMode,
  isVisible: boolean,
  isMounted: boolean,
): boolean {
  return mode === 'full' && isVisible && isMounted;
}

/** Desktop keeps the bottom player only in the listening app, not in Creators. */
export function usesPulseBottomPlayerOnDesktop(pathname: string | null): boolean {
  return pathname === '/pulse' || Boolean(pathname?.startsWith('/pulse/') || pathname?.startsWith('/new/pulse'));
}
