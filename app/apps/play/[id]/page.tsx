import { AppRouteShell } from '../../../components/app-route-shell';
import { appShellStaticParams } from '../../../lib/app-shell-params';
import { IS_NATIVE_APP } from '../../../lib/platform';
import PublishedGame from '../published-game';

export const generateStaticParams = appShellStaticParams({ id: 'param' });

export default async function PublishedGamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (IS_NATIVE_APP) {
    return <AppRouteShell param="id" prop="rawId"><PublishedGame rawId={id} /></AppRouteShell>;
  }
  return <PublishedGame key={id} rawId={id} />;
}
