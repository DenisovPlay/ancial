import type { Metadata } from 'next';

import GroupProfileContent from './group-content';
import { AppRouteShell } from '../../components/app-route-shell';
import { appShellStaticParams } from '../../lib/app-shell-params';
import { IS_NATIVE_APP } from '../../lib/platform';
import { createPublicPreviewMetadata, requirePublicPreview } from '../../lib/public-preview';

// Приложение: одна страница-заготовка, реальный id берётся из адреса (app-routes.ts).
export const generateStaticParams = appShellStaticParams({ link: 'param' });

type GroupPageProps = {
  params: Promise<{
    link: string;
  }>;
};

export async function generateMetadata({ params }: GroupPageProps): Promise<Metadata> {
  // Приложение: SEO не нужен, а сборка не должна ходить в сеть.
  if (IS_NATIVE_APP) return {};
  const { link } = await params;
  const preview = await requirePublicPreview('group', link.trim().toLowerCase());
  const groupHandle = preview.state === 'public' ? preview.slug : link.trim();

  return createPublicPreviewMetadata(preview, {
    canonical: `/$${encodeURIComponent(groupHandle)}`,
    description: `Сообщество $${groupHandle} в Zypo.`,
    title: `$${groupHandle}`,
  });
}

export default async function GroupPage({ params }: GroupPageProps) {
  const { link } = await params;

  if (IS_NATIVE_APP) {
    return <AppRouteShell param="link" prop="link"><GroupProfileContent link={link} /></AppRouteShell>;
  }
  await requirePublicPreview('group', link.trim().toLowerCase());
  return <GroupProfileContent link={link} />;
}
