import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { AppRouteShell } from '../../../components/app-route-shell';
import { appShellStaticParams } from '../../../lib/app-shell-params';
import { IS_NATIVE_APP } from '../../../lib/platform';
import { parseGameDetailsId } from '../../game-details-route';
import DeveloperPageContent from './developer-page-content';

export const generateStaticParams = appShellStaticParams({ id: 'param' });

export default async function DeveloperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (IS_NATIVE_APP) {
    return <AppRouteShell param="id" prop="developerId"><DeveloperPageContent developerId={id} /></AppRouteShell>;
  }
  if (!parseGameDetailsId(id)) notFound();
  await connection();
  return <DeveloperPageContent developerId={id} />;
}
