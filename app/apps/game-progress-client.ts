import { AncialAPI } from '../lib/api-v2';
import { readGameAchievements, type GameAchievement } from './game-achievements-model';

export type GameProgress = { achievements: GameAchievement[]; publicAchievements: boolean };
const endpoint = '/apps/GameProgress.php';

async function requestGameProgress(options: RequestInit): Promise<GameProgress> {
  const data = await AncialAPI.request<{ achievements: unknown; public_achievements: unknown }>(endpoint, {
    ...options,
    cache: 'no-store',
  });
  if (typeof data?.public_achievements !== 'boolean') throw new Error('invalid_game_progress');
  return {
    achievements: readGameAchievements(data.achievements),
    publicAchievements: data.public_achievements,
  };
}

export function readGameProgress(signal: AbortSignal) {
  return requestGameProgress({ signal });
}
