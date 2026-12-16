import type { Metadata } from 'next';
import { createPageMetadata } from '../../seo';
import CreatorGamesContent from './creator-games-content';

export const metadata: Metadata = createPageMetadata({ canonical: '/creators/games', title: 'ZYNT Creators' });

export default function CreatorGamesPage() {
  return <CreatorGamesContent />;
}
