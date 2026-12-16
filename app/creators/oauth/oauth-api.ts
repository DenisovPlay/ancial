import { AncialAPI } from '../../lib/api-v2';

export type DeveloperOAuthClient = {
  client_id: string;
  name: string;
  site_url: string;
  redirect_uris: string[];
  created_at: string;
};

type ClientFields = Pick<DeveloperOAuthClient, 'name' | 'site_url' | 'redirect_uris'>;
export type DeveloperOAuthAction = ({ action: 'create' } & ClientFields)
  | ({ action: 'update'; client_id: string } & ClientFields)
  | { action: 'disable'; client_id: string };

export const developerOAuthApi = {
  list: (signal?: AbortSignal) => AncialAPI.request<{ clients: DeveloperOAuthClient[]; csrf: string }>(
    '/auth/DeveloperClients.php', { signal, cache: 'no-store' },
  ),
  change: (csrf: string, action: DeveloperOAuthAction) => AncialAPI.request<{clients: DeveloperOAuthClient[]; client_id?: string}>(
    '/auth/DeveloperClients.php',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...action, csrf }), cache: 'no-store' },
  ),
};
