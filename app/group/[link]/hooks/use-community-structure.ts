'use client';

import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import { useAuth } from '../../../context/AuthContext';
import { AncialAPI } from '../../../lib/api-v2';
import { cache } from '../../../lib/cache.ts';
import { globalWS } from '../../../lib/global-ws';
import {
  COMMUNITY_INVALIDATION_DELAY_MS,
  communityEventMatches,
  communityStructureCacheKey,
  validateCachedCommunityStructure,
  type CommunityStructure,
} from '../lib/community-types';

const COMMUNITY_EVENTS = [
  'community:structure_changed',
  'community:permissions_changed',
  'community:role_changed',
  'community:member_roles_changed',
  'community:member_restricted',
  'community:link_request_changed',
];

const CACHE_SCOPE = { category: 'groups', subcategory: 'profile' } as const;

type StructureEntry = {
  cacheKey: string;
  structure: CommunityStructure | null;
  failed: boolean;
};

function readStructureEntry(cacheKey: string, communityId: number): StructureEntry {
  return {
    cacheKey,
    structure: communityId > 0
      ? validateCachedCommunityStructure(cache.get<unknown>(cacheKey, CACHE_SCOPE), communityId)
      : null,
    failed: false,
  };
}

export function useCommunityStructure(communityId: number) {
  const { isAuthenticated, user } = useAuth();
  const viewerId = isAuthenticated ? (user?.id || 'authenticated') : null;
  const cacheKey = communityStructureCacheKey(communityId, viewerId);
  const [entry, setEntry] = useState(() => readStructureEntry(cacheKey, communityId));
  const current = entry.cacheKey === cacheKey ? entry : null;
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  const refreshStructure = useCallback(async () => {
    if (communityId <= 0) return;
    const requestId = ++requestIdRef.current;
    setEntry((previous) => previous.cacheKey === cacheKey
      ? (previous.failed ? { ...previous, failed: false } : previous)
      : { cacheKey, structure: null, failed: false });
    try {
      const next = await AncialAPI.communityStructure(communityId);
      if (requestId !== requestIdRef.current) return;
      const validated = validateCachedCommunityStructure(next, communityId);
      if (!validated) throw new Error('Invalid community structure response');
      cache.set(cacheKey, validated, CACHE_SCOPE);
      setEntry({ cacheKey, structure: validated, failed: false });
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      console.error('Community channels loading failed', error);
      setEntry((previous) => previous.cacheKey === cacheKey && !previous.structure
        ? { ...previous, failed: true }
        : previous);
    }
  }, [cacheKey, communityId]);
  const refresh = useEffectEvent(() => void refreshStructure());

  useEffect(() => {
    if (communityId <= 0) return;
    const timer = setTimeout(() => {
      const cached = readStructureEntry(cacheKey, communityId);
      setEntry((previous) => previous.cacheKey === cacheKey ? previous : cached);
      refresh();
    }, 0);
    return () => {
      clearTimeout(timer);
      requestIdRef.current += 1;
    };
  }, [cacheKey, communityId]);

  useEffect(() => {
    if (communityId <= 0) return;
    const invalidate = (raw?: unknown) => {
      if (!communityEventMatches(raw, communityId)) return;
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(refresh, COMMUNITY_INVALIDATION_DELAY_MS);
    };
    COMMUNITY_EVENTS.forEach((event) => globalWS.addDialogListener(event, invalidate));
    return () => {
      COMMUNITY_EVENTS.forEach((event) => globalWS.removeDialogListener(event, invalidate));
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [communityId]);

  return { failed: current?.failed ?? false, refreshStructure, structure: current?.structure ?? null };
}
