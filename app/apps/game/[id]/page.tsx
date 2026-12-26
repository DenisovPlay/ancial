import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';

import { AppRouteShell } from '../../../components/app-route-shell';
import { appShellStaticParams } from '../../../lib/app-shell-params';
import { IS_NATIVE_APP } from '../../../lib/platform';
import { createPublicPreviewMetadata, requirePublicPreview } from '../../../lib/public-preview';
import { gameDetailsHref } from '../../game-details-route';
import GameDetailsContent from './game-details-content';

export const generateStaticParams = appShellStaticParams({ id: 'param' });

type GameDetailsPageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: GameDetailsPageProps): Promise<Metadata> {
  if (IS_NATIVE_APP) return {};
  const { id } = await params;
  const canonical = gameDetailsHref(id);
  if (!canonical) notFound();
  const preview = await requirePublicPreview('game', id);
  return createPublicPreviewMetadata(preview, { canonical, description: 'Играйте прямо здесь!', title: 'ZYNT' });
}

export default async function GameDetailsPage({ params }: GameDetailsPageProps) {
  const { id } = await params;
  if (IS_NATIVE_APP) {
    return (
      <AppRouteShell param="id" prop="gameId">
        <GameDetailsContent gameId={id} />
      </AppRouteShell>
    );
  }
  if (!gameDetailsHref(id)) notFound();
  await connection();
  await requirePublicPreview('game', id);
  return <GameDetailsContent gameId={id} />;
}
