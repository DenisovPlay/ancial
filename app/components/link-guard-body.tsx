'use client';

import { useEffect, useState } from 'react';

import { useAuth } from '../context/AuthContext';
import { AncialAPI, getApiMessage, type LinkGuardAnalysis } from '../lib/api-v2';
import Icon from './svg-icon';
import BrandLoader from '../components/brand-loader';

const LINK_GUARD_CACHE_KEY = 'zypo:link_guard_cache';
const LINK_GUARD_CACHE_TTL_MS = 30 * 60 * 1000;
const LINK_GUARD_CACHE_MAX = 60;

type LinkGuardCacheEntry = { data: LinkGuardAnalysis; expiresAt: number };
const memoryCache = new Map<string, LinkGuardCacheEntry>();

function getCachedLinkGuard(rawLink: string): LinkGuardAnalysis | null {
  const key = rawLink.trim();
  if (!key) return null;
  const now = Date.now();

  const mem = memoryCache.get(key);
  if (mem) {
    if (mem.expiresAt > now) return mem.data;
    memoryCache.delete(key);
  }

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(LINK_GUARD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, LinkGuardCacheEntry>;
    const entry = parsed?.[key];
    if (!entry || typeof entry.expiresAt !== 'number' || entry.expiresAt <= now) return null;
    memoryCache.set(key, entry);
    return entry.data;
  } catch {
    return null;
  }
}

function setCachedLinkGuard(rawLink: string, data: LinkGuardAnalysis): void {
  const key = rawLink.trim();
  if (!key) return;
  const now = Date.now();
  const entry: LinkGuardCacheEntry = { data, expiresAt: now + LINK_GUARD_CACHE_TTL_MS };

  memoryCache.delete(key);
  memoryCache.set(key, entry);
  if (memoryCache.size > LINK_GUARD_CACHE_MAX) {
    const oldest = memoryCache.keys().next().value;
    if (oldest !== undefined) memoryCache.delete(oldest);
  }

  if (typeof window === 'undefined') return;
  try {
    const raw = window.sessionStorage.getItem(LINK_GUARD_CACHE_KEY);
    const parsed: Record<string, LinkGuardCacheEntry> = raw ? (JSON.parse(raw) as Record<string, LinkGuardCacheEntry>) : {};
    const freshEntries = Object.entries(parsed).filter(([, item]) => item && item.expiresAt > now);
    const next: Record<string, LinkGuardCacheEntry> = Object.fromEntries(freshEntries.slice(-(LINK_GUARD_CACHE_MAX - 1)));
    next[key] = entry;
    window.sessionStorage.setItem(LINK_GUARD_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

interface LinkGuardBodyProps {
  rawLink: string;
  onCancel: () => void;
  /** Вызывается при переходе (модалка закрывается). */
  onProceed?: () => void;
  /** Открывать сайт в новой вкладке (в модалке); на отдельной странице — в этой же. */
  proceedInNewTab?: boolean;
  /** @deprecated Больше не используется — оставлено для совместимости пропов. */
  overlapHeader?: boolean;
}

/** Проверка безопасности внешней ссылки: используется и на странице /redirect, и в модальном окне. */
export default function LinkGuardBody({ rawLink, onCancel, onProceed, proceedInNewTab = false }: LinkGuardBodyProps) {
  const { lang } = useAuth();
  const initialCached = rawLink ? getCachedLinkGuard(rawLink) : null;
  const [loading, setLoading] = useState(!initialCached && Boolean(rawLink));
  const [analysis, setAnalysis] = useState<LinkGuardAnalysis | null>(initialCached);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    if (!rawLink) {
      // Нет ссылки — терминальное состояние, снимаем лоадер сразу.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
      return;
    }

    const cached = getCachedLinkGuard(rawLink);
    if (cached) {
      setAnalysis(cached);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    AncialAPI.checkLinkGuard(rawLink)
      .then((data) => {
        setCachedLinkGuard(rawLink, data);
        if (isMounted) {
          setAnalysis(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          console.error('LinkGuard check failed:', err);
          setError(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.failed_to_check_link || 'Не удалось проверить ссылку'));
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [rawLink, lang]);

  const canRedirect = analysis ? !analysis.wrongDomain && !analysis.blockRecommended : false;
  const targetUrl = analysis?.finalUrl || analysis?.normalizedUrl || rawLink;

  const level = analysis?.level || 'safe';

  let riskTitle = lang?.redirect_safe_title || 'Риск низкий';
  let riskLead = lang?.redirect_safe_lead || 'Угроз не найдено.';
  let cardTone = 'border-zinc-600/30 bg-zinc-800/50';
  let iconTone = 'bg-emerald-500/15 text-emerald-400';
  let titleTone = 'text-white';
  let leadTone = 'text-zinc-400';
  let iconName = 'IC-check';

  if (level === 'danger') {
    riskTitle = lang?.redirect_danger_title || 'Высокий риск';
    riskLead = lang?.redirect_danger_lead || 'Сайт выглядит опасным. Переход заблокирован.';
    cardTone = 'border-red-500/30 bg-red-500/10';
    iconTone = 'bg-red-500/15 text-red-400';
    titleTone = 'text-red-300';
    leadTone = 'text-red-200/80';
    iconName = 'IC-warning';
  } else if (level === 'warning') {
    riskTitle = lang?.redirect_warning_title || 'Подозрительный риск';
    riskLead = lang?.redirect_warning_lead || 'Есть риск-маркеры. Переход возможен, но крайне не рекомендуется.';
    cardTone = 'border-amber-500/30 bg-amber-500/10';
    iconTone = 'bg-amber-500/15 text-amber-400';
    titleTone = 'text-amber-300';
    leadTone = 'text-amber-200/80';
    iconName = 'IC-warning';
  }


  return (
    <>
      {/* Target link */}
      <div className="break-all text-sm font-medium text-zinc-200 lg:text-base">
        {rawLink ? safeDecode(rawLink) : (lang?.not_found || 'Не указана')}
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center py-6">
          <BrandLoader size="sm" />
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="flex flex-col gap-3 rounded-3xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-300">
          <div className="text-base font-bold">Ошибка проверки</div>
          <div className="text-xs text-amber-200/80">{error}</div>
        </div>
      )}

      {/* Analysis Result Card */}
      {!loading && analysis && (
        <div className={`flex flex-col gap-3 rounded-3xl border ${cardTone} p-3`}>
          <div className="flex items-center gap-3">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-600/30 ${iconTone}`}>
              <Icon name={iconName} className="h-5 w-5 fill-current" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-center justify-between gap-3">
                <span className={`text-base font-semibold ${titleTone}`}>
                  {riskTitle}
                </span>
                {analysis.redirectHops > 0 && (
                  <span className="shrink-0 rounded-full border border-zinc-600/30 bg-zinc-900/70 px-2.5 py-0.5 text-xs text-zinc-400">
                    Редиректов: {analysis.redirectHops}
                  </span>
                )}
              </div>
              <p className={`text-xs leading-relaxed ${leadTone}`}>{riskLead}</p>
            </div>
          </div>

          {analysis.finalUrl && analysis.finalUrl !== analysis.normalizedUrl && (
            <div className="break-all text-xs text-zinc-400">
              <span className="font-medium text-zinc-300">Финальный URL: </span>
              {analysis.finalUrl}
            </div>
          )}

          {/* Reasons List (только при warning / danger) */}
          {level !== 'safe' && analysis.reasons && analysis.reasons.length > 0 && (
            <ul className="flex flex-col gap-3">
              {analysis.reasons.map((reason, idx) => (
                <li
                  key={idx}
                  className="rounded-3xl border border-zinc-600/30 bg-zinc-950/60 px-3 py-2 text-xs text-zinc-200"
                >
                  {reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Action Buttons */}
      {!loading && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer flex h-12 items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-900 text-sm font-bold text-white transition-all duration-300 hover:bg-zinc-800 active:scale-95"
          >
            {lang?.redirect_go_back || 'Назад'}
          </button>

          {canRedirect && targetUrl ? (
            <a
              href={targetUrl}
              {...(proceedInNewTab ? { onClick: onProceed, rel: 'noopener noreferrer', target: '_blank' } : {})}
              className="cursor-pointer flex h-12 items-center justify-center rounded-full bg-purple-600 text-sm font-bold text-white shadow-lg transition-all duration-300 hover:bg-purple-500 active:scale-95"
            >
              {lang?.redirect_proceed || 'Перейти на сайт'}
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="cursor-not-allowed flex h-12 items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-950 text-sm font-bold text-zinc-600"
            >
              {lang?.redirect_blocked || 'Заблокировано'}
            </button>
          )}
        </div>
      )}

      {/* Disclaimer Footer */}
      <p className="px-2 text-center text-xs leading-relaxed text-zinc-500">
        {lang?.redirect_disclaimer ||
          'Zypo не несёт ответственности за содержимое сторонних ресурсов. Будьте осторожны при вводе паролей и персональных данных.'}
      </p>
    </>
  );
}
