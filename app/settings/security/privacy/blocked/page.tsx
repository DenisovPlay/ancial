import type { Metadata } from 'next';
import { createPageMetadata } from '../../../../seo';
import BlockedUsersContent from './blocked-content';

export const metadata: Metadata = createPageMetadata({
  title: 'Чёрный список',
  description: 'Чёрный список и игнорируемые пользователи.',
  keywords: ['чёрный список', 'блокировка', 'игнор', 'конфиденциальность'],
  canonical: '/settings/security/privacy/blocked',
});

export default function BlockedUsersPage() {
  return <BlockedUsersContent />;
}
