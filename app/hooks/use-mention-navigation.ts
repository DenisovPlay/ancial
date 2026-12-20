'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isUnmodifiedPrimaryClick, localHtmlRouteHref } from '../lib/html-route-actions';

/**
 * Delegates navigation from rich HTML: mention links on web, internal route buttons in the app.
 */
export function useMentionNavigation(ref: React.RefObject<HTMLElement | null>) {
  const router = useRouter();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handler = (event: MouseEvent) => {
      if (!isUnmodifiedPrimaryClick(event)) return;
      const href = localHtmlRouteHref(event.target);
      if (!href) return;
      event.preventDefault();
      event.stopPropagation();
      router.push(href);
    };
    el.addEventListener('click', handler);
    return () => el.removeEventListener('click', handler);
  }, [ref, router]);
}
