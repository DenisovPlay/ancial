'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import type { PostAuthor, PostData, PostImage, PostWidget } from '../../components/posts-renderer';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import PostWidgetPollModal, { type PollWidgetDraft } from '../../components/post-widget-poll-modal';
import PostWidgetMusicModal, { type MusicWidgetDraft } from '../../components/post-widget-music-modal';
import PostBlockMediaModal from '../../components/post-block-media-modal';
import PostBlockTableModal from '../../components/post-block-table-modal';
import { FeedEditorUI } from '../editor-ui';
import { clearFeedSnapshots } from '../feed-snapshot';
import { type PostDraftImage, draftImagesFromState, draftImagesToState } from '../post-draft';
import { clearEntryState, readEntryState, writeEntryState } from '../../lib/entry-nav';
import { serializePostWidgets } from '../post-widgets';
import { getVisibleLength, VISIBLE_CHAR_LIMIT } from '../../components/rich-text-editor';
import { parsePostContentToHtml } from '../../components/post-parser';

import {
  type DraftImage,
  MAX_IMAGES,
  decodeHtmlEntities,
  decodeHtmlToTextareaValue,
  insertStickerIntoEditor,
  makeId,
  safeRevokeObjectUrl,
  deleteUploadedImage,
  uploadImage,
  uploadPostImageFiles,
} from '../editor-shared';
import Icon from '../../components/svg-icon';
import BrandLoader from '../../components/brand-loader';


type EditErrorState = 'error' | 'not_found' | 'permission_denied' | null;

type EditablePostData = PostData & {
  author: PostAuthor;
  can_edit?: boolean | number | string | null;
  images?: PostImage[] | null;
  original_content?: string | null;
};

type GetPostResponse = {
  data?: EditablePostData;
  success?: boolean;
};

type EditPostContentProps = {
  postId: string | null;
  /** Редактирование открыто со страницы этого поста — после сохранения просто возвращаемся на неё. */
  returnToPost?: boolean;
};

function flag(value: boolean | number | string | null | undefined) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function normalizePost(post: EditablePostData): EditablePostData {
  return {
    ...post,
    title: decodeHtmlEntities(post.title ?? ''),
    tags: decodeHtmlEntities(post.tags ?? ''),
    author: {
      ...post.author,
      name: decodeHtmlEntities(post.author.name),
    },
    images: Array.isArray(post.images) ? post.images : [],
  };
}

/** Черновик правки поста в состоянии записи истории: «Назад/Вперёд» и перезагрузка не теряют набранное. */
const EDIT_DRAFT_NS = 'post-edit-draft';

interface EditDraft {
  activeTab: 'preview' | 'write';
  content: string;
  images: PostDraftImage[];
  postId: string;
  title: string;
  topic: string;
  widgets: PostWidget[];
}

/** Подпись редактируемых полей: совпала с загруженной с сервера — черновик не нужен. */
function editSignature(fields: { content: string; images: readonly DraftImage[]; title: string; topic: string; widgets: readonly PostWidget[] }) {
  return JSON.stringify([fields.title, fields.content, fields.topic, draftImagesFromState(fields.images).map((image) => image.url), fields.widgets]);
}

function toDraftImages(images: PostImage[] | null | undefined): DraftImage[] {
  return (images ?? []).map((image, index) => ({
    id: `existing-${index}-${image.url}`,
    previewUrl: image.url,
    status: 'uploaded',
    uploadedUrl: image.url,
  }));
}

export default function EditPostContent({ postId, returnToPost = false }: EditPostContentProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading, lang } = useAuth();
  const { showNote } = useNotification();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imagesRef = useRef<DraftImage[]>([]);
  const baselineRef = useRef<string | null>(null);
  const submittedRef = useRef(false);

  const [activeTab, setActiveTab] = useState<'preview' | 'write'>('write');
  const [content, setContent] = useState('');
  const [error, setError] = useState<EditErrorState>(null);
  const [images, setImages] = useState<DraftImage[]>([]);
  const [isPostLoading, setIsPostLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [post, setPost] = useState<EditablePostData | null>(null);
  const [selectedTopic, setSelectedTopic] = useState('');
  const [title, setTitle] = useState('');

  // Виджеты
  const [widgets, setWidgets] = useState<PostWidget[]>([]);
  const [isPollModalOpen, setIsPollModalOpen] = useState(false);
  const [isMusicModalOpen, setIsMusicModalOpen] = useState(false);
  const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);

  const visibleContentLength = getVisibleLength(content);
  const isContentOverLimit = visibleContentLength > VISIBLE_CHAR_LIMIT;


  const strings = useMemo(() => {
    const fb = {
      choisetopic: 'Выберите тему',
      edit: 'Редактировать',
      errorDescription: 'Попробуйте обновить страницу чуть позже.',
      films: 'Фильмы',
      food: 'Еда',
      games: 'Игры',
      humor: 'Юмор',
      investment: 'Инвестиции',
      it: 'IT',
      loading: 'Загрузка...',
      max3photos: 'Можно загрузить не больше 3 фотографий',
      music: 'Музыка',
      news: 'Новости',
      nopost: 'Запись не найдена',
      nopostdesc: 'Возможно, она была удалена или ссылка неверна.',
      notyourpost: 'Не ваша запись!',
      notyourpostdesc: 'Чужие записи нельзя изменять.',
      nowTyping: 'Печатается сейчас!',
      photo: 'Фото',
      placeholderAuthor: 'Автор',
      placeholderContent: 'Текст поста',
      placeholderTag: 'Тема',
      placeholderTitle: 'Заголовок',
      poll: 'Опрос',
      post: 'Пост',
      postcontent: 'Содержимое поста',
      preview: 'Предпросмотр',
      save: 'Сохранить',
      saved: 'Изменения сохранены',
      science: 'Наука',
      somethingwrong: 'Что-то пошло не так',
      sport: 'Спорт',
      title: 'Заголовок',
      tourism: 'Туризм',
      uploadedcompl: 'Фотография загружена',
      uploading: 'Загружается...',
      video: 'Видео',
      waituntillphotouploaded: 'Подождите, пока фотография загрузится',
      reply_to_post: 'Ответ на запись',
    };
    return {
      choisetopic: lang?.choisetopic || fb.choisetopic,
      edit: lang?.edit || fb.edit,
      errorDescription: lang?.errordescription || fb.errorDescription,
      films: lang?.films || fb.films,
      food: lang?.food || fb.food,
      games: lang?.games || fb.games,
      humor: lang?.humor || fb.humor,
      investment: lang?.investment || fb.investment,
      it: lang?.it || fb.it,
      loading: lang?.['loading...'] || fb.loading,
      max3photos: lang?.max3photos || fb.max3photos,
      music: lang?.music || fb.music,
      news: lang?.news || fb.news,
      nopost: lang?.post_not_found || fb.nopost,
      nopostdesc: lang?.post_not_found_desc || fb.nopostdesc,
      notyourpost: lang?.not_your_post || fb.notyourpost,
      notyourpostdesc: lang?.not_your_post_desc || fb.notyourpostdesc,
      nowTyping: lang?.nowtyping || fb.nowTyping,
      photo: lang?.photo || fb.photo,
      placeholderAuthor: lang?.placeholderauthor || fb.placeholderAuthor,
      placeholderContent: lang?.placeholdercontent || fb.placeholderContent,
      placeholderTag: lang?.placeholdertag || fb.placeholderTag,
      placeholderTitle: lang?.placeholdertitle || fb.placeholderTitle,
      poll: lang?.poll || fb.poll,
      post: lang?.post || fb.post,
      postcontent: lang?.postcontent || fb.postcontent,
      preview: lang?.preview || fb.preview,
      save: lang?.save || fb.save,
      saved: lang?.saved || fb.saved,
      science: lang?.science || fb.science,
      somethingwrong: lang?.somethingwrong || fb.somethingwrong,
      sport: lang?.sport || fb.sport,
      title: lang?.title || fb.title,
      tourism: lang?.tourism || fb.tourism,
      uploadedcompl: lang?.uploadedcompl || fb.uploadedcompl,
      uploading: lang?.uploading || fb.uploading,
      video: lang?.video || fb.video,
      waituntillphotouploaded: lang?.waituntillphotouploaded || fb.waituntillphotouploaded,
      reply_to_post: lang?.reply_to_post || fb.reply_to_post,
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
      create_table: lang?.create_table || 'Создать таблицу',
      edit_table: lang?.edit_table || 'Редактировать таблицу',
      add_row: lang?.add_row || '+ Строка',
      add_column: lang?.add_column || '+ Столбец',
    };
  }, [lang]);

  const topicOptions = useMemo(
    () => [
      strings.it,
      strings.investment,
      strings.games,
      strings.news,
      strings.photo,
      strings.music,
      strings.films,
      strings.humor,
      strings.science,
      strings.tourism,
      strings.sport,
      strings.food,
    ],
    [strings],
  );

  const hasUploadingImages = images.some((image) => image.status === 'uploading');
  const previewAuthorName = post?.author.name || strings.placeholderAuthor;
  const previewAuthorImage = post?.author.img || null;

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((image) => {
        safeRevokeObjectUrl(image.previewUrl);
      });
    };
  }, []);

  useEffect(() => {
    if (!postId || isPostLoading || !post || error || submittedRef.current || baselineRef.current === null) return;
    const fields = { content, images, title, topic: selectedTopic, widgets };
    if (editSignature(fields) === baselineRef.current) {
      clearEntryState(EDIT_DRAFT_NS);
      return;
    }
    const draft: EditDraft = {
      activeTab,
      content,
      images: draftImagesFromState(images),
      postId,
      title,
      topic: selectedTopic,
      widgets,
    };
    writeEntryState(EDIT_DRAFT_NS, draft);
  }, [activeTab, content, error, images, isPostLoading, post, postId, selectedTopic, title, widgets]);

  useEffect(() => {
    if (isLoading || isAuthenticated) return;
    const backUrl = postId ? `/feed/edit?id=${postId}` : '/feed/edit';
    router.replace(`/login?backurl=${backUrl}`);
  }, [isAuthenticated, isLoading, postId, router]);

  useEffect(() => {
    if (isLoading || !isAuthenticated) return;

    if (!postId) {
      // Нет id — сразу терминальное состояние страницы редактирования,
      // сеттлеры здесь и есть источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPost(null);
      setError('not_found');
      setIsPostLoading(false);
      return;
    }

    const controller = new AbortController();

    const loadPost = async () => {
      setIsPostLoading(true);
      setError(null);

      try {
        const nextPost = await AncialAPI.getPost<EditablePostData>(postId, {
          signal: controller.signal,
        });

        if (!nextPost) {
          setPost(null);
          setError('not_found');
          return;
        }

        const normalizedPost = normalizePost(nextPost);
        setPost(normalizedPost);

        if (!flag(normalizedPost.can_edit)) {
          setError('permission_denied');
          return;
        }

        setTitle(normalizedPost.title ?? '');
        setContent(
          decodeHtmlToTextareaValue(normalizedPost.original_content ?? normalizedPost.content ?? ''),
        );
        setSelectedTopic(normalizedPost.tags === 'null' ? '' : (normalizedPost.tags ?? ''));
        setImages(toDraftImages(normalizedPost.images));

        // Enrich widgets
        let loadedWidgets: PostWidget[] = [];
        if (normalizedPost.widgets && Array.isArray(normalizedPost.widgets)) {
          /** Music-виджет с уже обогащёнными метаданными трека. */
          interface EnrichedMusicWidget {
            type: 'music';
            track_id: number | string;
            track_name?: string;
            artist_name?: string;
            track_img?: string;
          }
          const enrichedWidgets = await Promise.all(
            normalizedPost.widgets.map(async (widget): Promise<PostWidget> => {
              if (widget.type === 'music') {
                const music = widget as EnrichedMusicWidget;
                if (!music.track_name || !music.artist_name) {
                  try {
                    const res = await AncialAPI.getTrack<{
                      track?: { title?: string; name?: string; artist?: string; artwork?: Array<{ src?: string }>; img?: string };
                    }>(music.track_id);
                    const trackData = res?.track;
                    if (trackData) {
                      return {
                        ...widget,
                        track_name: trackData.title || trackData.name || '',
                        artist_name: trackData.artist || '',
                        track_img: trackData.artwork?.[0]?.src || trackData.img || '',
                      } as PostWidget;
                    }
                  } catch (e) {
                    console.error('Failed to enrich widget track', music.track_id, e);
                  }
                }
              }
              return widget;
            })
          );
          loadedWidgets = enrichedWidgets;
          setWidgets(enrichedWidgets);
        }

        // Есть несохранённая правка этой записи истории — показываем её вместо серверного текста.
        const serverTitle = normalizedPost.title ?? '';
        const serverContent = decodeHtmlToTextareaValue(normalizedPost.original_content ?? normalizedPost.content ?? '');
        const serverTopic = normalizedPost.tags === 'null' ? '' : (normalizedPost.tags ?? '');
        const serverImages = toDraftImages(normalizedPost.images);
        baselineRef.current = editSignature({
          content: serverContent,
          images: serverImages,
          title: serverTitle,
          topic: serverTopic,
          widgets: loadedWidgets,
        });
        const saved = readEntryState<EditDraft>(EDIT_DRAFT_NS);
        if (saved && saved.postId === postId) {
          setTitle(saved.title);
          setContent(saved.content);
          setSelectedTopic(saved.topic);
          setImages(draftImagesToState(saved.images));
          setWidgets(Array.isArray(saved.widgets) ? saved.widgets : []);
          setActiveTab(saved.activeTab === 'preview' ? 'preview' : 'write');
        }

      } catch (nextError) {
        if (controller.signal.aborted) return;
        console.error('Failed to load post for editing', nextError);
        setPost(null);
        setError('error');
      } finally {
        if (!controller.signal.aborted) {
          setIsPostLoading(false);
        }
      }
    };

    void loadPost();

    return () => {
      controller.abort();
    };
  }, [isAuthenticated, isLoading, postId]);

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
    if (image.uploadedUrl && !image.id.startsWith('existing-')) {
      void deleteUploadedImage({ url: image.uploadedUrl });
    }
    setImages((currentImages) =>
      currentImages.filter((currentImage) => currentImage.id !== imageId),
    );
  };

  const handleAddMusicWidget = (draft: MusicWidgetDraft) => {
    setWidgets(prev => [...prev.filter(w => w.type !== 'music'), draft]);
  };

  const handleAddPollWidget = (draft: PollWidgetDraft) => {
    setWidgets(prev => [...prev.filter(w => w.type !== 'poll'), draft as PostWidget]);
  };

  const handleRemoveWidget = (index: number) => {
    setWidgets(prev => prev.filter((_, i) => i !== index));
  };

  const handleInsertBlock = (bbcode: string) => {
    setContent((prev) => prev + bbcode);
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

  const handleSubmit = async () => {
    if (!postId || isSubmitting || hasUploadingImages || !post || error) return;

    setIsSubmitting(true);

    try {
      const photos = images
        .filter((image) => image.status === 'uploaded')
        .map((image) => image.uploadedUrl ?? image.previewUrl)
        .join(',');

      const serializedWidgets = serializePostWidgets(widgets);

      const response = await AncialAPI.editPost<{ message?: string }>({
        data: content,
        id: postId,
        photos,
        tags: selectedTopic || 'null',
        title,
        widgets: serializedWidgets,
      });


      submittedRef.current = true;
      clearEntryState(EDIT_DRAFT_NS);
      clearFeedSnapshots();

      showNote({
        content: getApiMessage(response?.message, lang, strings.saved),
        html: true,
        type: 'success',
        time: 5,
      });

      // Открыли со страницы поста — шаг назад на неё, чтобы в истории не было двух одинаковых записей.
      // Иначе заменяем редактор страницей поста: её «назад» ведёт туда, откуда открывали редактирование.
      if (returnToPost && window.history.length > 1) {
        router.back();
      } else {
        router.replace(`/feed/post/${encodeURIComponent(postId)}`);
      }
    } catch (nextError) {
      console.error('Edit post failed', nextError);
      showNote({
        content: getApiMessage(
          nextError instanceof Error && nextError.message ? nextError.message : null,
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

  let loadingOrErrorComponent: React.ReactNode | undefined;
  if (isPostLoading) {
    loadingOrErrorComponent = (
      <div className="w-full flex flex-col gap-3 max-w-3xl px-3 lg:px-0 animate-pulse mt-3">
        {/* Скелет вкладок и кнопок */}
        <div className="flex gap-3 w-full">
          <div className="h-8 w-24 bg-zinc-800 rounded-3xl" />
          <div className="h-8 w-32 bg-zinc-800 rounded-3xl" />
          <div className="flex-grow" />
          <div className="h-8 w-32 bg-zinc-800 rounded-3xl" />
        </div>
        {/* Скелет поля ввода */}
        <div className="w-full h-96 bg-zinc-800 rounded-3xl" />
      </div>
    );
  } else if (error === 'not_found') {
    loadingOrErrorComponent = (
      <div className="w-full max-w-3xl px-3 lg:px-0">
        <div className="border border-zinc-600/30 text-center w-full flex flex-col gap-1 justify-center items-center bg-zinc-900 text-zinc-100 rounded-3xl p-6">
          <span className="text-base text-zinc-200 w-full text-center font-black">
            {strings.nopost}
          </span>
          <span className="text-sm text-zinc-400 w-full text-center font-medium">
            {strings.nopostdesc}
          </span>
        </div>
      </div>
    );
  } else if (error === 'permission_denied') {
    loadingOrErrorComponent = (
      <div className="w-full max-w-3xl px-3 lg:px-0">
        <div className="border border-zinc-600/30 text-center w-full flex flex-col gap-3 justify-center items-center bg-zinc-900 text-zinc-100 rounded-3xl p-6">
          <div className="rounded-full bg-red-500/25 shadow h-16 w-16 flex items-center justify-center duration-300">
            <Icon name="IC-times" className="w-8 h-8 inline fill-white" />
          </div>
          <span className="text-base text-zinc-200 w-full text-center font-black">
            {strings.notyourpost}
          </span>
          <span className="text-sm text-zinc-400 w-full text-center font-medium">
            {strings.notyourpostdesc}
          </span>
        </div>
      </div>
    );
  } else if (error === 'error') {
    loadingOrErrorComponent = (
      <div className="w-full max-w-3xl px-3 lg:px-0">
        <div className="border border-zinc-600/30 text-center w-full flex flex-col gap-1 justify-center items-center bg-zinc-900 text-zinc-100 rounded-3xl p-6">
          <span className="text-base text-zinc-200 w-full text-center font-black">
            {strings.somethingwrong}
          </span>
          <span className="text-sm text-zinc-400 w-full text-center font-medium">
            {strings.errorDescription}
          </span>
        </div>
      </div>
    );
  }

  return (
    <FeedEditorUI
      mode="edit"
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
      authorName={post?.author?.name}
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
      onBack={() => router.back()}
      loadingOrErrorComponent={loadingOrErrorComponent}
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
            handleAddPollWidget(poll);
            setIsPollModalOpen(false);
          }}
        />
      )}

      {isMusicModalOpen && (
        <PostWidgetMusicModal
          isOpen={isMusicModalOpen}
          onClose={() => setIsMusicModalOpen(false)}
          onAdd={(music) => {
            handleAddMusicWidget(music);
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
