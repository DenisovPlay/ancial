'use client';

import ErrorState from '../../../components/error-state';
import { useAuth } from '../../../context/AuthContext';
import AppsContent from '../../apps-content';
import { parseGameDetailsId } from '../../game-details-route';

export default function GameDetailsContent({ gameId }: { gameId: string }) {
  const { lang } = useAuth();
  const id = parseGameDetailsId(gameId);
  if (id === null) {
    return <ErrorState variant="page" title={lang?.pagenotfound || 'Страница не найдена'} actionHref="/apps" actionLabel="ZYNT" />;
  }
  return <AppsContent />;
}
