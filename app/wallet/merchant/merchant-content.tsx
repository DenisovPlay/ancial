'use client';

import Link from "@/app/components/app-link";
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AncialAPI, getApiMessage, type WalletMerchant, type WalletMerchantStats } from '../../lib/api-v2';
import { cache } from '../../lib/cache.ts';
import AppImage from '../../components/app-image';
import ErrorState from '../../components/error-state';
import Icon from '../../components/svg-icon';

export default function MerchantContent() {
  const router = useRouter();
  const { lang, isAuthenticated, isLoading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [merchants, setMerchants] = useState<WalletMerchant[]>([]);
  const [stats, setStats] = useState<WalletMerchantStats>({
    total_merchants: 0,
    total_payments: 0,
    total_earned: 0
  });

  const loadData = async (showLoading = false) => {
    if (showLoading && merchants.length === 0) setLoading(true);
    try {
      const res = await AncialAPI.getMerchants();
      const fetchedMerchants = res.merchants || [];
      const fetchedStats = res.stats || { total_merchants: 0, total_payments: 0, total_earned: 0 };
      setMerchants(fetchedMerchants);
      setStats(fetchedStats);
      setError(null);
      cache.set('wallet_merchants_cache', { merchants: fetchedMerchants, stats: fetchedStats }, { category: 'wallet', subcategory: 'merchants' });
    } catch (err) {
      if (merchants.length === 0) setError(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.error_loading_merchant_panel || 'Ошибка загрузки панели мерчанта'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push('/login?backurl=/wallet/merchant');
      return;
    }

    const parsed = cache.get<{ merchants?: WalletMerchant[]; stats?: Partial<WalletMerchantStats> }>('wallet_merchants_cache', { category: 'wallet', subcategory: 'merchants' });
    let hasCache = false;
    if (parsed && Array.isArray(parsed.merchants)) {
      // SWR-гидратация из кэша до ответа API — сеттлер здесь источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMerchants(parsed.merchants);
      if (parsed.stats) setStats((prev) => ({ ...prev, ...parsed.stats }));
      hasCache = true;
      setLoading(false);
    }

    loadData(!hasCache);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-загрузка: повторный запуск при пересоздании loadData недопустим
  }, [authLoading, isAuthenticated]);

  if (loading && merchants.length === 0) {
    return (
      <div className="flex flex-col w-full items-center justify-start min-h-screen pb-24 lg:pb-6 gap-3 bg-gradient-to-b from-lime-800/50 lg:from-black to-black via-black text-white">
        <div className="w-full max-w-screen-2xl h-14 flex items-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-[99]">
          <div className="h-8 w-40 bg-zinc-800/70 rounded-full animate-pulse" />
        </div>

        <div className="w-full max-w-screen-2xl px-3 lg:px-0 flex flex-col gap-3">
          <div className="h-8 w-36 bg-zinc-800/70 rounded-full animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-zinc-800/70 border border-zinc-600/30 rounded-3xl p-3 flex flex-col gap-3 animate-pulse">
                <div className="h-8 w-20 bg-zinc-700/60 rounded-full" />
                <div className="h-4 w-32 bg-zinc-700/60 rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <div className="w-full max-w-screen-2xl px-3 lg:px-0 flex flex-col gap-3">
          <div className="h-8 w-36 bg-zinc-800/70 rounded-full animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 w-full">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="flex flex-col gap-3 p-3 border border-zinc-600/30 bg-zinc-800/70 rounded-3xl animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="rounded-full h-14 w-14 bg-zinc-700/60 shrink-0" />
                  <div className="flex flex-col gap-3 flex-grow">
                    <div className="h-5 w-28 bg-zinc-700/60 rounded-full" />
                    <div className="h-3 w-16 bg-zinc-700/60 rounded-full" />
                  </div>
                  <div className="h-6 w-20 bg-zinc-700/60 rounded-full shrink-0" />
                </div>
                <div className="h-3 w-36 bg-zinc-700/60 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error && merchants.length === 0) {
    return (
      <ErrorState
        variant="page"
        title={error}
        onRetry={() => loadData(true)}
        actionHref="/wallet"
        actionLabel={lang?.back || 'Назад'}
      />
    );
  }

  return (
    <div className="flex flex-col w-full items-center justify-start min-h-screen pb-24 lg:pb-6 gap-3 bg-gradient-to-b from-lime-800/50 lg:from-black to-black via-black text-white">
      {/* Header */}
      <div className="w-full max-w-screen-2xl h-14 flex items-center gap-3 px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent z-[99]">
        <Link
          href="/wallet"
          className="w-fit text-2xl lg:text-3xl font-extralight hover:text-zinc-300 transition-[color,font-size,line-height,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-3 cursor-pointer"
        >
          <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
          <span>{lang?.merchant || 'Мерчант'}</span>
        </Link>
      </div>

      {/* Stats */}
      <div className="w-full max-w-screen-2xl px-3 lg:px-0 flex flex-col gap-3">
        <span className="text-2xl lg:text-3xl font-bold text-white">{lang?.statistics || 'Статистика'}</span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
          <div className="bg-zinc-800/70 border border-zinc-600/30 shadow rounded-3xl p-3 flex flex-col gap-3">
            <div className="text-2xl lg:text-3xl font-bold text-white">{stats.total_merchants}</div>
            <span className="text-zinc-400 text-sm">{lang?.total_merchants || 'Всего мерчантов'}</span>
          </div>
          <div className="bg-zinc-800/70 border border-zinc-600/30 shadow rounded-3xl p-3 flex flex-col gap-3">
            <div className="text-2xl lg:text-3xl font-bold text-white">{stats.total_payments}</div>
            <span className="text-zinc-400 text-sm">{lang?.total_payments || 'Всего платежей'}</span>
          </div>
          <div className="bg-zinc-800/70 border border-zinc-600/30 shadow rounded-3xl p-3 flex flex-col gap-3">
            <div className="text-2xl lg:text-3xl font-bold text-white">{stats.total_earned} ₽</div>
            <span className="text-zinc-400 text-sm">{lang?.available_for_withdrawal || 'Доступно для вывода'}</span>
          </div>
        </div>
      </div>

      {/* Merchants Grid */}
      <div className="w-full max-w-screen-2xl px-3 lg:px-0 flex flex-col gap-3">
        <span className="text-2xl lg:text-3xl font-bold text-white">{lang?.merchants_list || 'Мерчанты'}</span>

        {merchants.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 w-full">
            {merchants.map((merchant) => {
              const isActive = merchant.status === 1;
              const callbackStatus = merchant.c_url ? (lang?.callback_connected || 'Callback подключён') : '';

              return (
                <Link
                  key={merchant.id}
                  href={`/wallet/merchant/about?id=${merchant.id}`}
                  className="flex flex-col gap-3 justify-between w-full p-3 border border-zinc-600/30 bg-zinc-800/70 hover:bg-zinc-700/70 transition-[background-color,scale,transform] ease-[ease] duration-300 cursor-pointer active:scale-95 rounded-3xl text-left shadow-lg"
                >
                  <div className="flex items-center gap-3">
                    <AppImage
                      width={56}
                      height={56}
                      fallbackSrc="/img/placeholders/user.png"
                      src={merchant.img || '/img/placeholders/user.png'}
                      className="rounded-full h-14 w-14 object-cover shrink-0 border border-zinc-600/30"
                      alt={merchant.name}
                    />
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="text-base lg:text-lg font-bold text-white truncate">{merchant.name}</span>
                      <span className="text-zinc-400 text-xs truncate">ID: {merchant.id}</span>
                    </div>
                    <span
                      className={
                        isActive
                          ? 'border border-zinc-600/30 bg-green-500/25 text-green-500 px-3 py-1.5 text-xs rounded-full shrink-0'
                          : 'border border-zinc-600/30 bg-red-500/25 text-red-500 px-3 py-1.5 text-xs rounded-full shrink-0'
                      }
                    >
                      {isActive ? (lang?.active || 'Активен') : (lang?.inactive || 'Неактивен')}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-zinc-400">
                    {callbackStatus && (
                      <>
                        <span className="truncate">{callbackStatus}</span>
                        <div className="rounded-full h-1 w-1 bg-zinc-500 shrink-0" />
                      </>
                    )}
                    <span className="truncate">{merchant.payments_count} {lang?.payments_count || 'платежей'}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="w-full border border-zinc-600/30 bg-zinc-800/50 lg:bg-zinc-800/70 rounded-3xl p-6 flex flex-col gap-3 items-center justify-center text-center">
            <AppImage skeleton={false} src="/img/load-placeholders/nothingfound.webp" width={224} height={224} className="h-48 w-auto" alt="" />
            <span className="text-sm text-zinc-300 font-medium">
              {lang?.no_merchants_yet || 'У вас пока нет созданных мерчантов.'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
