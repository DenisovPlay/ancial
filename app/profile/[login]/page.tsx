import type { Metadata } from 'next';

import UserProfileContent from './profile-content';
import { AppRouteShell } from '../../components/app-route-shell';
import { appShellStaticParams } from '../../lib/app-shell-params';
import { IS_NATIVE_APP } from '../../lib/platform';
import { createPublicPreviewMetadata, requirePublicPreview } from '../../lib/public-preview';

// Приложение: одна страница-заготовка, реальный id берётся из адреса (app-routes.ts).
export const generateStaticParams = appShellStaticParams({ login: 'param' });

type ProfilePageProps = {
  params: Promise<{
    login: string;
  }>;
};

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  // Приложение: SEO не нужен, а сборка не должна ходить в сеть.
  if (IS_NATIVE_APP) return {};
  const { login } = await params;
  const preview = await requirePublicPreview('profile', login.trim());
  const profileHandle = preview.state === 'public' ? preview.slug : login.trim();

  return createPublicPreviewMetadata(preview, {
    canonical: `/@${encodeURIComponent(profileHandle)}`,
    description: `Профиль @${profileHandle} в Zypo.`,
    openGraph: {
      type: 'profile',
    },
    title: `@${profileHandle}`,
  });
}

export default async function ProfilePage({ params }: ProfilePageProps) {
  const { login } = await params;

  if (IS_NATIVE_APP) {
    return <AppRouteShell param="login" prop="login"><UserProfileContent login={login} /></AppRouteShell>;
  }
  await requirePublicPreview('profile', login.trim());
  return <UserProfileContent login={login} />;
}
