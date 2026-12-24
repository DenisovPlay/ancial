'use client';

import React, { useRef, useState, useMemo } from 'react';
import Link from "@/app/components/app-link";
import { AncialAPI, getApiMessage } from '../../../lib/api-v2';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { useCopyToClipboard } from '../../../hooks/use-copy-to-clipboard';
import ConfirmDeleteModal from '../../../components/confirm-delete-modal';
import { cn } from '../../../pulse/pulse-components';
import AppImage from '../../../components/app-image';
import Icon from '../../../components/svg-icon';
import { publicUrl } from '../../../lib/api-url';
import BrandLoader from '../../../components/brand-loader';
import ErrorState from '../../../components/error-state';
import { useCreatorResource } from '../use-creator-resource';

interface PulseArtistRow {
  id: number | string;
  name?: string;
  img?: string;
  desk?: string;
  verify?: number | string;
}

async function loadArtists() {
  const rows = await AncialAPI.pulseManagement<unknown>('artist', 'list', {});
  if (!Array.isArray(rows)) throw new Error('Invalid artist list');
  return rows as PulseArtistRow[];
}

export default function PulseCreateArtistsPage() {
  const { lang, isAuthenticated } = useAuth();
  const { showNote } = useNotification();
  const copyToClipboard = useCopyToClipboard();

  const { data: artists, failed, loading, reload } = useCreatorResource(loadArtists);
  const [searchQuery, setSearchQuery] = useState('');

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const artistToDeleteRef = useRef<number | null>(null);

  const confirmDelete = () => {
    if (artistToDeleteRef.current !== null) {
      AncialAPI.pulseManagement('artist', 'delete', { id: artistToDeleteRef.current })
        .then(reload)
        .catch((err) => {
          const rawMsg =
            err instanceof Error
              ? err.message
              : typeof err === 'object' && err !== null && 'error' in err
                ? String((err as { error?: unknown }).error)
                : null;
          showNote({
            content: getApiMessage(rawMsg, lang, lang?.errorhappend || 'Ошибка удаления'),
            type: 'error',
            time: 5,
          });
        })
        .finally(() => {
          setDeleteModalOpen(false);
          artistToDeleteRef.current = null;
        });
    }
  };

  const handleDelete = (id: number | string) => {
    artistToDeleteRef.current = typeof id === 'number' ? id : Number.parseInt(String(id), 10);
    setDeleteModalOpen(true);
  };

  const handleCopyLink = async (artistId: number | string) => {
    const url = publicUrl(`/pulse/artist/${artistId}`);
    const ok = await copyToClipboard(url);
    if (ok) {
      showNote({
        content: lang?.creators_link_copied || 'Ссылка скопирована в буфер',
        type: 'success',
        time: 3,
      });
    } else {
      showNote({ content: url, type: 'info', time: 5 });
    }
  };

  const filteredArtists = useMemo(() => {
    if (!artists) return [];
    if (!searchQuery.trim()) return artists;
    const q = searchQuery.toLowerCase().trim();
    return artists.filter((art) => {
      const nameMatch = (art.name || '').toLowerCase().includes(q);
      const deskMatch = (art.desk || '').toLowerCase().includes(q);
      return nameMatch || deskMatch;
    });
  }, [artists, searchQuery]);

  if (!isAuthenticated) return null;

  return (
    <div className="w-full flex flex-col gap-3">
      {/* 1. Toolbar */}
      <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-zinc-100">
            {lang?.artists || 'Артисты'}
          </h1>
          {artists !== null ? (
            <span className="px-3 py-1.5 rounded-full text-xs font-semibold bg-zinc-800 border border-zinc-600/30 text-zinc-300">
              {filteredArtists.length}
            </span>
          ) : null}
        </div>
      </div>

      {/* 2. Search */}
      <div className="w-full flex items-center gap-3">
        <div className="glass-input [--glass-sat:2] h-12 w-full flex items-center justify-center rounded-full border border-zinc-600/30 p-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={lang?.creators_search_artists || 'Поиск по артистам...'}
            className="w-full bg-transparent pl-3 text-white placeholder-zinc-600 focus:border-0 focus:outline-0 focus:ring-0 text-sm"
            autoComplete="off"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
              aria-label={lang?.creators_clear_search || 'Очистить поиск'}
            >
              <Icon name="IC-times" className="inline fill-current h-8 w-8 cursor-pointer" />
            </button>
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
              <Icon name="IC-search" className="inline fill-current h-8 w-8 cursor-pointer" />
            </div>
          )}
        </div>
      </div>

      {/* 3. Artists List */}
      {loading ? (
        <BrandLoader page />
      ) : failed ? (
        <ErrorState onRetry={reload} />
      ) : filteredArtists.length > 0 ? (
        <div className="flex flex-col gap-3 w-full">
          {filteredArtists.map((artist) => {
            const verifyStatus = artist.verify !== undefined && artist.verify !== null ? String(artist.verify) : '';
            const hasVerification = verifyStatus === '0' || verifyStatus === '1';

            return (
              <div
                key={artist.id}
                className="w-full p-3 sm:pl-0 sm:py-0 border border-zinc-600/30 bg-zinc-800/40 hover:bg-zinc-800/70 rounded-3xl sm:rounded-full flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 transition-[background-color,border-radius,padding] ease-[ease] duration-300"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <AppImage
                    width={56}
                    height={56}
                    fallbackSrc="/img/pulse/artist.png"
                    className="h-14 w-14 rounded-full object-cover shrink-0"
                    src={artist.img || '/img/pulse/artist.png'}
                    alt={artist.name || 'Artist avatar'}
                  />

                  <Link
                    href={`/creators/pulse/edit-artist?id=${artist.id}`}
                    className="flex flex-col justify-center min-w-0 flex-1 h-14 cursor-pointer group/title"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-base font-semibold text-white truncate group-hover/title:text-zinc-200 transition-colors">
                        {artist.name}
                      </span>
                      {hasVerification && (
                        <span
                          data-tip={verifyStatus === '1' ? (lang?.badge_verify_artist || 'Подтверждённый артист') : (lang?.badge_unverified_artist || 'Данные настоящие, владелец не подключён')}
                          aria-label={verifyStatus === '1' ? (lang?.badge_verify_artist || 'Подтверждённый артист') : (lang?.badge_unverified_artist || 'Данные настоящие, владелец не подключён')}
                          role="img"
                          className="inline-flex shrink-0"
                        >
                          <Icon name="IC-verify" className={cn('inline', cn(
                            'w-5 h-5 shrink-0',
                            verifyStatus === '1' ? 'fill-blue-500' : 'fill-amber-500'
                          ))} />
                        </span>
                      )}
                    </div>

                    {artist.desk ? (
                      <span className="text-sm text-zinc-400 leading-tight truncate group-hover/title:text-zinc-300 transition-colors">
                        {artist.desk}
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-500 leading-tight truncate">
                        {lang?.creators_edit_artist || 'Редактировать профиль'}
                      </span>
                    )}
                  </Link>
                </div>

                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleCopyLink(artist.id)}
                    aria-label={lang?.creators_copy_link || 'Копировать ссылку'}
                    data-tip={lang?.creators_copy_link || 'Копировать ссылку'}
                    className="w-9 h-9 rounded-full border border-zinc-600/30 bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-700 active:scale-95 transition-[background-color,color,scale,transform] ease-[ease] duration-300 cursor-pointer flex items-center justify-center shrink-0 aspect-square"
                  >
                    <Icon name="IC-link" className="inline w-4 h-4 fill-current" />
                  </button>

                  <Link
                    href={`/pulse/artist/${artist.id}`}
                    aria-label={lang?.creators_open_in_pulse || 'Открыть в Pulse'}
                    data-tip={lang?.creators_open_in_pulse || 'Открыть в Pulse'}
                    className="w-9 h-9 rounded-full border border-zinc-600/30 bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-700 active:scale-95 transition-[background-color,color,scale,transform] ease-[ease] duration-300 cursor-pointer flex items-center justify-center shrink-0 aspect-square"
                  >
                    <Icon name="IC-eye" className="inline w-4 h-4 fill-current" />
                  </Link>

                  <Link
                    href={`/creators/pulse/edit-artist?id=${artist.id}`}
                    aria-label={lang?.edittrack || 'Редактировать артиста'}
                    data-tip={lang?.edittrack || 'Редактировать'}
                    className="w-9 h-9 rounded-full border border-zinc-600/30 bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-700 active:scale-95 transition-[background-color,color,scale,transform] ease-[ease] duration-300 cursor-pointer flex items-center justify-center shrink-0 aspect-square"
                  >
                    <Icon name="IC-edit" className="inline w-4 h-4 fill-current" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => handleDelete(artist.id)}
                    aria-label={lang?.delete || 'Удалить'}
                    data-tip={lang?.delete || 'Удалить'}
                    className="w-9 h-9 rounded-full border border-zinc-600/30 bg-zinc-800 text-red-400 hover:text-red-300 hover:bg-red-500/20 active:scale-95 transition-[background-color,color,scale,transform] ease-[ease] duration-300 cursor-pointer flex items-center justify-center shrink-0 aspect-square"
                  >
                    <Icon name="IC-trash" className="inline w-4 h-4 fill-current" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="border border-zinc-600/30 p-6 bg-zinc-800/30 rounded-3xl flex flex-col items-center justify-center gap-3 text-center">
          <span className="text-zinc-400 text-sm">
            {searchQuery ? (lang?.creators_nothing_found || 'Ничего не найдено по вашему запросу') : lang?.creators_no_artists || 'У вас пока нет профилей артистов'}
          </span>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={confirmDelete}
        title={lang?.creators_delete_artist_title || 'Удалить артиста?'}
        description={lang?.creators_delete_artist_desc || 'Удаление профиля артиста необратимо удалит его с серверов Zypo Pulse. Привязанные треки и альбомы останутся.'}
      />
    </div>
  );
}
