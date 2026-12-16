import { parseGameDetailsId } from './game-details-route.ts';
import { safeGamePreviewCover } from './game-preview-model.ts';

export type GameAchievement = {
  appId: number;
  gameTitle: string;
  gameCover: string | null;
  key: string;
  title: string;
  description: string;
};

function trimText(value: unknown, limit: number) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

/** Project only display fields from the API; do not keep saves or grant identifiers in profile state. */
export function readGameAchievements(value: unknown): GameAchievement[] {
  if (!Array.isArray(value)) return [];
  const achievements: GameAchievement[] = [];
  const seen = new Set<string>();
  for (const raw of value.slice(0, 100)) {
    if (!raw || typeof raw !== 'object') continue;
    const source = raw as Record<string, unknown>;
    const id = typeof source.app_id === 'number' || typeof source.app_id === 'string' ? parseGameDetailsId(source.app_id) : null;
    const gameTitle = trimText(source.game_title, 160);
    const key = trimText(source.key, 80);
    const title = trimText(source.title, 160);
    if (id === null || !gameTitle || !key || !title || seen.has(`${id}:${key}`)) continue;
    seen.add(`${id}:${key}`);
    achievements.push({
      appId: id,
      gameTitle,
      gameCover: safeGamePreviewCover(typeof source.game_cover === 'string' ? source.game_cover : null),
      key,
      title,
      description: trimText(source.description, 512),
    });
  }
  return achievements;
}
