'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { AncialAPI } from '../../lib/api-v2';
import AppImage from '../../components/app-image';
import ErrorState from '../../components/error-state';

type SearchItem = { id: number; text: string; date: string };
type SearchPage = { items: SearchItem[]; next_before_id: number; has_more: boolean };

const MAX_SCAN_BATCHES = 5;

function SearchMatch({ text, query }: { text: string; query: string }) {
  const lowerText = text.toLocaleLowerCase();
  const lowerQuery = query.toLocaleLowerCase();
  if (!lowerQuery) return <>{text}</>;

  const parts: Array<{ value: string; match: boolean }> = [];
  let start = 0;
  while (start < text.length) {
    const idx = lowerText.indexOf(lowerQuery, start);
    if (idx < 0) {
      parts.push({ value: text.slice(start), match: false });
      break;
    }
    if (idx > start) {
      parts.push({ value: text.slice(start, idx), match: false });
    }
    parts.push({ value: text.slice(idx, idx + query.length), match: true });
    start = idx + query.length;
  }

  return (
    <>
      {parts.map((part, i) =>
        part.match ? (
          <mark key={i} className="rounded-full bg-purple-500/40 px-1 text-white">
            {part.value}
          </mark>
        ) : (
          <Fragment key={i}>{part.value}</Fragment>
        ),
      )}
    </>
  );
}

type DialogSearchProps = { dialogId: number; onSelect: (id: number) => void };

export default function DialogSearch(props: DialogSearchProps) {
  return <DialogSearchResults key={props.dialogId} {...props} />;
}

function DialogSearchResults({ dialogId, onSelect }: DialogSearchProps) {
  const { lang } = useAuth();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState<SearchPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const [pageQuery, setPageQuery] = useState('');

  useEffect(() => {
    const text = query.trim();
    if (!text) return;
    const requestGeneration = generation.current;
    const isCurrent = () => requestGeneration === generation.current;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setFailed(false);
      setPage(null);
      try {
        let before = 0;
        let result: SearchPage;
        let batches = 0;
        do {
          result = await AncialAPI.searchDialog<SearchPage>(dialogId, text, before);
          if (!isCurrent()) return;
          before = result.next_before_id;
          batches += 1;
        } while (!result.items.length && result.has_more && before > 0 && batches < MAX_SCAN_BATCHES);
        if (isCurrent()) setPage(result);
      } catch (error) {
        if (isCurrent()) {
          console.error('Failed to search messages', error);
          setFailed(true);
        }
      } finally {
        if (isCurrent()) setLoading(false);
      }
    }, 300);
    return () => { generation.current += 1; window.clearTimeout(timer); };
  }, [dialogId, query, attempt]);

  const loadMore = async () => {
    if (!page?.has_more || loading) return;
    const requestGeneration = generation.current;
    const text = query.trim();
    setLoading(true);
    try {
      let before = page.next_before_id;
      let result: SearchPage;
      let batches = 0;
      do {
        result = await AncialAPI.searchDialog<SearchPage>(dialogId, text, before);
        if (requestGeneration !== generation.current) return;
        before = result.next_before_id;
        batches += 1;
      } while (!result.items.length && result.has_more && before > 0 && batches < MAX_SCAN_BATCHES);
      setPage((previous) => previous ? { ...result, items: [...previous.items, ...result.items] } : result);
    } catch (error) {
      console.error('Failed to load search results', error);
      if (requestGeneration === generation.current) setFailed(true);
    } finally {
      if (requestGeneration === generation.current) setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <input
        value={query}
        onChange={(event) => {
          generation.current += 1;
          setQuery(event.target.value);
          setPageQuery(event.target.value.trim());
          setPage(null);
          setLoading(false);
          setFailed(false);
        }}
        placeholder={lang?.chat_search_placeholder || 'Введите текст сообщения'}
        aria-label={lang?.chat_search_messages || 'Поиск по сообщениям'}
        className="glass-input h-12 w-full rounded-full border border-zinc-600/30 px-3 text-white outline-none"
      />
      {loading && !page ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="glass-panel flex animate-pulse flex-col gap-3 rounded-3xl border border-zinc-600/30 p-3">
              <div className="h-3 w-24 rounded-full bg-zinc-800" />
              <div className="h-4 w-4/5 rounded-full bg-zinc-800" />
              <div className="h-4 w-3/5 rounded-full bg-zinc-800" />
            </div>
          ))}
        </div>
      ) : null}
      {!query.trim() ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center select-none">
          <AppImage skeleton={false} width={180} height={140} src="/img/load-placeholders/chat-search-empty.svg" alt="" className="h-auto w-44 shrink-0 object-contain" />
          <p className="max-w-xs text-sm text-zinc-400">{lang?.chat_search_placeholder || 'Введите текст сообщения'}</p>
        </div>
      ) : null}
      {query.trim() && failed ? <ErrorState variant="inline" onRetry={() => setAttempt((value) => value + 1)} /> : null}
      {query.trim() && pageQuery === query.trim() && page ? (
        <div className="flex flex-col gap-3">
          {page.items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className="glass-panel flex cursor-pointer flex-col gap-3 rounded-3xl border border-zinc-600/30 p-3 text-left transition-[backdrop-filter,background-color,scale,transform] ease-[ease] duration-300 active:scale-95"
            >
              <span className="text-xs text-zinc-400">{item.date}</span>
              <span className="line-clamp-3 break-words text-sm text-white">
                <SearchMatch text={item.text} query={query.trim()} />
              </span>
            </button>
          ))}
          {!loading && !page.items.length ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center select-none">
              <AppImage skeleton={false} width={180} height={140} src="/img/load-placeholders/chat-search-empty.svg" alt="" className="h-auto w-44 shrink-0 object-contain" />
              <p className="max-w-xs text-sm text-zinc-400">{lang?.chat_search_empty || 'Сообщения не найдены'}</p>
            </div>
          ) : null}
          {page.has_more ? (
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadMore()}
              className="cursor-pointer rounded-full border border-zinc-600/30 px-4 py-2 transition-[opacity,scale,transform] ease-[ease] duration-300 active:scale-95 disabled:opacity-50"
            >
              {lang?.chat_search_more || 'Показать ещё'}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
