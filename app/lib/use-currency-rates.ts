'use client';

import { useEffect, useState } from 'react';
import {
  readCachedCurrency,
  readCurrencyBackup,
  writeCachedCurrency,
  writeCurrencyBackup,
  type HomeCurrencyCacheData,
} from './home-info-cache';
import { safeFetchJson } from './safe-fetch-json';

interface CurrencyApiResponse {
  success: boolean;
  data: HomeCurrencyCacheData | null;
}

/**
 * Возвращает актуальные курсы USD/EUR из кэша главной или подгружает их в фоне,
 * если пользователь открыл поиск напрямую.
 */
export function useCurrencyRates(): HomeCurrencyCacheData | null {
  const [currencies, setCurrencies] = useState<HomeCurrencyCacheData | null>(() => {
    if (typeof window === 'undefined') return null;
    return readCachedCurrency() ?? readCurrencyBackup();
  });

  useEffect(() => {
    const fresh = readCachedCurrency();
    if (fresh) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCurrencies(fresh);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    let cancelled = false;
    void (async () => {
      try {
        const res = await safeFetchJson<CurrencyApiResponse>('/api/V2/info/GetCurrency.php');
        if (!cancelled && res?.success && res.data) {
          const next = { usd: res.data.usd, eur: res.data.eur };
          setCurrencies(next);
          writeCachedCurrency(next);
          writeCurrencyBackup(next);
        }
      } catch {
        // Ошибку сети игнорируем — останется кэш/бэкап, если он был
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return currencies;
}
