import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';

import { AppRouteShell } from '../../../components/app-route-shell';
import { appShellStaticParams } from '../../../lib/app-shell-params';
import { IS_NATIVE_APP } from '../../../lib/platform';
import { createPageMetadata } from '../../../seo';
import AppsContent from '../../apps-content';
import { appCategoryHref, getAppCategory } from '../../app-categories';

export const generateStaticParams = appShellStaticParams({ category: 'param' });

type AppsCategoryPageProps = {
  params: Promise<{ category: string }>;
};

export async function generateMetadata({ params }: AppsCategoryPageProps): Promise<Metadata> {
  if (IS_NATIVE_APP) return {};
  const category = getAppCategory((await params).category);
  if (!category) return {};
  return createPageMetadata({
    canonical: appCategoryHref(category.slug),
    title: 'ZYNT',
  });
}

export default async function AppsCategoryPage({ params }: AppsCategoryPageProps) {
  const { category } = await params;
  if (IS_NATIVE_APP) {
    return (
      <AppRouteShell param="category" prop="categorySlug">
        <AppsContent categorySlug={category} />
      </AppRouteShell>
    );
  }
  if (!getAppCategory(category)) notFound();
  await connection();
  return <AppsContent categorySlug={category} />;
}
