'use client';

import { useState } from 'react';
import GameAchievementsList from '../../apps/game-achievements-list';
import type { GameAchievement } from '../../apps/game-achievements-model';
import { gameDetailsHref } from '../../apps/game-details-route';
import { PeopleSection, ProfileCoverTile } from '../../components/profile-ui';
import Icon from '../../components/svg-icon';
import Modal from '../../components/modal';
import { useAuth } from '../../context/AuthContext';

export default function ProfileAchievements({ achievements }: { achievements: readonly GameAchievement[] }) {
  const { lang } = useAuth();
  const [open, setOpen] = useState(false);
  const title = lang?.apps_achievements || 'Достижения';
  if (!achievements.length) return null;

  return (
    <>
      <PeopleSection borderClassName="border-x border-b rounded-b-3xl" title={title} opensDialog onOpen={() => setOpen(true)}>
        {achievements.slice(0, 6).map(item => {
          const href = gameDetailsHref(item.appId);
          if (!href) return null;
          return (
            <ProfileCoverTile
              key={`${item.appId}:${item.key}`}
              href={href}
              image={item.gameCover}
              label={item.title}
              title={`${item.title} · ${item.gameTitle}`}
              fallback={<Icon name="IC-app-star" className="size-8 fill-purple-300" />}
            />
          );
        })}
      </PeopleSection>
      <Modal isOpen={open} title={title} closeLabel={lang?.close || 'Закрыть'} onClose={() => setOpen(false)}>
        <GameAchievementsList achievements={achievements} />
      </Modal>
    </>
  );
}
