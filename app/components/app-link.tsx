'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ButtonHTMLAttributes, ComponentPropsWithoutRef, MouseEvent } from 'react';
import { toNativeRouteHref } from '../lib/native-route-href';
import { IS_NATIVE_APP } from '../lib/platform';

type AppLinkProps = ComponentPropsWithoutRef<typeof Link>;

const LINK_ONLY = new Set([
  'href', 'as', 'prefetch', 'shallow', 'locale', 'legacyBehavior', 'passHref', 'transitionTypes',
  'target', 'rel', 'download', 'hrefLang', 'ping', 'referrerPolicy', 'media',
]);

function NativeRouteButton({ path, onClick, onNavigate, replace, scroll, children, ...props }: AppLinkProps & { path: string }) {
  const router = useRouter();
  const buttonProps = Object.fromEntries(Object.entries(props).filter(([name]) => !LINK_ONLY.has(name)));

  const activate = (event: MouseEvent<HTMLButtonElement>) => {
    // Existing navigation handlers can still cancel or stop propagation.
    onClick?.(event as unknown as MouseEvent<HTMLAnchorElement>);
    if (event.defaultPrevented) return;
    let cancelled = false;
    onNavigate?.({ preventDefault: () => { cancelled = true; } });
    if (cancelled) return;
    if (replace) router.replace(path, { scroll });
    else router.push(path, { scroll });
  };

  return (
    <button {...buttonProps as ButtonHTMLAttributes<HTMLButtonElement>} data-native-route-button={path} type="button" onClick={activate}>
      {children}
    </button>
  );
}

/** Keep Next Link on the website and for external/window/download hand-offs in the app. */
export default function AppLink(props: AppLinkProps) {
  if (IS_NATIVE_APP && !props.legacyBehavior &&
      (props.download == null || props.download === false) && (!props.target || props.target === '_self')) {
    const href = props.as ?? props.href;
    const path = typeof href === 'string' ? toNativeRouteHref(href) : null;
    if (path) return <NativeRouteButton {...props} path={path} />;
  }

  return <Link {...props} />;
}
