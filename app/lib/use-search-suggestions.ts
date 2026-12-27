'use client';

import { useEffect, useRef, useState } from 'react';

type GoogleSuggestionsPayload = [string, string[]];
type JsonpWindow = Window & typeof globalThis & Record<string, unknown>;

let nextRequestId = 0;

/** Запросы, под которые подсказки не показываем (и просим быть добрее). */
const DISALLOWED = ['русня', 'хохлы', 'укропы', 'топчу ру', 'чурки', 'хачи', 'москал'];

/**
 * Подсказки Google к строке поиска (JSONP — у `suggestqueries.google.com` нет CORS). Первой идёт сама строка,
 * дальше до трёх подсказок. `skipNext()` — следующая смена строки сделана стрелками по списку: подсказки не обновляем.
 */
export function useSearchSuggestions(value: string, hl: string, onBlocked?: () => void) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const skipRef = useRef(false);
  const blockedRef = useRef(onBlocked);
  useEffect(() => {
    blockedRef.current = onBlocked;
  });

  useEffect(() => {
    const trimmed = value.trim();
    if (trimmed === '') {
      // Пустой запрос — терминальное состояние: подсказки сброшены.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSuggestions([]);
      return undefined;
    }
    if (skipRef.current) {
      skipRef.current = false;
      return undefined;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      const lower = trimmed.toLowerCase();
      if (DISALLOWED.some((term) => lower.includes(term))) {
        setSuggestions([]);
        blockedRef.current?.();
        return;
      }

      const callbackName = `searchHelp_${++nextRequestId}`;
      (window as JsonpWindow)[callbackName] = (data: unknown) => {
        if (active && Array.isArray(data) && Array.isArray(data[1])) {
          const [, payload] = data as GoogleSuggestionsPayload;
          const rest = payload.filter((item) => typeof item === 'string' && item.toLowerCase() !== lower).slice(0, 3);
          setSuggestions([trimmed, ...rest]);
        }
      };
      const script = document.createElement('script');
      // Удаление тега не отменяет уже загруженный JSONP в WebKit. При переходе
      // в выдачу игнорируем ответ, а callback убираем только после исполнения.
      script.onload = script.onerror = () => {
        script.remove();
        delete (window as JsonpWindow)[callbackName];
      };
      script.src = `https://suggestqueries.google.com/complete/search?client=chrome&hl=${encodeURIComponent(hl)}&q=${encodeURIComponent(trimmed)}&callback=${callbackName}`;
      document.head.appendChild(script);
    }, 150);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [hl, value]);

  return { suggestions, skipNext: () => { skipRef.current = true; } };
}
