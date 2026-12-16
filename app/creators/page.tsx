import type { Metadata } from 'next';
import { createPageMetadata } from '../seo';
import CreatorsHome from './creators-home';

export const metadata: Metadata = createPageMetadata({ canonical: '/creators', title: 'Zypo Creators' });

export default function CreatorsPage() {
  return <CreatorsHome />;
}
