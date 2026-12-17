import { listCreatorTracks } from '../pulse/create/creator-track-page';
import { creatorGamesApi, type CreatorGameSubmission } from './creator-games-api';
import { developerOAuthApi } from './oauth/oauth-api';

const previewSize = 5;
type RecentTrack = { id: string | number; name: string; artist: string; img?: string; status: string | number };
type Project = {
  key: string;
  type: 'game' | 'track' | 'client';
  title: string;
  subtitle?: string;
  image?: string;
  href: string;
  status: CreatorGameSubmission['status'] | 'active' | 'public' | 'hidden';
  createdAt?: string;
};

async function recentGames(): Promise<Project[]> {
  const { submissions } = await creatorGamesApi.list();
  return submissions.slice(0, previewSize).map(game => ({
    type: 'game', key: `game:${game.id}`, title: game.title, image: game.cover, status: game.status,
    href: `/creators/games#creator-game-${game.id}`, createdAt: game.created_at,
  }));
}

async function recentTracks(): Promise<Project[]> {
  const { tracks } = await listCreatorTracks<RecentTrack>({ limit: previewSize });
  return tracks.slice(0, previewSize).map(track => ({
    type: 'track', key: `track:${track.id}`, title: track.name, subtitle: track.artist, image: track.img,
    status: Number(track.status) === 1 ? 'public' : 'hidden',
    href: `/pulse/create/edit-track?id=${encodeURIComponent(track.id)}`,
  }));
}

async function recentClients(signal: AbortSignal): Promise<Project[]> {
  const { clients } = await developerOAuthApi.list(signal);
  return clients.slice(0, previewSize).map(client => ({
    type: 'client', key: `client:${client.client_id}`, title: client.name, subtitle: client.site_url, status: 'active',
    href: `/creators/oauth#creator-client-${encodeURIComponent(client.client_id)}`, createdAt: client.created_at,
  }));
}

export async function listCreatorProjects(signal: AbortSignal, scope: 'all' | 'games' = 'all') {
  const sources = scope === 'games' ? [recentGames()] : [recentGames(), recentTracks(), recentClients(signal)];
  const results = await Promise.allSettled(sources);
  const failed = results.some(result => result.status === 'rejected');
  const projects = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);

  // The track cursor supplies newest IDs first, but no timestamp. Preserve that order
  // and alternate undated entries with the dated sources, never comparing unrelated IDs.
  const dated: { item: Project; time: number }[] = [];
  const undated: Project[] = [];
  for (const item of projects) {
    const time = item.createdAt ? Date.parse(item.createdAt.replace(' ', 'T')) : NaN;
    if (Number.isFinite(time)) dated.push({ item, time });
    else undated.push(item);
  }
  dated.sort((a, b) => b.time - a.time);
  const items: Project[] = [];
  for (let i = 0; i < Math.max(dated.length, undated.length); i++) {
    if (dated[i]) items.push(dated[i].item);
    if (undated[i]) items.push(undated[i]);
  }
  return { items, failed };
}
