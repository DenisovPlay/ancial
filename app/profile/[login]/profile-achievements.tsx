'use client';

import { useState } from 'react';
import GameAchievementsList from '../../apps/game-achievements-list';
import type { GameAchievement } from '../../apps/game-achievements-model';
import Icon from '../../components/svg-icon';
import Modal from '../../components/modal';
import { useAuth } from '../../context/AuthContext';

export default function ProfileAchievements({ achievements }: { achievements: readonly GameAchievement[] }) {
  const { lang } = useAuth();
  const [open, setOpen] = useState(false);
  const title = lang?.apps_achievements || 'Достижения';
  return (
    <section aria-label={title} className="min-w-0 border-x border-b border-zinc-600/30 bg-zinc-900 p-3 md:rounded-3xl md:border md:shadow rounded-b-3xl">
      <button type="button" aria-haspopup="dialog" className="flex w-full cursor-pointer items-center justify-between gap-3 px-3 text-left text-lg font-thin text-zinc-300 duration-300 hover:text-zinc-100" onClick={() => setOpen(true)}>
        {title}
        <Icon name="IC-chevron-right" className="h-5 w-5 shrink-0 fill-current" />
      </button>
      <div className="mt-3"><GameAchievementsList achievements={achievements.slice(0, 3)} /></div>
      <Modal isOpen={open} title={title} closeLabel={lang?.close || 'Закрыть'} onClose={() => setOpen(false)}>
        <GameAchievementsList achievements={achievements} />
      </Modal>
    </section>
  );
}
