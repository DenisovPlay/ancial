import { AncialAPI } from '../../lib/api-v2';
import { cache } from '../../lib/cache';

type Profile = { id: number; name: string; description: string; logo: string | null; cover: string | null };
type PublicPage = Profile & {
  community: string | null;
  games: { id: number; name: string; cover: string }[];
};
export type EditorProfile = Profile & { community_id: number | null; live: boolean };
type Save = Pick<EditorProfile, 'name' | 'description' | 'community_id'> & {
  logo_media_id?: number | null;
  cover_media_id?: number | null;
};

const endpoint = '/apps/Developer.php';
const options = { category: 'apps', subcategory: 'info', ttl: 60_000 } as const;

export const developerApi = {
  cached: (id: number) => cache.get<PublicPage>(`developer:${id}`, options),
  async read(id: number) {
    const key = `developer:${id}`;
    try {
      const data = await AncialAPI.request<PublicPage>(`${endpoint}?id=${id}`, { cache: 'no-store' });
      cache.set(key, data, options);
      return data;
    } catch (error) {
      cache.remove(key, options);
      throw error;
    }
  },
  mine: () => AncialAPI.request<{ profile: EditorProfile | null }>(endpoint, { cache: 'no-store' }),
  async save(input: Save) {
    const { profile } = await AncialAPI.request<{ profile: EditorProfile }>(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
    });
    cache.remove(`developer:${profile.id}`, options);
    return profile;
  },
};
