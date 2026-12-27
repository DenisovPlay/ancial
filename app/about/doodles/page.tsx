import type { Metadata } from 'next';
import { createPageMetadata } from '../../seo';
import DoodlesContent from './doodles-content';

export const metadata: Metadata = createPageMetadata({
  title: 'Дудлы',
  description: 'Галерея праздничных и сезонных дудлов главной страницы Zypo с описаниями и повторным просмотром.',
  keywords: ['дудлы', 'главная', 'праздники', 'анимации', 'zypo'],
  canonical: '/about/doodles',
});

export default function DoodlesPage() {
  return <DoodlesContent />;
}
