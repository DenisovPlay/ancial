'use client';

import AppLink from './app-link';
import type { AriaAttributes, ReactNode } from 'react';

type PlatformRouteActionProps = AriaAttributes & {
  href: string;
  onActivate: () => void;
  className?: string;
  children: ReactNode;
  [attribute: `data-${string}`]: string | undefined;
};

/** Web links keep browser gestures; native navigation has no link for WebView to preview. */
export function PlatformRouteAction({ href, onActivate, children, ...props }: PlatformRouteActionProps) {
  return (
    <AppLink {...props} href={href} prefetch={false} onNavigate={event => {
      event.preventDefault();
      onActivate();
    }}>
      {children}
    </AppLink>
  );
}
