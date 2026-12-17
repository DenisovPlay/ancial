import { Suspense } from 'react';
import { createPageMetadata } from '../../../seo';
import { EditOAuthEditor, OAuthEditorSkeleton } from '../oauth-editor';

export const metadata = createPageMetadata({
  canonical: '/creators/oauth/edit',
  title: 'Edit OAuth app · Zypo Creators',
  robots: { index: false, follow: false },
});

export default function EditOAuthPage() {
  return <Suspense fallback={<OAuthEditorSkeleton />}><EditOAuthEditor /></Suspense>;
}
