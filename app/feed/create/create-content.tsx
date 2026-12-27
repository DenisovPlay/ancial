'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { handleEmailRequirement } from '../../lib/email-confirmation';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import PostWidgetPollModal, { type PollWidgetDraft } from '../../components/post-widget-poll-modal';
import PostWidgetMusicModal, { type MusicWidgetDraft } from '../../components/post-widget-music-modal';
import PostBlockMediaModal from '../../components/post-block-media-modal';
import PostBlockTableModal from '../../components/post-block-table-modal';
import { FeedEditorUI } from '../editor-ui';
import { clearFeedSnapshots } from '../feed-snapshot';
import {
  POST_DRAFT_NS,
  type PostDraft,
  draftImagesFromState,
  draftImagesToState,
  isPostDraftEmpty,
  newSubmitToken,
  parsePostDraft,
  parsePostDraftPayload,
  serializePostDraftPayload,
} from '../post-draft';
import { loadDraft, saveDraft, subscribeDraft } from '../../lib/drafts';
import { clearEntryState, readEntryState, writeEntryState } from '../../lib/entry-nav';
import { goBackOr } from '../../lib/go-back';
import { useIsClient } from '../../lib/use-is-client';
import { serializePostWidgets } from '../post-widgets';
import { getVisibleLength, VISIBLE_CHAR_LIMIT } from '../../components/rich-text-editor';
import { parsePostContentToHtml } from '../../components/post-parser';

import {
  type DraftImage,
  MAX_IMAGES,
  decodeHtmlEntities,
  insertStickerIntoEditor,
  makeId,
  safeRevokeObjectUrl,
  deleteUploadedImage,
  uploadImage,
  uploadPostImageFiles,
} from '../editor-shared';
import BrandLoader from '../../components/brand-loader';
import { POST_TOPICS, topicKey } from '../../lib/post-topics';

type AvailableAuthor = {
  id: string;
  name: string;
};

type TrackSearchResult = {
  id: number | string;
  name: string;
  artist: string;
  img: string;
  src: string;
};

type PollWidget = {
  type: 'poll';
  question: string;
  options: string[];
};

type MusicWidget = {
  type: 'music';
  track_id: number | string;
  track_name: string;
  artist_name: string;
  track_img: string;
  track_src?: string;
  track_genre?: string | null;
  track_explicit?: boolean | number | string | null;
};

type PostWidget = PollWidget | MusicWidget;


/**
 * Обёртка: черновик читается из состояния записи истории только на клиенте, поэтому форму
 * монтируем после гидратации — начальные значения полей берутся из него без эффектов.
 */
export default function CreatePostContent() {
  const isClient = useIsClient();
  if (!isClient) {
    return (
      <div className="flex justify-center items-center w-full min-h-[calc(100dvh-5rem)] lg:min-h-dvh">
        <BrandLoader size="lg" />
      </div>
    );
  }
  return <CreatePostForm />;
}

function CreatePostForm() {
  const router = useRouter();
  const { isAuthenticated, isLoading, lang, user } = useAuth();
  const { showNote } = useNotification();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imagesRef = useRef<DraftImage[]>([]);

  // Черновик этой записи истории: «Назад/Вперёд» и перезагрузка возвращают форму как была.
  const [initialDraft] = useState(() => parsePostDraft(readEntryState<unknown>(POST_DRAFT_NS)));
  const [submitToken] = useState(() => initialDraft?.token ?? newSubmitToken());
  const submittedRef = useRef(false);

  const [activeTab, setActiveTab] = useState<'preview' | 'write'>(initialDraft?.activeTab ?? 'write');
  const [authors, setAuthors] = useState<AvailableAuthor[]>([]);
  const [content, setContent] = useState(initialDraft?.content ?? '');
  const [images, setImages] = useState<DraftImage[]>(() => draftImagesToState(initialDraft?.images ?? []));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedAuthorId, setSelectedAuthorId] = useState(initialDraft?.authorId ?? '0');
  const [selectedTopic, setSelectedTopic] = useState(() => topicKey(initialDraft?.topic) ?? '');
  const [title, setTitle] = useState(initialDraft?.title ?? '');

  // Виджеты
  const [widgets, setWidgets] = useState<PostWidget[]>((initialDraft?.widgets ?? []) as PostWidget[]);
  const [isPollModalOpen, setIsPollModalOpen] = useState(false);
  const [isMusicModalOpen, setIsMusicModalOpen] = useState(false);
  const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);

  const visibleContentLength = getVisibleLength(content);
  const isContentOverLimit = visibleContentLength > VISIBLE_CHAR_LIMIT;


  const strings = useMemo(() => {
    const fb = {
      choisetopic: 'Выберите тему',
      films: 'Фильмы',
      food: 'Еда',
      frommyname: 'От моего имени',
      games: 'Игры',
      humor: 'Юмор',
      investment: 'Инвестиции',
      it: 'IT',
      loading: 'Загрузка...',
      max3photos: 'Можно загрузить не больше 3 фотографий',
      music: 'Музыка',
      newpost: 'Новый пост',
      nowTyping: 'Печатается сейчас!',
      photo: 'Фото',
      photosPlaceholder: 'Здесь появятся все загруженные фотографии.',
      placeholderAuthor: 'Автор',
      placeholderContent: 'Текст поста',
      placeholderTag: 'Тема',
      placeholderTitle: 'Заголовок',
      poll: 'Опрос',
      post: 'Пост',
      postcontent: 'Содержимое поста',
      preview: 'Предпросмотр',
      publicpost: 'Опубликовать',
      science: 'Наука',
      somethingwrong: 'Что-то пошло не так',
      sport: 'Спорт',
      tourism: 'Туризм',
      title: 'Заголовок',
      uploadedcompl: 'Фотография загружена',
      uploading: 'Загружается...',
      video: 'Видео',
      waituntillphotouploaded: 'Подождите, пока фотография загрузится',
      news: 'Новости',
    };
    return {
      choisetopic: lang?.choisetopic || fb.choisetopic,
      films: lang?.films || fb.films,
      food: lang?.food || fb.food,
      frommyname: lang?.frommyname || fb.frommyname,
      games: lang?.games || fb.games,
      humor: lang?.humor || fb.humor,
      investment: lang?.investment || fb.investment,
      it: lang?.it || fb.it,
      loading: lang?.['loading...'] || fb.loading,
      max3photos: lang?.max3photos || fb.max3photos,
      music: lang?.music || fb.music,
      newpost: lang?.newpost || fb.newpost,
      news: lang?.news || fb.news,
      nowTyping: lang?.nowtyping || fb.nowTyping,
      photo: lang?.photo || fb.photo,
      photosPlaceholder: lang?.photosplaceholder || fb.photosPlaceholder,
      placeholderAuthor: lang?.placeholderauthor || fb.placeholderAuthor,
      placeholderContent: lang?.placeholdercontent || fb.placeholderContent,
      placeholderTag: lang?.placeholdertag || fb.placeholderTag,
      placeholderTitle: lang?.placeholdertitle || fb.placeholderTitle,
      poll: lang?.poll || fb.poll,
      post: lang?.post || fb.post,
      postcontent: lang?.postcontent || fb.postcontent,
      preview: lang?.preview || fb.preview,
      publicpost: lang?.publicpost || fb.publicpost,
      science: lang?.science || fb.science,
      somethingwrong: lang?.somethingwrong || fb.somethingwrong,
      sport: lang?.sport || fb.sport,
      title: lang?.title || fb.title,
      tourism: lang?.tourism || fb.tourism,
      uploadedcompl: lang?.uploadedcompl || fb.uploadedcompl,
      uploading: lang?.uploading || fb.uploading,
      video: lang?.video || fb.video,
      waituntillphotouploaded: lang?.waituntillphotouploaded || fb.waituntillphotouploaded,
      editor_carousel: lang?.editor_carousel || 'Карусель',
      editor_collage: lang?.editor_collage || 'Коллаж',
      editor_table: lang?.editor_table || 'Таблица',
      editor_chars: lang?.editor_chars || 'симв.',
      editor_chars_limit: lang?.editor_chars_limit || 'Превышен лимит',
      editor_h1: lang?.editor_h1 || 'Заголовок H1',
      editor_h2: lang?.editor_h2 || 'Заголовок H2',
      editor_h3: lang?.editor_h3 || 'Заголовок H3',
      editor_list_ul: lang?.editor_list_ul || 'Список',
      editor_list_ol: lang?.editor_list_ol || 'Нумерованный список',
      editor_quote: lang?.editor_quote || 'Цитата',
      editor_spoiler: lang?.editor_spoiler || 'Спойлер',
      editor_footnote: lang?.editor_footnote || 'Сноска',
      reply_to_post: lang?.reply_to_post || 'Ответ',
      save: lang?.save || 'Сохранить',
      edit: lang?.edit || 'Редактировать',
      create_table: lang?.create_table || 'Создать таблицу',
      edit_table: lang?.edit_table || 'Редактировать таблицу',
      add_row: lang?.add_row || '+ Строка',
      add_column: lang?.add_column || '+ Столбец',
    };
  }, [lang]);

  // Темы — ключи (games); названия показывает редактор на языке интерфейса.
  const topicOptions = useMemo(() => POST_TOPICS.map((topic) => topic.key as string), []);

  const selectedAuthor = authors.find((author) => author.id === selectedAuthorId);
  const currentUserName =
    `${user?.fname || ''} ${user?.lname || ''}`.trim() ||
    user?.username ||
    strings.placeholderAuthor;
  const previewAuthorName =
    selectedAuthorId === '0' ? currentUserName : selectedAuthor?.name || strings.placeholderAuthor;
  const previewAuthorImage = selectedAuthorId === '0' ? user?.img || null : null;
  const hasUploadingImages = images.some((image) => image.status === 'uploading');

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  // Запись в буфер состояния истории дешёвая (на диск он уходит при переходе/скрытии вкладки).
  useEffect(() => {
    if (submittedRef.current) return;
    const draft: PostDraft = {
      activeTab,
      authorId: selectedAuthorId,
      content,
      images: draftImagesFromState(images),
      title,
      token: submitToken,
      topic: selectedTopic,
      widgets,
    };
    if (isPostDraftEmpty(draft)) clearEntryState(POST_DRAFT_NS);
    else writeEntryState(POST_DRAFT_NS, draft);
  }, [activeTab, content, images, selectedAuthorId, selectedTopic, submitToken, title, widgets]);

  // Серверный черновик (другие устройства и «свежее» открытие): правки уходят с задержкой,
  // чужие — применяются, пока в форме нет наших несинхронизированных правок.
  const draftPayload = serializePostDraftPayload({
    content,
    images: draftImagesFromState(images),
    title,
    topic: selectedTopic,
    widgets,
  });
  const syncedRef = useRef({ author: selectedAuthorId, payload: initialDraft ? '' : draftPayload });
  const latestDraftRef = useRef({ author: selectedAuthorId, payload: draftPayload, isAuthenticated });
  useEffect(() => {
    latestDraftRef.current = { author: selectedAuthorId, payload: draftPayload, isAuthenticated };
  }, [draftPayload, isAuthenticated, selectedAuthorId]);

  const persistDraft = useCallback(() => {
    const { author, payload, isAuthenticated } = latestDraftRef.current;
    if (!isAuthenticated || submittedRef.current) return;
    const synced = syncedRef.current;
    const authorChanged = synced.author !== author;
    if (!authorChanged && synced.payload === payload) return;
    if (authorChanged && synced.payload !== '') saveDraft('post', synced.author, '');
    // Пустая форма под другим автором не должна стереть его серверный черновик.
    if (payload !== '' || !authorChanged) saveDraft('post', author, payload);
    syncedRef.current = { author, payload };
  }, []);

  // SPA-переход размонтирует редактор раньше отложенного сохранения; сбрасываем последнюю правку.
  useEffect(() => persistDraft, [persistDraft]);

  const applyRemoteDraft = useCallback((authorId: string, payload: string) => {
    const remote = parsePostDraftPayload(payload);
    syncedRef.current = { author: authorId, payload };
    latestDraftRef.current = { ...latestDraftRef.current, author: authorId, payload };
    setTitle(remote?.title ?? '');
    setContent(remote?.content ?? '');
    setSelectedTopic(topicKey(remote?.topic) ?? '');
    setImages(draftImagesToState(remote?.images ?? []));
    setWidgets((remote?.widgets ?? []) as PostWidget[]);
  }, []);

  // Форма пуста (нет ни записи истории, ни набранного) — подставляем черновик этого автора с сервера.
  useEffect(() => {
    if (!isAuthenticated || latestDraftRef.current.payload !== '') return;
    let cancelled = false;
    loadDraft('post', selectedAuthorId)
      .then((remote) => {
        // Пока грузили, пользователь мог начать печатать — его текст важнее.
        if (cancelled || !remote || latestDraftRef.current.payload !== '') return;
        applyRemoteDraft(selectedAuthorId, remote.payload);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [applyRemoteDraft, isAuthenticated, selectedAuthorId]);

  useEffect(() => {
    if (!isAuthenticated) return;
    return subscribeDraft('post', selectedAuthorId, (remote) => {
      if (submittedRef.current) return;
      // Есть несинхронизированные правки здесь — они новее по замыслу и уйдут на сервер сами.
      if (syncedRef.current.author !== selectedAuthorId || latestDraftRef.current.payload !== syncedRef.current.payload) return;
      applyRemoteDraft(selectedAuthorId, remote?.payload ?? '');
    });
  }, [applyRemoteDraft, isAuthenticated, selectedAuthorId]);

  useEffect(() => {
    if (!isAuthenticated || submittedRef.current) return;
    if (syncedRef.current.author === selectedAuthorId && syncedRef.current.payload === draftPayload) return;
    const timer = window.setTimeout(persistDraft, 500);
    return () => window.clearTimeout(timer);
  }, [draftPayload, isAuthenticated, persistDraft, selectedAuthorId]);

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((image) => {
        safeRevokeObjectUrl(image.previewUrl);
      });
    };
  }, []);

  useEffect(() => {
    if (isLoading || isAuthenticated) return;
    router.replace('/login?backurl=/feed/create');
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (!isAuthenticated) return;

    const controller = new AbortController();

    const loadAuthors = async () => {
      try {
        const data = await AncialAPI.request<AvailableAuthor[]>('/posts/AvailableAuthors.php', {
          signal: controller.signal,
        });

        setAuthors(
          Array.isArray(data)
            ? data.map((author) => ({
              ...author,
              name: decodeHtmlEntities(author.name),
            }))
            : [],
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Failed to load available authors', error);
        showNote({
          content: strings.somethingwrong,
          type: 'error',
          time: 5,
        });
      }
    };

    void loadAuthors();

    return () => {
      controller.abort();
    };
  }, [isAuthenticated, showNote, strings.somethingwrong]);

  const handleOpenFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleDeleteImage = (imageId: string) => {
    const image = images.find((currentImage) => currentImage.id === imageId);
    if (!image) return;

    if (image.status === 'uploading') {
      showNote({
        content: strings.waituntillphotouploaded,
        type: 'info',
        time: 5,
      });
      return;
    }

    safeRevokeObjectUrl(image.previewUrl);
    if (image.uploadedUrl) {
      void deleteUploadedImage({ url: image.uploadedUrl });
    }
    setImages((currentImages) =>
      currentImages.filter((currentImage) => currentImage.id !== imageId),
    );
  };

  const handleStickerSelect = (stickerCode: string) => {
    insertStickerIntoEditor(stickerCode, parsePostContentToHtml, (fallbackCode) => {
      setContent((currentContent) => `${currentContent}${fallbackCode}`);
    });
  };

  const handleUploadImageFiles = useCallback(
    async (files: File[]) => {
      await uploadPostImageFiles({
        files,
        imagesRef,
        setImages,
        showNote,
        strings,
      });
    },
    [showNote, strings],
  );

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await handleUploadImageFiles([file]);
    event.target.value = '';
  };

  const handleAddMusicWidget = (draft: MusicWidgetDraft) => {
    setWidgets(prev => [...prev.filter(w => w.type !== 'music'), draft]);
  };

  const handleAddPollWidget = (draft: PollWidgetDraft) => {
    setWidgets(prev => [...prev.filter(w => w.type !== 'poll'), draft]);
  };

  const handleRemoveWidget = (index: number) => {
    setWidgets(prev => prev.filter((_, i) => i !== index));
  };

  const handleInsertBlock = (bbcode: string) => {
    setContent((prev) => prev + bbcode);
  };


  const handleSubmit = async () => {
    if (isSubmitting || hasUploadingImages) return;

    setIsSubmitting(true);

    try {
      const authorType = selectedAuthorId === '0' ? '1' : '2';
      const uploadedImages = images
        .filter((image) => image.status === 'uploaded' && image.uploadedUrl)
        .map((image) => image.uploadedUrl as string)
        .join(',');

      const serializedWidgets = serializePostWidgets(widgets);

      const response = await AncialAPI.createPost<{ message?: string }>({
        author_type: authorType,
        gid: selectedAuthorId,
        tags: selectedTopic || 'null',
        contentext: content,
        new_post_title: title,
        photosurls: uploadedImages,
        widgets: serializedWidgets,
        client_token: submitToken,
      });

      // Опубликовано: черновик и снимки ленты больше не нужны, а запись формы заменяем лентой —
      // «Назад» не вернёт на заполненную форму, из которой можно опубликовать пост повторно.
      submittedRef.current = true;
      clearEntryState(POST_DRAFT_NS);
      saveDraft('post', selectedAuthorId, '');
      clearFeedSnapshots();

      if (!response || !response.message) {
        router.replace('/feed');
        return;
      }

      showNote({
        content: getApiMessage(response.message, lang),
        html: true,
        type: 'success',
        time: 5,
      });
      router.replace('/feed');
    } catch (error) {
      if (handleEmailRequirement(error)) return;
      console.error('Create post failed', error);
      showNote({
        content: getApiMessage(
          error instanceof Error && error.message ? error.message : null,
          lang,
          strings.somethingwrong
        ),
        html: true,
        type: 'error',
        time: 10,
      });
    } finally {
      setIsSubmitting(false);
    }
  };


  if (isLoading) {
    return (
      <div className="flex justify-center items-center w-full min-h-[calc(100dvh-5rem)] lg:min-h-dvh">
        <BrandLoader size="lg" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex justify-center items-center w-full min-h-[calc(100dvh-5rem)] lg:min-h-dvh">
        <BrandLoader size="lg" />
      </div>
    );
  }

  return (
    <FeedEditorUI
      mode="create"
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      title={title}
      setTitle={setTitle}
      content={content}
      setContent={setContent}
      images={images}
      handleDeleteImage={handleDeleteImage}
      widgets={widgets}
      handleRemoveWidget={handleRemoveWidget}
      topicOptions={topicOptions}
      selectedTopic={selectedTopic}
      setSelectedTopic={setSelectedTopic}
      authors={authors}
      selectedAuthorId={selectedAuthorId}
      setSelectedAuthorId={setSelectedAuthorId}
      strings={strings}
      isSubmitting={isSubmitting}
      hasUploadingImages={hasUploadingImages}
      isContentOverLimit={isContentOverLimit}
      handleSubmit={handleSubmit}
      handleOpenFilePicker={handleOpenFilePicker}
      onUploadImages={handleUploadImageFiles}
      setIsPollModalOpen={setIsPollModalOpen}
      setIsMusicModalOpen={setIsMusicModalOpen}
      setIsMediaModalOpen={setIsMediaModalOpen}
      setIsTableModalOpen={setIsTableModalOpen}
      handleStickerSelect={handleStickerSelect}
      previewAuthorName={previewAuthorName}
      previewAuthorImage={previewAuthorImage}
      onBack={() => goBackOr(router, '/feed')}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {isPollModalOpen && (
        <PostWidgetPollModal
          isOpen={isPollModalOpen}
          onClose={() => setIsPollModalOpen(false)}
          onAdd={(poll) => {
            setWidgets([...widgets, poll as PostWidget]);
            setIsPollModalOpen(false);
          }}
        />
      )}

      {isMusicModalOpen && (
        <PostWidgetMusicModal
          isOpen={isMusicModalOpen}
          onClose={() => setIsMusicModalOpen(false)}
          onAdd={(music) => {
            setWidgets([...widgets, music as PostWidget]);
            setIsMusicModalOpen(false);
          }}
        />
      )}

      {isMediaModalOpen && (
        <PostBlockMediaModal
          isOpen={isMediaModalOpen}
          onClose={() => setIsMediaModalOpen(false)}
          onInsert={handleInsertBlock}
          strings={strings}
        />
      )}

      {isTableModalOpen && (
        <PostBlockTableModal
          isOpen={isTableModalOpen}
          onClose={() => setIsTableModalOpen(false)}
          onInsert={handleInsertBlock}
          strings={strings}
        />
      )}
    </FeedEditorUI>
  );
}
