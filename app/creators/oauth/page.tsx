import type { Metadata } from 'next';
import { createPageMetadata } from '../../seo';
import CreatorOAuthContent from './oauth-content';

export const metadata: Metadata = createPageMetadata({
  canonical: '/creators/oauth',
  title: 'OAuth · Zypo Creators',
  robots: { index: false, follow: false },
});

export default function CreatorsOAuthPage() {
  return <CreatorOAuthContent />;
}
