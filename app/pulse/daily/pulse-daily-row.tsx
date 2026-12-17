'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '../../context/AuthContext';
import { usePulsePlayer } from '../../context/PulsePlayerContext';
import { AncialAPI } from '../../lib/api-v2';
import { readPulseJsonCache, writePulseJsonCache } from '../pulse-cache';
import { getPulseBuiltinPlaylistCover } from '../playlist/playlist-model';
import { PulsePlaylistTile, PulseScrollSection, PulseSectionTitle } from '../pulse-components';

export interface PulseDailyCard {
  id: number;
  slot: number;
  title_key: string;
  meta?: { mood?: string } | null;
  count: number;
  cover?: string | null;
}

/** «Для тебя сегодня»: три подборки дня — обычные плитки плейлистов, обложка — один серверный WebP. Только для вошедших. */
export default function PulseDailyRow() {
  const router = useRouter();
  const { isAuthenticated, lang, user } = useAuth();
  const { currentCollectionId, isPlaying, playGenlist } = usePulsePlayer();
  const day = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const key = isAuthenticated && user?.id ? `pulse_home_daily:${user.id}:${day}` : '';
  const [fresh, setFresh] = useState<{ key: string; cards: PulseDailyCard[] } | null>(null);
  const cards = !key ? null : fresh?.key === key ? fresh.cards : readPulseJsonCache<PulseDailyCard[]>(key);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    void AncialAPI.pulseGetDailyCards<PulseDailyCard[]>()
      .then((result) => {
        if (cancelled) return;
        const next = Array.isArray(result) ? result : [];
        setFresh({ key, cards: next });
        writePulseJsonCache(key, next);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [key]);

  if (!isAuthenticated || !cards || cards.length === 0) return null;

  return (
    <>
      <PulseSectionTitle>{lang?.pulse_daily_title || 'Для тебя сегодня'}</PulseSectionTitle>
      <PulseScrollSection>
        {cards.map((card) => {
          const genlist = `Daily_${card.slot}`;
          return (
            <PulsePlaylistTile
              key={card.slot}
              showCoverTitle
              card={{ id: card.id, genlist, type: 4, name: lang?.[card.title_key] || card.title_key, creator: 'Pulse', img: card.cover || getPulseBuiltinPlaylistCover(card.id) }}
              isPlaying={currentCollectionId === genlist && isPlaying}
              onOpen={() => router.push(`/pulse/playlist/${card.id}`)}
              onPlay={() => void playGenlist(genlist)}
            />
          );
        })}
      </PulseScrollSection>
    </>
  );
}
