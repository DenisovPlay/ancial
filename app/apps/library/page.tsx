import type { Metadata } from 'next';
import { createPageMetadata } from '../../seo';
import GameLibraryContent from './library-content';

export const metadata: Metadata = createPageMetadata({
  canonical: '/apps/library',
  title: 'ZYNT',
  robots: { index: false, follow: false },
});

export default function GameLibraryPage() {
  return <GameLibraryContent />;
}
