import type { AuthService } from './api-v2';

export function connectedServiceKey(service: Pick<AuthService, 'client_id' | 'service_type'>): string {
  return `${service.service_type ?? 'oauth'}:${service.client_id}`;
}

/** Service metadata is not trusted as a navigation target. */
export function connectedServiceUrl(raw?: string | null): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

export function connectedServiceScopes(raw: string): string[] {
  return [...new Set(raw.split(/\s+/).filter(Boolean))];
}
