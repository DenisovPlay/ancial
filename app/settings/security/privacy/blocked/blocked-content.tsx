'use client';

import Link from "@/app/components/app-link";
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';

import { useAuth } from '../../../../context/AuthContext';
import AppImage from '../../../../components/app-image';
import Icon from '../../../../components/svg-icon';
import { LiquidSegmented } from '../../../../components/liquid-segmented';
import { SkeletonSettings } from '../../../../components/skeletons';
import { cache } from '../../../../lib/cache.ts';
import { AncialAPI } from '../../../../lib/api-v2';
import { useUserBlockAction, type BlockKind } from '../../../../lib/user-blocks';

interface BlockedUser {
  id: number;
  username: string;
  fname: string;
  lname: string;
  img: string;
  kind: BlockKind;
  created_at: number;
}

export default function BlockedUsersContent() {
  const router = useRouter();
  const { isAuthenticated, isLoading, lang } = useAuth();
  const blockUser = useUserBlockAction();
  // Из кэша — сразу, без скелетона; свежий список приходит фоном.
  const [items, setItems] = useState<BlockedUser[] | null>(() => cache.get<BlockedUser[]>('blocks', { category: 'profile', subcategory: 'blocks' }) ?? null);
  const [tab, setTab] = useState<BlockKind>('block');
  const [busyId, setBusyId] = useState<number | null>(null);


  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login?backurl=/settings/security/privacy/blocked');
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let cancelled = false;
    AncialAPI.getUserBlocks<{ items?: BlockedUser[] }>()
      .then((data) => {
        if (cancelled) return;
        const list = data?.items ?? [];
        cache.set('blocks', list, { category: 'profile', subcategory: 'blocks' });
        setItems(list);
      })
      .catch(() => {
        // Сеть недоступна — оставляем то, что было в кэше.
        if (!cancelled) setItems((current) => current ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const remove = async (person: BlockedUser) => {
    setBusyId(person.id);
    if (await blockUser('remove', person.id)) {
      setItems((current) => {
        const next = (current ?? []).filter((item) => item.id !== person.id);
        cache.set('blocks', next, { category: 'profile', subcategory: 'blocks' });
        return next;
      });
    }
    setBusyId(null);
  };

  const visible = (items ?? []).filter((item) => item.kind === tab);
  const counts = {
    block: (items ?? []).filter((item) => item.kind === 'block').length,
    ignore: (items ?? []).filter((item) => item.kind === 'ignore').length,
  };

  return (
    <div className="flex flex-col gap-3 items-center w-full text-white">
      <div className="w-full flex items-center justify-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-40">
        <div className="w-full max-w-3xl flex items-center gap-3">
          <Link
            href="/settings/security/privacy"
            className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
            {lang?.blocked_users_title || 'Чёрный список'}
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-3 w-full max-w-3xl px-3 lg:px-0">
        <LiquidSegmented
          value={tab}
          onChange={setTab}
          fullWidth
          ariaLabel={lang?.blocked_users_title || 'Чёрный список'}
          options={(['block', 'ignore'] as BlockKind[]).map((kind) => ({
            value: kind,
            label: (
              <span className="flex min-w-0 max-w-full items-center justify-center gap-1.5 px-2 text-[13px] font-medium sm:gap-2 sm:px-3 sm:text-sm">
                <Icon name={kind === 'block' ? 'IC-block' : 'IC-eye-off'} className="h-4 w-4 shrink-0 fill-current sm:h-5 sm:w-5" />
                <span className="truncate">
                  {kind === 'block' ? (lang?.blocked_tab || 'Заблокированные') : (lang?.ignored_tab || 'Игнорируемые')}
                </span>
                {counts[kind] > 0 ? <span className="shrink-0 text-xs opacity-60 sm:text-sm">{counts[kind]}</span> : null}
              </span>
            ),
          }))}
        />


        {items === null ? (
          <SkeletonSettings />
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-6 text-center text-zinc-400">
            <AppImage skeleton={false} width={144} height={144} src="/img/zippy/zippy-blocked.webp" alt="" className="size-36 object-contain" />
            {tab === 'block' ? (lang?.blocked_empty || 'Чёрный список пуст') : (lang?.ignored_empty || 'Вы никого не игнорируете')}
          </div>
        ) : (
          <div className="flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900">
            <AnimatePresence initial={false}>
              {visible.map((person) => (
                <m.div
                  key={person.id}
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25 }}
                  className="border-b border-zinc-600/30 last:border-b-0"
                >
                  <div className="flex items-center gap-3 p-3">
                    <Link href={`/profile/${encodeURIComponent(person.username)}`} className="flex min-w-0 flex-grow items-center gap-3 transition-transform ease-[ease] duration-300 active:scale-[0.98]">
                      <AppImage
                        width={48}
                        height={48}
                        src={person.img || '/img/placeholders/user.png'}
                        fallbackSrc="/img/placeholders/user.png"
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-full object-cover"
                      />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium text-zinc-100">{`${person.fname} ${person.lname}`.trim() || person.username}</span>
                        <span className="truncate text-sm text-zinc-500">@{person.username}</span>
                      </span>
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === person.id}
                      onClick={() => void remove(person)}
                      className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-600/30 bg-zinc-700 px-3 py-1.5 text-sm transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/70 active:scale-95 disabled:opacity-60"
                    >
                      {busyId === person.id ? <Icon name="IC-loader" className="h-4 w-4 animate-spin fill-white" /> : null}
                      {tab === 'block' ? (lang?.unblock_user || 'Разблокировать') : (lang?.unignore_user || 'Не игнорировать')}
                    </button>
                  </div>
                </m.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <div className="lg:hidden">
        <br />
        <br />
        <br />
      </div>
    </div>
  );
}
