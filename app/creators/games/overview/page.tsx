'use client';

import { useAuth } from '../../../context/AuthContext';
import CreatorOverview from '../../creator-overview';

export default function ZyntCreatorOverview() {
  const { lang } = useAuth();
  return (
    <>
      <h1 className="text-2xl font-bold text-zinc-100">{lang?.creators_overview || 'Обзор'}</h1>
      <CreatorOverview scope="games" />
    </>
  );
}
