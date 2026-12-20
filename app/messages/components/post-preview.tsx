'use client';

import { useEffect, useMemo, useState } from 'react';
import AppImage from '../../components/app-image';
import Link from "@/app/components/app-link";
import { useSanitizedHtml } from '../../lib/use-sanitized-html';

import { useAuth } from '../../context/AuthContext';
import { formatRelativeTime } from '../../lib/time';
import { AncialAPI } from '../../lib/api-v2';
import { cache } from '../../lib/cache.ts';
import type { PostData } from '../../components/posts-renderer';
import { parsePostContentToHtml } from '../../components/post-parser';

type PostPreviewProps = {
  postId: string | number;
  onLoadSuccess?: () => void;
};

export default function PostPreview({ postId, onLoadSuccess }: PostPreviewProps) {
  const { lang } = useAuth();
  const [post, setPost] = useState<PostData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const postContent = post?.content;
  const postHtml = useMemo(() => (postContent ? parsePostContentToHtml(postContent) : ''), [postContent]);
  const postHtmlProps = useSanitizedHtml(postHtml, true, 'inert');

  useEffect(() => {
    let isMounted = true;

    const cached = cache.get<PostData>(`preview_post_${postId}`, { category: 'chats', subcategory: 'previews' });
    if (cached) {
      if (isMounted) {
        // Гидратация превью из кэша — сеттлер здесь источник правды.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPost(cached);
        setLoading(false);
        onLoadSuccess?.();
      }
    }

    AncialAPI.getPost<PostData>(postId)
      .then((data) => {
        if (isMounted) {
          if (data && data.id) {
            setPost(data);
            cache.set(`preview_post_${postId}`, data, { category: 'chats', subcategory: 'previews', ttl: 24 * 60 * 60 * 1000 });
            if (!cached) {
              onLoadSuccess?.();
            }
          } else {
            if (!cached) setError(true);
          }
        }
      })
      .catch(() => {
        if (isMounted && !cached) setError(true);
      })
      .finally(() => {
        if (isMounted && !cached) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  if (error) {
    return null;
  }

  if (loading) {
    return (
      <div className="block w-[300px] max-w-full rounded-3xl bg-zinc-900/40 border border-zinc-600/30 p-3 hover:bg-zinc-800/40 duration-300 shadow animate-pulse">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-full bg-zinc-800" />
          <div className="w-24 h-4 rounded-full bg-zinc-800" />
        </div>
        <div className="w-full h-16 rounded-3xl bg-zinc-800" />
      </div>
    );
  }

  if (!post) return null;

  return (
    <Link href={`/feed/post/${post.id}`} className="block w-[300px] max-w-full rounded-3xl bg-zinc-900/40 border border-zinc-600/30 p-3 hover:bg-zinc-800/40 transition-colors ease-[ease] duration-300 shadow">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <AppImage
            src={post.author?.img || '/img/noimg.png'}
            alt={post.author?.name || 'Author'}
            width={32}
            height={32}
            className="w-8 h-8 rounded-full object-cover"
          />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-zinc-200 line-clamp-1">{post.author?.name}</span>
            <span className="text-[10px] text-zinc-500">
              {formatRelativeTime(post.date || post.time_elapsed, lang, post.time_elapsed || '...')}
            </span>
          </div>
        </div>

        {post.title && <span className="text-sm font-bold text-purple-300 line-clamp-2">{post.title}</span>}

        {post.images && post.images.length > 0 && (
          <div className="w-full h-32 rounded-3xl overflow-hidden relative">
            <AppImage
              src={post.images[0].url}
              alt="Post preview"
              fill
              sizes="(max-width: 768px) 80vw, 360px"
              className="object-cover"
            />
          </div>
        )}

        {post.content && (!post.images || post.images.length === 0) && (
          <p className="text-xs text-zinc-300 line-clamp-3" dangerouslySetInnerHTML={postHtmlProps} />
        )}
      </div>
    </Link>
  );
}
