import { useEffect, type ReactNode } from 'react';
import SelectDropdown from '../components/select-dropdown';
import dynamic from 'next/dynamic';
import { Dropdown } from '../components/navigation';
import CreatePostPreview from './create/create-post-preview';
import { getVisibleLength } from '../components/post-parser';
import { extractImagesFromClipboard } from '../lib/clipboard-image';

const RichTextEditor = dynamic(() => import('../components/rich-text-editor'), {
    ssr: false,
    loading: () => (
        <div className="min-h-[220px] bg-zinc-900/60 rounded-3xl p-4 animate-pulse" />
    ),
});
const UnifiedStickerPicker = dynamic(
    () => import('../components/unified-sticker-picker'),
    { ssr: false }
);
import {
    type DraftImage,
    cn,
} from './editor-shared';
import AppImage from '../components/app-image';
import { ButtonLoadingContent } from '../components/loading-button';
import Icon from '../components/svg-icon';
import { useAuth } from '../context/AuthContext';
import { topicLabel, POST_TOPICS, topicKey } from '../lib/post-topics';
type AvailableAuthor = {
    id: string;
    name: string;
};
export type FeedEditorUIProps = {
    mode: 'create' | 'edit';
    activeTab: 'write' | 'preview';
    setActiveTab: (tab: 'write' | 'preview') => void;
    title: string;
    setTitle: (title: string) => void;
    content: string;
    setContent: (content: string) => void;
    images: DraftImage[];
    handleDeleteImage: (id: string) => void;
    widgets: Array<
    | { type: 'music'; track_name?: string; artist_name?: string; track_img?: string }
    | { type: 'poll'; question?: string }
    | { type: string; [key: string]: unknown }
  >;
    handleRemoveWidget: (index: number) => void;
    topicOptions: string[];
    selectedTopic: string;
    setSelectedTopic: (topic: string) => void;
    authors?: AvailableAuthor[];
    selectedAuthorId?: string;
    setSelectedAuthorId?: (id: string) => void;
    authorName?: string;
    strings: Record<string, string>;
    isSubmitting: boolean;
    hasUploadingImages: boolean;
    isContentOverLimit?: boolean;
    handleSubmit: () => void;
    handleOpenFilePicker: () => void;
    onUploadImages?: (files: File[]) => void | Promise<void>;
    setIsPollModalOpen: (open: boolean) => void;
    setIsMusicModalOpen: (open: boolean) => void;
    setIsMediaModalOpen: (open: boolean) => void;
    setIsTableModalOpen: (open: boolean) => void;
    handleStickerSelect: (code: string) => void;
    previewAuthorName: string;
    previewAuthorImage: string | null;
    onBack: () => void;
    loadingOrErrorComponent?: ReactNode;
    children: ReactNode;
};
export function FeedEditorUI({
    mode,
    activeTab,
    setActiveTab,
    title,
    setTitle,
    content,
    setContent,
    images,
    handleDeleteImage,
    widgets,
    handleRemoveWidget,
    topicOptions,
    selectedTopic,
    setSelectedTopic,
    authors,
    selectedAuthorId,
    setSelectedAuthorId,
    authorName,
    strings,
    isSubmitting,
    hasUploadingImages,
    isContentOverLimit = false,
    handleSubmit,
    handleOpenFilePicker,
    onUploadImages,
    setIsPollModalOpen,
    setIsMusicModalOpen,
    setIsMediaModalOpen,
    setIsTableModalOpen,
    handleStickerSelect,
    previewAuthorName,
    previewAuthorImage,
    onBack,
    loadingOrErrorComponent,
    children,
}: FeedEditorUIProps) {
    const { lang: topicLang } = useAuth();
    const VISIBLE_CHAR_LIMIT = 3000;
    const visibleLength = getVisibleLength(content);
    const isOverLimit = visibleLength > VISIBLE_CHAR_LIMIT;
    const isNearLimit = visibleLength > VISIBLE_CHAR_LIMIT - 300;

    useEffect(() => {
        if (activeTab !== 'write' || !onUploadImages) return;

        const handleWindowPaste = async (event: ClipboardEvent) => {
            if (event.defaultPrevented) return;

            const target = event.target as HTMLElement | null;
            if (target?.closest('[role="dialog"], .modal-content, [data-modal]')) {
                return;
            }

            const syncImageItems = Array.from(event.clipboardData?.items ?? []).filter(
                (item) => item.kind === 'file' && item.type.startsWith('image/')
            );
            const syncFileImages = Array.from(event.clipboardData?.files ?? []).filter(
                (f) => f.type.startsWith('image/')
            );

            if (syncImageItems.length > 0 || syncFileImages.length > 0) {
                event.preventDefault();
                const files = await extractImagesFromClipboard(event);
                if (files.length > 0) {
                    void onUploadImages(files);
                }
                return;
            }

            const files = await extractImagesFromClipboard(event);
            if (files.length > 0) {
                event.preventDefault();
                void onUploadImages(files);
            }
        };

        window.addEventListener('paste', handleWindowPaste);
        return () => {
            window.removeEventListener('paste', handleWindowPaste);
        };
    }, [activeTab, onUploadImages]);

    return (
        <div className="flex flex-col jusitify-center items-center gap-3 py-3">
            {children}
            <div className="w-full max-w-3xl">
                <button
                    type="button"
                    onClick={onBack}
                    className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,padding,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-1.5 px-3 lg:px-0 cursor-pointer"
                >
                    <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
                    {mode === 'create' ? (
                        <span>{strings.newpost}</span>
                    ) : (
                        <>
                            <span>{strings.edit}</span>
                            <span className="lowercase">{strings.post}</span>
                        </>
                    )}
                </button>
            </div>
            {loadingOrErrorComponent ? (
                loadingOrErrorComponent
            ) : (
                <>
                    <div className="flex gap-3 w-full px-3 lg:px-0 max-w-3xl">
                        <button
                            type="button"
                            onClick={() => setActiveTab('write')}
                            className={cn(
                                'border border-zinc-600/30 hover:bg-zinc-600 duration-300 active:scale-95 px-3 py-1 shadow rounded-3xl shrink-0 cursor-pointer',
                                activeTab === 'write' && 'bg-zinc-700 hover:bg-zinc-600',
                            )}
                        >
                            {strings.post}
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('preview')}
                            className={cn(
                                'border border-zinc-600/30 hover:bg-zinc-600 duration-300 active:scale-95 px-3 py-1 shadow rounded-3xl shrink-0 cursor-pointer',
                                activeTab === 'preview' && 'bg-zinc-700 hover:bg-zinc-600',
                            )}
                        >
                            {strings.preview}
                        </button>
                        <div className="flex-grow"></div>
                        <button
                            id="publicpost"
                            type="button"
                            onClick={() => void handleSubmit()}
                            disabled={isSubmitting || hasUploadingImages || isContentOverLimit}
                            aria-busy={hasUploadingImages || undefined}
                            className="overflow-hidden border border-zinc-600/30 bg-purple-500 hover:bg-purple-600 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 px-3 py-1 shadow rounded-3xl shrink-0 text-sm cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100"
                        >
                            <Icon name="IC-send" className="fill-white w-6 h-6 inline" />
                            <ButtonLoadingContent
                                loading={hasUploadingImages}
                                loadingText={topicLang?.wait_loading || 'Подождите...'}
                                showLoadingSpinner={false}
                            >
                                {mode === 'create' ? strings.publicpost : strings.save}
                            </ButtonLoadingContent>
                        </button>
                    </div>
                    <div className={cn('flex flex-col w-full max-w-3xl', activeTab !== 'write' && 'hidden')}>
                        <form
                            onSubmit={(event) => {
                                event.preventDefault();
                            }}
                            onDragOver={(event) => {
                                if (event.dataTransfer?.types?.includes('Files')) {
                                    event.preventDefault();
                                }
                            }}
                            onDrop={async (event) => {
                                const files = Array.from(event.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
                                if (files.length > 0 && onUploadImages) {
                                    event.preventDefault();
                                    void onUploadImages(files);
                                }
                            }}
                            onPaste={async (event) => {
                                const syncImageItems = Array.from(event.clipboardData?.items ?? []).filter(
                                    (item) => item.kind === 'file' && item.type.startsWith('image/')
                                );
                                const syncFileImages = Array.from(event.clipboardData?.files ?? []).filter(
                                    (f) => f.type.startsWith('image/')
                                );

                                if (syncImageItems.length > 0 || syncFileImages.length > 0) {
                                    event.preventDefault();
                                    const files = await extractImagesFromClipboard(event);
                                    if (files.length > 0 && onUploadImages) {
                                        void onUploadImages(files);
                                    }
                                    return;
                                }

                                const files = await extractImagesFromClipboard(event);
                                if (files.length > 0 && onUploadImages) {
                                    event.preventDefault();
                                    void onUploadImages(files);
                                }
                            }}
                            className="border border-zinc-600/30 transition ease-[ease] duration-300 bg-zinc-900 shadow rounded-3xl text-zinc-700 flex flex-col relative overflow-hidden"
                        >
                            <input
                                className="bg-transparent p-3 w-full placeholder-zinc-500 text-zinc-100 text-lg font-bold border-b border-zinc-800 transition-[box-shadow,outline-color] ease-[ease] duration-300 focus:ring-0 focus:outline-none"
                                autoComplete="off"
                                type="text"
                                name={mode === 'create' ? 'new_post_title' : 'edit_post_title'}
                                id={mode === 'create' ? 'new_post_title' : 'edit_post_title'}
                                maxLength={64}
                                placeholder={strings.title}
                                value={title}
                                onChange={(event) => setTitle(event.target.value)}
                            />
                            <RichTextEditor
                                value={content}
                                onChange={setContent}
                                placeholder={strings.postcontent}
                                strings={strings}
                                onImagePaste={onUploadImages}
                                editorClassName={
                                    images.length > 0 && widgets.length > 0
                                        ? 'pb-[16rem] min-h-[30rem]'
                                        : images.length > 0
                                            ? 'pb-[13rem] min-h-[26rem]'
                                            : widgets.length > 0
                                                ? 'pb-[6.5rem] min-h-[22rem]'
                                                : 'pb-[4.5rem] min-h-[20rem]'
                                }
                                scrollPaddingBottom={
                                    images.length > 0 && widgets.length > 0
                                        ? '16rem'
                                        : images.length > 0
                                            ? '13rem'
                                            : widgets.length > 0
                                                ? '6.5rem'
                                                : '4.5rem'
                                }
                                onCarouselOpen={() => setIsMediaModalOpen(true)}
                            />
                            <input type="hidden" name={mode === 'create' ? 'contentext' : 'edit_content'} value={content} />

                            {/* ── Нижняя парящая панель (виджеты + управление) ── */}
                            <div className="absolute bottom-0 left-0 right-0 z-10 bg-gradient-to-t from-zinc-900 via-zinc-900/90 to-transparent rounded-b-3xl flex flex-col gap-1.5 pt-1.5 pb-1">
                                {images.length > 0 && (
                                    <div className="p-3 flex gap-3 overflow-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                                        {images.map((image) => (
                                            <button
                                                key={image.id}
                                                type="button"
                                                onClick={() => handleDeleteImage(image.id)}
                                                className="h-32 w-32 rounded-3xl shadow shrink-0 cursor-pointer relative overflow-hidden isolate"
                                            >
                                                <AppImage fill sizes="128px" src={image.previewUrl} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
                                                {image.status === 'uploading' ? (
                                                    <div className="bg-zinc-800 text-white rounded-3xl flex items-center justify-center w-full h-full text-5xl font-bold transition ease-[ease] duration-300">
                                                        <Icon name="IC-loader" className="w-8 h-8 animate-spin fill-white" />
                                                    </div>
                                                ) : (
                                                    <div className="bg-zinc-800 text-white rounded-3xl flex items-center justify-center w-full h-full opacity-0 hover:opacity-90 text-5xl font-bold transition-opacity ease-[ease] duration-300">
                                                        <Icon name="IC-times" className="w-8 h-8 inline fill-white" />
                                                    </div>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                {widgets.length > 0 && (
                                    <div className="px-3 pb-1 flex gap-3 overflow-x-auto overflow-y-hidden">
                                        {widgets.map((w, i) => (
                                            <div key={i} className="flex items-center gap-3 bg-zinc-800/50 rounded-full border border-zinc-600/30 px-2 py-1">
                                                {w.type === 'music' ? (
                                                    <AppImage
                                                        width={24}
                                                        height={24}
                                                        src={String(w.track_img ?? '')}
                                                        alt=""
                                                        className="w-6 h-6 rounded-full object-cover shrink-0 bg-zinc-700"
                                                    />
                                                ) : (
                                                    <span className="shrink-0 flex items-center justify-center w-6 h-6">
                                                        {w.type === 'quote' ? (
                                                            <Icon name="IC-share" className="w-4 h-4 fill-zinc-400" />
                                                        ) : (
                                                            <Icon name="IC-poll" className="w-4 h-4 fill-zinc-400" />
                                                        )}
                                                    </span>
                                                )}
                                                <span className="text-xs text-zinc-200 truncate flex-1">
                                                    {w.type === 'music' ? `${w.artist_name ?? ''} — ${w.track_name ?? ''}` : w.type === 'poll' ? String(w.question ?? '') : (strings.reply_to_post || 'Ответ')}
                                                </span>
                                                <button type="button" onClick={() => handleRemoveWidget(i)} className="shrink-0 w-6 h-6 flex items-center justify-center rounded-full bg-zinc-700 hover:bg-zinc-600 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer">
                                                    <Icon name="IC-times" className="w-3.5 h-3.5 fill-zinc-300" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <div className="px-1.5 pb-1.5 flex items-center justify-center gap-1.5">
                                    <Dropdown
                                        triggerSize="sm"
                                        width="auto"
                                        triggerIcon="IC-plus"
                                        triggerAriaLabel="Add content"
                                        position="top"
                                        align="start"
                                        triggerClassName="h-7 w-7 border border-zinc-600/30 bg-zinc-900 hover:bg-zinc-700 rounded-full shadow text-white"
                                        menuClassName="min-w-32 !gap-1.5 !p-2"
                                    >
                                        <button
                                            type="button"
                                            onClick={handleOpenFilePicker}
                                            className="flex items-center hover:shadow cursor-pointer rounded-full transition-[background-color,box-shadow] ease-[ease] duration-300 px-2 py-1 bg-zinc-700/0 hover:bg-zinc-700/95 font-medium text-white w-full"
                                        >
                                            <Icon name="IC-photos" className="w-6 h-6 inline fill-white mr-1" />
                                            <span>{strings.photo}</span>
                                        </button>
                                        <div className="flex items-center hover:shadow rounded-full transition-[box-shadow] ease-[ease] duration-300 px-2 py-1 font-medium bg-zinc-600/30 text-zinc-400 cursor-not-allowed w-full">
                                            <Icon name="IC-play" className="inline w-6 h-6 fill-zinc-400 mr-1" />
                                            <span>{strings.video}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsPollModalOpen(true)}
                                            className="flex items-center hover:shadow cursor-pointer rounded-full transition-[background-color,box-shadow] ease-[ease] duration-300 px-2 py-1 font-medium text-white hover:bg-zinc-700/95 w-full"
                                        >
                                            <Icon name="IC-poll" className="inline h-6 w-6 mr-1 fill-white" />
                                            <span>{strings.poll}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setIsMusicModalOpen(true)}
                                            className="flex items-center hover:shadow cursor-pointer rounded-full transition-[background-color,box-shadow] ease-[ease] duration-300 px-2 py-1 font-medium text-white hover:bg-zinc-700/95 w-full"
                                        >
                                            <Icon name="IC-music" className="inline w-6 h-6 fill-white mr-1" />
                                            <span>{strings.music}</span>
                                        </button>

                                    </Dropdown>
                                    <SelectDropdown
                                        tiny
                                        fit
                                        compact
                                        searchable={false}
                                        allowEmpty={mode !== 'create'}
                                        placeholder={strings.choisetopic}
                                        id={mode === 'create' ? 'new_post_topic' : 'edit_post_topic'}
                                        value={selectedTopic}
                                        onChange={setSelectedTopic}
                                        options={topicOptions.map((topicOption) => ({ value: topicOption, label: topicLabel(topicOption, topicLang), icon: POST_TOPICS.find((topic) => topic.key === topicKey(topicOption))?.icon }))}
                                    />
                                    {mode === 'create' && authors && setSelectedAuthorId ? (
                                        <SelectDropdown
                                            tiny
                                            fit
                                            compact
                                            allowEmpty={false}
                                            id="new_post_cr"
                                            value={String(selectedAuthorId)}
                                            onChange={(next) => setSelectedAuthorId(next)}
                                            options={[{ value: '0', label: strings.frommyname }, ...authors.map((author) => ({ value: String(author.id), label: author.name }))]}
                                        />
                                    ) : mode === 'edit' ? (
                                        <div className="p-0.5 h-7 border border-zinc-600/30 bg-zinc-900 rounded-3xl shadow text-xs lg:text-sm transition-[font-size,line-height] ease-[ease] duration-300 text-zinc-400 flex items-center px-2 cursor-default max-w-[12rem]">
                                            <span className="truncate">{authorName}</span>
                                        </div>
                                    ) : null}
                                    <div className="flex-grow"></div>

                                    {/* ── Счётчик символов ── */}
                                    {(isNearLimit || isOverLimit) && (
                                        <div className="flex items-center gap-1.5 mr-2 select-none">
                                            <span className={cn(
                                                'text-xs tabular-nums',
                                                isOverLimit ? 'text-red-400 font-semibold' : 'text-amber-400'
                                            )}>
                                                {VISIBLE_CHAR_LIMIT - visibleLength}
                                            </span>
                                        </div>
                                    )}

                                    <Dropdown
                                        triggerSize="sm"
                                        triggerAriaLabel="Insert sticker"
                                        position="top"
                                        align="end"
                                        closeOnChildClick={false}
                                        triggerClassName="h-7 w-7 border border-zinc-600/30 bg-zinc-900 hover:bg-zinc-700 rounded-3xl shadow text-white flex items-center justify-center cursor-pointer active:scale-95 duration-300"
                                        menuClassName="w-[18rem] sm:w-[21rem] !rounded-3xl !p-0 shadow-2xl overflow-hidden"
                                        triggerNode={<Icon name="IC-emoji" className="w-5 h-5 fill-white" />}
                                    >
                                        <UnifiedStickerPicker
                                            scope="posts"
                                            onSelect={(shortcode) => handleStickerSelect(shortcode)}
                                        />
                                    </Dropdown>
                                </div>
                            </div>
                        </form>
                    </div>
                    <div className={cn('flex flex-col w-full max-w-3xl', activeTab !== 'preview' && 'hidden')}>
                        <CreatePostPreview
                            authorImage={previewAuthorImage}
                            authorName={previewAuthorName}
                            images={images.map((image) => ({
                                id: image.id,
                                status: image.status,
                                url: image.previewUrl,
                            }))}
                            strings={{
                                nowTyping: strings.nowTyping,
                                placeholderAuthor: strings.placeholderAuthor,
                                placeholderContent: strings.placeholderContent,
                                placeholderTag: strings.placeholderTag,
                                placeholderTitle: strings.placeholderTitle,
                                uploading: strings.uploading,
                            }}
                            tag={topicLabel(selectedTopic, topicLang)}
                            text={content}
                            title={title}
                            widgets={widgets}
                        />
                    </div>
                    <div className="lg:hidden">
                        <br />
                        <br />
                        <br />
                    </div>
                </>
            )}
        </div>
    );
}