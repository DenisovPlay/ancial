import type { ReactNode } from 'react';
import FeedHeaderShell from './feed-header-shell';

export default function FeedLayout({ children }: { children: ReactNode }) {
  return <FeedHeaderShell>{children}</FeedHeaderShell>;
}
