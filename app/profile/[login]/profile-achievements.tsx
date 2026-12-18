'use client';

import { useState } from 'react';
import GameAchievementsList from '../../apps/game-achievements-list';
import type { GameAchievement } from '../../apps/game-achievements-model';
import { PeopleSection } from '../../components/profile-ui';
import Modal from '../../components/modal';
import { useAuth } from '../../context/AuthContext';

export default function ProfileAchievements({ achievements }: { achievements: readonly GameAchievement[] }) {
  const { lang } = useAuth();
  const [open, setOpen] = useState(false);
  const openAchievements = () => setOpen(true);
  const title = lang?.apps_achievements || 'Достижения';
  if (!achievements.length) return null;

  return (
    <>
      <PeopleSection borderClassName="border-x border-b rounded-b-3xl" title={title} opensDialog onOpen={openAchievements}>
        <GameAchievementsList achievements={achievements.slice(0, 6)} variant="profile-preview" onOpen={openAchievements} />
      </PeopleSection>
      <Modal isOpen={open} title={title} closeLabel={lang?.close || 'Закрыть'} onClose={() => setOpen(false)}>
        <GameAchievementsList achievements={achievements} variant="profile-list" />
      </Modal>
    </>
  );
}
