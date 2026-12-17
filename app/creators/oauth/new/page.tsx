import { createPageMetadata } from '../../../seo';
import OAuthEditor from '../oauth-editor';

export const metadata = createPageMetadata({
  canonical: '/creators/oauth/new',
  title: 'New OAuth app · Zypo Creators',
  robots: { index: false, follow: false },
});

export default function NewOAuthPage() {
  return <OAuthEditor />;
}
