import { AncialAPI, type GameAccessScope } from '../lib/api-v2';
import type { AppCategorySlug } from '../apps/app-categories';

export type CreatorGameSubmission = {
  id: number;
  app_id: number | null;
  title: string;
  description: string;
  genre: AppCategorySlug;
  launch_url: string;
  cover_media_id: number;
  cover: string;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string;
  created_at: string;
};

type CreatorGamesList = { submissions: CreatorGameSubmission[] };
type Submission = {
  app_id: number | null;
  title: string;
  description: string;
  genre: AppCategorySlug;
  launch_url: string;
  cover_media_id: number;
};

export interface PublishedGameBridge {
  origin: string;
  scopes: GameAccessScope[];
}

export interface PublishedGameData {
  id: number;
  name: string;
  launch_url: string;
  bridge?: PublishedGameBridge | null;
}

export const creatorGamesApi = {
  list: () => AncialAPI.request<CreatorGamesList>(
    '/apps/CreatorGames.php',
    { cache: 'no-store' },
  ),
  change: (action: { action: 'submit' } & Submission) => AncialAPI.request<unknown>('/apps/CreatorGames.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(action),
  }),
  play: (id: number) => AncialAPI.request<PublishedGameData>(
    `/apps/GetPublishedGame.php?id=${id}`, { cache: 'no-store' },
  ),
};
